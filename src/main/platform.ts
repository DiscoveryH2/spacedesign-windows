// 平台层：macOS 与 Windows 不一样的地方都收在这里，业务代码只调这里的函数。
// 新功能如果要碰系统（找命令、跑脚本、装更新、废纸篓），先在这里加一个两边都实现的函数。
import { app, shell } from 'electron'
import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { BrowserHostStatus } from '../shared/types'

export const isMac = process.platform === 'darwin'
export const isWin = process.platform === 'win32'

/** 界面里显示的快捷键修饰键 */
export const modKeyLabel = isMac ? '⌘' : 'Ctrl+'

/** 系统里废纸篓 / 回收站的叫法 */
export const trashName = isMac ? '废纸篓' : '回收站'

/** 放进废纸篓（macOS）或回收站（Windows），不永久删除 */
export async function moveToTrash(target: string): Promise<void> {
  await shell.trashItem(target)
}

export interface RunResult { code: number; out: string; err: string }

/** 直接运行一个可执行文件 */
export function runFile(file: string, args: string[], opts: { cwd?: string; env?: NodeJS.ProcessEnv; timeout?: number } = {}): Promise<RunResult> {
  return new Promise((resolve) => {
    execFile(file, args, {
      cwd: opts.cwd,
      env: opts.env,
      timeout: opts.timeout ?? 120_000,
      maxBuffer: 8 * 1024 * 1024,
      windowsHide: true,
      // Windows 上 npm 装的命令是 .cmd，要经过 cmd 才能跑
      shell: isWin && /\.(cmd|bat)$/i.test(file)
    }, (error, stdout, stderr) => {
      const code = error ? (typeof (error as any).code === 'number' ? (error as any).code : 1) : 0
      resolve({ code, out: String(stdout ?? ''), err: String(stderr ?? (error ? error.message : '')) })
    })
  })
}

/** 用登录 shell 跑一行命令（用户自定义的推送命令等）：macOS 走 zsh -lc，Windows 走 cmd /c */
export function runShell(command: string, cwd?: string): Promise<RunResult> {
  return isMac
    ? runFile('/bin/zsh', ['-lc', command], { cwd })
    : runFile(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', command], { cwd })
}

/** 找本机装的命令行工具（如 lark-cli）。GUI 进程拿不到终端的 PATH，所以先看常见位置再问一次 shell */
export async function locateCommand(name: string): Promise<string | null> {
  const home = os.homedir()
  const candidates = isMac
    ? [`${home}/.hermes/node/bin/${name}`, `/opt/homebrew/bin/${name}`, `/usr/local/bin/${name}`, `${home}/.npm-global/bin/${name}`, `${home}/.local/bin/${name}`]
    : [
        path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'npm', `${name}.cmd`),
        path.join(process.env.ProgramFiles || 'C:\\Program Files', 'nodejs', `${name}.cmd`),
        path.join(home, 'scoop', 'shims', `${name}.cmd`)
      ]
  const hit = candidates.find((p) => isExecutable(p))
  if (hit) return hit
  if (isMac) {
    const r = await runFile('/bin/zsh', ['-ilc', `command -v ${name}`], { timeout: 15_000 })
    const line = r.out.split('\n').reverse().find((l) => l.startsWith('/'))?.trim()
    return line && isExecutable(line) ? line : null
  }
  const r = await runFile('where.exe', [name], { timeout: 15_000 })
  const lines = r.out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  return lines.find((l) => /\.(cmd|exe|bat)$/i.test(l)) ?? lines[0] ?? null
}

function isExecutable(file: string): boolean {
  try {
    if (isWin) return fs.statSync(file).isFile()
    fs.accessSync(file, fs.constants.X_OK)
    return true
  } catch {
    return false
  }
}

/** 运行 node 写的命令行工具时补齐 PATH：命令所在目录里通常也有 node */
export function envForCommand(cli: string): NodeJS.ProcessEnv {
  const env = { ...process.env }
  const dirs = [path.dirname(cli)]
  try {
    const real = fs.realpathSync(cli)
    dirs.push(path.dirname(real))
  } catch {}
  if (isMac) dirs.push('/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin')
  const key = isWin ? (Object.keys(env).find((k) => k.toLowerCase() === 'path') ?? 'Path') : 'PATH'
  env[key] = [...dirs, env[key]].filter(Boolean).join(path.delimiter)
  return env
}

