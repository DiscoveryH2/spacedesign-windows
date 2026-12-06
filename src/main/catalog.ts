// 远端素材清单同步：风格库、元素库、灵感 feed。
//
// 清单存在 <数据目录>/remote-catalog/manifest.json，带 ETag / Last-Modified，命中 304 就复用缓存。
// 启动后延迟几秒同步一次，之后每 2 小时、窗口获得焦点时（超过 120 秒才算过期）再同步；失败静默保留缓存。
// 风格只写 isBuiltIn=true 的内置卡，用户自建卡永不覆盖；下架的内置卡走 stageDelete（进废纸篓，不永久删除）。
// 清单结构对齐 space-design/Sources/SpaceProto/Services/RemoteCatalogStore.swift。
import fs from 'node:fs'
import path from 'node:path'
import { app, net } from 'electron'
import type { FeedItem, Platform, StyleMeta } from '../shared/types'

export const PRIMARY_MEDIA_BASE = 'https://media.spacedesign.art'
export const LEGACY_MEDIA_BASE = 'https://pub-325bddd3e16a47439141ff316ce3df95.r2.dev'
export const CATALOG_URL = `${PRIMARY_MEDIA_BASE}/catalog/manifest.json`
export const FEED_URL = `${PRIMARY_MEDIA_BASE}/feed.json`
const USER_AGENT = 'SpaceDesign/1.5'
const STALE_AFTER_MS = 120 * 1000
const AUTO_SYNC_MS = 2 * 60 * 60 * 1000
const START_DELAY_MS = 8000

/** 原生 BuiltInStyles.retiredSlugs 的兜底副本：离线首启也能藏掉早期下架卡 */
export const DEFAULT_RETIRED_STYLE_SLUGS = [
  'arco-design-web', 'tdesign-web', 'linear-dark-web', 'editorial-warm-web',
  'stripe-fintech-web', 'vercel-mono-web', 'supabase-dark-web',
  'tdesign-mobile-app', 'perplexity-ai-app', 'notion-notes-app', 'raycast-dark-app', 'arc-browser-app'
]

const KIND_TITLES: Record<string, string> = {
  palette: '配色', font: '字体', icon: '图标', motion: '动效', component: '组件'
}
const VALID_KINDS = new Set(Object.keys(KIND_TITLES))

export interface RemoteElementPalette {
  primary: string
  secondary: string
  background: string
  surface: string
  text: string
}

export interface RemoteElementFont {
  heading: string
  body: string
  importHTML: string
  previewFamily: string
  previewSerif: boolean
}

export interface RemoteStyleEntry {
  slug: string
  name: string
  subtitle: string
  platform: Platform
  sourceName: string
  sourceURL?: string
  license: string
  palette: string[]
  tags: string[]
  updatedAt: string
  designMDUrl: string
  previewUrl: string
  metaUrl?: string
}

export interface RemoteElementEntry {
  slug: string
  kind: string
  name: string
  summary: string
  sourceName: string
  sourceURL?: string
  license: string
  symbol: string
  guide: string[]
  snippet: string
  snippetLang?: string
  previewBody?: string
  headExtra?: string
  palette?: RemoteElementPalette
  font?: RemoteElementFont
  updatedAt: string
}

export interface RemoteCatalogManifest {
  version: number
  updatedAt: string
  mediaBaseUrl?: string
  retiredStyleSlugs?: string[]
  retiredElementSlugs?: string[]
  styles: RemoteStyleEntry[]
  elements: RemoteElementEntry[]
}

export interface CatalogElementIndexEntry {
  slug: string
  kind: string
  name: string
  summary: string
  updatedAt: string
}

export interface CatalogElementIndex {
  version: number
  updatedAt: string
  elements: CatalogElementIndexEntry[]
}

export interface CatalogSyncStats {
  ok: boolean
  error?: string
  manifestChanged: boolean
  manifestStatus: 'changed' | 'not-modified' | 'error' | 'skipped'
  retiredStyles: number
  stylesDownloaded: number
  stylesSkipped: number
  elementsWritten: number
  elementsPruned: number
  feedUpdated: boolean
  feedError?: string
  startedAt: string
  finishedAt: string
}

interface CatalogCacheMeta {
  etag?: string
  lastModified?: string
  url?: string
  fetchedAt?: string
}

