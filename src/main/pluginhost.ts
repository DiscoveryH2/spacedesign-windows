// 浏览器插件桥：插件在网页里抓好页面（DOM 采样 + 两份源码快照 + 截图），
// 通过浏览器的「本地程序通信」（Native Messaging）交给 SpaceDesign。
// 浏览器启动 `SpaceDesign chrome-extension://…` 作为通信程序：读一条消息 → 写进收件箱 → 叫醒 App → 回复 → 退出。
// App 打开或收到通知时处理收件箱，走和「网页提取」一样的保存流程。不开网络端口，只有登记过的插件能调用。
import { app } from 'electron'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {
  browserHostStatus, isWin, nativeHostManifestPath, nativeHostWrapperPath, registerBrowserHosts, writeNativeHostWrapper,
  type BrowserHostStatus
} from './platform'
import type { Platform } from '../shared/types'

export const hostName = 'dev.space.spacedesign'
export const bundleID = 'dev.space.SpaceDesign'
/** 允许调用的插件。第一个是本地加载用的固定 ID（插件 manifest 里带 key）；上架商店后把商店给的 ID 加在后面 */
export const extensionIDs = ['lddjlbijnkgglojcdcdelenmphpelkcd']

export type InboxKind = 'extract' | 'fork'

/** 插件 inject/sampler.js 交回来的字段 */
export interface PageSample {
  pageTitle?: string
  sourceURL?: string
  background?: string
  surface?: string
  primary?: string
  textPrimary?: string
  textSecondary?: string
  border?: string
  fontFamily?: string
  radiusMd?: string
  radiusLg?: string
  buttonRadius?: string
  topColors?: string[]
}

export interface InboxItem {
  id: string
  dir: string
  kind: InboxKind
  title: string
  url: string
  platform: Platform
  /** 提取风格才有；复刻只带页面源码和截图 */
  sample: PageSample | null
  pageHTML: string
  pageFullHTML: string
  shotPng: Buffer | null
}

/** 收件箱放在 userData（macOS ~/Library/Application Support/SpaceDesign，Windows %APPDATA%\SpaceDesign） */
export function inboxDir(): string {
  return path.join(app.getPath('userData'), 'Inbox')
}

// MARK: 通信程序登记

export function nativeHostManifest(): string {
  // Windows 登记 .cmd 垫片，绕开 Electron GUI 进程在 stdout 开头多写 \r\n 的问题
  const hostPath = isWin ? nativeHostWrapperPath(hostName) : app.getPath('exe')
  return JSON.stringify({
    name: hostName,
    description: 'SpaceDesign 浏览器插件通信程序：把网页风格交给本机的 SpaceDesign',
    path: hostPath,
    type: 'stdio',
    allowed_origins: extensionIDs.map((id) => `chrome-extension://${id}/`)
  }, null, 2) + '\n'
}

/** Windows 垫片脚本的位置，跟着插件文件夹一起打包 */
export function nativeHostProxyScript(): string {
  return path.join(extensionSourceDir(), 'host', 'native-host.cjs')
}

/** 给每个已安装的浏览器写登记文件 / 注册表键 */
export function registerHosts(): Promise<BrowserHostStatus[]> {
  if (isWin) {
    // 开发时的 electron.exe 需要显式给 App 目录，装好后的 exe 不需要
    writeNativeHostWrapper(hostName, app.getPath('exe'), nativeHostProxyScript(), app.isPackaged ? '' : app.getAppPath())
  }
  return registerBrowserHosts(hostName, nativeHostManifest())
}

export function hostStatus(): Promise<BrowserHostStatus[]> {
  return browserHostStatus(hostName)
}

/** 通信程序清单文件的绝对路径（Windows 才用） */
export function hostManifestPath(): string {
  return nativeHostManifestPath(hostName)
}

/** Windows 从「直接登记 exe」升级到 .cmd 垫片后，旧登记要重写 */
export function hostRegistrationStale(): boolean {
  return isWin && !fs.existsSync(nativeHostWrapperPath(hostName))
}

// MARK: 通信程序（被浏览器启动时运行，不打开界面）

export function isHostLaunch(argv: string[]): boolean {
  const args = argv.slice(1)
  return args.includes('--native-host') || args.some((arg) => arg.startsWith('chrome-extension://'))
}

/** 只接受 allowed_origins 里的扩展 ID；测试时显式带 --native-host 才放行没有来源的调用 */
export function allowedOrigin(argv: string[]): boolean {
  const args = argv.slice(1)
  const origins = args.filter((arg) => arg.startsWith('chrome-extension://'))
  if (origins.length === 0) return args.includes('--native-host')
  return origins.every((origin) => {
    const id = /^chrome-extension:\/\/([a-p]{32})(?:\/|$)/.exec(origin)?.[1]
    return !!id && extensionIDs.includes(id)
  })
}

const MAX_FRAME = 512 * 1024 * 1024

/**
 * 通信程序主循环：stdin 上 4 字节小端长度加 JSON，回同样的格式。
 * 浏览器先断开管道时往 stdout 写会报 EPIPE，安静退出即可。
 */
