import { app, BrowserWindow, Menu, clipboard, dialog, ipcMain, nativeTheme, protocol, screen, shell, type WebFrameMain } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { Store } from './store'
import { StyleShots } from './shots'
import { startMcpServer } from './mcp'
import { listAgents, connectAgent, disconnectAgent } from './agents'
import { LicenseService } from './license'
import { InsightService } from './insight'
import { openForkBrowser, pickForkFiles, readForkFiles } from './fork'
import { extractFromLocalFile, openStyleExtractBrowser, pickExtractFile } from './extract'
import type { ExtractedWebPayload } from './extract'
import { addBaseURL, exportExtension, hostRegistrationStale, hostStatus, isHostLaunch, pendingInbox, registerHosts, removeInbox, runHost, type InboxItem } from './pluginhost'
import { isMac, modKeyLabel, moveToTrash, trashName } from './platform'
import { UpdateService } from './updater'
import { agentPushPrompt, agentSetupPrompt, enabledTargets, feishuArgs, feishuCliFound, loadPushSettings, pushDoc, runFeishu, savePushSettings, splitTitle, targetTitle, viaAgent } from './docpush'
import { submitFeedback } from './feedback'
import { COMMENT_JS, EDIT_JS, addComment, applyTextEdits, clearComments, commentPrompt, deleteComment, listComments, textEditLog } from './designtools'
import { analytics, analyticsEventTable, startAnalytics } from './analytics'
import { validateDesignMD } from './designlint'
import type { AIConfigInput, AIProvider, BootInfo, DesignComment, DocPushSettings, DocPushTarget, FeedItem, Platform, PluginInboxNotice, StoreChangeKind, TextEdit } from '../shared/types'

// 两个平台都用 SpaceDesign 作为应用名：userData 落在 ~/Library/Application Support/SpaceDesign（macOS）
// 或 %APPDATA%\SpaceDesign（Windows），和 macOS 原生版的授权文件 entitlement.json 同一个位置
app.setName('SpaceDesign')

const isMcpMode = process.argv.includes('--mcp') || process.env.SD_MCP === '1'
const isAnalyticsEventsMode = process.argv.includes('--analytics-events')
// 浏览器带着 chrome-extension:// 参数或 --native-host 启动时只当通信程序，不创建窗口
const isHostMode = isHostLaunch(process.argv)
const isAutomatedRun = isMcpMode || isHostMode || process.env.SD_SELFTEST === '1' || !!process.env.SD_SHOT_DIR

if (isMcpMode || isHostMode) {
  app.disableHardwareAcceleration()
  if (process.platform === 'darwin') app.dock?.hide()
}

if (!isAutomatedRun && !isAnalyticsEventsMode) {
  const gotLock = app.requestSingleInstanceLock()
  if (!gotLock) {
    app.quit()
  }
}

protocol.registerSchemesAsPrivileged([
  { scheme: 'sd', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
])

let store: Store
let shots: StyleShots
let license: LicenseService
let insights: InsightService
let updater: UpdateService
let win: BrowserWindow | null = null
const watchers: fs.FSWatcher[] = []

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw)
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}

function mimeOf(file: string): string {
  const ext = path.extname(file).toLowerCase()
  const map: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
    '.woff': 'font/woff',
    '.ttf': 'font/ttf',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.md': 'text/markdown; charset=utf-8'
  }
  return map[ext] ?? 'application/octet-stream'
}

function registerProtocol(): void {
  protocol.handle('sd', async (request) => {
    try {
      const url = new URL(request.url)
      if (url.hostname !== 'data') return new Response('Not found', { status: 404 })
      const rel = decodeURIComponent(url.pathname.replace(/^\/+/, ''))
      const abs = store.resolveSafe(rel)
      if (!abs) return new Response('Forbidden', { status: 403 })
      const data = await fs.promises.readFile(abs)
      return new Response(new Uint8Array(data), { headers: { 'content-type': mimeOf(abs) } })
    } catch {
      return new Response('Not found', { status: 404 })
    }
  })
}

function watchStoreDirectories(): void {
  const kinds: StoreChangeKind[] = ['styles', 'prototypes', 'docs']
  const timers = new Map<StoreChangeKind, NodeJS.Timeout>()

  const notify = (kind: StoreChangeKind) => {
    const prev = timers.get(kind)
    if (prev) clearTimeout(prev)
    timers.set(kind, setTimeout(() => {
      timers.delete(kind)
      if (win && !win.isDestroyed()) {
        win.webContents.send('store:changed', kind)
      }
    }, 320))
  }

  for (const kind of kinds) {
    const dir = path.join(store.root, kind)
    try {
      const watcher = fs.watch(dir, { recursive: true }, () => notify(kind))
      watcher.on('error', () => {})
      watchers.push(watcher)
    } catch {
      try {
        const watcher = fs.watch(dir, () => notify(kind))
        watcher.on('error', () => {})
        watchers.push(watcher)
      } catch {}
    }
  }
}

function buildMenu(): void {
  const go = (route: string) => () => win?.webContents.send('menu:navigate', route)

  if (process.platform === 'darwin') {
    // macOS 菜单与原生版一致：⌘1 到 ⌘4 切换素材、风格、设计、文档，⌘, 打开设置，⌃⌘S 收起侧栏
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      {
        label: app.name,
        submenu: [
          { role: 'about', label: `关于 ${app.name}` },
          { label: '检查更新…', click: () => { go('settings')(); void updater.check(true) } },
          { type: 'separator' },
          { label: '设置…', accelerator: 'Cmd+,', click: go('settings') },
          { type: 'separator' },
          { role: 'hide', label: `隐藏 ${app.name}` },
          { role: 'hideOthers', label: '隐藏其他' },
          { role: 'unhide', label: '全部显示' },
          { type: 'separator' },
          { role: 'quit', label: `退出 ${app.name}` }
        ]
      },
      { role: 'editMenu', label: '编辑' },
      {
        label: '前往',
        submenu: [
          { label: '素材', accelerator: 'Cmd+1', click: go('featured') },
          { label: '风格', accelerator: 'Cmd+2', click: go('styles') },
          { label: '设计', accelerator: 'Cmd+3', click: go('design') },
          { label: '文档', accelerator: 'Cmd+4', click: go('docs') },
          { type: 'separator' },
          { label: '收起或展开侧栏', accelerator: 'Ctrl+Cmd+S', click: go('toggle-sidebar') }
        ]
      },
      { role: 'viewMenu', label: '显示' },
      { role: 'windowMenu', label: '窗口' }
    ]))
    return
  }

  // Windows：菜单栏默认隐藏，按 Alt 出来（autoHideMenuBar）。快捷键和渲染层一致：
  // Ctrl+1 到 4 切页面，Ctrl+, 打开设置，Ctrl+Shift+S 切换侧栏。
  const menu = Menu.buildFromTemplate([
    {
      label: '文件',
      submenu: [
        { label: '打开数据目录', click: () => void shell.openPath(store.root) },
        { type: 'separator' },
        { role: 'quit', label: `退出 ${app.name}` }
      ]
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '复制' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' }
      ]
    },
    {
      label: '显示',
      submenu: [
        { label: '素材', accelerator: 'Ctrl+1', click: go('featured') },
        { label: '风格', accelerator: 'Ctrl+2', click: go('styles') },
        { label: '设计', accelerator: 'Ctrl+3', click: go('design') },
        { label: '文档', accelerator: 'Ctrl+4', click: go('docs') },
        { type: 'separator' },
        { label: '设置', accelerator: 'Ctrl+,', click: go('settings') },
        { type: 'separator' },
        { label: '切换侧栏', accelerator: 'Ctrl+Shift+S', click: go('toggle-sidebar') }
      ]
    },
    {
      label: '帮助',
      submenu: [
        { label: '检查更新…', click: () => { go('settings')(); void updater.check(true) } },
        { type: 'separator' },
        { role: 'about', label: `关于 ${app.name}` }
      ]
    }
  ])
  Menu.setApplicationMenu(menu)
  const installed = Menu.getApplicationMenu()
  console.log('[menu] 应用菜单', installed?.items.map((item) => `${item.label}(${item.submenu?.items.length ?? 0})`).join(' ') ?? '(未设置)')
}