interface CatalogHooks {
  /** 把内置卡移入待删区（已有撤销 + 废纸篓机制），返回 token */
  stageDelete: (dir: string) => string | null
}

interface ElementPaletteColors extends RemoteElementPalette {
  isDark: boolean
  primaryText: string
  surfaceMuted: string
  textSecondary: string
  border: string
}

// MARK: 颜色工具：和原生 ColorUtil 一致，元素预览的派生色逐字相同

function parseRGB(raw: string): { r: number; g: number; b: number } | null {
  const s = String(raw || '').trim().toLowerCase()
  if (s.startsWith('#')) {
    const hex = s.slice(1)
    if (hex.length === 3) {
      const r = parseInt(hex[0] + hex[0], 16)
      const g = parseInt(hex[1] + hex[1], 16)
      const b = parseInt(hex[2] + hex[2], 16)
      if ([r, g, b].some((v) => Number.isNaN(v))) return null
      return { r: r / 255, g: g / 255, b: b / 255 }
    }
    if (hex.length === 6 || hex.length === 8) {
      const v = parseInt(hex.slice(0, 6), 16)
      if (Number.isNaN(v)) return null
      return { r: ((v >> 16) & 0xff) / 255, g: ((v >> 8) & 0xff) / 255, b: (v & 0xff) / 255 }
    }
    return null
  }
  if (s.startsWith('rgb')) {
    const l = s.indexOf('(')
    const r = s.lastIndexOf(')')
    if (l < 0 || r < 0) return null
    const parts = s.slice(l + 1, r).split(/[,/\s]+/).map(Number).filter((v) => !Number.isNaN(v))
    if (parts.length < 3) return null
    return { r: Math.min(1, Math.max(0, parts[0] / 255)), g: Math.min(1, Math.max(0, parts[1] / 255)), b: Math.min(1, Math.max(0, parts[2] / 255)) }
  }
  return null
}

function hexFromRGB(r: number, g: number, b: number): string {
  const h = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0').toUpperCase()
  return `#${h(r)}${h(g)}${h(b)}`
}

function mix(hexA: string, hexB: string, ratio: number): string {
  const a = parseRGB(hexA)
  const b = parseRGB(hexB)
  if (!a || !b) return hexA
  const t = Math.min(1, Math.max(0, ratio))
  return hexFromRGB(a.r * (1 - t) + b.r * t, a.g * (1 - t) + b.g * t, a.b * (1 - t) + b.b * t)
}

function luminance(rgb: { r: number; g: number; b: number }): number {
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
  return 0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g) + 0.0722 * lin(rgb.b)
}

function isDark(hex: string): boolean {
  const rgb = parseRGB(hex)
  return rgb ? luminance(rgb) < 0.22 : false
}