export function runHost(): void {
  if (!allowedOrigin(process.argv)) process.exit(1)
  // Windows 的 Electron 主进程读不到 process.stdin（electron/electron#4218），
  // 直接用文件描述符同步读写；浏览器正常调用走 .cmd 垫片，垫片会去掉开头多写的 \r\n。
  if (isWin) runHostFd()
  else runHostStream()
}

function runHostStream(): void {
  process.stdout.on('error', () => process.exit(0))
  process.stdin.on('error', () => process.exit(0))
  process.stdin.on('end', () => process.exit(0))
  process.stdin.on('close', () => process.exit(0))

  let buffer = Buffer.alloc(0)
  const drain = () => {
    while (buffer.length >= 4) {
      const len = buffer.readUInt32LE(0)
      if (len === 0 || len > MAX_FRAME) process.exit(1)
      if (buffer.length < 4 + len) return
      const body = buffer.subarray(4, 4 + len)
      buffer = buffer.subarray(4 + len)
      if (!send(handleMessage(body))) process.exit(0)
    }
  }
  process.stdin.on('data', (chunk: Buffer) => {
    buffer = Buffer.concat([buffer, chunk])
    drain()
  })
  process.stdin.resume()
}

function runHostFd(): void {
  for (;;) {
    const head = readFully(0, 4)
    if (!head) process.exit(0)
    const len = head.readUInt32LE(0)
    if (len === 0 || len > MAX_FRAME) process.exit(1)
    const body = readFully(0, len)
    if (!body) process.exit(0)
    if (!writeFully(1, frameFor(handleMessage(body)))) process.exit(0)
  }
}

function readFully(fd: number, size: number): Buffer | null {
  const out = Buffer.alloc(size)
  let got = 0
  while (got < size) {
    let n = 0
    try {
      n = fs.readSync(fd, out, got, size - got, null)
    } catch {
      return null
    }
    if (n <= 0) return null
    got += n
  }
  return out
}

function writeFully(fd: number, data: Buffer): boolean {
  let sent = 0
  while (sent < data.length) {
    try {
      const n = fs.writeSync(fd, data, sent, data.length - sent)
      if (n <= 0) return false
      sent += n
    } catch {
      return false
    }
  }
  return true
}

function frameFor(message: Record<string, unknown>): Buffer {
  const body = Buffer.from(JSON.stringify(message), 'utf8')
  const frame = Buffer.alloc(4 + body.length)
  frame.writeUInt32LE(body.length, 0)
  body.copy(frame, 4)
  return frame
}

function send(message: Record<string, unknown>): boolean {
  try {
    process.stdout.write(frameFor(message))
    return true
  } catch {
    return false
  }
}

function handleMessage(body: Buffer): Record<string, unknown> {
  let message: Record<string, unknown>
  try {
    message = JSON.parse(body.toString('utf8')) as Record<string, unknown>
  } catch {
    return { ok: false, error: '消息格式不对' }
  }
  if (!message || typeof message !== 'object' || typeof message.type !== 'string') {
    return { ok: false, error: '消息格式不对' }
  }
  const version = app.getVersion()
  if (message.type === 'ping') return { ok: true, version }
  if (message.type !== 'extract' && message.type !== 'fork') {
    return { ok: false, error: `不认识的请求：${message.type}` }
  }

  const sample = typeof message.sample === 'string' ? message.sample : ''
  const pageHTML = typeof message.pageHTML === 'string' ? message.pageHTML : ''
  const pageFullHTML = typeof message.pageFullHTML === 'string' ? message.pageFullHTML : ''
  if (message.type === 'extract' && !sample) return { ok: false, error: '没有读到页面样式' }
  if (message.type === 'fork' && !pageFullHTML) return { ok: false, error: '没有读到页面源码' }

  const id = uniqueInboxId()
  const dir = path.join(inboxDir(), id)
  try {
    fs.mkdirSync(dir, { recursive: true })
    if (sample) fs.writeFileSync(path.join(dir, 'sample.json'), sample, 'utf8')
    if (pageHTML) fs.writeFileSync(path.join(dir, 'page.html'), pageHTML, 'utf8')
    if (pageFullHTML) fs.writeFileSync(path.join(dir, 'page-full.html'), pageFullHTML, 'utf8')
    const png = pngFromDataURL(message.screenshot)
    if (png) fs.writeFileSync(path.join(dir, 'capture.png'), png)
    const platform = message.platform === 'app' || message.platform === 'miniapp' ? message.platform : 'web'
    const meta = {
      kind: message.type,
      title: typeof message.title === 'string' ? message.title : '',
      url: typeof message.url === 'string' ? message.url : '',
      platform
    }
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8')
    // 最后写完成标记，App 只处理带标记的，避免读到写了一半的文件
    fs.writeFileSync(path.join(dir, '.ready'), '')
  } catch (error) {
    return { ok: false, error: `保存失败：${error instanceof Error ? error.message : String(error)}` }
  }
  wakeApp()
  return { ok: true, id, version }
}

function uniqueInboxId(): string {
  const base = String(Date.now())
  let id = base
  let n = 2
  while (fs.existsSync(path.join(inboxDir(), id))) id = `${base}-${n++}`
  return id
}