// MARK: 窗口状态：记住位置、大小和最大化。默认 1380x880，最小 1040x680，和原生版一致。

interface WindowState {
  x?: number
  y?: number
  width: number
  height: number
  maximized: boolean
}

const DEFAULT_WINDOW = { width: 1380, height: 880 }
const MIN_WINDOW = { width: 1040, height: 680 }

function windowStateFile(): string {
  return path.join(app.getPath('userData'), 'window-state.json')
}

/** 读上次的窗口状态。文件缺失或 JSON 损坏都当没有，不影响启动 */
function readWindowState(): WindowState | null {
  try {
    const data = JSON.parse(fs.readFileSync(windowStateFile(), 'utf8')) as Record<string, unknown>
    if (!data || typeof data !== 'object') return null
    const num = (value: unknown): number | undefined =>
      typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : undefined
    const width = num(data.width)
    const height = num(data.height)
    if (!width || !height) return null
    return { x: num(data.x), y: num(data.y), width, height, maximized: data.maximized === true }
  } catch {
    return null
  }
}

/**
 * 校验后再用：位置至少要有 120x60 落在某块屏幕的工作区里（标题栏抓得到），
 * 宽高按离得最近的那块屏幕收进来，避免拔掉外接屏后窗口跑到看不见的地方。
 */
function sanitizeWindowState(state: WindowState | null): WindowState {
  if (!state) return { ...DEFAULT_WINDOW, maximized: false }
  const width = Math.max(MIN_WINDOW.width, state.width)
  const height = Math.max(MIN_WINDOW.height, state.height)
  if (state.x === undefined || state.y === undefined) {
    // 没有位置（第一次启动或上次位置离屏）：大小也收进主屏，避免损坏的 JSON 撑出屏幕
    const area = screen.getPrimaryDisplay().workArea
    return { width: Math.min(width, area.width), height: Math.min(height, area.height), maximized: !!state.maximized }
  }
  const wanted = { x: state.x, y: state.y, width, height }
  const visible = screen.getAllDisplays().some((display) => {
    const area = display.workArea
    const overlapX = Math.min(wanted.x + width, area.x + area.width) - Math.max(wanted.x, area.x)
    const overlapY = Math.min(wanted.y + height, area.y + area.height) - Math.max(wanted.y, area.y)
    return overlapX >= 120 && overlapY >= 60
  })
  if (!visible) return { width, height, maximized: !!state.maximized }
  const area = screen.getDisplayMatching(wanted).workArea
  const clampedWidth = Math.min(width, area.width)
  const clampedHeight = Math.min(height, area.height)
  return {
    width: clampedWidth,
    height: clampedHeight,
    x: Math.min(Math.max(wanted.x, area.x), area.x + area.width - clampedWidth),
    y: Math.min(Math.max(wanted.y, area.y), area.y + area.height - clampedHeight),
    maximized: !!state.maximized
  }
}

/** 关闭窗口时写回；最大化、最小化或全屏时记的是还原后的尺寸，下次取消最大化不会撑满屏幕 */
function saveWindowState(target: BrowserWindow): void {
  try {
    if (target.isDestroyed()) return
    const maximized = target.isMaximized()
    const restore = maximized || target.isMinimized() || target.isFullScreen()
    const bounds = restore ? target.getNormalBounds() : target.getBounds()
    const state: WindowState = { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height, maximized }
    fs.mkdirSync(path.dirname(windowStateFile()), { recursive: true })
    fs.writeFileSync(windowStateFile(), JSON.stringify(state, null, 2) + '\n', 'utf8')
  } catch (error) {
    console.error('[window] 保存窗口状态失败', error)
  }
}

// MARK: macOS 红绿灯：侧栏收起时整组左移进 60px 图标条，和原生 MainWindowController.trafficLeading 一致

const TRAFFIC_LIGHTS = { expandedX: 16, collapsedX: 3, y: 18 }

/**
 * 展开时红绿灯左边的 16pt 和品牌名对齐；收起时整组（3 个 14pt 按钮，间距 20）居中放进 60px 图标条，
 * 不再压到右侧内容，窗口左边距由这组坐标自己补偿。Windows 没有红绿灯，直接跳过。
 * preload 没有窗口 IPC，这里直接观察渲染层 .app 的 class，只在收起状态真的变了时改一次。
 */
function syncTrafficLights(target: BrowserWindow): void {
  if (!isMac) return
  const apply = (collapsed: boolean) => {
    if (target.isDestroyed()) return
    target.setWindowButtonPosition({ x: collapsed ? TRAFFIC_LIGHTS.collapsedX : TRAFFIC_LIGHTS.expandedX, y: TRAFFIC_LIGHTS.y })
  }
  const watch = () => {
    if (target.isDestroyed()) return
    const script = `new Promise((resolve) => {
      const started = Date.now()
      const wait = () => {
        const root = document.querySelector('.app')
        if (!root) return Date.now() - started > 15000 ? resolve(null) : requestAnimationFrame(wait)
        const read = () => root.classList.contains('is-collapsed')
        const observer = new MutationObserver(() => { clearTimeout(timer); observer.disconnect(); resolve(read()) })
        const timer = setTimeout(() => { observer.disconnect(); resolve(read()) }, 30000)
        observer.observe(root, { attributes: true, attributeFilter: ['class'] })
      }
      wait()
    })`
    target.webContents.executeJavaScript(script).then((collapsed: unknown) => {
      if (typeof collapsed !== 'boolean') return
      apply(collapsed)
      watch()
    }).catch(() => {})
  }
  target.webContents.on('did-finish-load', watch)
  watch()
}