function contrastRatio(a: string, b: string): number | null {
  const ra = parseRGB(a)
  const rb = parseRGB(b)
  if (!ra || !rb) return null
  const l1 = luminance(ra)
  const l2 = luminance(rb)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

function idealTextOn(bgHex: string): string {
  const w = contrastRatio('#FFFFFF', bgHex)
  const b = contrastRatio('#0A0A0A', bgHex)
  if (w === null || b === null) return '#FFFFFF'
  return w >= b ? '#FFFFFF' : '#0A0A0A'
}

function paletteColors(p: RemoteElementPalette): ElementPaletteColors {
  const dark = isDark(p.background)
  return {
    ...p,
    isDark: dark,
    primaryText: idealTextOn(p.primary),
    surfaceMuted: mix(p.background, p.text, dark ? 0.06 : 0.035),
    textSecondary: mix(p.text, p.background, 0.42),
    border: mix(p.background, p.text, dark ? 0.14 : 0.11)
  }
}

function cssVars(p: ElementPaletteColors): string {
  return `:root {
  --primary: ${p.primary};
  --primary-text: ${p.primaryText};
  --secondary: ${p.secondary};
  --bg: ${p.background};
  --surface: ${p.surface};
  --surface-muted: ${p.surfaceMuted};
  --text: ${p.text};
  --muted: ${p.textSecondary};
  --border: ${p.border};
}`
}

// MARK: 元素落盘：逐字对齐原生 Library.swift 的 agentText / previewHTML

const DEFAULT_PALETTE: RemoteElementPalette = { primary: '#4F46E5', secondary: '#0EA5E9', background: '#FFFFFF', surface: '#F7F7F8', text: '#0A0A0A' }
const DEFAULT_BODY_FONT = "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', sans-serif"

export function elementSpecBody(el: RemoteElementEntry): string {
  const palette = el.palette ? paletteColors(el.palette) : null
  const sourceLine = el.sourceURL ? `${el.sourceName}（${el.license}）：${el.sourceURL}` : `${el.sourceName}（${el.license}）`
  let s = `${el.summary}\n\n来源：${sourceLine}\n\n`
  if (palette) {
    s += '| 角色 | 色值 |\n|---|---|\n'
    s += `| 主色 primary | \`${palette.primary}\` |\n`
    s += `| 辅助色 secondary | \`${palette.secondary}\` |\n`
    s += `| 页面背景 background | \`${palette.background}\` |\n`
    s += `| 卡片 surface | \`${palette.surface}\` |\n`
    s += `| 主文字 text | \`${palette.text}\` |\n`
    s += `| 次级文字 | \`${palette.textSecondary}\` |\n`
    s += `| 描边 | \`${palette.border}\` |\n`
    s += `| 主色上的文字 | \`${palette.primaryText}\` |\n\n`
  }
  if (el.font) {
    s += `- 标题字体栈：\`${el.font.heading}\`\n- 正文字体栈：\`${el.font.body}\`\n`
    if (el.font.importHTML) s += `- 在 HTML \`<head>\` 中引入：\`${el.font.importHTML}\`\n`
    s += '\n'
  }
  s += '使用规则：\n' + (el.guide || []).map((g) => `- ${g}`).join('\n')
  s += `\n\n\`\`\`${el.snippetLang || 'html'}\n${el.snippet || ''}\n\`\`\``
  return s
}

export function elementAgentText(el: RemoteElementEntry): string {
  const title = KIND_TITLES[el.kind] ?? '元素'
  return `# 设计元素：${el.name}（${title}）

${elementSpecBody(el)}

请在接下来生成或修改的界面里使用这套${title}。项目里已有风格卡或 DESIGN.md 时，只替换和${title}相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。`
}

export function elementPreviewHTML(el: RemoteElementEntry): string {
  const p = paletteColors(el.palette ?? DEFAULT_PALETTE)
  const bodyFont = el.font?.body || DEFAULT_BODY_FONT
  const headFont = el.font?.heading || bodyFont
  return [
    '<!doctype html>',
    '<html lang="zh-CN"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    el.font?.importHTML || '',
    el.headExtra || '',
    '<style>',
    cssVars(p),
    `:root { --radius: 10px; --font-heading: ${headFont}; }`,
    '* { box-sizing: border-box; margin: 0; padding: 0; }',
    'html, body { height: 100%; }',
    `body { font-family: ${bodyFont}; background: var(--bg); color: var(--text); -webkit-font-smoothing: antialiased; font-size: 14px; line-height: 1.6; }`,
    '.stage { min-height: 100%; display: flex; align-items: center; justify-content: center; padding: 32px; }',
    'h1, h2, h3 { font-family: var(--font-heading); }',
    '</style></head>',
    `<body><div class="stage">${el.previewBody || ''}</div></body></html>`
  ].join('\n')
}

// MARK: 工具

/** Cloudflare 会把预览页里的邮箱改写成 /cdn-cgi/l/email-protection 并注入解码脚本，还原成原始邮箱 */
function cfEmailDecode(hex: string): string | null {
  try {
    const key = parseInt(hex.slice(0, 2), 16)
    if (Number.isNaN(key)) return null
    let out = ''
    for (let i = 2; i < hex.length; i += 2) out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key)
    return out
  } catch {
    return null
  }
}

export function sanitizeDownloadedHTML(html: string): string {
  if (!html || !html.includes('cdn-cgi')) return html
  let out = html.replace(/<script\b[^>]*\bsrc="[^"]*email-decode[^"]*"[^>]*>\s*<\/script>/gi, '')
  out = out.replace(/<[a-z]+\b[^>]*\bdata-cfemail="([0-9a-fA-F]+)"[^>]*>[\s\S]*?<\/[a-z]+>/gi, (match, hex: string) => {
    const email = cfEmailDecode(hex)
    return email === null ? match : email
  })
  return out
}

