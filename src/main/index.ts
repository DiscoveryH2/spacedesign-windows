import { app, BrowserWindow, Menu, clipboard, ipcMain, nativeTheme, protocol, shell } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { Store } from './store'
import { StyleShots } from './shots'
import { startMcpServer } from './mcp'
import { listAgents, connectAgent, disconnectAgent } from './agents'
import { LicenseService } from './license'
import { InsightService } from './insight'
import { openForkBrowser, pickForkFiles, readForkFilePaths } from './fork'
import { extractFromLocalFile, openStyleExtractBrowser, pickExtractFile } from './extract'
import type { AIConfigInput, AIProvider, BootInfo, FeedItem, ForkSourceInput, Platform, StoreChangeKind } from '../shared/types'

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
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu' },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' }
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

function registerIPC(): void {
  ipcMain.handle('app:boot', (): BootInfo => ({
    root: store.root,
    version: app.getVersion(),
    platform: process.platform,
    route: process.env.SD_ROUTE ?? '',
    themes: 'light',
    theme: process.env.SD_THEME ?? ''
  }))

  ipcMain.handle('app:set-theme', (_e, theme: string) => {
    if (theme === 'dark' || theme === 'light' || theme === 'system') {
      nativeTheme.themeSource = theme
    }
  })

  ipcMain.handle('styles:list', () => store.styles())
  ipcMain.handle('styles:shot', (_e, slug: string) => {
    const info = store.stylePreviewInfo(slug)
    if (!info) return null
    return shots.shot(slug, info.file, info.platform)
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
  ipcMain.handle('styles:delete', (_e, slug: string) => store.deleteStyle(slug))

  ipcMain.handle('prototypes:list', () => store.prototypes())
  ipcMain.handle('prototypes:create', (_e, input) => {
    if (!license.canUse('prototype')) throw new Error('PAYWALL_REQUIRED:prototype')
    const item = store.createPrototype(input)
    license.recordUse('prototype')
    return item
  })
  ipcMain.handle('prototypes:rename', (_e, id: string, title: string) => store.renamePrototype(id, title))
  ipcMain.handle('prototypes:delete', (_e, id: string) => store.deletePrototype(id))
  ipcMain.handle('prototypes:revision', (_e, id: string, instruction: string) => store.appendPrototypeRevision(id, instruction))
  ipcMain.handle('fork:pick-files', (_e, kind: 'image' | 'html') => pickForkFiles(win, kind))
  ipcMain.handle('fork:read-paths', (_e, paths: string[]) => readForkFilePaths(Array.isArray(paths) ? paths : []))
  ipcMain.handle('fork:open-browser', (_e, url: string) => {
    openForkBrowser(win, url, (source: ForkSourceInput) => {
      if (win && !win.isDestroyed()) {
        win.webContents.send('fork:captured', source)
      }
    })
  })
  ipcMain.handle('fork:create', (_e, input) => {
    if (!license.canUse('prototype')) throw new Error('PAYWALL_REQUIRED:prototype')
    const item = store.createForkPrototype(input)
    license.recordUse('prototype')
    return item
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
  ipcMain.handle('docs:delete', (_e, id: string) => store.deleteDoc(id))
  ipcMain.handle('templates:create', (_e, input) => store.createTemplate(input))
  ipcMain.handle('templates:delete', (_e, slug: string) => store.deleteTemplate(slug))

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
})

app.whenReady().then(() => {
  store = new Store()
  shots = new StyleShots(store.root)
  license = new LicenseService(store.root)
  insights = new InsightService(store.root)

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
    console.log('SELFTEST OK', proto.meta.id, doc.meta.id, 'styles', store.styles().length, 'elements', store.elements().length, 'templates', store.templates().length)
    app.quit()
    return
  }

  registerProtocol()
  buildMenu()
  registerIPC()
  createWindow()
  watchStoreDirectories()
  void license.verifyOnline()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