function createWindow(): void {
  const darkInitial = process.env.SD_THEME === 'dark'
  if (process.env.SD_THEME === 'dark' || process.env.SD_THEME === 'light') {
    nativeTheme.themeSource = process.env.SD_THEME
  }
  const state = sanitizeWindowState(readWindowState())
  win = new BrowserWindow({
    width: state.width,
    height: state.height,
    ...(state.x !== undefined && state.y !== undefined ? { x: state.x, y: state.y } : {}),
    minWidth: MIN_WINDOW.width,
    minHeight: MIN_WINDOW.height,
    backgroundColor: darkInitial ? '#1F1E1D' : '#F9F8F6',
    show: false,
    // Windows：菜单栏默认隐藏，按 Alt 出来（macOS 用系统菜单栏）
    autoHideMenuBar: !isMac,
    // macOS：隐藏标题栏，红绿灯放进侧栏顶部；Windows 保留系统标题栏
    ...(isMac ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: TRAFFIC_LIGHTS.expandedX, y: TRAFFIC_LIGHTS.y } } : {}),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true
    }
  })
  const created = win
  // 构造参数在 125% 缩放下会被 Windows 按窗口帧重新取整，再用一次 setBounds 把上次的 bounds 精确对上
  if (state.x !== undefined && state.y !== undefined) {
    created.setBounds({ x: state.x, y: state.y, width: state.width, height: state.height })
  }
  console.log(`[window] ${state.width}x${state.height}${state.x !== undefined && state.y !== undefined ? ` @ ${state.x},${state.y}` : '（默认位置）'}${state.maximized ? ' 最大化' : ''}`)

  // 上次是最大化的话，显示前就还原，避免先闪一下小窗口
  if (state.maximized) created.maximize()
  created.once('ready-to-show', () => created.show())
  // 关闭时写回位置和大小；最大化时记的是还原尺寸
  created.on('close', () => { if (!created.isDestroyed()) saveWindowState(created) })
  created.on('closed', () => { win = null })
  syncTrafficLights(created)

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) win.loadURL(devUrl)
  else win.loadFile(path.join(__dirname, '../renderer/index.html'))

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeHttpUrl(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })

  win.webContents.on('will-navigate', (event, url) => {
    if (devUrl && url.startsWith(devUrl)) return
    if (url.startsWith('file://')) return
    event.preventDefault()
    if (isSafeHttpUrl(url)) void shell.openExternal(url)
  })

  const shotDir = process.env.SD_SHOT_DIR
  if (shotDir) {
    const delay = Number(process.env.SD_SHOT_DELAY ?? '2500')
    win.once('ready-to-show', () => {
      setTimeout(async () => {
        try {
          if (win && !win.isDestroyed()) {
            const image = await win.webContents.capturePage()
            fs.mkdirSync(shotDir, { recursive: true })
            fs.writeFileSync(path.join(shotDir, `shot-${Date.now()}.png`), image.toPNG())
          }
        } catch (error) {
          console.error('shot failed', error)
        }
        if (process.env.SD_SHOT_QUIT !== '0') app.quit()
      }, delay)
    })
  }
}

// MARK: 浏览器插件：处理收件箱
// 插件交来的页面放在 userData/Inbox/<毫秒 id>/，最后写 .ready。这里逐个存成风格卡或复刻设计，处理完删掉收件目录。
let inboxProcessing = false

function sendPluginNotice(notice: PluginInboxNotice): void {
  if (win && !win.isDestroyed()) win.webContents.send('plugin:inbox', notice)
}

/** 把 inject/sampler.js 的采样映射成 store.createExtractedStyleFromWeb 要的字段 */
function samplePayload(item: InboxItem): ExtractedWebPayload {
  const s = item.sample ?? {}
  const text = (value: unknown, fallback: string): string =>
    typeof value === 'string' && value.trim() ? value.trim() : fallback
  const topColors = Array.isArray(s.topColors) ? s.topColors : []
  const radius = text(s.radiusMd, '10px')
  return {
    title: item.title,
    url: item.url || text(s.sourceURL, ''),
    platform: item.platform,
    palette: stylePalette([s.primary, s.background, s.surface, s.textPrimary, ...topColors]),
    fonts: [text(s.fontFamily, 'system-ui')],
    radii: [...new Set([radius, text(s.radiusLg, '14px'), text(s.buttonRadius, radius)])],
    bg: text(s.background, '#FFFFFF'),
    surface: text(s.surface, '#FFFFFF'),
    text: text(s.textPrimary, '#1F1E1D'),
    textSecondary: text(s.textSecondary, '#6E6C66'),
    border: text(s.border, '#E6E3DD'),
    primary: text(s.primary, '#1F1E1D'),
    html: item.pageHTML,
    shotDataUrl: item.shotPng ? `data:image/png;base64,${item.shotPng.toString('base64')}` : ''
  }
}