/** 系统名称与版本，给意见反馈用 */
export function osLabel(): string {
  if (isMac) {
    const v = process.getSystemVersion?.() ?? os.release()
    return `macOS ${v}`
  }
  if (isWin) return `Windows ${os.release()}`
  return `${os.type()} ${os.release()}`
}

// MARK: 更新安装包

/** Release 里属于本平台的安装包：macOS 是带版本号的 dmg（固定名 SpaceDesign.dmg 不算），Windows 是 -setup.exe */
export function isUpdateAsset(name: string): boolean {
  if (isMac) return name.endsWith('.dmg') && name !== 'SpaceDesign.dmg'
  if (isWin) return /-setup\.exe$/i.test(name)
  return false
}

/** 更新文件放在缓存目录 */
export function updatesDir(): string {
  const base = isMac
    ? path.join(os.homedir(), 'Library', 'Caches', 'SpaceDesign', 'Updates')
    : path.join(app.getPath('temp'), 'SpaceDesign-Updates')
  fs.mkdirSync(base, { recursive: true })
  return base
}

/** 真的写一个探针文件：Windows 的 ACL 有时会让 access() 通过，实际写入却失败 */
function isDirWritable(dir: string): boolean {
  try {
    fs.accessSync(dir, fs.constants.W_OK)
    const probe = path.join(dir, `.spacedesign-write-${process.pid}-${Date.now().toString(36)}`)
    fs.writeFileSync(probe, '')
    fs.rmSync(probe, { force: true })
    return true
  } catch {
    return false
  }
}

/** 当前 App 能不能原地更新：macOS 看 .app 所在目录，Windows 看当前 exe 所在目录是否可写 */
export function canInstallInPlace(): boolean {
  if (!app.isPackaged) return false
  if (isMac) {
    const bundle = macBundlePath()
    if (!bundle) return false
    try { fs.accessSync(path.dirname(bundle), fs.constants.W_OK); return true } catch { return false }
  }
  if (isWin) return isDirWritable(path.dirname(app.getPath('exe')))
  return false
}

export interface InstallerCheck { ok: boolean; reason?: string; version?: string }

/**
 * Windows 安装包版本校验：读 exe 的 VersionInfo。NSIS 安装包由 electron-builder 写入
 * ProductVersion（1.5.0）和 FileVersion（1.5.0 或 1.5.0.0），两个都对上才算通过。
 */
export async function verifyInstaller(file: string, version: string): Promise<InstallerCheck> {
  if (!isWin) return { ok: false, reason: '只有 Windows 安装包需要校验版本信息' }
  const want = String(version || '').trim()
  if (!want) return { ok: false, reason: '没有目标版本号' }
  try {
    const stat = fs.statSync(file)
    if (!stat.isFile() || stat.size < 1024 * 1024) return { ok: false, reason: '安装包不完整，请用浏览器重新下载' }
  } catch {
    return { ok: false, reason: '找不到安装包，请用浏览器重新下载' }
  }
  const shell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const exe = fs.existsSync(shell) ? shell : 'powershell.exe'
  const script = [
    '$ErrorActionPreference = "Stop"',
    '$f = Get-Item -LiteralPath $env:SD_INSTALLER',
    '$v = $f.VersionInfo',
    'Write-Output ("ProductVersion=" + $v.ProductVersion)',
    'Write-Output ("FileVersion=" + $v.FileVersion)'
  ].join('; ')
  const r = await runFile(exe, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], {
    timeout: 30_000,
    env: { ...process.env, SD_INSTALLER: file }
  })
  if (r.code !== 0) return { ok: false, reason: '读不出安装包版本，文件可能已损坏' }
  const product = /^ProductVersion=(.*)$/m.exec(r.out)?.[1]?.trim() ?? ''
  const fileVersion = /^FileVersion=(.*)$/m.exec(r.out)?.[1]?.trim() ?? ''
  const found = product || fileVersion
  if (!found) return { ok: false, reason: '安装包没有版本信息' }
  const matches = (raw: string) => {
    const v = raw.trim().replace(/^v/i, '')
    return v === want || v.startsWith(want + '.')
  }
  if (!matches(product) && !matches(fileVersion)) {
    return { ok: false, reason: `安装包版本是 ${found}，不是 ${want}`, version: found }
  }
  return { ok: true, version: found }
}

