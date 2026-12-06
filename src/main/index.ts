import { app, BrowserWindow, Menu, clipboard, dialog, ipcMain, nativeTheme, protocol, shell, type WebFrameMain } from 'electron'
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
import { isMac, modKeyLabel, moveToTrash, trashName } from './platform'
import { UpdateService } from './updater'
import { agentPushPrompt, agentSetupPrompt, enabledTargets, loadPushSettings, pushDoc, savePushSettings, splitTitle, targetTitle, viaAgent } from './docpush'
import { submitFeedback } from './feedback'
import { COMMENT_JS, EDIT_JS, addComment, applyTextEdits, clearComments, commentPrompt, deleteComment, listComments, textEditLog } from './designtools'
import type { AIConfigInput, AIProvider, BootInfo, DesignComment, DocPushSettings, DocPushTarget, FeedItem, Platform, StoreChangeKind, TextEdit } from '../shared/types'

// 两个平台都用 SpaceDesign 作为应用名：userData 落在 ~/Library/Application Support/SpaceDesign（macOS）
// 或 %APPDATA%\SpaceDesign（Windows），和 macOS 原生版的授权文件 entitlement.json 同一个位置
app.setName('SpaceDesign')

const isMcpMode = process.argv.includes('--mcp') || process.env.SD_MCP === '1'
const isAutomatedRun = isMcpMode || process.env.SD_SELFTEST === '1' || !!process.env.SD_SHOT_DIR

if (isMcpMode) {
  app.disableHardwareAcceleration()
  if (process.platform === 'darwin') app.dock?.hide()
}

if (!isAutomatedRun) {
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
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null)
    return
  }
  // macOS 菜单与原生版一致：⌘1 到 ⌘4 切换素材、风格、设计、文档，⌘, 打开设置，⌃⌘S 收起侧栏
  const go = (route: string) => () => win?.webContents.send('menu:navigate', route)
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
}

function createWindow(): void {
  const darkInitial = process.env.SD_THEME === 'dark'
  if (process.env.SD_THEME === 'dark' || process.env.SD_THEME === 'light') {
    nativeTheme.themeSource = process.env.SD_THEME
  }
  win = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1040,
    minHeight: 680,
    backgroundColor: darkInitial ? '#1F1E1D' : '#F9F8F6',
    show: false,
    // macOS：隐藏标题栏，红绿灯放进侧栏顶部；Windows 保留系统标题栏
    ...(isMac ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 16, y: 18 } } : {}),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true
    }
  })

  win.once('ready-to-show', () => win?.show())
  win.on('closed', () => { win = null })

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
  ipcMain.handle('app:boot', (): BootInfo => ({
    root: store.root,
    version: app.getVersion(),
    platform: process.platform,
    route: process.env.SD_ROUTE ?? '',
    themes: 'light',
    theme: process.env.SD_THEME ?? '',
    modKey: modKeyLabel,
    trashName
  }))

  ipcMain.handle('app:set-theme', (_e, theme: string) => {
    if (theme === 'dark' || theme === 'light' || theme === 'system') {
      nativeTheme.themeSource = theme
    }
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
  ipcMain.handle('license:activate', (_e, code: string) => license.activate(code))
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
  ipcMain.handle('update:check', (_e, force?: boolean) => updater.check(!!force))
  ipcMain.handle('update:download', () => updater.download())
  ipcMain.handle('update:cancel', () => updater.cancel())
  ipcMain.handle('update:install', () => updater.install())

  // MARK: 推送文档
  ipcMain.handle('push:settings', () => loadPushSettings())
  ipcMain.handle('push:save', (_e, next: DocPushSettings, url?: string) => savePushSettings(next, url))
  ipcMain.handle('push:targets', () => {
    const s = loadPushSettings()
    return enabledTargets(s).map((id) => ({ id, title: targetTitle(id, s), viaAgent: viaAgent(id, s) }))
  })
  ipcMain.handle('push:doc', async (_e, target: DocPushTarget, id: string) => {
    const file = docFile(id)
    const md = fs.readFileSync(file, 'utf8')
    if (!md.trim()) throw new Error('文档还是空的，写好再推送')
    return pushDoc(target, docTitle(id), md, file)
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
    console.log(process.exitCode ? 'SELFTEST FAILED' : 'SELFTEST OK', proto.meta.id, doc.meta.id, 'styles', store.styles().length, 'elements', store.elements().length, 'templates', store.templates().length)
    app.quit()
    return
  }

  registerProtocol()
  buildMenu()
  registerIPC()
  createWindow()
  watchStoreDirectories()
  void store.flushAllDeletes(moveToTrash)
  void license.verifyOnline()
  scheduleUpdateChecks()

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