function stylePalette(values: unknown[]): string[] {
  const out: string[] = []
  for (const value of values) {
    if (typeof value !== 'string') continue
    const hex = value.trim().toUpperCase()
    if (!/^#[0-9A-F]{6}$/.test(hex) || out.includes(hex)) continue
    out.push(hex)
    if (out.length === 6) break
  }
  return out.length ? out : ['#1F1E1D', '#F9F8F6', '#FFFFFF', '#E6E3DD']
}

async function processPluginInbox(): Promise<void> {
  if (inboxProcessing) return
  inboxProcessing = true
  try {
    for (const item of pendingInbox()) {
      try {
        if (item.kind === 'extract') {
          const card = store.createExtractedStyleFromWeb(samplePayload(item))
          analytics.track('feat.browser.extract')
          sendPluginNotice({ ok: true, kind: 'extract', title: card.meta.name, id: card.meta.slug })
        } else {
          if (!license.canUse('prototype')) throw new Error('免费体验次数已用完，升级 Pro 后可以继续复刻')
          const title = (item.title || '复刻页面').replace(/\//g, ' ').slice(0, 30)
          // 完整源码原样作为一页 HTML，截图留作参考；页面里的相对地址按原网址补 <base>
          const pageHTML = addBaseURL(item.pageFullHTML, item.url)
          store.forkStage({ kind: 'html', title, url: item.url || undefined, pageHTML, shotPng: item.shotPng ?? undefined })
          const proto = store.createForkPrototype({ title, platform: item.platform })
          license.recordUse('prototype')
          analytics.track('feat.browser.fork')
          sendPluginNotice({ ok: true, kind: 'fork', title: proto.meta.title, id: proto.meta.id })
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        console.error('浏览器插件收件处理失败', message)
        sendPluginNotice({ ok: false, kind: item.kind, title: item.title, error: message })
      } finally {
        removeInbox(item.id)
      }
    }
  } finally {
    inboxProcessing = false
  }
}

/** 启动时登记宿主（已打包或从未登记过）并导出插件文件夹，之后启动、聚焦、每 30 秒各处理一次收件箱 */
async function setupBrowserPlugin(): Promise<void> {
  try {
    const status = await hostStatus()
    if (app.isPackaged || hostRegistrationStale() || !status.some((s) => s.registered)) await registerHosts()
  } catch (error) {
    console.error('登记浏览器插件宿主失败', error)
  }
  try {
    exportExtension(store.root)
  } catch (error) {
    console.error('导出浏览器插件失败', error)
  }
  await processPluginInbox()
  setInterval(() => void processPluginInbox(), 30_000)
  app.on('browser-window-focus', () => void processPluginInbox())
}

// MARK: 删除：提示条显示期间可撤销，10 秒后放进废纸篓 / 回收站
const pendingFlush = new Map<string, NodeJS.Timeout>()
function scheduleFlush(token: string | null): string | null {
  if (!token) return null
  pendingFlush.set(token, setTimeout(() => {
    pendingFlush.delete(token)
    void store.flushDelete(token, moveToTrash)
  }, 10_000))
  return token
}

// MARK: 设计与文档的文件位置
const editUndo = new Map<string, { file: string; html: string }>()

function protoDir(id: string): string {
  const dir = store.resolveSafe(path.join('prototypes', String(id ?? '')))
  if (!dir || path.dirname(dir) !== path.join(store.root, 'prototypes')) throw new Error('设计不存在')
  return dir
}

function safePage(page: string): string {
  const p = String(page || 'index.html')
  if (/[/\\]|\.\./.test(p) || !/\.html?$/i.test(p)) throw new Error('页面文件名不对')
  return p
}

function protoFile(id: string, page: string): string {
  return path.join(protoDir(id), safePage(page))
}

/** 找到界面里显示这个设计页面的 iframe */
function protoFrame(id: string, page: string): WebFrameMain | null {
  if (!win || win.isDestroyed()) return null
  const want = `sd://data/prototypes/${id}/${safePage(page)}`
  return win.webContents.mainFrame.framesInSubtree.find((f) => {
    try { return decodeURIComponent(f.url.split('?')[0]) === want } catch { return false }
  }) ?? null
}

function docFile(id: string): string {
  const dir = store.resolveSafe(path.join('docs', String(id ?? '')))
  if (!dir || path.dirname(dir) !== path.join(store.root, 'docs')) throw new Error('文档不存在')
  return path.join(dir, 'doc.md')
}

function docTitle(id: string): string {
  return store.docs().find((d) => d.meta.id === id)?.meta.title ?? id
}

function registerIPC(): void {
  // 模板目录也安静刷新：Agent 写好 template.md 后，文档页不用重进也能看到（和 docs 用同一个 kind）
  try {
    let timer: NodeJS.Timeout | null = null
    const templateWatcher = fs.watch(path.join(store.root, 'doc-templates'), { recursive: true }, () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        timer = null
        if (win && !win.isDestroyed()) win.webContents.send('store:changed', 'docs')
      }, 320)
    })
    templateWatcher.on('error', () => {})
    watchers.push(templateWatcher)
  } catch {}

  ipcMain.handle('app:boot', (): BootInfo => ({
    root: store.root,
    version: app.getVersion(),
    platform: process.platform,
    route: process.env.SD_ROUTE ?? '',
    themes: 'light',
    theme: process.env.SD_THEME ?? '',
    modKey: modKeyLabel,
    trashName,
    feishuDryRun: process.env.SPACEDESIGN_FEISHU_DRYRUN === '1'
  }))

  ipcMain.handle('app:set-theme', (_e, theme: string) => {
    if (theme === 'dark' || theme === 'light' || theme === 'system') {
      nativeTheme.themeSource = theme
    }
  })

  // MARK: 匿名使用统计（主进程校验白名单，渲染层传什么都进不了文件）
  ipcMain.handle('analytics:state', () => analytics.state())
  ipcMain.handle('analytics:set-enabled', (_e, enabled: boolean) => analytics.setEnabled(Boolean(enabled)))
  ipcMain.handle('analytics:track', (_e, name: string) => {
    try { analytics.track(String(name ?? '')) } catch {}
  })

  // MARK: 浏览器插件
  ipcMain.handle('plugin:status', () => hostStatus())
  ipcMain.handle('plugin:register', () => {
    analytics.track('btn.ext.install')
    return registerHosts()
  })
  ipcMain.handle('plugin:export', () => exportExtension(store.root))
  ipcMain.handle('plugin:open-folder', () => {
    analytics.track('btn.ext.install')
    try {
      // 登记在后台静默完成，用户不需要知道
      void registerHosts()
    } catch {}
    const dir = exportExtension(store.root)
    shell.showItemInFolder(path.join(dir, 'manifest.json'))
    return dir
  })

  ipcMain.handle('styles:list', () => store.styles())
  ipcMain.handle('styles:shot', async (_e, slug: string) => {
    const info = store.stylePreviewInfo(slug)
    if (!info) return null
    return (await shots.shot(slug, info.file, info.platform, info.stamp)) ?? info.fallbackUrl
  })
  ipcMain.handle('styles:extract-browser', (_e, url: string) => {
    openStyleExtractBrowser(win, url, (payload) => {
      const card = store.createExtractedStyleFromWeb(payload)
      if (win && !win.isDestroyed()) {
        win.webContents.send('style:extracted', card)
      }
    })
  })
  ipcMain.handle('styles:extract-file', async (_e, kind: 'image' | 'html', platform: Platform) => {
    const fp = await pickExtractFile(win, kind)
    if (!fp) return null
    const data = extractFromLocalFile(fp)
    return store.createExtractedStyleFromFile({ ...data, platform })
  })
  ipcMain.handle('styles:extract-path', (_e, filePath: string, platform: Platform) => {
    const data = extractFromLocalFile(filePath)
    return store.createExtractedStyleFromFile({ ...data, platform })
  })
  ipcMain.handle('styles:extract-dataurl', (_e, input: { title: string; platform: Platform; shotDataUrl: string }) => {
    return store.createExtractedStyleFromFile({
      kind: 'image',
      title: input.title || '粘贴截图风格',
      platform: input.platform || 'web',
      shotDataUrl: input.shotDataUrl,
      palette: ['#1F1E1D', '#F9F8F6', '#FFFFFF', '#E6E3DD'],
      fonts: ['system-ui']
    })
  })
  ipcMain.handle('styles:update-md', (_e, slug: string, md: string) => store.updateStyleMD(slug, md))
  ipcMain.handle('styles:apply-element', (_e, slug: string, elementSlug: string) => store.applyElementToStyle(slug, elementSlug))
  ipcMain.handle('styles:lint', (_e, md: string) => validateDesignMD(String(md ?? '')))
  ipcMain.handle('styles:rename', (_e, slug: string, name: string) => store.renameStyle(slug, name))
  ipcMain.handle('styles:delete', (_e, slug: string) => scheduleFlush(store.deleteStyle(slug)))

  ipcMain.handle('prototypes:list', () => store.prototypes())
  ipcMain.handle('prototypes:create', (_e, input) => {
    if (!license.canUse('prototype')) throw new Error('PAYWALL_REQUIRED:prototype')
    const item = store.createPrototype(input)
    license.recordUse('prototype')
    return item
  })
  ipcMain.handle('prototypes:rename', (_e, id: string, title: string) => store.renamePrototype(id, title))
  ipcMain.handle('prototypes:delete', (_e, id: string) => scheduleFlush(store.deletePrototype(id)))
  ipcMain.handle('prototypes:revision', (_e, id: string, instruction: string) => store.appendPrototypeRevision(id, instruction))
  // 复刻页面：收集的页面放在 .fork-staging，主进程是唯一的来源，切走页面、重开 App 都还在
  const sendStaged = () => {
    const list = store.forkStaged()
    if (win && !win.isDestroyed()) win.webContents.send('fork:staged', list)
    return list
  }
  const stageFiles = (paths: string[]) => {
    const caps = readForkFiles(paths)
    for (const c of caps) store.forkStage(c)
    return { added: caps.length, list: sendStaged() }
  }
  ipcMain.handle('fork:staged', () => store.forkStaged())
  ipcMain.handle('fork:pick-files', async (_e, kind: 'image' | 'html') => stageFiles(await pickForkFiles(win, kind)))
  ipcMain.handle('fork:read-paths', (_e, paths: string[]) => stageFiles(Array.isArray(paths) ? paths : []))
  ipcMain.handle('fork:update', (_e, list: Array<{ id: string; title: string }>) => { store.forkUpdate(Array.isArray(list) ? list : []); return sendStaged() })
  ipcMain.handle('fork:remove', (_e, id: string) => { store.forkRemove(id); return sendStaged() })
  ipcMain.handle('fork:open-browser', (_e, url: string) => {
    openForkBrowser(win, url, store.forkStaged().length, (capture) => {
      const list = store.forkStage(capture)
      sendStaged()
      return list.length
    })
  })
  ipcMain.handle('fork:create', (_e, input: { title: string; platform: Platform }) => {
    if (!license.canUse('prototype')) throw new Error('PAYWALL_REQUIRED:prototype')
    const item = store.createForkPrototype(input)
    license.recordUse('prototype')
    sendStaged()
    return item
  })

  // 新建设计的参考（截图或 HTML），放在 .create-refs，创建时拷进设计
  ipcMain.handle('refs:list', () => store.createRefs())
  ipcMain.handle('refs:pick', async () => {
    const res = await dialog.showOpenDialog(win ?? undefined as any, {
      title: '选择参考截图或 HTML', buttonLabel: '添加', properties: ['openFile', 'multiSelections'],
      filters: [{ name: '截图或 HTML', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'html', 'htm'] }]
    })
    if (!res.canceled) store.addCreateRefFiles(res.filePaths)
    return store.createRefs()
  })
  ipcMain.handle('refs:add-paths', (_e, paths: string[]) => { store.addCreateRefFiles(Array.isArray(paths) ? paths : []); return store.createRefs() })
  ipcMain.handle('refs:paste', () => {
    const img = clipboard.readImage()
    if (img.isEmpty()) return null
    store.addCreateRefImage(img.toPNG())
    return store.createRefs()
  })
  ipcMain.handle('refs:remove', (_e, id: string) => { store.removeCreateRef(id); return store.createRefs() })

  // 设计的页面：新增、导入 Agent 做好的 HTML、取消等待、给 Agent 的提示词
  ipcMain.handle('prototypes:add-page', (_e, id: string, title: string, note: string) => store.addPrototypePage(id, String(title ?? ''), String(note ?? '')))
  ipcMain.handle('prototypes:set-pages', (_e, id: string, pages: any[]) => store.setPrototypePages(id, Array.isArray(pages) ? pages : []))
  ipcMain.handle('prototypes:import-html', async (_e, id: string, file: string, srcPath?: string) => {
    let from = srcPath
    if (!from) {
      const res = await dialog.showOpenDialog(win ?? undefined as any, {
        title: '选择 Agent 做好的 HTML 文件', buttonLabel: '导入', properties: ['openFile'],
        filters: [{ name: 'HTML 文件', extensions: ['html', 'htm'] }]
      })
      if (res.canceled || !res.filePaths[0]) return null
      from = res.filePaths[0]
    }
    return store.importPrototypeHTML(id, file, from)
  })
  ipcMain.handle('prototypes:cancel-pending', (_e, id: string, file: string) => {
    const r = store.cancelPendingPage(id, file)
    return r.kind === 'design' ? { kind: 'design', token: scheduleFlush(r.token) } : r
  })
  ipcMain.handle('prototypes:agent-prompt', (_e, id: string, kind: 'finish' | 'page' | 'handoff', file?: string) => store.prototypeAgentPrompt(id, kind, file))
  ipcMain.handle('prototypes:import-local', async (_e, srcPath?: string) => {
    let from = srcPath
    if (!from) {
      const res = await dialog.showOpenDialog(win ?? undefined as any, {
        title: '导入本地文件', buttonLabel: '导入', properties: ['openFile'],
        filters: [{ name: 'HTML 或 Markdown', extensions: ['html', 'htm', 'md', 'markdown', 'txt'] }]
      })
      if (res.canceled || !res.filePaths[0]) return null
      from = res.filePaths[0]
    }
    const ext = path.extname(from).toLowerCase()
    if (ext === '.html' || ext === '.htm') return { kind: 'design', item: store.importDesignHTML(from) }
    return { kind: 'requirement', text: fs.readFileSync(from, 'utf8').slice(0, 20000) }
  })
  ipcMain.handle('prototypes:open-browser', (_e, id: string, file: string) => {
    const abs = store.resolveSafe(path.join('prototypes', id, file || 'index.html'))
    if (!abs || !fs.existsSync(abs)) return '页面还没写好'
    return shell.openPath(abs)
  })
  ipcMain.handle('prototypes:source', (_e, id: string, file: string) => {
    const abs = store.resolveSafe(path.join('prototypes', id, file || 'index.html'))
    if (!abs || !fs.existsSync(abs)) return null
    return fs.readFileSync(abs, 'utf8')
  })
  ipcMain.handle('prototypes:shot', async (_e, id: string) => {
    const item = store.prototypes().find((p) => p.meta.id === id)
    const page = item?.pages.find((p) => p.exists)
    if (!item || !page) return null
    const abs = store.resolveSafe(path.join('prototypes', id, page.file))
    if (!abs) return null
    const stamp = Math.round(fs.statSync(abs).mtimeMs).toString(36)
    return shots.shot('proto-' + id, abs, item.meta.platform, stamp)
  })

  // 用自己的 Key 直接生成、修改
  ipcMain.handle('ai:configured', () => insights.isConfigured())
  ipcMain.handle('prototypes:generate', async (_e, input) => {
    if (!license.canUse('prototype')) throw new Error('PAYWALL_REQUIRED:prototype')
    const item = store.createPrototype(input)
    license.recordUse('prototype')
    try {
      const raw = await insights.complete(GENERATE_SYSTEM, item.promptText)
      const html = extractHTML(raw)
      if (!html) throw new Error('模型没有返回完整的 HTML，可以复制提示词交给 Agent')
      const abs = store.resolveSafe(path.join('prototypes', item.meta.id, 'index.html'))!
      fs.writeFileSync(abs, html, 'utf8')
      return { item: store.prototypes().find((p) => p.meta.id === item.meta.id)!, error: null }
    } catch (err) {
      return { item, error: err instanceof Error ? err.message : String(err) }
    }
  })
  ipcMain.handle('prototypes:revise-key', async (_e, id: string, file: string, instruction: string) => {
    const abs = store.resolveSafe(path.join('prototypes', id, file || 'index.html'))
    if (!abs || !fs.existsSync(abs)) throw new Error('页面还没写好')
    store.appendPrototypeRevision(id, instruction)
    const current = fs.readFileSync(abs, 'utf8')
    const raw = await insights.complete(GENERATE_SYSTEM, `下面是现在的页面，请按修改要求改好后输出完整的新 HTML。\n\n## 修改要求\n${instruction}\n\n## 现在的页面\n\`\`\`html\n${current}\n\`\`\``)
    const html = extractHTML(raw)
    if (!html) throw new Error('模型没有返回完整的 HTML，再试一次或复制给 Agent')
    fs.writeFileSync(abs, html, 'utf8')
    return store.prototypes().find((p) => p.meta.id === id)!
  })

  // MARK: 需求文档：文档、目录树、图片、模板
  ipcMain.handle('docs:list', () => store.docs())
  ipcMain.handle('docs:templates', () => store.templates())
  ipcMain.handle('docs:create', (_e, input) => {
    if (!license.canUse('doc')) throw new Error('PAYWALL_REQUIRED:doc')
    const item = store.createDoc(input)
    license.recordUse('doc')
    return item
  })
  ipcMain.handle('docs:save', (_e, id: string, content: string) => store.saveDocContent(id, content))
  ipcMain.handle('docs:rename', (_e, id: string, title: string) => store.renameDoc(id, title))
  ipcMain.handle('docs:delete', (_e, id: string) => scheduleFlush(store.deleteDoc(id)))
  ipcMain.handle('docs:tree', () => store.docTree())
  ipcMain.handle('docs:save-tree', (_e, tree) => store.saveDocTree(tree ?? {}))
  ipcMain.handle('docs:add-image', (_e, id: string, dataUrl: string, name?: string) => store.addDocImage(id, dataUrl, name))
  ipcMain.handle('docs:import-paths', (_e, paths: string[]) => store.importMarkdownDocs(Array.isArray(paths) ? paths.map(String) : []))
  ipcMain.handle('docs:import-pick', async () => {
    const opts = {
      title: '导入 Markdown',
      buttonLabel: '导入',
      properties: ['openFile', 'multiSelections'] as Array<'openFile' | 'multiSelections'>,
      filters: [{ name: 'Markdown', extensions: ['md', 'markdown', 'mdown', 'mkd'] }]
    }
    const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
    return res.canceled ? [] : store.importMarkdownDocs(res.filePaths)
  })
  ipcMain.handle('templates:create', (_e, input) => store.createTemplate(input))
  ipcMain.handle('templates:create-slot', (_e, input) => store.createTemplateSlot(input))
  ipcMain.handle('templates:save', (_e, slug: string, patch) => store.saveTemplate(slug, patch ?? {}))
  ipcMain.handle('templates:duplicate', (_e, slug: string) => store.duplicateTemplate(slug))
  ipcMain.handle('templates:prompt', (_e, slug: string) => store.templatePrompt(slug))
  ipcMain.handle('templates:pick-source', async () => {
    const opts = {
      title: '选择模板素材',
      buttonLabel: '选择',
      properties: ['openFile'] as Array<'openFile'>,
      filters: [{ name: '文档', extensions: ['md', 'markdown', 'txt', 'html', 'htm', 'pdf', 'doc', 'docx'] }]
    }
    const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
    return res.canceled ? null : (res.filePaths[0] ?? null)
  })
  ipcMain.handle('templates:delete', (_e, slug: string) => scheduleFlush(store.deleteTemplate(slug)))

  ipcMain.handle('library:elements', () => store.elements())
  ipcMain.handle('library:inspirations', () => store.inspirations())
  ipcMain.handle('feed:load', () => store.feed())
  ipcMain.handle('favorites:get', () => store.favorites())
  ipcMain.handle('favorites:toggle', (_e, slug: string) => store.toggleFavorite(slug))
  ipcMain.handle('stars:get', () => store.stars())
  ipcMain.handle('stars:refresh', () => store.refreshStars())

  ipcMain.handle('agents:list', () => listAgents())
  ipcMain.handle('agents:connect', (_e, id: string) => connectAgent(id))
  ipcMain.handle('agents:disconnect', (_e, id: string) => disconnectAgent(id))

  ipcMain.handle('license:state', () => license.state())
  ipcMain.handle('license:activate', async (_e, code: string) => {
    const next = await license.activate(code)
    analytics.track('feat.license.activated')
    return next
  })
  ipcMain.handle('license:deactivate', () => license.deactivate())
  ipcMain.handle('license:config', () => license.checkoutConfig())
  ipcMain.handle('license:pending', () => license.getPendingOrder())
  ipcMain.handle('license:clear-order', () => license.clearPendingOrder())
  ipcMain.handle('license:create-order', (_e, channel: string) => license.createOrder(channel))
  ipcMain.handle('license:poll-order', (_e, id: string, token: string) => license.pollOrder(id, token))
  ipcMain.handle('license:recover', (_e, orderId: string) => license.recoverOrder(orderId))

  ipcMain.handle('ai:get-config', (_e, provider?: AIProvider) => insights.getConfig(provider))
  ipcMain.handle('ai:save-config', (_e, input: AIConfigInput) => insights.saveConfig(input))
  ipcMain.handle('insight:get', (_e, id: string) => insights.getCached(id))
  ipcMain.handle('insight:analyze', async (_e, item: FeedItem, force?: boolean) => {
    if (!force) {
      const cached = insights.getCached(item.id)
      if (cached) return cached
    }
    if (!license.canUse('insight')) throw new Error('PAYWALL_REQUIRED:insight')
    const result = await insights.analyze(item)
    license.recordUse('insight')
    return result
  })
  ipcMain.handle('insight:clear', (_e, id: string) => insights.clearCached(id))

  // MARK: 删除撤销
  ipcMain.handle('trash:undo', (_e, token: string) => {
    const timer = pendingFlush.get(token)
    if (timer) { clearTimeout(timer); pendingFlush.delete(token) }
    return store.restoreDelete(token)
  })

  // MARK: 检查更新
  ipcMain.handle('update:state', () => updater.current)
  ipcMain.handle('update:check', (_e, force?: boolean) => {
    // 白名单里没有单独的「检查更新」事件，沿用原生顶部更新入口的那一条
    if (force) analytics.track('btn.update.open')
    return updater.check(!!force)
  })
  ipcMain.handle('update:download', () => {
    analytics.track('btn.update.install')
    return updater.download()
  })
  ipcMain.handle('update:cancel', () => updater.cancel())
  ipcMain.handle('update:install', () => {
    analytics.track('btn.update.relaunch')
    updater.install()
  })

  // MARK: 推送文档
  ipcMain.handle('push:settings', () => loadPushSettings())
  ipcMain.handle('push:save', (_e, next: DocPushSettings, url?: string) => savePushSettings(next, url))
  ipcMain.handle('push:targets', () => {
    const s = loadPushSettings()
    return enabledTargets(s).map((id) => ({ id, title: targetTitle(id, s), viaAgent: viaAgent(id, s) }))
  })
  ipcMain.handle('push:feishu-cli', () => feishuCliFound())
  ipcMain.handle('push:doc', async (_e, target: DocPushTarget, id: string, asNew?: boolean) => {
    const item = store.docs().find((d) => d.meta.id === id)
    if (!item) throw new Error('文档不存在')
    const file = docFile(id)
    const md = fs.readFileSync(file, 'utf8')
    if (!md.trim()) throw new Error('文档还是空的，写好再推送')
    // 飞书：记过地址就覆盖同一份；另推一份时传 asNew 或先清空地址
    const existing = target === 'feishu' && !asNew ? item.meta.feishuURL : undefined
    const result = await pushDoc(target, item.meta.title, md, file, existing)
    if (target === 'feishu' && result.url) store.setDocFeishuURL(id, result.url)
    return result
  })
  ipcMain.handle('push:agent-prompt', (_e, target: DocPushTarget, id: string) => {
    const file = docFile(id)
    const { title } = splitTitle(fs.readFileSync(file, 'utf8'), docTitle(id))
    return agentPushPrompt(target, title, file)
  })
  ipcMain.handle('push:setup-prompt', (_e, target: DocPushTarget) => agentSetupPrompt(target))

  // MARK: 意见反馈
  ipcMain.handle('feedback:submit', (_e, input: { text: string; contact: string; shots: string[] }) => {
    const st = license.state()
    return submitFeedback({ ...input, pro: st.isPro, serial: st.serial })
  })

  // MARK: 设计预览：改文字
  ipcMain.handle('design:edit-begin', async (_e, id: string, page: string) => {
    const frame = protoFrame(id, page)
    if (!frame) return 0
    return Number(await frame.executeJavaScript(EDIT_JS)) || 0
  })
  ipcMain.handle('design:edit-save', (_e, id: string, page: string, edits: TextEdit[]) => {
    const file = protoFile(id, page)
    const html = fs.readFileSync(file, 'utf8')
    const result = applyTextEdits(html, Array.isArray(edits) ? edits : [])
    if (result.applied === 0) return { applied: 0, missed: result.missed.length, undoToken: null }
    fs.writeFileSync(file, result.html)
    try { store.appendPrototypeRevision(id, '手动修改文字：\n' + textEditLog(edits, result.missed)) } catch {}
    const undoToken = `edit-${Date.now().toString(36)}`
    editUndo.set(undoToken, { file, html })
    setTimeout(() => editUndo.delete(undoToken), 60_000)
    return { applied: result.applied, missed: result.missed.length, undoToken }
  })
  ipcMain.handle('design:edit-undo', (_e, token: string) => {
    const entry = editUndo.get(token)
    if (!entry) return false
    fs.writeFileSync(entry.file, entry.html)
    editUndo.delete(token)
    return true
  })

  // MARK: 设计预览：评论
  ipcMain.handle('comments:list', (_e, id: string, page: string) => listComments(protoDir(id), safePage(page)))
  ipcMain.handle('comments:add', (_e, id: string, page: string, c: Omit<DesignComment, 'id' | 'created'>) => addComment(protoDir(id), safePage(page), c))
  ipcMain.handle('comments:delete', (_e, id: string, page: string, cid: string) => deleteComment(protoDir(id), safePage(page), cid))
  ipcMain.handle('comments:clear', (_e, id: string, page: string) => clearComments(protoDir(id), safePage(page)))
  ipcMain.handle('comments:prompt', (_e, id: string, page: string, title: string) =>
    commentPrompt(title, protoFile(id, page), listComments(protoDir(id), safePage(page))))
  ipcMain.handle('comments:render', async (_e, id: string, page: string, list: DesignComment[], on: boolean) => {
    const frame = protoFrame(id, page)
    if (!frame) return false
    await frame.executeJavaScript(COMMENT_JS)
    await frame.executeJavaScript(`window.sdc && window.sdc.render(${JSON.stringify(list ?? [])}, ${on ? 'true' : 'false'})`)
    return true
  })
  ipcMain.handle('prototypes:mtime', (_e, id: string, page: string) => {
    try { return fs.statSync(protoFile(id, page)).mtimeMs } catch { return 0 }
  })

  ipcMain.handle('clipboard:read', () => clipboard.readText())
  ipcMain.handle('clipboard:write', (_e, text: string) => clipboard.writeText(String(text ?? '')))
  ipcMain.handle('shell:open-external', (_e, url: string) => {
    if (!isSafeHttpUrl(url)) return
    return shell.openExternal(url)
  })
  ipcMain.handle('shell:open-path', (_e, target: string) => {
    const abs = store.resolveSafe(target)
    if (!abs) return '不允许打开数据目录之外的路径'
    return shell.openPath(abs)
  })
}

