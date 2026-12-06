// Windows 上浏览器原生消息宿主的启动垫片（Chrome / Edge / Arc / Brave 通用）。
//
// 为什么需要它：Electron 的 GUI 进程在 Windows 上被当成子进程启动时，会在任何 JS 代码运行前
// 往 stdout 写一个 \r\n，并且主进程的 process.stdin 读不到数据（electron/electron#28072、#4218）。
// 原生消息协议以 4 字节长度开头，多出的两个字节会让浏览器直接判协议错误。
//
// 所以 Windows 的登记文件指向 App 生成的 .cmd：先以 ELECTRON_RUN_AS_NODE 启动本脚本（纯 Node，
// 没有多余的 \r\n，process.stdin 正常），由它再启动 `SpaceDesign.exe --native-host`，并把
// 标准输入输出原样转发；只去掉 GUI 进程开头的那个 \r\n。协议和收件箱逻辑仍然只在 App 里。
const { spawn } = require('node:child_process')

const executable = process.argv[2]
let argIndex = 3
let appPath = ''
// 开发时的 electron.exe 要显式给 App 目录，装好后的 exe 不需要
if (process.argv[argIndex] === '--app-path') {
  appPath = process.argv[argIndex + 1] || ''
  argIndex += 2
}
const forwardedArgs = process.argv.slice(argIndex)

if (!executable) process.exit(1)

const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE

const child = spawn(executable, [...(appPath ? [appPath] : []), '--native-host', ...forwardedArgs], {
  stdio: ['pipe', 'pipe', 'inherit'],
  windowsHide: true,
  env
})

let headerChecked = false
let pending = Buffer.alloc(0)

child.stdout.on('data', (chunk) => {
  if (headerChecked) {
    process.stdout.write(chunk)
    return
  }
  pending = Buffer.concat([pending, chunk])
  if (pending.length < 2) return
  if (pending[0] === 0x0d && pending[1] === 0x0a) pending = pending.subarray(2)
  headerChecked = true
  const out = pending
  pending = Buffer.alloc(0)
  if (out.length) process.stdout.write(out)
})

process.stdout.on('error', () => {
  try { child.kill() } catch {}
  process.exit(0)
})

process.stdin.on('data', (chunk) => {
  try { child.stdin.write(chunk) } catch {}
})
process.stdin.on('end', () => {
  try { child.stdin.end() } catch {}
})
process.stdin.on('error', () => {})

child.stdin.on('error', () => {})
child.on('error', () => process.exit(1))
child.on('exit', (code) => process.exit(typeof code === 'number' ? code : 0))

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    try { child.kill() } catch {}
    process.exit(0)
  })
}
