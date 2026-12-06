import fs from 'node:fs'
import path from 'node:path'
import { BrowserWindow, WebContentsView, dialog, ipcMain } from 'electron'
import type { Platform } from '../shared/types'

export interface ExtractedWebPayload {
  title: string
  url: string
  platform: Platform
  palette: string[]
  fonts: string[]
  radii: string[]
  bg: string
  surface: string
  text: string
  textSecondary: string
  border: string
  primary: string
  html: string
  shotDataUrl: string
}

let extractWin: BrowserWindow | null = null
let toolbarView: WebContentsView | null = null
let pageView: WebContentsView | null = null
let activeCallback: ((payload: ExtractedWebPayload) => void) | null = null
let extractIpcReady = false

function normalizeUrl(raw: string): string {
  const s = String(raw || '').trim()
  if (!s) return 'https://linear.app/'
  if (/^https?:\/\//i.test(s)) return s
  return 'https://' + s
}

const SAMPLE_SCRIPT = `(() => {
  const toHex = (raw) => {
    if (!raw) return null;
    const m = raw.match(/rgba?\\(\\s*(\\d+)\\s*,\\s*(\\d+)\\s*,\\s*(\\d+)(?:\\s*,\\s*([\\d.]+))?\\s*\\)/i);
    if (!m) return null;
    if (m[4] !== undefined && parseFloat(m[4]) < 0.08) return null;
    const h = (n) => Math.max(0, Math.min(255, parseInt(n, 10))).toString(16).padStart(2, '0');
    return ('#' + h(m[1]) + h(m[2]) + h(m[3])).toUpperCase();
  };
  const isNeutral = (hex) => {
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return Math.max(r, g, b) - Math.min(r, g, b) < 22;
  };
  const bgMap = new Map(), fgMap = new Map(), borderMap = new Map(), accentMap = new Map(), fontMap = new Map(), radiusMap = new Map();
  const inc = (m, k, w = 1) => { if (k) m.set(k, (m.get(k) || 0) + w); };
  const bodyCs = getComputedStyle(document.body || document.documentElement);
  const bodyBg = toHex(bodyCs.backgroundColor) || toHex(getComputedStyle(document.documentElement).backgroundColor) || '#FFFFFF';
  const bodyFg = toHex(bodyCs.color) || '#1F1E1D';
  const els = [...document.querySelectorAll('body, header, nav, main, section, article, aside, div, a, button, h1, h2, h3, p, input, span')].slice(0, 420);
  for (const el of els) {
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) continue;
    const cs = getComputedStyle(el);
    const bg = toHex(cs.backgroundColor);
    const fg = toHex(cs.color);
    const bd = cs.borderTopWidth !== '0px' ? toHex(cs.borderTopColor) : null;
    const area = Math.min(rect.width * rect.height, 400000) / 1000;
    if (bg) {
      inc(bgMap, bg, area);
      if (!isNeutral(bg)) inc(accentMap, bg, el.tagName === 'BUTTON' || el.tagName === 'A' ? 30 : 6);
    }
    if (fg) {
      inc(fgMap, fg, 2);
      if (!isNeutral(fg)) inc(accentMap, fg, 5);
    }
    if (bd) inc(borderMap, bd, 2);
    const ff = (cs.fontFamily || '').split(',')[0].replace(/['"]/g, '').trim();
    if (ff) inc(fontMap, ff, 1);
    const rad = cs.borderRadius;
    if (rad && rad !== '0px' && !rad.includes('%') && !rad.includes(' ')) inc(radiusMap, rad, 1);
  }
  const top = (m, n = 6) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map((x) => x[0]);
  const bgs = top(bgMap, 5);
  const fgs = top(fgMap, 4);
  const accents = top(accentMap, 4);
  const borders = top(borderMap, 3);
  const primary = accents[0] || fgs[0] || '#1F1E1D';
  const surface = bgs.find((c) => c !== bodyBg) || bodyBg;
  const textSecondary = fgs.find((c) => c !== bodyFg) || '#6E6C66';
  const border = borders[0] || '#E6E3DD';
  const palette = [...new Set([primary, bodyBg, surface, bodyFg, border, ...accents])].slice(0, 6);
  const width = window.innerWidth || 1280;
  return {
    platform: width < 560 ? 'app' : 'web',
    bg: bodyBg,
    surface,
    text: bodyFg,
    textSecondary,
    border,
    primary,
    palette,
    fonts: top(fontMap, 4),
    radii: top(radiusMap, 4),
    html: document.documentElement ? document.documentElement.outerHTML : ''
  };
})()`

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
input { flex: 1; min-width: 120px; height: 30px; border-radius: 8px; border: 1px solid #e6e3dd; background: #fff; padding: 0 10px; font: 400 12px/1 Consolas,"SF Mono",monospace; color: #1f1e1d; outline: none; }
.status { font-size: 11.5px; color: #10a37f; white-space: nowrap; }
</style></head>
<body>
  <button id="back" title="后退">←</button>
  <button id="fwd" title="前进">→</button>
  <button id="reload" title="刷新">↻</button>
  <input id="url" value="${escaped}" placeholder="输入网址后回车..." />
  <button id="go">前往</button>
  <button id="extract" class="primary">提取这一页风格</button>
  <span id="status" class="status"></span>
  <script>
    const { ipcRenderer } = require('electron');
    const urlInput = document.getElementById('url');
    const statusEl = document.getElementById('status');
    const btn = document.getElementById('extract');
    document.getElementById('back').onclick = () => ipcRenderer.send('extract-win:nav', 'back');
    document.getElementById('fwd').onclick = () => ipcRenderer.send('extract-win:nav', 'forward');
    document.getElementById('reload').onclick = () => ipcRenderer.send('extract-win:nav', 'reload');
    const go = () => ipcRenderer.send('extract-win:go', urlInput.value);
    document.getElementById('go').onclick = go;
    urlInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    btn.onclick = async () => {
      btn.disabled = true;
      statusEl.textContent = '采样中…';
      try {
        const ok = await ipcRenderer.invoke('extract-win:run');
        statusEl.textContent = ok ? '已提取风格卡' : '提取失败';
      } catch {
        statusEl.textContent = '提取失败';
      } finally {
        btn.disabled = false;
        setTimeout(() => { statusEl.textContent = ''; }, 2000);
      }
    };
    ipcRenderer.on('extract-win:url', (_e, nextUrl) => {
      if (document.activeElement !== urlInput) urlInput.value = nextUrl;
    });
  </script>
</body></html>`
}

function ensureExtractIpc(): void {
  if (extractIpcReady) return
  extractIpcReady = true

  ipcMain.on('extract-win:nav', (_e, action: string) => {
    if (!pageView) return
    const wc = pageView.webContents
    if (action === 'back' && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack()
    else if (action === 'forward' && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward()
    else if (action === 'reload') wc.reload()
  })

  ipcMain.on('extract-win:go', (_e, rawUrl: string) => {
    if (!pageView) return
    void pageView.webContents.loadURL(normalizeUrl(rawUrl))
  })

  ipcMain.handle('extract-win:run', async () => {
    if (!pageView || !activeCallback) return false
    const wc = pageView.webContents
    const url = wc.getURL()
    const title = wc.getTitle() || (() => { try { return new URL(url).hostname } catch { return '提取风格' } })()
    const [shotDataUrl, sample] = await Promise.all([
      wc.capturePage().then((img) => img.toDataURL()).catch(() => ''),
      wc.executeJavaScript(SAMPLE_SCRIPT, true).catch(() => null)
    ])
    if (!sample) return false
    activeCallback({
      title,
      url,
      platform: sample.platform === 'app' ? 'app' : 'web',
      palette: Array.isArray(sample.palette) ? sample.palette : ['#1F1E1D', '#FFFFFF'],
      fonts: Array.isArray(sample.fonts) ? sample.fonts : ['system-ui'],
      radii: Array.isArray(sample.radii) ? sample.radii : ['8px'],
      bg: sample.bg || '#FFFFFF',
      surface: sample.surface || '#FFFFFF',
      text: sample.text || '#1F1E1D',
      textSecondary: sample.textSecondary || '#6E6C66',
      border: sample.border || '#E6E3DD',
      primary: sample.primary || '#1F1E1D',
      html: typeof sample.html === 'string' ? sample.html : '',
      shotDataUrl
    })
    return true
  })
}

export function openStyleExtractBrowser(parent: BrowserWindow | null, initialUrl: string, onExtracted: (payload: ExtractedWebPayload) => void): void {
  ensureExtractIpc()
  activeCallback = onExtracted
  const targetUrl = normalizeUrl(initialUrl)

  if (extractWin && !extractWin.isDestroyed() && pageView) {
    extractWin.focus()
    void pageView.webContents.loadURL(targetUrl)
    return
  }

  extractWin = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 840,
    minHeight: 560,
    parent: parent ?? undefined,
    title: 'SpaceDesign 网页风格提取',
    backgroundColor: '#F9F8F6'
  })

  toolbarView = new WebContentsView({
    webPreferences: { nodeIntegration: true, contextIsolation: false }
  })
  pageView = new WebContentsView({
    webPreferences: { partition: 'persist:fork-browser', sandbox: true, contextIsolation: true }
  })

  extractWin.contentView.addChildView(toolbarView)
  extractWin.contentView.addChildView(pageView)

  const layout = () => {
    if (!extractWin || extractWin.isDestroyed() || !toolbarView || !pageView) return
    const [w, h] = extractWin.getContentSize()
    toolbarView.setBounds({ x: 0, y: 0, width: w, height: 48 })
    pageView.setBounds({ x: 0, y: 48, width: w, height: Math.max(0, h - 48) })
  }
  layout()
  extractWin.on('resize', layout)

  const syncUrl = () => {
    if (!toolbarView || !pageView) return
    toolbarView.webContents.send('extract-win:url', pageView.webContents.getURL())
  }
  pageView.webContents.on('did-navigate', syncUrl)
  pageView.webContents.on('did-navigate-in-page', syncUrl)
  pageView.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) void pageView?.webContents.loadURL(url)
    return { action: 'deny' }
  })

  extractWin.on('closed', () => {
    extractWin = null
    toolbarView = null
    pageView = null
  })

  void toolbarView.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(toolbarHtml(targetUrl)))
  void pageView.webContents.loadURL(targetUrl)
}

export async function pickExtractFile(parent: BrowserWindow | null, kind: 'image' | 'html'): Promise<string | null> {
  const filters = kind === 'image'
    ? [{ name: '截图', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]
    : [{ name: 'HTML 文件', extensions: ['html', 'htm'] }]
  const res = await dialog.showOpenDialog(parent ?? undefined as any, {
    title: kind === 'image' ? '选择参考截图提取风格' : '选择本地 HTML 提取风格',
    properties: ['openFile'],
    filters
  })
  if (res.canceled || res.filePaths.length === 0) return null
  return res.filePaths[0]
}

export function extractFromLocalFile(filePath: string): { kind: 'image' | 'html'; title: string; html?: string; shotDataUrl?: string; palette: string[]; fonts: string[] } {
  const ext = path.extname(filePath).toLowerCase()
  const base = path.basename(filePath, ext)
  if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg'
    const b64 = fs.readFileSync(filePath).toString('base64')
    return { kind: 'image', title: base, shotDataUrl: `data:${mime};base64,${b64}`, palette: ['#1F1E1D', '#F9F8F6', '#FFFFFF', '#E6E3DD'], fonts: ['system-ui'] }
  }
  const html = fs.readFileSync(filePath, 'utf8')
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i)
  const hexes = [...new Set([...html.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => m[0].toUpperCase()))].slice(0, 6)
  const fontMatch = html.match(/font-family\s*:\s*([^;}{]+)/i)
  const fonts = fontMatch ? fontMatch[1].split(',').map((s) => s.replace(/['"]/g, '').trim()).filter(Boolean).slice(0, 3) : ['system-ui']
  return {
    kind: 'html',
    title: titleMatch?.[1]?.trim() || base,
    html,
    palette: hexes.length ? hexes : ['#1F1E1D', '#FFFFFF', '#F9F8F6', '#E6E3DD'],
    fonts
  }
}