function macBundlePath(): string | null {
  // .../SpaceDesign.app/Contents/MacOS/SpaceDesign
  const exe = app.getPath('exe')
  const idx = exe.indexOf('.app/Contents/')
  return idx > 0 ? exe.slice(0, idx + 4) : null
}

/**
 * 准备安装：macOS 从 dmg 里取出新 App 放到 staged 目录并核对包名和版本；Windows 安装包本身就是成品。
 * 返回之后 installAndRelaunch 要用的路径。
 */
export async function stageUpdate(file: string, version: string): Promise<string> {
  if (!isMac) return file
  const work = path.dirname(file)
  const mount = path.join(os.tmpdir(), `spacedesign-update-${Date.now()}`)
  fs.mkdirSync(mount, { recursive: true })
  try {
    const attach = await runFile('/usr/bin/hdiutil', ['attach', file, '-nobrowse', '-readonly', '-noautoopen', '-mountpoint', mount])
    if (attach.code !== 0) throw new Error('打不开安装包，请用浏览器下载')
    const name = fs.readdirSync(mount).find((n) => n.endsWith('.app'))
    if (!name) throw new Error('安装包里没有找到 App')
    const stagedDir = path.join(work, 'staged')
    fs.rmSync(stagedDir, { recursive: true, force: true })
    fs.mkdirSync(stagedDir, { recursive: true })
    const dest = path.join(stagedDir, name)
    const copy = await runFile('/usr/bin/ditto', [path.join(mount, name), dest])
    if (copy.code !== 0) throw new Error('复制新版本失败')
    const plist = await runFile('/usr/bin/defaults', ['read', path.join(dest, 'Contents', 'Info.plist'), 'CFBundleShortVersionString'])
    const bundleId = await runFile('/usr/bin/defaults', ['read', path.join(dest, 'Contents', 'Info.plist'), 'CFBundleIdentifier'])
    if (plist.out.trim() !== version || bundleId.out.trim() !== 'dev.space.SpaceDesign') {
      throw new Error('安装包里的版本对不上，已停止更新')
    }
    fs.rmSync(file, { force: true })
    return dest
  } finally {
    await runFile('/usr/bin/hdiutil', ['detach', mount, '-force'])
    fs.rmSync(mount, { recursive: true, force: true })
  }
}

/**
 * 退出并安装：macOS 用小脚本等 App 退出后替换、失败放回旧版再打开；
 * Windows 先核对安装包版本，再启动 NSIS 安装包。启动失败会 throw，让上层提示用浏览器下载。
 */
export async function installAndRelaunch(staged: string, version = ''): Promise<void> {
  if (isMac) {
    const target = macBundlePath()
    if (!target) throw new Error('找不到当前 App 的位置')
    const script = path.join(updatesDir(), 'install.sh')
    fs.writeFileSync(script, `#!/bin/bash
PID="$1"; TARGET="$2"; STAGED="$3"
for i in $(seq 1 150); do kill -0 "$PID" 2>/dev/null || break; sleep 0.2; done
BACKUP="\${TARGET%.app}.updating-old.app"
rm -rf "$BACKUP"
if mv "$TARGET" "$BACKUP" && ditto "$STAGED" "$TARGET"; then
  xattr -dr com.apple.quarantine "$TARGET" 2>/dev/null
  rm -rf "$BACKUP" "$STAGED"
else
  rm -rf "$TARGET"; mv "$BACKUP" "$TARGET"
fi
open "$TARGET"
`, { mode: 0o755 })
    spawn('/bin/bash', [script, String(process.pid), target, staged], { detached: true, stdio: 'ignore' }).unref()
    setTimeout(() => app.quit(), 300)
    return
  }
  if (!isWin) throw new Error('当前系统不支持 App 内更新')
  if (!fs.existsSync(staged)) throw new Error('安装包不见了，请用浏览器下载')
  const check = await verifyInstaller(staged, version)
  if (!check.ok) throw new Error(check.reason || '安装包校验没通过')
  // NSIS 安装包：--updated 让安装完成后自动重新打开
  const child = spawn(staged, ['--updated', '/S', '--force-run'], { detached: true, stdio: 'ignore' })
  await new Promise<void>((resolve, reject) => {
    child.once('spawn', () => resolve())
    child.once('error', (err) => reject(new Error(`启动安装包失败：${err.message}`)))
  })
  child.unref()
  setTimeout(() => app.quit(), 300)
}