export function isoNoMs(raw?: string | Date): string {
  const d = raw instanceof Date ? raw : new Date(String(raw ?? ''))
  if (Number.isNaN(d.getTime())) return String(raw ?? '')
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z')
}

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true })
}

function readText(file: string): string {
  try { return fs.readFileSync(file, 'utf8') } catch { return '' }
}

function readJSON<T>(file: string): T | null {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) as T } catch { return null }
}

function writeIfChanged(file: string, content: string): boolean {
  const buf = Buffer.from(content, 'utf8')
  try {
    const old = fs.readFileSync(file)
    if (old.length === buf.length && old.equals(buf)) return false
  } catch {}
  ensureDir(path.dirname(file))
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmp, buf)
  try {
    fs.renameSync(tmp, file)
  } catch {
    try { fs.rmSync(file, { force: true }) } catch {}
    fs.renameSync(tmp, file)
  }
  return true
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** 主域名优先，连不上退回 r2.dev；路径保持一致 */
export function mediaCandidates(url: string): string[] {
  if (url.startsWith(PRIMARY_MEDIA_BASE + '/')) return [url, LEGACY_MEDIA_BASE + url.slice(PRIMARY_MEDIA_BASE.length)]
  if (url.startsWith(LEGACY_MEDIA_BASE + '/')) return [PRIMARY_MEDIA_BASE + url.slice(LEGACY_MEDIA_BASE.length), url]
  return [url]
}

