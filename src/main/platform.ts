// 平台层：macOS 与 Windows 不一样的地方都收在这里，业务代码只调这里的函数。
// 新功能如果要碰系统（找命令、跑脚本、装更新、废纸篓），先在这里加一个两边都实现的函数。
import { app, shell } from 'electron'
import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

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

/** 当前 App 能不能原地更新（打包后的版本，且有写权限） */
export function canInstallInPlace(): boolean {
  if (!app.isPackaged) return false
  if (isMac) {
    const bundle = macBundlePath()
    if (!bundle) return false
    try { fs.accessSync(path.dirname(bundle), fs.constants.W_OK); return true } catch { return false }
  }
  return isWin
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

/** 退出并安装：macOS 用小脚本等 App 退出后替换、失败放回旧版再打开；Windows 启动 NSIS 安装包后退出 */
export function installAndRelaunch(staged: string): void {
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
  } else {
    // NSIS 安装包：--updated 让安装完成后自动重新打开
    spawn(staged, ['--updated', '/S', '--force-run'], { detached: true, stdio: 'ignore' }).unref()
  }
  setTimeout(() => app.quit(), 300)
}
