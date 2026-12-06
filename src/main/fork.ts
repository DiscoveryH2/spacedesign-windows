import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { BrowserWindow, WebContentsView, dialog, ipcMain } from 'electron'
import type { ForkSourceInput } from '../shared/types'

let forkWin: BrowserWindow | null = null
let activeCaptureCallback: ((source: ForkSourceInput) => void) | null = null
let toolbarView: WebContentsView | null = null
let pageView: WebContentsView | null = null
let forkIpcRegistered = false

function normalizeUrl(raw: string): string {
  const s = String(raw || '').trim()
  if (!s) return 'https://spacedesign.art/'
  if (/^https?:\/\//i.test(s)) return s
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
  <button id="capture" class="primary">加入这一页</button>
  <span id="status" class="status"></span>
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
    urlInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    capBtn.onclick = async () => {
      capBtn.disabled = true;
      statusEl.textContent = '采集中…';
      try {
        const ok = await ipcRenderer.invoke('fork-win:capture');
        statusEl.textContent = ok ? '已加入' : '采集失败';
      } catch {
        statusEl.textContent = '采集失败';
      } finally {
        capBtn.disabled = false;
        setTimeout(() => { statusEl.textContent = ''; }, 1800);
      }
    };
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

  ipcMain.handle('fork-win:capture', async () => {
    if (!pageView || !activeCaptureCallback) return false
    const wc = pageView.webContents
    const url = wc.getURL()
    const title = wc.getTitle() || (() => { try { return new URL(url).hostname } catch { return '网页页面' } })()
    const [shot, html] = await Promise.all([
      wc.capturePage().then((img) => img.toDataURL()).catch(() => ''),
      wc.executeJavaScript('document.documentElement ? document.documentElement.outerHTML : ""', true).catch(() => '')
    ])
    activeCaptureCallback({
      id: crypto.randomUUID(),
      kind: 'web',
      title,
      url,
      html: typeof html === 'string' ? html : '',
      shotDataUrl: shot
    })
    return true
  })
}

export function openForkBrowser(parent: BrowserWindow | null, initialUrl: string, onCaptured: (source: ForkSourceInput) => void): void {
  ensureForkWindowIpc()
  activeCaptureCallback = onCaptured
  const targetUrl = normalizeUrl(initialUrl)

  if (forkWin && !forkWin.isDestroyed() && pageView) {
    forkWin.focus()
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

export async function pickForkFiles(parent: BrowserWindow | null, kind: 'image' | 'html'): Promise<ForkSourceInput[]> {
  const filters = kind === 'image'
    ? [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]
    : [{ name: 'HTML 文件', extensions: ['html', 'htm'] }]

  const res = await dialog.showOpenDialog(parent ?? undefined as any, {
    title: kind === 'image' ? '选择参考截图' : '选择 HTML 文件',
    properties: ['openFile', 'multiSelections'],
    filters
  })
  if (res.canceled || res.filePaths.length === 0) return []
  return readForkFilePaths(res.filePaths)
}

export function readForkFilePaths(filePaths: string[]): ForkSourceInput[] {
  const out: ForkSourceInput[] = []
  for (const fp of filePaths) {
    try {
      if (!fs.existsSync(fp) || !fs.statSync(fp).isFile()) continue
      const ext = path.extname(fp).toLowerCase()
      const base = path.basename(fp, ext)
      if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
        const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg'
        const b64 = fs.readFileSync(fp).toString('base64')
        out.push({
          id: crypto.randomUUID(),
          kind: 'image',
          title: base,
          filePath: fp,
          shotDataUrl: `data:${mime};base64,${b64}`
        })
      } else if (ext === '.html' || ext === '.htm') {
        const html = fs.readFileSync(fp, 'utf8')
        const m = html.match(/<title[^>]*>([^<]+)<\/title>/i)
        out.push({
          id: crypto.randomUUID(),
          kind: 'html',
          title: m?.[1]?.trim() || base,
          filePath: fp,
          html
        })
      }
    } catch {}
  }
  return out
}