function resolveMedia(raw: string | undefined, base: string): string | null {
  if (!raw) return null
  if (/^https?:\/\//.test(raw)) return raw
  const clean = raw.replace(/^\/+/, '')
  try {
    return new URL(clean, base.endsWith('/') ? base : base + '/').toString()
  } catch {
    return null
  }
}

/** Feed 的相对路径是 /media/*（不是 /catalog/media/*），统一按域名根地址解析 */
export function canonicalFeedBase(raw?: string): string {
  const base = String(raw || '').trim().replace(/\/$/, '')
  if (!base) return PRIMARY_MEDIA_BASE
  for (const known of [PRIMARY_MEDIA_BASE, LEGACY_MEDIA_BASE]) {
    if (base === known) return known
    if (base === known + '/catalog') return known
  }
  return base
}

function canonicalizeFeed(feed: any): any {
  if (!feed || typeof feed !== 'object') return feed
  return { ...feed, mediaBaseUrl: canonicalFeedBase(feed.mediaBaseUrl) }
}

// MARK: 远端清单

export class RemoteCatalog {
  readonly root: string
  private readonly hooks: CatalogHooks
  private manifest: RemoteCatalogManifest | null = null
  private elementsPayload: CatalogElementIndex | null = null
  private cacheMeta: CatalogCacheMeta = {}
  private syncing = false
  private lastAttempt = 0
  private started = false
  private lastStats: CatalogSyncStats | null = null

  constructor(root: string, hooks: CatalogHooks) {
    this.root = root
    this.hooks = hooks
    this.loadCache()
  }

  get cacheDir(): string { return path.join(this.root, 'remote-catalog') }
  get manifestFile(): string { return path.join(this.cacheDir, 'manifest.json') }
  get manifestMetaFile(): string { return path.join(this.cacheDir, 'manifest.meta.json') }
  get elementRoot(): string { return path.join(this.cacheDir, 'elements') }
  get elementIndexFile(): string { return path.join(this.cacheDir, 'elements.json') }
  get feedFile(): string { return path.join(this.root, 'inspiration-feed', 'feed.json') }
  get feedMetaFile(): string { return path.join(this.root, 'inspiration-feed', 'feed.meta.json') }

  /** 首次读缓存：清单、元素索引、已下载的远端元素都从这里来 */
  loadCache(): void {
    this.manifest = readJSON<RemoteCatalogManifest>(this.manifestFile)
    this.cacheMeta = readJSON<CatalogCacheMeta>(this.manifestMetaFile) ?? {}
    this.elementsPayload = readJSON<CatalogElementIndex>(this.elementIndexFile)
    if (!this.elementsPayload && this.manifest) this.elementsPayload = this.indexFromManifest(this.manifest)
  }

  /** 下架风格：默认名单 + 远端名单；只对 isBuiltIn=true 的卡生效 */
  retiredStyleSlugs(): Set<string> {
    const list = new Set(DEFAULT_RETIRED_STYLE_SLUGS)
    for (const slug of this.manifest?.retiredStyleSlugs ?? []) list.add(String(slug))
    return list
  }

  retiredElementSlugs(): Set<string> {
    return new Set((this.manifest?.retiredElementSlugs ?? []).map(String))
  }

  elementIndex(): CatalogElementIndex | null {
    return this.elementsPayload ?? (this.manifest ? this.indexFromManifest(this.manifest) : null)
  }

  lastSync(): CatalogSyncStats | null {
    return this.lastStats
  }

  /** 启动后延迟 8 秒同步一次，之后每 2 小时、窗口聚焦时（stale 120 秒）再同步 */
  start(): void {
    if (this.started) return
    if (process.env.SD_SELFTEST === '1' || process.env.SD_SHOT_DIR || process.env.SD_CATALOG_OFF === '1' ||
      process.env.SD_CATALOG_SELFTEST === '1' || process.argv.includes('--mcp') || process.env.SD_MCP === '1') return
    this.started = true
    const delay = Number(process.env.SPACEDESIGN_CATALOG_DELAY_MS ?? START_DELAY_MS)
    setTimeout(() => { void this.syncIfStale() }, Number.isFinite(delay) ? Math.max(0, delay) : START_DELAY_MS)
    setInterval(() => { void this.syncIfStale() }, AUTO_SYNC_MS)
    app.on('browser-window-focus', () => { void this.syncIfStale() })
    app.on('activate', () => { void this.syncIfStale() })
  }

  syncIfStale(): void {
    if (this.syncing) return
    if (Date.now() - this.lastAttempt < STALE_AFTER_MS) return
    void this.sync()
  }

  /** 拉清单并按 updatedAt 增量下载；任何网络失败都静默保留缓存 */
  async sync(force = false): Promise<CatalogSyncStats> {
    const startedAt = isoNoMs(new Date())
    const stats: CatalogSyncStats = {
      ok: false,
      manifestChanged: false,
      manifestStatus: 'skipped',
      retiredStyles: 0,
      stylesDownloaded: 0,
      stylesSkipped: 0,
      elementsWritten: 0,
      elementsPruned: 0,
      feedUpdated: false,
      startedAt,
      finishedAt: startedAt
    }
    if (this.syncing) return this.lastStats ?? stats
    if (!force && Date.now() - this.lastAttempt < STALE_AFTER_MS) {
      stats.finishedAt = isoNoMs(new Date())
      return this.lastStats ?? stats
    }
    this.syncing = true
    this.lastAttempt = Date.now()
    try {
      const result = await this.fetchManifest()
      stats.manifestStatus = result.kind
      if (result.kind === 'changed') {
        this.manifest = result.manifest
        this.cacheMeta = { etag: result.etag, lastModified: result.lastModified, url: result.url, fetchedAt: startedAt }
        writeIfChanged(this.manifestFile, JSON.stringify(result.manifest, null, 2))
        writeIfChanged(this.manifestMetaFile, JSON.stringify(this.cacheMeta, null, 2))
        stats.manifestChanged = true
      } else if (result.kind === 'not-modified') {
        if (!this.manifest) this.loadCache()
      } else {
        stats.error = result.message
        stats.finishedAt = isoNoMs(new Date())
        this.lastStats = stats
        return stats
      }
      if (!this.manifest) {
        stats.error = 'no cached manifest'
        stats.finishedAt = isoNoMs(new Date())
        this.lastStats = stats
        return stats
      }
      stats.retiredStyles = this.retireBuiltInStyles()
      const styles = await this.syncStyles()
      stats.stylesDownloaded = styles.downloaded
      stats.stylesSkipped = styles.skipped
      const elements = this.applyElements()
      stats.elementsWritten = elements.written
      stats.elementsPruned = elements.pruned
      try {
        stats.feedUpdated = await this.syncFeed()
      } catch (err) {
        stats.feedError = messageOf(err)
      }
      stats.ok = true
    } catch (err) {
      stats.error = messageOf(err)
    } finally {
      stats.finishedAt = isoNoMs(new Date())
      this.syncing = false
      this.lastStats = stats
    }
    return stats
  }

  private async fetchManifest(): Promise<
    | { kind: 'changed'; manifest: RemoteCatalogManifest; etag: string; lastModified: string; url: string }
    | { kind: 'not-modified' }
    | { kind: 'error'; message: string }
  > {
    const hasCache = fs.existsSync(this.manifestFile)
    let lastError = 'manifest fetch failed'
    for (const url of mediaCandidates(CATALOG_URL)) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const headers: Record<string, string> = { 'User-Agent': USER_AGENT, Accept: 'application/json' }
          if (hasCache && this.cacheMeta.etag) headers['If-None-Match'] = this.cacheMeta.etag
          else if (hasCache && this.cacheMeta.lastModified) headers['If-Modified-Since'] = this.cacheMeta.lastModified
          const res = await net.fetch(url, { headers })
          if (res.status === 304) return { kind: 'not-modified' }
          if (!res.ok) {
            lastError = `HTTP ${res.status}`
            if (attempt + 1 < 2) await sleep(400)
            continue
          }
          const json = await res.json() as RemoteCatalogManifest
          if (!json || !Array.isArray(json.styles) || !Array.isArray(json.elements)) {
            lastError = 'manifest 缺少 styles / elements'
            break
          }
          return {
            kind: 'changed',
            manifest: json,
            etag: res.headers.get('etag') ?? '',
            lastModified: res.headers.get('last-modified') ?? '',
            url
          }
        } catch (err) {
          lastError = messageOf(err)
          if (attempt + 1 < 2) await sleep(400)
        }
      }
    }
    return { kind: 'error', message: lastError }
  }

  /** 下架不再维护的内置风格：挪进 .trash-pending，随后由已有机制放进废纸篓；用户自建卡不碰 */
  private retireBuiltInStyles(): number {
    let count = 0
    for (const slug of this.retiredStyleSlugs()) {
      if (!slug || /[/\\]|\.\./.test(slug)) continue
      const dir = path.join(this.root, 'styles', slug)
      if (!fs.existsSync(dir)) continue
      const meta = readJSON<StyleMeta>(path.join(dir, 'meta.json'))
      if (!meta?.isBuiltIn) continue
      try {
        this.hooks.stageDelete(dir)
        count++
      } catch {}
    }
    return count
  }

  private async syncStyles(): Promise<{ downloaded: number; skipped: number }> {
    const manifest = this.manifest
    if (!manifest) return { downloaded: 0, skipped: 0 }
    const retired = this.retiredStyleSlugs()
    const fallbackBase = manifest.mediaBaseUrl || CATALOG_URL.replace(/manifest\.json$/, '')
    const base = fallbackBase.endsWith('/') ? fallbackBase : fallbackBase + '/'
    let downloaded = 0
    let skipped = 0
    for (const item of manifest.styles) {
      const slug = String(item.slug || '')
      if (!slug || retired.has(slug) || /[/\\]|\.\./.test(slug)) continue
      const dir = path.join(this.root, 'styles', slug)
      const metaPath = path.join(dir, 'meta.json')
      const mdPath = path.join(dir, 'DESIGN.md')
      const previewPath = path.join(dir, 'preview.html')
      const localMeta = readJSON<StyleMeta>(metaPath)
      if (localMeta && localMeta.isBuiltIn !== true) { skipped++; continue }
      const remoteUpdated = Date.parse(String(item.updatedAt))
      const localUpdated = Date.parse(String(localMeta?.updated ?? ''))
      if (localMeta?.isBuiltIn === true && Number.isFinite(localUpdated) && Number.isFinite(remoteUpdated) &&
        localUpdated >= remoteUpdated && fs.existsSync(mdPath) && fs.existsSync(previewPath)) {
        skipped++
        continue
      }
      const mdUrl = resolveMedia(item.designMDUrl, base)
      const pvUrl = resolveMedia(item.previewUrl, base)
      if (!mdUrl || !pvUrl) continue
      try {
        const [md, previewRaw] = await Promise.all([this.fetchTextMedia(mdUrl), this.fetchTextMedia(pvUrl)])
        const preview = sanitizeDownloadedHTML(previewRaw)
        if (!md.trim() || !preview.trim()) continue
        ensureDir(path.join(dir, 'source'))
        writeIfChanged(mdPath, md)
        writeIfChanged(previewPath, preview)
        const meta: StyleMeta = {
          slug,
          name: String(item.name ?? slug),
          subtitle: String(item.subtitle ?? ''),
          platform: item.platform === 'app' || item.platform === 'miniapp' ? item.platform : 'web',
          isBuiltIn: true,
          sourceName: String(item.sourceName ?? ''),
          license: String(item.license ?? ''),
          palette: Array.isArray(item.palette) ? item.palette.map(String) : [],
          tags: Array.isArray(item.tags) ? item.tags.map(String) : [],
          lintErrors: 0,
          lintWarnings: 0,
          updated: isoNoMs(item.updatedAt)
        }
        if (item.sourceURL) meta.sourceURL = String(item.sourceURL)
        writeIfChanged(metaPath, JSON.stringify(meta, null, 2))
        downloaded++
      } catch {
        // 单个风格失败不影响其他风格；下次同步会重试
      }
    }
    return { downloaded, skipped }
  }

  /** 远端元素落到 remote-catalog/elements/<slug>/，并维护一份按 updatedAt 倒序的索引 */
  private applyElements(): { written: number; pruned: number } {
    const manifest = this.manifest
    if (!manifest) return { written: 0, pruned: 0 }
    const retired = this.retiredElementSlugs()
    const active: RemoteElementEntry[] = []
    let written = 0
    for (const el of manifest.elements) {
      const slug = String(el?.slug || '')
      if (!slug || !VALID_KINDS.has(el.kind) || retired.has(slug) || /[/\\]|\.\./.test(slug)) continue
      const dir = path.join(this.elementRoot, slug)
      const md = elementAgentText(el)
      const preview = elementPreviewHTML(el)
      let changed = false
      if (writeIfChanged(path.join(dir, 'ELEMENT.md'), md)) changed = true
      if (writeIfChanged(path.join(dir, 'preview.html'), preview)) changed = true
      if (changed) written++
      active.push(el)
    }
    const activeSlugs = new Set(active.map((el) => el.slug))
    let pruned = 0
    try {
      if (fs.existsSync(this.elementRoot)) {
        for (const name of fs.readdirSync(this.elementRoot)) {
          const dir = path.join(this.elementRoot, name)
          if (!fs.statSync(dir).isDirectory() || activeSlugs.has(name)) continue
          try {
            this.hooks.stageDelete(dir)
            pruned++
          } catch {}
        }
      }
    } catch {}
    const index = this.indexFromManifest(manifest, active)
    this.elementsPayload = index
    writeIfChanged(this.elementIndexFile, JSON.stringify(index, null, 2))
    return { written, pruned }
  }

  private indexFromManifest(manifest: RemoteCatalogManifest, elements?: RemoteElementEntry[]): CatalogElementIndex {
    const retired = new Set((manifest.retiredElementSlugs ?? []).map(String))
    const list = (elements ?? manifest.elements.filter((el) => VALID_KINDS.has(el.kind) && !retired.has(el.slug)))
    return {
      version: Number(manifest.version) || 1,
      updatedAt: isoNoMs(manifest.updatedAt),
      elements: list.map((el) => ({
        slug: el.slug,
        kind: el.kind,
        name: el.name,
        summary: el.summary,
        updatedAt: isoNoMs(el.updatedAt)
      })).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    }
  }

  /** 拉远端 feed.json 覆盖本地缓存；失败保留旧缓存。媒体域名统一到 media.spacedesign.art */
  private async syncFeed(): Promise<boolean> {
    const hasCache = fs.existsSync(this.feedFile)
    const meta = readJSON<CatalogCacheMeta>(this.feedMetaFile) ?? {}
    let lastError = 'feed fetch failed'
    for (const url of mediaCandidates(FEED_URL)) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const headers: Record<string, string> = { 'User-Agent': USER_AGENT, Accept: 'application/json' }
          if (hasCache && meta.etag) headers['If-None-Match'] = meta.etag
          else if (hasCache && meta.lastModified) headers['If-Modified-Since'] = meta.lastModified
          const res = await net.fetch(url, { headers })
          if (res.status === 304) {
            const cached = readJSON<any>(this.feedFile)
            if (!cached) return false
            const feed = canonicalizeFeed(cached)
            feed.mediaBaseUrl = await this.chooseFeedMediaBase(feed)
            return writeIfChanged(this.feedFile, JSON.stringify(feed, null, 2))
          }
          if (!res.ok) {
            lastError = `HTTP ${res.status}`
            if (attempt + 1 < 2) await sleep(400)
            continue
          }
          const payload = await res.json()
          if (!payload || !Array.isArray(payload.items)) {
            lastError = 'feed 缺少 items'
            break
          }
          const feed = canonicalizeFeed(payload)
          feed.mediaBaseUrl = await this.chooseFeedMediaBase(feed)
          ensureDir(path.dirname(this.feedFile))
          const changed = writeIfChanged(this.feedFile, JSON.stringify(feed, null, 2))
          writeIfChanged(this.feedMetaFile, JSON.stringify({
            etag: res.headers.get('etag') ?? '',
            lastModified: res.headers.get('last-modified') ?? '',
            url,
            fetchedAt: isoNoMs(new Date())
          }, null, 2))
          return changed
        } catch (err) {
          lastError = messageOf(err)
          if (attempt + 1 < 2) await sleep(400)
        }
      }
    }
    throw new Error(lastError)
  }

  /** 媒体域名主备：先探一下 media.spacedesign.art，连不上就用 r2.dev 作为 feed 的媒体根 */
  private async chooseFeedMediaBase(feed: any): Promise<string> {
    const fallback = canonicalFeedBase(feed?.mediaBaseUrl)
    const sample = Array.isArray(feed?.items)
      ? feed.items.map((item: any) => item?.posterUrl).find((value: any) => typeof value === 'string' && value.startsWith('/'))
      : null
    if (!sample) return fallback
    for (const base of [PRIMARY_MEDIA_BASE, LEGACY_MEDIA_BASE]) {
      try {
        const res = await net.fetch(base + sample, { method: 'HEAD', headers: { 'User-Agent': USER_AGENT } })
        if (res.ok) return base
      } catch {}
    }
    return fallback
  }

  private async fetchTextMedia(url: string): Promise<string> {
    let lastError: unknown = new Error('fetch failed')
    for (const candidate of mediaCandidates(url)) {
      try {
        const res = await net.fetch(candidate, { headers: { 'User-Agent': USER_AGENT } })
        if (!res.ok) {
          lastError = new Error(`HTTP ${res.status}`)
          continue
        }
        return await res.text()
      } catch (err) {
        lastError = err
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError))
  }
}

