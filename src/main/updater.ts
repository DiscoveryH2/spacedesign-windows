// 检查更新与 App 内更新：读公开仓库 SpaceZephyr/space-design-releases 的最新 Release。
// 和 macOS 原生版（UpdateChecker.swift / Updater.swift）同一套规则：
// - 安装包签名：Ed25519，和激活码同一把私钥，内容是 "SDU1" + 安装包 SHA-256，签名文件是「安装包名.sig」
// - 没有签名、没有写权限或任何一步出错，都不动现有 App，给「用浏览器下载」退路
// 平台差异（挑哪个安装包、怎么替换）在 platform.ts。
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { app, net } from 'electron'
import { PUBLIC_KEY_BASE64, ed25519PublicKeyFromRaw } from './license'
import { canInstallInPlace, installAndRelaunch, isUpdateAsset, isWin, stageUpdate, updatesDir, verifyInstaller } from './platform'
import type { UpdateRelease, UpdateState } from '../shared/types'

export const RELEASES_REPO = 'SpaceZephyr/space-design-releases'
export const DOWNLOAD_PAGE = `https://github.com/${RELEASES_REPO}/releases/latest`
const MIN_INTERVAL_MS = 30 * 60 * 1000
const SIG_DOMAIN = Buffer.from('SDU1', 'utf8')

