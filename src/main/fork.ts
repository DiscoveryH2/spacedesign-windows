import fs from 'node:fs'
import path from 'node:path'
import { BrowserWindow, WebContentsView, dialog, ipcMain, nativeImage } from 'electron'
import { PAGE_FULL_SNAPSHOT_BODY } from './snapshot'

/** 加进来的一页：shot 是 PNG，page 是页面 HTML */
export interface ForkCapture {
  kind: 'web' | 'screenshot' | 'html'
  title: string
  url?: string
  shotPng?: Buffer
  pageHTML?: string
}

let forkWin: BrowserWindow | null = null
/** 收下一页，返回现在一共收集了几页 */
let activeCaptureCallback: ((capture: ForkCapture) => number) | null = null
let stagedCount = 0
let toolbarView: WebContentsView | null = null
let pageView: WebContentsView | null = null
let forkIpcRegistered = false

function normalizeUrl(raw: string): string {
  const s = String(raw || '').trim()
  if (!s) return 'https://spacedesign.art/'
  if (/^(https?|file):\/\//i.test(s)) return s
  return 'https://' + s
}

function toolbarHtml(initialUrl: string): string {
  const escaped = initialUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { height: 48px; padding: 0 12px; display: flex; align-items: center; gap: 8px; background: #f9f8f6; border-bottom: 1px solid #e6e3dd; font: 500 12.5px/1 "Segoe UI","Microsoft YaHei","PingFang SC",sans-serif; color: #1f1e1d; user-select: none; }
button { appearance: none; height: 30px; border-radius: 8px; border: 1px solid #e6e3dd; background: #fff; color: #1f1e1d; font: 500 12px/1 inherit; padding: 0 10px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; }
button:hover { background: #f1efeb; }
button:disabled { opacity: 0.4; cursor: default; }
button.primary { background: #1f1e1d; border-color: #1f1e1d; color: #fff; padding: 0 14px; font-weight: 600; }
button.primary:hover { opacity: 0.9; background: #1f1e1d; }
input { flex: 1; min-width: 120px; height: 30px; border-radius: 8px; border: 1px solid #e6e3dd; background: #fff; padding: 0 10px; font: 400 12px/1 Consolas,"SF Mono",monospace; color: #1f1e1d; outline: none; }
input:focus { border-color: #9c9a93; }
.status { font-size: 11.5px; color: #10a37f; white-space: nowrap; }
</style></head>
<body>
  <button id="back" title="后退">←</button>
  <button id="fwd" title="前进">→</button>
  <button id="reload" title="刷新">↻</button>
  <input id="url" value="${escaped}" placeholder="输入网址后回车..." />
  <button id="go">前往</button>
  <span id="status" class="status"></span>
  <button id="capture">加入这一页</button>
  <button id="done" class="primary">完成</button>
  <script>
    const { ipcRenderer } = require('electron');
    const urlInput = document.getElementById('url');
    const statusEl = document.getElementById('status');
    const capBtn = document.getElementById('capture');
    document.getElementById('back').onclick = () => ipcRenderer.send('fork-win:nav', 'back');
    document.getElementById('fwd').onclick = () => ipcRenderer.send('fork-win:nav', 'forward');
    document.getElementById('reload').onclick = () => ipcRenderer.send('fork-win:nav', 'reload');
    const go = () => ipcRenderer.send('fork-win:go', urlInput.value);
    document.getElementById('go').onclick = go;
    document.getElementById('done').onclick = () => ipcRenderer.send('fork-win:done');
    const showCount = (n) => { statusEl.textContent = n > 0 ? '已加入 ' + n + ' 页' : '需要登录的先登录，逛到要复刻的页面点右边'; };
    urlInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    capBtn.onclick = async () => {
      capBtn.disabled = true;
      statusEl.textContent = '正在加入…';
      try {
        const n = await ipcRenderer.invoke('fork-win:capture');
        if (n > 0) showCount(n); else statusEl.textContent = '加入失败，等页面加载完再试';
      } catch {
        statusEl.textContent = '加入失败，等页面加载完再试';
      } finally {
        capBtn.disabled = false;
      }
    };
    ipcRenderer.on('fork-win:count', (_e, n) => showCount(n));
    ipcRenderer.on('fork-win:url', (_e, nextUrl) => {
      if (document.activeElement !== urlInput) urlInput.value = nextUrl;
    });
  </script>
</body></html>`
}

function ensureForkWindowIpc(): void {
  if (forkIpcRegistered) return
  forkIpcRegistered = true

  ipcMain.on('fork-win:nav', (_e, action: string) => {
    if (!pageView) return
    const wc = pageView.webContents
    if (action === 'back' && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack()
    else if (action === 'forward' && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward()
    else if (action === 'reload') wc.reload()
  })

  ipcMain.on('fork-win:go', (_e, rawUrl: string) => {
    if (!pageView) return
    void pageView.webContents.loadURL(normalizeUrl(rawUrl))
  })

  ipcMain.on('fork-win:done', () => {
    if (forkWin && !forkWin.isDestroyed()) forkWin.close()
  })

  ipcMain.handle('fork-win:capture', async () => {
    if (!pageView || !activeCaptureCallback) return 0
    const wc = pageView.webContents
    const url = wc.getURL()
    const title = (wc.getTitle() || (() => { try { return new URL(url).hostname } catch { return '' } })()).trim()
    const [shot, full] = await Promise.all([
      wc.capturePage().then((img) => img.toPNG()).catch(() => null),
      wc.executeJavaScript(`(async () => {\n${PAGE_FULL_SNAPSHOT_BODY}\n})()`, true).catch(() => '')
    ])
    if (!shot && !full) return 0
    stagedCount = activeCaptureCallback({
      kind: 'web',
      title,
      url,
      ...(shot ? { shotPng: shot } : {}),
      ...(typeof full === 'string' && full ? { pageHTML: full } : {})
    })
    return stagedCount
  })
}

export function openForkBrowser(parent: BrowserWindow | null, initialUrl: string, count: number, onCaptured: (capture: ForkCapture) => number): void {
  ensureForkWindowIpc()
  activeCaptureCallback = onCaptured
  stagedCount = count
  const targetUrl = normalizeUrl(initialUrl)

  if (forkWin && !forkWin.isDestroyed() && pageView) {
    forkWin.focus()
    toolbarView?.webContents.send('fork-win:count', stagedCount)
    void pageView.webContents.loadURL(targetUrl)
    return
  }

  forkWin = new BrowserWindow({
    width: 1220,
    height: 820,
    minWidth: 840,
    minHeight: 560,
    parent: parent ?? undefined,
    title: 'SpaceDesign 网页采集',
    backgroundColor: '#F9F8F6'
  })

  toolbarView = new WebContentsView({
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  })
  pageView = new WebContentsView({
    webPreferences: {
      partition: 'persist:fork-browser',
      sandbox: true,
      contextIsolation: true
    }
  })

  forkWin.contentView.addChildView(toolbarView)
  forkWin.contentView.addChildView(pageView)

  const layout = () => {
    if (!forkWin || forkWin.isDestroyed() || !toolbarView || !pageView) return
    const [w, h] = forkWin.getContentSize()
    const barH = 48
    toolbarView.setBounds({ x: 0, y: 0, width: w, height: barH })
    pageView.setBounds({ x: 0, y: barH, width: w, height: Math.max(0, h - barH) })
  }
  layout()
  forkWin.on('resize', layout)

  const syncUrl = () => {
    if (!toolbarView || !pageView) return
    toolbarView.webContents.send('fork-win:url', pageView.webContents.getURL())
  }
  toolbarView.webContents.on('did-finish-load', () => toolbarView?.webContents.send('fork-win:count', stagedCount))
  pageView.webContents.on('did-navigate', syncUrl)
  pageView.webContents.on('did-navigate-in-page', syncUrl)
  pageView.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) void pageView?.webContents.loadURL(url)
    return { action: 'deny' }
  })

  forkWin.on('closed', () => {
    forkWin = null
    toolbarView = null
    pageView = null
  })

  void toolbarView.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(toolbarHtml(targetUrl)))
  void pageView.webContents.loadURL(targetUrl)
}

export async function pickForkFiles(parent: BrowserWindow | null, kind: 'image' | 'html'): Promise<string[]> {
  const filters = kind === 'image'
    ? [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]
    : [{ name: 'HTML 文件', extensions: ['html', 'htm'] }]
  const res = await dialog.showOpenDialog(parent ?? undefined as any, {
    title: kind === 'image' ? '选择参考截图' : '选择 HTML 文件',
    buttonLabel: '添加',
    properties: ['openFile', 'multiSelections'],
    filters
  })
  return res.canceled ? [] : res.filePaths
}

/** 截图或 HTML 文件，每个文件算一页；图片统一转成 PNG */
export function readForkFiles(filePaths: string[]): ForkCapture[] {
  const out: ForkCapture[] = []
  for (const fp of filePaths) {
    try {
      if (!fs.existsSync(fp) || !fs.statSync(fp).isFile()) continue
      const ext = path.extname(fp).toLowerCase()
      const base = path.basename(fp, ext)
      if (['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) {
        const img = nativeImage.createFromPath(fp)
        const png = img.isEmpty() ? (ext === '.png' ? fs.readFileSync(fp) : null) : img.toPNG()
        if (png) out.push({ kind: 'screenshot', title: base, shotPng: png })
      } else if (ext === '.html' || ext === '.htm') {
        out.push({ kind: 'html', title: base, pageHTML: fs.readFileSync(fp, 'utf8') })
      }
    } catch {}
  }
  return out
}