/** 读 feed 缓存并解析成 FeedItem：相对路径按自定义域名根地址拼，旧 r2.dev 绝对地址换成主域名 */
export function feedItemsFromCache(file: string): { items: FeedItem[]; updatedAt?: string } {
  const feed = readJSON<any>(file)
  if (!feed) return { items: [] }
  const base = canonicalFeedBase(feed.mediaBaseUrl)
  const items = (feed.items ?? []).map((it: any) => ({
    id: it.id ?? it.slug,
    title: it.title ?? '',
    category: it.category ?? 'Motion',
    creatorName: it.creatorName ?? '',
    creatorAvatar: it.creatorAvatar ? absoluteMedia(base, it.creatorAvatar) : undefined,
    sourceUrl: it.sourceUrl ?? '',
    isVideo: !!it.isVideo,
    posterUrl: absoluteMedia(base, it.posterUrl ?? it.poster),
    videoUrl: it.videoUrl ? absoluteMedia(base, it.videoUrl) : undefined,
    aspectW: it.aspectW ?? 16,
    aspectH: it.aspectH ?? 10
  }))
  return { items, updatedAt: feed.updatedAt }
}

function absoluteMedia(base: string, raw?: string): string {
  if (!raw) return ''
  const value = String(raw)
  if (/^https?:/.test(value)) {
    // 已知媒体域名跟当前选中的主备保持一致；主域名连不上时整份 feed 都走 r2.dev
    for (const known of [PRIMARY_MEDIA_BASE, LEGACY_MEDIA_BASE]) {
      if (value.startsWith(known) && base && !base.startsWith(known)) return base.replace(/\/$/, '') + value.slice(known.length)
    }
    return value
  }
  return base.replace(/\/$/, '') + '/' + value.replace(/^\//, '')
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}
