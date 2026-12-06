#!/usr/bin/env node
// 浏览器插件链路测试：用 4 字节小端长度帧跟通信程序说话，再启动 App 处理收件箱。
// 用法：npm run build && node scripts/plugin-test.mjs
// 只碰临时数据目录；收件箱和宿主登记按设计放在 userData，测试结束会删掉自己写入的收件目录。
import { execFileSync, spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const electron = require('electron')
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8'))
const isWin = process.platform === 'win32'
const HOST_NAME = 'dev.space.spacedesign'
const EXTENSION_ID = 'lddjlbijnkgglojcdcdelenmphpelkcd'
const ORIGIN = `chrome-extension://${EXTENSION_ID}/`
const failures = []
const checks = []

function check(ok, label, detail = '') {
  checks.push({ ok, label })
  if (ok) {
    console.log(`PASS ${label}${detail ? '  ' + detail : ''}`)
  } else {
    failures.push(label)
    console.log(`FAIL ${label}${detail ? '  ' + detail : ''}`)
  }
}

function baseEnv(extra = {}) {
  const env = { ...process.env, ...extra }
  // 宿主环境可能带着它，Electron 会变成纯 Node，界面和 app API 都没有
  delete env.ELECTRON_RUN_AS_NODE
  return env
}

function frame(message) {
  const body = Buffer.from(JSON.stringify(message), 'utf8')
  const head = Buffer.alloc(4)
  head.writeUInt32LE(body.length, 0)
  return Buffer.concat([head, body])
}

function makeReader(stream, { skipLeadingCrlf = false } = {}) {
  let buffer = Buffer.alloc(0)
  let headerChecked = false
  const ready = []
  const waiters = []
  stream.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk])
    if (!headerChecked && skipLeadingCrlf) {
      if (buffer.length < 2) return
      if (buffer[0] === 0x0d && buffer[1] === 0x0a) buffer = buffer.subarray(2)
      headerChecked = true
    }
    while (buffer.length >= 4) {
      const length = buffer.readUInt32LE(0)
      if (buffer.length < 4 + length) break
      const text = buffer.subarray(4, 4 + length).toString('utf8')
      buffer = buffer.subarray(4 + length)
      let value
      try { value = JSON.parse(text) } catch { value = { parseError: text } }
      const waiter = waiters.shift()
      if (waiter) {
        clearTimeout(waiter.timer)
        waiter.resolve(value)
      } else {
        ready.push(value)
      }
    }
  })
  return (timeoutMs = 20_000) => new Promise((resolve, reject) => {
    if (ready.length) return resolve(ready.shift())
    const waiter = { resolve, reject, timer: null }
    waiter.timer = setTimeout(() => {
      const index = waiters.indexOf(waiter)
      if (index >= 0) waiters.splice(index, 1)
      reject(new Error(`等通信程序回复超时（${timeoutMs}ms）`))
    }, timeoutMs)
    waiters.push(waiter)
  })
}

/** 记下原始输出的前 8 个字节，用来确认垫片没有把 Electron 的 \r\n 带给浏览器 */
function watchPrefix(stream) {
  const state = { prefix: Buffer.alloc(0) }
  stream.on('data', (chunk) => {
    if (state.prefix.length < 8) state.prefix = Buffer.concat([state.prefix, chunk]).subarray(0, 8)
  })
  return state
}

function waitExit(child, timeoutMs = 20_000) {
  return new Promise((resolve) => {
    if (child.exitCode !== null) return resolve(child.exitCode)
    const timer = setTimeout(() => resolve(null), timeoutMs)
    child.once('exit', (code) => { clearTimeout(timer); resolve(code) })
  })
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitFor(fn, timeoutMs = 25_000, intervalMs = 250) {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    const value = await fn()
    if (value) return value
    await sleep(intervalMs)
  }
  return null
}

function readJSON(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return null }
}

function userDataDir() {
  return isWin
    ? path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'SpaceDesign')
    : path.join(os.homedir(), 'Library', 'Application Support', 'SpaceDesign')
}

const PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const FULL_HTML = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>插件测试页面</title></head><body><h1>插件测试页面</h1><p>来自浏览器插件</p></body></html>'
const PAGE_HTML = '<html><head><title>样式示例</title></head><body><h1>样式示例</h1></body></html>'
const SAMPLE = {
  pageTitle: '插件测试风格',
  sourceURL: 'https://example.com/style',
  background: '#FFFFFF',
  surface: '#F4F4F4',
  primary: '#7C5CFF',
  textPrimary: '#111111',
  textSecondary: '#666666',
  border: '#E5E5E5',
  fontFamily: 'Inter, sans-serif',
  radiusMd: '8px',
  radiusLg: '14px',
  buttonRadius: '999px',
  topColors: ['#7C5CFF', '#FFFFFF', '#F4F4F4']
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'spacedesign-plugin-'))
const dataRoot = path.join(tmp, 'data')
const shotDir1 = path.join(tmp, 'shots-1')
const shotDir2 = path.join(tmp, 'shots-2')
const userData = userDataDir()
const inbox = path.join(userData, 'Inbox')
const nativeHostDir = path.join(userData, 'native-hosts')
const manifestFile = path.join(nativeHostDir, `${HOST_NAME}.json`)
const cmdFile = path.join(nativeHostDir, `${HOST_NAME}.cmd`)
const createdInbox = []
const children = []

function track(child) {
  children.push(child)
  return child
}

function startApp(shotDir, delay) {
  return track(spawn(electron, [repo], {
    cwd: repo,
    env: baseEnv({
      SPACEDESIGN_ROOT: dataRoot,
      SD_SHOT_DIR: shotDir,
      SD_SHOT_DELAY: String(delay),
      SPACEDESIGN_ANALYTICS: '0'
    }),
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true
  }))
}