// MARK: 浏览器插件：Native Messaging 宿主登记
// macOS 写到各浏览器的 NativeMessagingHosts 目录；Windows 把清单和 .cmd 垫片放在
// %APPDATA%\SpaceDesign\native-hosts，再用 reg.exe 写 HKCU 的登记键。只登记已安装的浏览器。
export type { BrowserHostStatus }

interface BrowserTarget {
  name: string
  /** 浏览器用户数据目录，用来判断装没装 */
  dataDir: string
  /** Windows 注册表里的浏览器根键 */
  registryRoot?: string
}

function browserTargets(): BrowserTarget[] {
  if (isMac) {
    const support = path.join(os.homedir(), 'Library', 'Application Support')
    const list: Array<[string, string]> = [
      ['Chrome', 'Google/Chrome'],
      ['Chrome Beta', 'Google/Chrome Beta'],
      ['Chrome Canary', 'Google/Chrome Canary'],
      ['Edge', 'Microsoft Edge'],
      ['Arc', 'Arc/User Data'],
      ['Brave', 'BraveSoftware/Brave-Browser'],
      ['Chromium', 'Chromium'],
      ['Vivaldi', 'Vivaldi'],
      ['Dia', 'Dia/User Data']
    ]
    return list.map(([name, rel]) => ({ name, dataDir: path.join(support, rel) }))
  }
  if (isWin) {
    const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
    return [
      { name: 'Chrome', dataDir: path.join(local, 'Google', 'Chrome', 'User Data'), registryRoot: 'HKCU\\Software\\Google\\Chrome' },
      { name: 'Edge', dataDir: path.join(local, 'Microsoft', 'Edge', 'User Data'), registryRoot: 'HKCU\\Software\\Microsoft\\Edge' },
      { name: 'Brave', dataDir: path.join(local, 'BraveSoftware', 'Brave-Browser', 'User Data'), registryRoot: 'HKCU\\Software\\BraveSoftware\\Brave-Browser' },
      { name: 'Vivaldi', dataDir: path.join(local, 'Vivaldi', 'User Data'), registryRoot: 'HKCU\\Software\\Vivaldi' },
      { name: 'Chromium', dataDir: path.join(local, 'Chromium', 'User Data'), registryRoot: 'HKCU\\Software\\Chromium' }
    ]
  }
  return []
}

/** Windows 上通信程序登记文件的位置，路径写进注册表 */
export function nativeHostManifestPath(hostName: string): string {
  return path.join(app.getPath('userData'), 'native-hosts', `${hostName}.json`)
}

/** Windows 的 .cmd 启动垫片路径；macOS 直接登记 App，不需要垫片 */
export function nativeHostWrapperPath(hostName: string): string {
  return path.join(app.getPath('userData'), 'native-hosts', `${hostName}.cmd`)
}

/**
 * 写 Windows 的 .cmd 垫片。Electron 的 GUI 进程在 Windows 上会往 stdout 先写一个 \r\n，
 * 而且读不到 process.stdin（electron/electron#28072），直接登记 exe 会破坏原生消息协议。
 * 垫片用 ELECTRON_RUN_AS_NODE 跑 extension/host/native-host.cjs，由它转发到 App 的 --native-host。
 */