/** 1.10.0 比 1.9.2 新：按数字逐段比较 */
export function isNewer(a: string, b: string): boolean {
  const pa = a.split('.').map((x) => parseInt(x, 10) || 0)
  const pb = b.split('.').map((x) => parseInt(x, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? 0
    const y = pb[i] ?? 0
    if (x !== y) return x > y
  }
  return false
}

export function verifySignature(file: string, signatureBase64: string, publicKey = PUBLIC_KEY_BASE64): boolean {
  try {
    const digest = crypto.createHash('sha256').update(fs.readFileSync(file)).digest()
    const sig = Buffer.from(signatureBase64.trim(), 'base64')
    return crypto.verify(null, Buffer.concat([SIG_DOMAIN, digest]), ed25519PublicKeyFromRaw(publicKey), sig)
  } catch {
    return false
  }
}

/** 安装包文件名里要有目标版本：SpaceDesign-1.5.0-setup.exe 或 SpaceDesign-1.5.0.dmg */
function assetHasVersion(name: string, version: string): boolean {
  if (!version) return false
  return name.includes(`-${version}-`) || name.includes(`-${version}.`)
}

export class UpdateService {
  private state: UpdateState = { phase: 'idle', current: app.getVersion() }
  private lastCheck = 0
  private etag: string | null = null
  private cached: UpdateRelease | null = null
  private staged: string | null = null
  private abort: AbortController | null = null

  constructor(private notify: (state: UpdateState) => void) {}

  get current(): UpdateState { return this.state }

  private set(next: Partial<UpdateState>): void {
    this.state = { ...this.state, ...next }
    this.notify(this.state)
  }

  /** force 为 false 时受 30 分钟最小间隔限制（启动、定时、切回 App）；设置里的「检查更新」传 true */
  async check(force = false): Promise<UpdateState> {
    if (!force && Date.now() - this.lastCheck < MIN_INTERVAL_MS) return this.state
    if (['downloading', 'verifying', 'installing', 'ready'].includes(this.state.phase)) return this.state
    this.lastCheck = Date.now()
    if (force) this.set({ phase: 'checking', error: undefined })
    try {
      const release = await this.latest()
      if (release && isNewer(release.version, app.getVersion())) {
        // 同一个版本已经提示过就不再重复弹
        if (this.state.phase === 'available' && this.state.release?.version === release.version) return this.state
        this.set({ phase: 'available', release, error: undefined })
      } else if (release) {
        // 已经是最新版本：清掉旧的更新信息，避免同版本反复提示
        this.set({ phase: force ? 'latest' : 'idle', release: undefined, error: undefined })
      } else if (force && !this.state.release) {
        this.set({ phase: 'failed', error: '检查更新失败：没有拿到发布信息' })
      }
    } catch (err) {
      // GitHub 接口失败时不打扰正在使用的人，也不清掉已经找到、可以安装的版本
      const message = '检查更新失败：' + (err instanceof Error ? err.message : String(err))
      if (this.state.phase === 'available' || this.state.phase === 'ready') return this.state
      if (force) this.set({ phase: 'failed', error: message })
    }
    return this.state
  }

  private async latest(): Promise<UpdateRelease | null> {
    // 测试用：SPACEDESIGN_UPDATE_FEED 指向一份格式相同的 JSON（file:// 或 http://）
    const feed = process.env.SPACEDESIGN_UPDATE_FEED
    let json: any
    if (feed && feed.startsWith('file://')) {
      json = JSON.parse(fs.readFileSync(new URL(feed), 'utf8'))
    } else {
      const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'User-Agent': 'SpaceDesign-Updater' }
      if (!feed && this.etag && this.cached) headers['If-None-Match'] = this.etag
      const res = await net.fetch(feed || `https://api.github.com/repos/${RELEASES_REPO}/releases/latest`, { headers, cache: 'no-store' })
      if (res.status === 304) return this.cached
      if (res.status !== 200) throw new Error(`GitHub 返回 HTTP ${res.status}`)
      json = await res.json()
      if (!feed) this.etag = res.headers.get('etag')
    }
    const tag = String(json?.tag_name ?? '')
    if (!tag) return null
    const assets: Array<{ name: string; url: string; size: number }> = (json.assets ?? []).map((a: any) => ({
      name: String(a.name ?? ''),
      url: String(a.browser_download_url ?? ''),
      size: Number(a.size ?? 0)
    }))
    const pkg = assets.find((a) => isUpdateAsset(a.name))
    const sig = pkg ? assets.find((a) => a.name === pkg.name + '.sig') : undefined
    const release: UpdateRelease = {
      version: tag.replace(/^v/, ''),
      notes: String(json.body ?? ''),
      page: String(json.html_url ?? DOWNLOAD_PAGE),
      assetName: pkg?.name,
      assetUrl: pkg?.url,
      assetSize: pkg?.size,
      sigUrl: sig?.url,
      inApp: Boolean(pkg && sig && canInstallInPlace())
    }
    if (!feed) this.cached = release
    return release
  }

  /** 下载并校验签名，准备好后进入 ready，等用户点「重启并完成更新」 */
  async download(): Promise<UpdateState> {
    const r = this.state.release
    if (!r) return this.state
    if (['downloading', 'verifying', 'installing'].includes(this.state.phase)) return this.state
    if (!r.assetUrl || !r.sigUrl || !r.assetName) {
      this.set({ phase: 'failed', error: '这个版本不支持在 App 内安装，请用浏览器下载' })
      return this.state
    }
    if (!canInstallInPlace()) {
      this.set({ phase: 'failed', error: '没有权限替换当前的 App，请用浏览器下载后手动安装' })
      return this.state
    }
    if (!r.version || !assetHasVersion(r.assetName, r.version)) {
      this.set({ phase: 'failed', error: '这个版本的安装包命名对不上，已停止更新。请用浏览器从官网下载' })
      return this.state
    }
    this.set({ phase: 'downloading', progress: 0, error: undefined })
    this.abort = new AbortController()
    try {
      const dir = updatesDir()
      for (const name of fs.readdirSync(dir)) fs.rmSync(path.join(dir, name), { recursive: true, force: true })
      const file = path.join(dir, r.assetName)
      await this.fetchTo(r.assetUrl, file, r.assetSize ?? 0)
      this.assertDownloaded(file, r)
      this.set({ phase: 'verifying' })
      const sigRes = await net.fetch(r.sigUrl)
      if (!sigRes.ok) throw new Error('取不到安装包签名，请用浏览器下载')
      if (!verifySignature(file, await sigRes.text())) {
        fs.rmSync(file, { force: true })
        throw new Error('安装包签名不对，已停止更新。请用浏览器从官网下载')
      }
      this.staged = await stageUpdate(file, r.version)
      const staged = this.staged
      if (isWin) {
        const check = await verifyInstaller(staged, r.version)
        if (!check.ok) {
          fs.rmSync(staged, { force: true })
          this.staged = null
          throw new Error(`安装包版本校验没通过（${check.reason ?? '版本对不上'}）。请用浏览器从官网下载`)
        }
      }
      this.set({ phase: 'ready', progress: 1 })
      if (process.env.SPACEDESIGN_UPDATE_AUTOINSTALL === '1') this.install()
    } catch (err) {
      if (this.abort?.signal.aborted) this.set({ phase: 'available', progress: undefined })
      else this.set({ phase: 'failed', error: err instanceof Error ? err.message : String(err) })
    } finally {
      this.abort = null
    }
    return this.state
  }

  /** 下载后核对文件名里的版本和文件大小，大小允许 5% 误差（GitHub 的 size 和实际字节可能有出入） */
  private assertDownloaded(file: string, r: UpdateRelease): void {
    if (!r.version || !assetHasVersion(r.assetName ?? '', r.version)) {
      fs.rmSync(file, { force: true })
      throw new Error('安装包名字里没有目标版本，已停止更新。请用浏览器从官网下载')
    }
    const expected = Number(r.assetSize ?? 0)
    if (!(expected > 0)) return
    let size = 0
    try {
      size = fs.statSync(file).size
    } catch {
      throw new Error('安装包下载不完整，请重新下载或用浏览器从官网下载')
    }
    if (Math.abs(size - expected) > expected * 0.05) {
      fs.rmSync(file, { force: true })
      throw new Error(`安装包大小不对（下载了 ${size} 字节，应有 ${expected} 字节），请重新下载或用浏览器从官网下载`)
    }
  }

  cancel(): void {
    this.abort?.abort()
  }

  install(): void {
    const staged = this.staged
    if (!staged) return
    this.set({ phase: 'installing' })
    const version = this.state.release?.version ?? ''
    void (async () => {
      try {
        await installAndRelaunch(staged, version)
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err)
        const guide = /浏览器/.test(reason) ? '' : '。请用浏览器从官网下载后手动安装'
        this.set({ phase: 'failed', error: `启动更新失败：${reason}${guide}` })
      }
    })()
  }

  private async fetchTo(url: string, file: string, expected: number): Promise<void> {
    const res = await net.fetch(url, { signal: this.abort?.signal })
    if (!res.ok || !res.body) throw new Error(`下载失败（HTTP ${res.status}）`)
    const total = Number(res.headers.get('content-length')) || expected
    const out = fs.createWriteStream(file)
    const reader = res.body.getReader()
    let got = 0
    let lastReport = 0
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        out.write(Buffer.from(value))
        got += value.byteLength
        if (total > 0 && Date.now() - lastReport > 150) {
          lastReport = Date.now()
          this.set({ progress: Math.min(0.99, got / total) })
        }
      }
    } finally {
      await new Promise<void>((resolve) => out.end(resolve))
    }
  }
}