try {
  check(fs.existsSync(path.join(repo, 'out', 'main', 'index.js')), '编译产物存在（先 npm run build）')
  check(fs.existsSync(path.join(repo, 'extension', 'manifest.json')), '仓库里有 extension/manifest.json')
  check(fs.existsSync(path.join(repo, 'extension', 'host', 'native-host.cjs')), 'Windows 垫片脚本在 extension/host')

  // 1. 先启动一次 App：登记宿主、导出插件文件夹。删掉旧的 .cmd 逼它重新写登记。
  if (isWin) fs.rmSync(cmdFile, { force: true })
  const app1 = startApp(shotDir1, 4000)
  let app1Err = ''
  app1.stderr.on('data', (chunk) => { app1Err += String(chunk) })
  const app1Code = await waitExit(app1, 40_000)
  check(app1Code === 0, 'App 启动一次完成宿主登记与插件导出', String(app1Code))
  if (app1Code !== 0) {
    const tail = app1Err.trim().split(/\r?\n/).slice(-12).join('\n')
    if (tail) console.log('App stderr:\n' + tail)
  }

  if (isWin) {
    check(fs.existsSync(cmdFile), 'Windows 生成 .cmd 垫片', cmdFile)
    check(fs.existsSync(manifestFile), 'Windows 生成通信程序清单', manifestFile)
  }

  // 2. 直接以 --native-host 启动 Electron：验证协议和版本
  const direct = track(spawn(electron, [repo, '--native-host'], {
    cwd: repo,
    env: baseEnv({ SPACEDESIGN_HOST_NO_LAUNCH: '1' }),
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true
  }))
  let directErr = ''
  direct.stderr.on('data', (chunk) => { directErr += String(chunk) })
  const directPrefix = watchPrefix(direct.stdout)
  const nextDirect = makeReader(direct.stdout, { skipLeadingCrlf: true })
  direct.stdin.write(frame({ type: 'ping' }))
  const pong = await nextDirect()
  check(pong.ok === true, 'electron . --native-host 回复 ping ok', JSON.stringify(pong))
  check(pong.version === pkg.version, `ping 回复版本是 ${pkg.version}`, String(pong.version))

  direct.stdin.write(frame({
    type: 'fork',
    pageFullHTML: FULL_HTML,
    screenshot: PNG_DATA_URL,
    title: '插件测试页面',
    url: 'https://example.com/demo',
    platform: 'web'
  }))
  const forkReply = await nextDirect()
  check(forkReply.ok === true && !!forkReply.id, 'electron . --native-host 的 fork 回复 ok 且带 id', JSON.stringify(forkReply))
  if (forkReply.ok && forkReply.id) {
    createdInbox.push(forkReply.id)
    const dir = path.join(inbox, forkReply.id)
    check(fs.existsSync(path.join(dir, '.ready')), 'fork 收件目录有 .ready')
    check(fs.existsSync(path.join(dir, 'page-full.html')), 'fork 收件目录有 page-full.html')
    check(fs.existsSync(path.join(dir, 'capture.png')), 'fork 收件目录有 capture.png')
    const meta = readJSON(path.join(dir, 'meta.json'))
    check(meta?.kind === 'fork' && meta?.title === '插件测试页面', 'fork meta.json 正确', JSON.stringify(meta))
  }

  if (isWin) {
    // Electron GUI 进程在 Windows 上会在 JS 跑起来之前先写一个 \r\n（electron/electron#28072），
    // 直接启动时测试按已知行为跳过；浏览器实际走 .cmd 垫片，不受影响
    console.log(`NOTE 直接启动的 Electron 开头字节 ${directPrefix.prefix.toString('hex')}`)
  }
  direct.stdin.end()
  const directCode = await waitExit(direct, 10_000)
  check(directCode === 0, '直接以 --native-host 启动的进程安静退出', String(directCode))
  if (directCode !== 0 || failures.length) {
    const tail = directErr.trim().split(/\r?\n/).slice(-8).join('\n')
    if (tail) console.log('直接宿主 stderr:\n' + tail)
  }

  // 3. Windows 的实际入口：浏览器登记的是 .cmd 垫片，协议输出必须从第一个字节开始就是长度帧
  if (isWin) {
    const host = track(spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `""${cmdFile}" "${ORIGIN}"`], {
      cwd: repo,
      env: baseEnv({ SPACEDESIGN_HOST_NO_LAUNCH: '1' }),
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
      windowsVerbatimArguments: true
    }))
    let hostErr = ''
    host.stderr.on('data', (chunk) => { hostErr += String(chunk) })
    const prefix = watchPrefix(host.stdout)
    const next = makeReader(host.stdout)

    host.stdin.write(frame({ type: 'ping' }))
    const cmdPong = await next()
    check(cmdPong.ok === true, '垫片宿主回复 ping ok', JSON.stringify(cmdPong))
    check(!(prefix.prefix[0] === 0x0d && prefix.prefix[1] === 0x0a), '垫片去掉了 GUI 进程开头的 \\r\\n', prefix.prefix.subarray(0, 8).toString('hex'))

    host.stdin.write(frame({
      type: 'extract',
      sample: JSON.stringify(SAMPLE),
      pageHTML: PAGE_HTML,
      screenshot: PNG_DATA_URL,
      title: '插件测试风格',
      url: 'https://example.com/style',
      platform: 'web'
    }))
    const extractReply = await next()
    check(extractReply.ok === true && !!extractReply.id, '垫片宿主 extract 回复 ok 且带 id', JSON.stringify(extractReply))
    if (extractReply.ok && extractReply.id) {
      createdInbox.push(extractReply.id)
      const dir = path.join(inbox, extractReply.id)
      check(fs.existsSync(path.join(dir, '.ready')), 'extract 收件目录有 .ready')
      check(fs.existsSync(path.join(dir, 'sample.json')), 'extract 收件目录有 sample.json')
    }

    host.stdin.end()
    const hostCode = await waitExit(host, 15_000)
    check(hostCode === 0, '垫片宿主收到 stdin 结束后安静退出', String(hostCode))
    if (hostCode !== 0) {
      const tail = hostErr.trim().split(/\r?\n/).slice(-8).join('\n')
      if (tail) console.log('垫片宿主 stderr:\n' + tail)
    }

    // 4. 不在 allowed_origins 里的扩展来源直接退出
    const bad = track(spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `""${cmdFile}" "chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/"`], {
      cwd: repo,
      env: baseEnv({ SPACEDESIGN_HOST_NO_LAUNCH: '1' }),
      stdio: ['ignore', 'ignore', 'ignore'],
      windowsHide: true,
      windowsVerbatimArguments: true
    }))
    const badCode = await waitExit(bad, 20_000)
    check(badCode === 1, '不在 allowed_origins 里的扩展来源被拒绝', String(badCode))
  } else {
    // macOS 直接由 App 当通信程序，来源校验走同一个入口
    const bad = track(spawn(electron, [repo, 'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/'], {
      cwd: repo,
      env: baseEnv({ SPACEDESIGN_HOST_NO_LAUNCH: '1' }),
      stdio: ['ignore', 'ignore', 'ignore'],
      windowsHide: true
    }))
    const badCode = await waitExit(bad, 20_000)
    check(badCode === 1, '不在 allowed_origins 里的扩展来源被拒绝', String(badCode))
  }

  // 5. 再启动一次 App：处理收件箱，生成风格卡和复刻设计
  const app2 = startApp(shotDir2, 7000)
  let app2Err = ''
  app2.stderr.on('data', (chunk) => { app2Err += String(chunk) })

  const prototype = await waitFor(() => {
    const dir = path.join(dataRoot, 'prototypes')
    if (!fs.existsSync(dir)) return null
    for (const id of fs.readdirSync(dir)) {
      const meta = readJSON(path.join(dir, id, 'meta.json'))
      if (meta?.styleSlug === 'fork') return { id, dir: path.join(dir, id), meta }
    }
    return null
  })
  check(!!prototype, 'App 把 fork 收件生成成 prototypes/<id>', prototype?.id ?? '')

  const style = await waitFor(() => {
    const dir = path.join(dataRoot, 'styles')
    if (!fs.existsSync(dir)) return null
    for (const slug of fs.readdirSync(dir)) {
      const meta = readJSON(path.join(dir, slug, 'meta.json'))
      if (meta && meta.isBuiltIn === false && meta.sourceURL === 'https://example.com/style') {
        return { slug, dir: path.join(dir, slug), meta }
      }
    }
    return null
  })
  check(!!style, 'App 把 extract 收件生成成 styles/<slug>', style?.slug ?? '')

  if (prototype) {
    check(fs.existsSync(path.join(prototype.dir, 'index.html')), '复刻设计的页面文件存在')
    const html = fs.readFileSync(path.join(prototype.dir, 'index.html'), 'utf8')
    check(html.includes('<base href="https://example.com/demo">'), '复刻页面补了 <base href>')
    check(html.includes('来自浏览器插件'), '复刻页面保留了正文')
    const pages = readJSON(path.join(prototype.dir, 'pages.json'))
    check(Array.isArray(pages) && pages.length === 1 && pages[0].file === 'index.html', 'pages.json 有一页 index.html', JSON.stringify(pages))
    check(fs.existsSync(path.join(prototype.dir, 'fork-sources', '01', 'shot.png')), '复刻的截图留在 fork-sources')
  }

  if (style) {
    check(style.meta.platform === 'web', '提取的风格平台是 web')
    check(Array.isArray(style.meta.palette) && style.meta.palette.includes('#7C5CFF'), '提取的风格主色进入 palette', JSON.stringify(style.meta.palette))
    check(fs.existsSync(path.join(style.dir, 'DESIGN.md')), '提取的风格有 DESIGN.md')
    check(fs.existsSync(path.join(style.dir, 'preview.html')), '提取的风格有 preview.html')
    check(fs.existsSync(path.join(style.dir, 'source', 'capture.png')), '提取的风格有 source/capture.png')
  }

  const extDir = path.join(dataRoot, '浏览器插件')
  const extManifest = readJSON(path.join(extDir, 'manifest.json'))
  const sourceManifest = readJSON(path.join(repo, 'extension', 'manifest.json'))
  check(!!extManifest, '导出插件文件夹有 manifest.json', extDir)
  check(fs.existsSync(path.join(extDir, 'inject', 'sampler.js')), '导出的插件包含 inject/sampler.js')
  check(fs.existsSync(path.join(extDir, 'host', 'native-host.cjs')), '导出的插件包含 Windows 垫片')
  check(!!extManifest && extManifest.key === sourceManifest?.key, '插件 key 保持原生固定值')
  check(!!extManifest && extManifest.version === pkg.version, '导出的 manifest 版本跟 App 版本一致', String(extManifest?.version))

  // 收件处理完要删掉自己的目录
  for (const id of createdInbox) {
    check(!fs.existsSync(path.join(inbox, id)), `收件目录处理完已清理 ${id}`)
  }

  // 6. Windows 注册表登记
  if (isWin) {
    const hostManifest = readJSON(manifestFile)
    check(!!hostManifest, '通信程序清单写到 %APPDATA%\\SpaceDesign\\native-hosts', manifestFile)
    check(hostManifest?.name === HOST_NAME, '清单 name 正确', String(hostManifest?.name))
    check(hostManifest?.type === 'stdio', '清单 type 是 stdio')
    check(String(hostManifest?.path ?? '').toLowerCase() === cmdFile.toLowerCase(), '清单 path 指向 .cmd 垫片', String(hostManifest?.path))
    check(Array.isArray(hostManifest?.allowed_origins) && hostManifest.allowed_origins.includes(ORIGIN), '清单 allowed_origins 含固定扩展 ID', JSON.stringify(hostManifest?.allowed_origins))
    const wrapper = fs.existsSync(cmdFile) ? fs.readFileSync(cmdFile, 'utf8') : ''
    check(wrapper.includes('native-host.cjs') && wrapper.includes('--app-path'), '.cmd 垫片带脚本和开发时的 App 目录')

    const roots = {
      Chrome: 'HKCU\\Software\\Google\\Chrome',
      Edge: 'HKCU\\Software\\Microsoft\\Edge',
      Brave: 'HKCU\\Software\\BraveSoftware\\Brave-Browser',
      Vivaldi: 'HKCU\\Software\\Vivaldi',
      Chromium: 'HKCU\\Software\\Chromium'
    }
    const registered = []
    for (const [name, root] of Object.entries(roots)) {
      const key = `${root}\\NativeMessagingHosts\\${HOST_NAME}`
      try {
        const out = execFileSync('reg.exe', ['query', key, '/ve'], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })
        const value = out.split('REG_SZ')[1]?.trim() ?? ''
        if (value.toLowerCase() === manifestFile.toLowerCase()) registered.push(name)
      } catch {}
    }
    check(registered.length > 0, '至少一个浏览器的注册表键指向清单文件', registered.join(', '))
  }

  const app2Code = await waitExit(app2, 30_000)
  check(app2Code === 0, '第二次启动的 App 正常退出', String(app2Code))
  if (app2Code !== 0) {
    const tail = app2Err.trim().split(/\r?\n/).slice(-12).join('\n')
    if (tail) console.log('App stderr:\n' + tail)
  }
} catch (error) {
  failures.push(error instanceof Error ? error.message : String(error))
  console.error('测试异常：', error)
} finally {
  for (const child of children) {
    if (child && child.exitCode === null) {
      try { child.kill() } catch {}
    }
  }
  for (const id of createdInbox) {
    try { fs.rmSync(path.join(inbox, id), { recursive: true, force: true }) } catch {}
  }
  try { fs.rmSync(tmp, { recursive: true, force: true }) } catch {}
}

console.log(`\n${checks.filter((c) => c.ok).length}/${checks.length} 项通过`)
if (failures.length) {
  console.log('失败：' + failures.join('; '))
  process.exit(1)
}
console.log('PLUGIN TEST OK')
process.exit(0)