function pngFromDataURL(raw: unknown): Buffer | null {
  if (typeof raw !== 'string' || !raw) return null
  const comma = raw.indexOf(',')
  if (comma < 0) return null
  try {
    const png = Buffer.from(raw.slice(comma + 1), 'base64')
    return png.length ? png : null
  } catch {
    return null
  }
}

/** 叫醒 App：macOS 用 open -b，Windows 重新启动 exe（已有实例会收到 second-instance） */
export function wakeApp(): void {
  if (process.env.SPACEDESIGN_HOST_NO_LAUNCH === '1' || process.env.SPACEPROTO_HOST_NO_LAUNCH === '1') return
  try {
    if (process.platform === 'darwin') {
      spawn('/usr/bin/open', ['-b', bundleID], { detached: true, stdio: 'ignore' }).unref()
      return
    }
    if (process.platform === 'win32') {
      const env = { ...process.env }
      delete env.ELECTRON_RUN_AS_NODE
      // 开发时的 electron.exe 要显式给 App 目录，装好后的 exe 直接启动就是 App
      const args = app.isPackaged ? [] : [app.getAppPath()]
      spawn(process.execPath, args, { detached: true, stdio: 'ignore', windowsHide: true, env }).unref()
    }
  } catch {}
}

// MARK: App 端：读取收件箱

export function pendingInbox(): InboxItem[] {
  const dir = inboxDir()
  let names: string[] = []
  try {
    names = fs.readdirSync(dir)
      .filter((name) => {
        try { return fs.statSync(path.join(dir, name)).isDirectory() } catch { return false }
      })
      .sort()
  } catch {
    return []
  }
  const items: InboxItem[] = []
  for (const id of names) {
    const itemDir = path.join(dir, id)
    // 只处理写完的：最后一步写 .ready
    if (!fs.existsSync(path.join(itemDir, '.ready'))) continue
    const meta = readJSONObject(path.join(itemDir, 'meta.json'))
    const kind: InboxKind = meta.kind === 'fork' ? 'fork' : 'extract'
    const sample = readSample(path.join(itemDir, 'sample.json'))
    const pageHTML = readText(path.join(itemDir, 'page.html'))
    const pageFullHTML = readText(path.join(itemDir, 'page-full.html'))
    const shotPng = readBuffer(path.join(itemDir, 'capture.png'))
    // 坏数据直接丢掉，不反复提示
    if ((kind === 'extract' && !sample) || (kind === 'fork' && !pageFullHTML)) {
      removeInbox(id)
      continue
    }
    const title = String(meta.title || sample?.pageTitle || '网页').slice(0, 80)
    const url = String(meta.url || sample?.sourceURL || '')
    const platform: Platform = meta.platform === 'app' || meta.platform === 'miniapp' ? meta.platform : 'web'
    items.push({ id, dir: itemDir, kind, title, url, platform, sample, pageHTML, pageFullHTML, shotPng })
  }
  return items
}

/** 处理完的收件（插件临时交来的页面，已经存成风格卡或设计） */
export function removeInbox(id: string): void {
  if (!/^[A-Za-z0-9-]+$/.test(id)) return
  try { fs.rmSync(path.join(inboxDir(), id), { recursive: true, force: true }) } catch {}
}

/** 页面里剩下的相对地址（图片、字体）按原网址加载；已有 <base> 就不动 */
export function addBaseURL(html: string, url: string): string {
  if (!url || !/^https?:/i.test(url)) return html
  if (/<base\s/i.test(html)) return html
  const head = /<head[^>]*>/i.exec(html)
  if (!head) return html
  const safe = url.replace(/"/g, '%22')
  return html.slice(0, head.index + head[0].length) + `<base href="${safe}">` + html.slice(head.index + head[0].length)
}

// MARK: 插件文件夹（供用户「加载已解压的扩展程序」）

export function extensionSourceDir(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'extension')
    : path.join(app.getAppPath(), 'extension')
}

/** 把仓库里的 extension/ 复制到 <数据目录>/浏览器插件，manifest 版本跟 App 版本走 */
export function exportExtension(root: string): string {
  const src = extensionSourceDir()
  const dest = path.join(root, '浏览器插件')
  fs.mkdirSync(dest, { recursive: true })
  fs.cpSync(src, dest, { recursive: true, force: true })
  try {
    const file = path.join(dest, 'manifest.json')
    const manifest = readJSONObject(file)
    if (manifest.version !== app.getVersion()) {
      manifest.version = app.getVersion()
      fs.writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n', 'utf8')
    }
  } catch {}
  return dest
}

function readText(file: string): string {
  try { return fs.readFileSync(file, 'utf8') } catch { return '' }
}

function readBuffer(file: string): Buffer | null {
  try {
    const buf = fs.readFileSync(file)
    return buf.length ? buf : null
  } catch {
    return null
  }
}

function readJSONObject(file: string): Record<string, any> {
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'))
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch {
    return {}
  }
}

function readSample(file: string): PageSample | null {
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'))
    return value && typeof value === 'object' && !Array.isArray(value) ? value as PageSample : null
  } catch {
    return null
  }
}
