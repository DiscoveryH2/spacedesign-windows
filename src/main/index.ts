import { app, BrowserWindow, Menu, clipboard, ipcMain, protocol, shell } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { Store } from './store'
import { StyleShots } from './shots'
import { startMcpServer } from './mcp'
import type { BootInfo } from '../shared/types'

protocol.registerSchemesAsPrivileged([
  { scheme: 'sd', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
])

let store: Store
let shots: StyleShots
let win: BrowserWindow | null = null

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
      const abs = path.join(store.root, rel)
      if (abs !== store.root && !abs.startsWith(store.root + path.sep)) {
        return new Response('Forbidden', { status: 403 })
      }
      const data = await fs.promises.readFile(abs)
      return new Response(new Uint8Array(data), { headers: { 'content-type': mimeOf(abs) } })
    } catch {
      return new Response('Not found', { status: 404 })
    }
  })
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
  win = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1040,
    minHeight: 680,
    backgroundColor: '#F9F8F6',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true
    }
  })

  win.once('ready-to-show', () => win?.show())

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) win.loadURL(devUrl)
  else win.loadFile(path.join(__dirname, '../renderer/index.html'))

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })

  const shotDir = process.env.SD_SHOT_DIR
  if (shotDir) {
    const delay = Number(process.env.SD_SHOT_DELAY ?? '4500')
    setTimeout(async () => {
      try {
        const image = await win!.webContents.capturePage()
        fs.mkdirSync(shotDir, { recursive: true })
        fs.writeFileSync(path.join(shotDir, `shot-${Date.now()}.png`), image.toPNG())
      } catch (error) {
        console.error('shot failed', error)
      }
      if (process.env.SD_SHOT_QUIT !== '0') app.quit()
    }, delay)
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

  ipcMain.handle('styles:list', () => store.styles())
  ipcMain.handle('styles:shot', (_e, slug: string) => {
    const style = store.styles().find((s) => s.meta.slug === slug)
    if (!style) return null
    return shots.shot(slug, path.join(store.root, 'styles', slug, 'preview.html'), style.meta.platform)
  })
  ipcMain.handle('prototypes:list', () => store.prototypes())
  ipcMain.handle('prototypes:create', (_e, input) => store.createPrototype(input))
  ipcMain.handle('docs:list', () => store.docs())
  ipcMain.handle('docs:templates', () => store.templates())
  ipcMain.handle('docs:create', (_e, input) => store.createDoc(input))
  ipcMain.handle('library:elements', () => store.elements())
  ipcMain.handle('library:inspirations', () => store.inspirations())
  ipcMain.handle('feed:load', () => store.feed())
  ipcMain.handle('favorites:get', () => store.favorites())
  ipcMain.handle('favorites:toggle', (_e, slug: string) => store.toggleFavorite(slug))
  ipcMain.handle('stars:get', () => store.stars())
  ipcMain.handle('stars:refresh', () => store.refreshStars())
  ipcMain.handle('clipboard:write', (_e, text: string) => clipboard.writeText(text))
  ipcMain.handle('shell:open-external', (_e, url: string) => shell.openExternal(url))
  ipcMain.handle('shell:open-path', (_e, target: string) => shell.openPath(path.join(store.root, target)))
}

app.whenReady().then(() => {
  store = new Store()
  shots = new StyleShots(store.root)

  if (process.argv.includes('--mcp') || process.env.SD_MCP === '1') {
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
    console.log('SELFTEST OK', proto.meta.id, doc.meta.id, 'styles', store.styles().length, 'elements', store.elements().length)
    app.quit()
    return
  }
  registerProtocol()
  buildMenu()
  registerIPC()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