/** 自动检查更新：启动 5 秒后、开着时每小时、切回 App 时，都受 30 分钟最小间隔限制 */
function scheduleUpdateChecks(): void {
  if (!app.isPackaged && process.env.SPACEDESIGN_UPDATE_CHECK !== '1') return
  setTimeout(() => void updater.check(process.env.SPACEDESIGN_UPDATE_CHECK === '1'), 5000)
  setInterval(() => void updater.check(), 60 * 60 * 1000)
  app.on('browser-window-focus', () => void updater.check())
}

app.on('second-instance', () => {
  // 通信程序叫醒 App 时会再启动一次 exe，这里顺便把收件箱处理掉
  void processPluginInbox()
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.focus()
})

app.on('before-quit', () => {
  for (const w of watchers) {
    try { w.close() } catch {}
  }
  watchers.length = 0
  shots?.destroyAll()
  // 还在撤销期内的删除：直接放进废纸篓 / 回收站（下次启动也会再补一次）
  for (const [token, timer] of pendingFlush) {
    clearTimeout(timer)
    void store?.flushDelete(token, moveToTrash)
  }
  pendingFlush.clear()
})

app.whenReady().then(() => {
  // 浏览器启动的通信程序：只走 stdin/stdout，不读数据目录、不创建窗口
  if (isHostMode) {
    runHost()
    return
  }

  // 给后台对照用：打印完整事件白名单后退出，不创建窗口
  if (isAnalyticsEventsMode) {
    process.stdout.write(analyticsEventTable() + '\n', () => app.exit(0))
    return
  }

  store = new Store()
  shots = new StyleShots(store.root)
  license = new LicenseService(store.root)
  insights = new InsightService(store.root)
  updater = new UpdateService((state) => {
    if (win && !win.isDestroyed()) win.webContents.send('update:changed', state)
  })

  if (isMcpMode) {
    startMcpServer(store)
    return
  }

  if (process.env.SD_SELFTEST === '1') {
    const style = store.styles()[0]
    const proto = store.createPrototype({
      title: '自检设计',
      platform: 'web',
      styleSlug: style?.meta.slug ?? '',
      requirement: '做一个登录页，邮箱加密码，底部有第三方登录入口'
    })
    // 自检设计要写一个页面，createDoc 只接受已经写好 HTML 的设计
    fs.writeFileSync(path.join(store.root, 'prototypes', proto.meta.id, 'index.html'), '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>自检</title></head><body><main><h1>登录</h1></main></body></html>', 'utf8')
    const doc = store.createDoc({
      title: '自检文档',
      templateSlug: store.templates()[0]?.slug ?? '',
      prototypeId: proto.meta.id,
      scope: '只写背景和目标'
    })
    const check = (ok: boolean, what: string) => { if (!ok) { console.error('SELFTEST FAIL', what); process.exitCode = 1 } }
    // 时间格式要和 macOS 原生版一致（不带毫秒），否则原生版读不出这份数据
    const protoMeta = JSON.parse(fs.readFileSync(path.join(store.root, 'prototypes', proto.meta.id, 'meta.json'), 'utf8'))
    check(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(protoMeta.updated), 'iso date without ms')
    const docMeta = JSON.parse(fs.readFileSync(path.join(store.root, 'docs', doc.meta.id, 'meta.json'), 'utf8'))
    check(typeof docMeta.templateSlug === 'string' && typeof docMeta.templateName === 'string' && typeof docMeta.scope === 'string', 'doc meta mac fields')
    // Wave B3：文档命名、写作规则、模板判定、目录树、飞书地址、图片资产
    const autoDoc = store.createDoc({
      templateSlug: store.templates()[0]?.slug ?? '',
      scope: '帮我做一个会员中心改版，包含等级和积分。'
    })
    check(autoDoc.meta.title === '会员中心改版', 'doc auto title')
    check(autoDoc.promptText.split('\n')[0] === `# ${autoDoc.meta.title}`, 'doc prompt first line title')
    check(autoDoc.promptText.includes('不用破折号') && autoDoc.promptText.includes('填写说明'), 'doc prompt writing rules')
    let blocked = false
    try { store.createDoc({ templateSlug: store.templates()[0]?.slug ?? '', scope: '   ' }) } catch { blocked = true }
    check(blocked, 'doc create blocked without proto or scope')
    const customTpl = store.createTemplate({ name: '自检模板', description: '测试', body: '# 自检模板\n\n## 一\n' })
    check(customTpl.isBuiltIn === false, 'custom template editable')
    check(store.templates().find((t) => t.slug === 'prd-standard')?.isBuiltIn === true, 'builtin template flag')
    const savedTpl = store.saveTemplate(customTpl.slug, { name: '自检模板改名', body: '# 改名\n\n## 二\n' })
    check(savedTpl.name === '自检模板改名' && savedTpl.body.includes('## 二'), 'template save rename')
    const copyTpl = store.duplicateTemplate('prd-standard')
    check(copyTpl.isBuiltIn === false && copyTpl.body.includes('需求名称'), 'duplicate builtin template')
    store.saveDocTree({ [doc.meta.id]: { order: 0 }, [autoDoc.meta.id]: { parent: doc.meta.id, order: 1 } })
    const treeFile = JSON.parse(fs.readFileSync(path.join(store.root, 'docs', '.tree.json'), 'utf8'))
    check(store.docTree()[autoDoc.meta.id]?.parent === doc.meta.id && treeFile[doc.meta.id].order === 0, 'doc tree roundtrip')
    store.setDocFeishuURL(doc.meta.id, 'https://space.feishu.cn/docx/selftest')
    check(JSON.parse(fs.readFileSync(path.join(store.root, 'docs', doc.meta.id, 'meta.json'), 'utf8')).feishuURL === 'https://space.feishu.cn/docx/selftest', 'feishu url written to meta')
    check(feishuArgs('标题', 'https://space.feishu.cn/docx/x')[1] === '+update' && feishuArgs('标题')[1] === '+create', 'feishu overwrite args')
    const imgRel = store.addDocImage(doc.meta.id, 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'shot')
    check(fs.existsSync(path.join(store.root, 'docs', doc.meta.id, imgRel)) && imgRel.startsWith('assets/'), 'doc image asset')
    // 混搭提示词与 writer 字段（原生 ProtoMeta.writer）
    const mixed = store.createPrototype({
      title: '自检混搭',
      platform: 'web',
      styleSlug: style?.meta.slug ?? '',
      requirement: '做一个定价页',
      writer: 'api',
      mixNote: '## 混搭（在主风格基础上只替换下面这些部分，其余全部按主风格）\n- 配色用另一套风格'
    })
    const mixedMeta = JSON.parse(fs.readFileSync(path.join(store.root, 'prototypes', mixed.meta.id, 'meta.json'), 'utf8'))
    check(mixedMeta.writer === 'api', 'prototype writer written')
    const mixedPrompt = fs.readFileSync(path.join(store.root, 'prototypes', mixed.meta.id, 'prompt.md'), 'utf8')
    check(mixedPrompt.includes('## 混搭（在主风格基础上只替换下面这些部分，其余全部按主风格）'), 'mix note in prompt')
    check(mixedPrompt.indexOf('## 混搭') > mixedPrompt.indexOf('## 初始需求'), 'mix note after requirement')
    const plainProto = store.createPrototype({ title: '自检无混搭', platform: 'web', styleSlug: style?.meta.slug ?? '', requirement: '做一个首页' })
    const plainMeta = JSON.parse(fs.readFileSync(path.join(store.root, 'prototypes', plainProto.meta.id, 'meta.json'), 'utf8'))
    check(!('writer' in plainMeta), 'prototype writer omitted when empty')
    check(!fs.readFileSync(path.join(store.root, 'prototypes', plainProto.meta.id, 'prompt.md'), 'utf8').includes('## 混搭'), 'no mix note by default')
    // 删除可撤销
    const token = store.deletePrototype(proto.meta.id)
    check(!!token && !store.prototypes().some((p) => p.meta.id === proto.meta.id), 'delete staged')
    check(store.restoreDelete(token!) && store.prototypes().some((p) => p.meta.id === proto.meta.id), 'delete undo')
    // 导入 Markdown
    const mdDir = fs.mkdtempSync(path.join(app.getPath('temp'), 'sd-selftest-'))
    fs.writeFileSync(path.join(mdDir, 'a.md'), '# 导入测试\n\n![图](img/x.png)\n')
    fs.mkdirSync(path.join(mdDir, 'img'))
    fs.writeFileSync(path.join(mdDir, 'img', 'x.png'), 'png')
    const imported = store.importMarkdownDocs([path.join(mdDir, 'a.md')])
    check(imported.length === 1 && imported[0].meta.title === '导入测试', 'import markdown')
    check(fs.existsSync(path.join(store.root, 'docs', imported[0]?.meta.id ?? '-', 'img', 'x.png')), 'import copies assets')
    // 改文字：同一原文按出现顺序定位
    const applied = applyTextEdits('<p>登录</p><p>登录</p><b>A &amp; B</b>', [{ orig: '登录', now: '注册', k: 1 }, { orig: 'A & B', now: 'A & C', k: 0 }])
    check(applied.html === '<p>登录</p><p>注册</p><b>A &amp; C</b>' && applied.applied === 2, 'text edit apply')
    const finish = () => {
      console.log(process.exitCode ? 'SELFTEST FAILED' : 'SELFTEST OK', proto.meta.id, doc.meta.id, 'styles', store.styles().length, 'elements', store.elements().length, 'templates', store.templates().length)
      app.quit()
    }
    // 飞书试运行：只在 SPACEDESIGN_FEISHU_DRYRUN=1 时跑，绝不真建云文档
    if (process.env.SPACEDESIGN_FEISHU_DRYRUN === '1') {
      void runFeishu('# 飞书自检\n\n正文', '飞书自检', { dryRun: true, existingURL: 'https://space.feishu.cn/docx/existing' })
        .then((r) => { check(!!r.dryRunOutput && !r.url, 'feishu dryrun'); finish() })
        .catch((err) => { console.error('SELFTEST FAIL', 'feishu dryrun', err); process.exitCode = 1; finish() })
      return
    }
    finish()
    return
  }

  registerProtocol()
  buildMenu()
  registerIPC()
  createWindow()
  watchStoreDirectories()
  void setupBrowserPlugin()
  void store.flushAllDeletes(moveToTrash)
  void license.verifyOnline()
  scheduleUpdateChecks()
  startAnalytics({ isPro: () => license.isPro })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

const GENERATE_SYSTEM = `你是资深的产品设计师和前端工程师。按用户给的需求和风格卡，做一个能点击的高保真交互原型。
要求：
- 只输出一个完整的单文件 HTML（<!DOCTYPE html> 开头），内联 CSS 与 SVG，交互用原生 JS，不引入外部构建工具和外链脚本。
- 严格沿用风格卡里的颜色、字体、圆角、间距和组件样式。
- 内容要具体真实，不写占位的「Lorem ipsum」，不使用 Emoji。
- 除了 HTML 不输出任何解释。`

/** 从模型回复里取出 HTML：优先 html 代码块，其次 <!DOCTYPE 到 </html> */
function extractHTML(raw: string): string | null {
  const block = raw.match(/```(?:html)?\s*\n([\s\S]*?)```/i)?.[1]
  const text = block && /<html|<!doctype/i.test(block) ? block : raw
  const start = text.search(/<!doctype html|<html/i)
  if (start < 0) return null
  const endIdx = text.toLowerCase().lastIndexOf('</html>')
  return (endIdx > start ? text.slice(start, endIdx + 7) : text.slice(start)).trim()
}