export function writeNativeHostWrapper(hostName: string, executable: string, script: string, appPath = ''): string {
  if (!isWin) return executable
  const file = nativeHostWrapperPath(hostName)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const lines = [
    '@echo off',
    'setlocal',
    'set "ELECTRON_RUN_AS_NODE=1"',
    `"${executable}" "${script}" "${executable}"${appPath ? ` --app-path "${appPath}"` : ''} %*`,
    'exit /b %ERRORLEVEL%'
  ]
  fs.writeFileSync(file, lines.join('\r\n') + '\r\n', 'utf8')
  return file
}

function regExe(): string {
  return path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe')
}

async function regExists(key: string): Promise<boolean> {
  if (!isWin) return false
  const r = await runFile(regExe(), ['query', key, '/ve'], { timeout: 15_000 })
  return r.code === 0
}

async function browserInstalled(target: BrowserTarget): Promise<boolean> {
  if (fs.existsSync(target.dataDir)) return true
  if (!target.registryRoot) return false
  if (await regExists(target.registryRoot)) return true
  // 有些浏览器是给所有用户装的，用户数据目录和 HKCU 都还没建，再看一次 HKLM
  const machineRoot = target.registryRoot.replace(/^HKCU\\/i, 'HKLM\\')
  return machineRoot !== target.registryRoot && regExists(machineRoot)
}

async function macRegistered(target: BrowserTarget, hostName: string): Promise<boolean> {
  return fs.existsSync(path.join(target.dataDir, 'NativeMessagingHosts', `${hostName}.json`))
}

async function winRegistered(target: BrowserTarget, hostName: string): Promise<boolean> {
  if (!target.registryRoot) return false
  return regExists(`${target.registryRoot}\\NativeMessagingHosts\\${hostName}`)
}

/** 给每个已安装的浏览器登记宿主；沿用传入的 hostName 和清单内容 */
export async function registerBrowserHosts(hostName: string, manifestJSON: string): Promise<BrowserHostStatus[]> {
  const targets = browserTargets()
  if (isMac) {
    return targets.map((target) => {
      if (!fs.existsSync(target.dataDir)) return { name: target.name, installed: false, registered: false }
      const dir = path.join(target.dataDir, 'NativeMessagingHosts')
      const file = path.join(dir, `${hostName}.json`)
      try {
        fs.mkdirSync(dir, { recursive: true })
        if (readTextIfExists(file) !== manifestJSON) fs.writeFileSync(file, manifestJSON, 'utf8')
      } catch {}
      return { name: target.name, installed: true, registered: fs.existsSync(file) }
    })
  }

  if (isWin) {
    const manifestPath = nativeHostManifestPath(hostName)
    try {
      fs.mkdirSync(path.dirname(manifestPath), { recursive: true })
      fs.writeFileSync(manifestPath, manifestJSON, 'utf8')
    } catch {
      return targets.map((t) => ({ name: t.name, installed: fs.existsSync(t.dataDir), registered: false }))
    }
    const list: BrowserHostStatus[] = []
    for (const target of targets) {
      const installed = await browserInstalled(target)
      if (!installed || !target.registryRoot) {
        list.push({ name: target.name, installed, registered: false })
        continue
      }
      const key = `${target.registryRoot}\\NativeMessagingHosts\\${hostName}`
      await runFile(regExe(), ['add', key, '/ve', '/t', 'REG_SZ', '/d', manifestPath, '/f'], { timeout: 15_000 })
      list.push({ name: target.name, installed: true, registered: await regExists(key) })
    }
    return list
  }

  return targets.map((target) => ({ name: target.name, installed: false, registered: false }))
}

/** 设置页展示用：每个浏览器的 installed / registered 状态 */
export async function browserHostStatus(hostName: string): Promise<BrowserHostStatus[]> {
  return Promise.all(browserTargets().map(async (target) => {
    const installed = await browserInstalled(target)
    const registered = isMac ? await macRegistered(target, hostName) : await winRegistered(target, hostName)
    return { name: target.name, installed, registered }
  }))
}

function readTextIfExists(file: string): string {
  try { return fs.readFileSync(file, 'utf8') } catch { return '' }
}
