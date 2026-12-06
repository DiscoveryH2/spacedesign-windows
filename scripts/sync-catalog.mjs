// 从远端 R2 素材清单重建 resources/seed：65 套风格、92 个元素、27 个灵感站。
//
//   node scripts/sync-catalog.mjs            拉清单并重建 seed（内容没变就不重写）
//   node scripts/sync-catalog.mjs --check    只做结构校验，不联网
//
// 远端清单：https://media.spacedesign.art/catalog/manifest.json
// 清单结构见 space-design/Sources/SpaceProto/Services/RemoteCatalogStore.swift。
// 元素的 ELEMENT.md / preview.html 必须和原生 Library.swift 的 agentText / previewHTML 逐字一致。
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
export const SEED_DIR = path.join(here, '..', 'resources', 'seed')
export const PRIMARY_BASE = 'https://media.spacedesign.art'
export const LEGACY_BASE = 'https://pub-325bddd3e16a47439141ff316ce3df95.r2.dev'
export const CATALOG_URL = `${PRIMARY_BASE}/catalog/manifest.json`
export const FEED_URL = `${PRIMARY_BASE}/feed.json`
const USER_AGENT = 'SpaceDesign-sync-catalog/1'

export const KIND_TITLES = { palette: '配色', font: '字体', icon: '图标', motion: '动效', component: '组件' }
const ELEMENT_KIND_VALUES = new Set(Object.keys(KIND_TITLES))
const RETIRED_FALLBACK = [
  'arco-design-web', 'tdesign-web', 'linear-dark-web', 'editorial-warm-web',
  'stripe-fintech-web', 'vercel-mono-web', 'supabase-dark-web',
  'tdesign-mobile-app', 'perplexity-ai-app', 'notion-notes-app', 'raycast-dark-app', 'arc-browser-app'
]
export const STRICT_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/

// MARK: 颜色工具：和原生 ColorUtil 一致，元素预览的派生色必须逐字相同

export function parseRGB(raw) {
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

function hexFromRGB(r, g, b) {
  const h = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0').toUpperCase()
  return `#${h(r)}${h(g)}${h(b)}`
}

export function mix(hexA, hexB, ratio) {
  const a = parseRGB(hexA)
  const b = parseRGB(hexB)
  if (!a || !b) return hexA
  const t = Math.min(1, Math.max(0, ratio))
  return hexFromRGB(a.r * (1 - t) + b.r * t, a.g * (1 - t) + b.g * t, a.b * (1 - t) + b.b * t)
}

function luminance(rgb) {
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
  return 0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g) + 0.0722 * lin(rgb.b)
}

export function isDark(hex) {
  const rgb = parseRGB(hex)
  return rgb ? luminance(rgb) < 0.22 : false
}

function contrastRatio(a, b) {
  const ra = parseRGB(a)
  const rb = parseRGB(b)
  if (!ra || !rb) return null
  const l1 = luminance(ra)
  const l2 = luminance(rb)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

export function idealTextOn(bgHex) {
  const w = contrastRatio('#FFFFFF', bgHex)
  const b = contrastRatio('#0A0A0A', bgHex)
  if (w === null || b === null) return '#FFFFFF'
  return w >= b ? '#FFFFFF' : '#0A0A0A'
}

export function paletteColors(p) {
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

function cssVars(p) {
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

// MARK: 元素落盘：逐字对齐 Library.swift 的 agentText / previewHTML

const DEFAULT_PALETTE = { primary: '#4F46E5', secondary: '#0EA5E9', background: '#FFFFFF', surface: '#F7F7F8', text: '#0A0A0A' }
const DEFAULT_BODY_FONT = "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', sans-serif"

export function elementSpecBody(el, kindTitle) {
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

export function elementAgentText(el) {
  const title = KIND_TITLES[el.kind]
  return `# 设计元素：${el.name}（${title}）

${elementSpecBody(el, title)}

请在接下来生成或修改的界面里使用这套${title}。项目里已有风格卡或 DESIGN.md 时，只替换和${title}相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。`
}

export function elementPreviewHTML(el) {
  const rawPalette = el.palette || DEFAULT_PALETTE
  const p = paletteColors(rawPalette)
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

// MARK: Cloudflare 会把预览页里的邮箱改写成 /cdn-cgi/l/email-protection 并注入解码脚本，
// 每次请求结果还不一样。下载后还原成原始邮箱并去掉注入脚本，保证 seed 可重复构建。

function cfEmailDecode(hex) {
  try {
    const key = parseInt(hex.slice(0, 2), 16)
    if (Number.isNaN(key)) return null
    let out = ''
    for (let i = 2; i < hex.length; i += 2) {
      out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key)
    }
    return out
  } catch {
    return null
  }
}

export function sanitizeDownloadedHTML(html) {
  if (!html || !html.includes('cdn-cgi')) return html
  let out = html.replace(/<script\b[^>]*\bsrc="[^"]*email-decode[^"]*"[^>]*>\s*<\/script>/gi, '')
  out = out.replace(/<[a-z]+\b[^>]*\bdata-cfemail="([0-9a-fA-F]+)"[^>]*>[\s\S]*?<\/[a-z]+>/gi, (match, hex) => {
    const email = cfEmailDecode(hex)
    return email === null ? match : email
  })
  return out
}

// MARK: 通用工具

export function isoNoMs(raw) {
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return String(raw || '')
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z')
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true })
}

function readText(file) {
  try { return fs.readFileSync(file, 'utf8') } catch { return '' }
}

function readJSON(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return null }
}

/** 内容没变就不写，返回是否真的写了 */
export function writeIfChanged(file, content) {
  const buf = Buffer.isBuffer(content) ? content : Buffer.from(String(content), 'utf8')
  try {
    const old = fs.readFileSync(file)
    if (old.length === buf.length && old.equals(buf)) return false
  } catch {}
  ensureDir(path.dirname(file))
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmp, buf)
  try { fs.renameSync(tmp, file) } catch {
    fs.rmSync(file, { force: true })
    fs.renameSync(tmp, file)
  }
  return true
}

async function sleep(ms) { return new Promise((r) => setTimeout(r, ms)) }

async function fetchText(url, { attempts = 3, timeout = 20000 } = {}) {
  let lastError = null
  for (let i = 0; i < attempts; i++) {
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeout)
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json,text/plain,*/*' }, signal: controller.signal })
      clearTimeout(timer)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.text()
    } catch (err) {
      lastError = err
      if (i + 1 < attempts) await sleep(300 * Math.pow(3, i))
    }
  }
  throw lastError ?? new Error(`fetch failed: ${url}`)
}

/** 主域名优先，连不上退回 r2.dev；路径保持一致 */
function candidatesFor(url) {
  if (url.startsWith(PRIMARY_BASE + '/')) return [url, LEGACY_BASE + url.slice(PRIMARY_BASE.length)]
  if (url.startsWith(LEGACY_BASE + '/')) return [PRIMARY_BASE + url.slice(LEGACY_BASE.length), url]
  return [url]
}

async function fetchTextWithFallback(url, opts) {
  let lastError = null
  for (const candidate of candidatesFor(url)) {
    try { return await fetchText(candidate, opts) } catch (err) { lastError = err }
  }
  throw lastError ?? new Error(`fetch failed: ${url}`)
}

async function fetchManifest({ url = CATALOG_URL, attempts = 3 } = {}) {
  const text = await fetchTextWithFallback(url, { attempts })
  const manifest = JSON.parse(text)
  if (!manifest || !Array.isArray(manifest.styles) || !Array.isArray(manifest.elements)) {
    throw new Error('manifest.json 缺少 styles / elements 数组')
  }
  return manifest
}

async function pool(items, limit, worker) {
  const results = new Array(items.length)
  let next = 0
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const i = next++
      if (i >= items.length) return
      results[i] = await worker(items[i], i)
    }
  })
  await Promise.all(runners)
  return results
}

// MARK: 风格 meta：和 Swift StyleMeta 字段对齐（isBuiltIn=true，updated 不带毫秒）

export function normalizeStyleMeta(entry, remoteMeta) {
  const lintErrors = Number(remoteMeta?.lintErrors)
  const lintWarnings = Number(remoteMeta?.lintWarnings)
  const meta = {
    slug: String(entry.slug),
    name: String(entry.name ?? entry.slug),
    subtitle: String(entry.subtitle ?? ''),
    platform: entry.platform === 'app' || entry.platform === 'miniapp' ? entry.platform : 'web',
    isBuiltIn: true,
    sourceName: String(entry.sourceName ?? ''),
    license: String(entry.license ?? ''),
    palette: Array.isArray(entry.palette) ? entry.palette.map(String) : [],
    tags: Array.isArray(entry.tags) ? entry.tags.map(String) : [],
    lintErrors: Number.isFinite(lintErrors) ? lintErrors : 0,
    lintWarnings: Number.isFinite(lintWarnings) ? lintWarnings : 0,
    updated: isoNoMs(entry.updatedAt)
  }
  if (entry.sourceURL) meta.sourceURL = String(entry.sourceURL)
  return meta
}

function styleFileUrls(entry, base) {
  const resolve = (raw) => {
    if (!raw) return null
    if (/^https?:\/\//.test(raw)) return raw
    const clean = raw.replace(/^\/+/, '')
    try { return new URL(clean, base.endsWith('/') ? base : base + '/').toString() } catch { return null }
  }
  return {
    designMD: resolve(entry.designMDUrl),
    preview: resolve(entry.previewUrl),
    meta: resolve(entry.metaUrl)
  }
}

// MARK: 内容指纹：只有素材内容真的变了才递增 seed 版本

function contentHash(seedDir) {
  const hash = crypto.createHash('sha256')
  const files = []
  const walk = (rel) => {
    const abs = path.join(seedDir, rel)
    let stat
    try { stat = fs.statSync(abs) } catch { return }
    if (stat.isDirectory()) {
      for (const name of fs.readdirSync(abs).sort()) walk(path.join(rel, name))
    } else if (stat.isFile()) {
      files.push(rel)
    }
  }
  walk('styles')
  walk(path.join('library', 'elements'))
  files.push(path.join('library', 'elements.json'))
  files.push(path.join('inspiration-feed', 'feed.json'))
  files.sort()
  for (const rel of files) {
    hash.update(rel.replace(/\\/g, '/'))
    hash.update('\0')
    try { hash.update(fs.readFileSync(path.join(seedDir, rel))) } catch {}
    hash.update('\0')
  }
  return hash.digest('hex')
}

function seedVersionPath(seedDir) { return path.join(seedDir, 'seed-version.json') }

function writeSeedVersion(seedDir, manifest, counts) {
  const existing = readJSON(seedVersionPath(seedDir))
  const hash = contentHash(seedDir)
  if (existing && existing.contentHash === hash && Number(existing.version) > 0) return { version: Number(existing.version), changed: false }
  const version = (Number(existing?.version) || 0) + 1
  const payload = {
    version,
    contentHash: hash,
    catalogVersion: Number(manifest?.version) || 1,
    catalogUpdatedAt: isoNoMs(manifest?.updatedAt || new Date()),
    generatedAt: isoNoMs(new Date()),
    styles: counts.styles,
    elements: counts.elements,
    inspirations: counts.inspirations,
    docTemplates: counts.docTemplates,
    retiredStyleSlugs: [...new Set((manifest?.retiredStyleSlugs || []).map(String))].sort()
  }
  writeIfChanged(seedVersionPath(seedDir), JSON.stringify(payload, null, 2) + '\n')
  return { version, changed: true }
}

// MARK: 同步主流程

export async function syncSeed({ seedDir = SEED_DIR, catalogUrl = CATALOG_URL, log = console.log } = {}) {
  const manifest = await fetchManifest({ url: catalogUrl })
  const retired = new Set(manifest.retiredStyleSlugs || [])
  const stats = {
    styles: { total: 0, added: 0, updated: 0, unchanged: 0, removed: 0 },
    elements: { total: 0, added: 0, updated: 0, unchanged: 0, removed: 0 },
    inspirations: { total: 0, unchanged: 0 },
    feed: { written: false },
    version: 0,
    versionChanged: false
  }
  const base = manifest.mediaBaseUrl || `${PRIMARY_BASE}/catalog/`

  // 1. 风格：下载 meta.json / DESIGN.md / preview.html
  const styleRoot = path.join(seedDir, 'styles')
  ensureDir(styleRoot)
  const manifestStyles = manifest.styles.filter((s) => !retired.has(s.slug))
  const styleSet = new Set(manifestStyles.map((s) => s.slug))

  await pool(manifestStyles, 6, async (entry) => {
    const dir = path.join(styleRoot, entry.slug)
    const urls = styleFileUrls(entry, base)
    if (!urls.designMD || !urls.preview) throw new Error(`风格 ${entry.slug} 缺少 DESIGN.md / preview.html 地址`)
    const [md, previewRaw, remoteMetaText] = await Promise.all([
      fetchTextWithFallback(urls.designMD),
      fetchTextWithFallback(urls.preview),
      urls.meta ? fetchTextWithFallback(urls.meta).catch(() => '') : Promise.resolve('')
    ])
    const preview = sanitizeDownloadedHTML(previewRaw)
    if (!md.trim() || !preview.trim()) throw new Error(`风格 ${entry.slug} 下载内容为空`)
    let remoteMeta = null
    try { remoteMeta = JSON.parse(remoteMetaText) } catch {}
    const metaText = JSON.stringify(normalizeStyleMeta(entry, remoteMeta), null, 2) + '\n'
    const existed = fs.existsSync(path.join(dir, 'meta.json'))
    const writes = [
      writeIfChanged(path.join(dir, 'DESIGN.md'), md),
      writeIfChanged(path.join(dir, 'preview.html'), preview),
      writeIfChanged(path.join(dir, 'meta.json'), metaText)
    ]
    stats.styles.total++
    if (writes.some(Boolean)) {
      if (existed) stats.styles.updated++
      else stats.styles.added++
    } else stats.styles.unchanged++
  })

  // 全部下载成功后再清理 seed 里不在清单中的旧卡，避免网络失败留下半套 seed
  for (const slug of fs.readdirSync(styleRoot)) {
    const dir = path.join(styleRoot, slug)
    if (!fs.statSync(dir).isDirectory()) continue
    if (!styleSet.has(slug)) {
      fs.rmSync(dir, { recursive: true, force: true })
      stats.styles.removed++
    }
  }

  // 2. 元素：按原生 Library.swift 的格式重新生成
  const elementRoot = path.join(seedDir, 'library', 'elements')
  ensureDir(elementRoot)
  const retiredElements = new Set(manifest.retiredElementSlugs || [])
  const elementEntries = manifest.elements.filter((e) => !retiredElements.has(e.slug) && ELEMENT_KIND_VALUES.has(e.kind))
  const elementSet = new Set(elementEntries.map((e) => e.slug))
  const index = []
  for (const el of elementEntries) {
    const dir = path.join(elementRoot, el.slug)
    const existed = fs.existsSync(path.join(dir, 'ELEMENT.md'))
    const writes = [
      writeIfChanged(path.join(dir, 'ELEMENT.md'), elementAgentText(el)),
      writeIfChanged(path.join(dir, 'preview.html'), elementPreviewHTML(el))
    ]
    stats.elements.total++
    if (writes.some(Boolean)) {
      if (existed) stats.elements.updated++
      else stats.elements.added++
    } else stats.elements.unchanged++
    index.push({
      slug: el.slug,
      kind: el.kind,
      name: el.name,
      summary: el.summary,
      updatedAt: isoNoMs(el.updatedAt)
    })
  }
  for (const slug of fs.readdirSync(elementRoot)) {
    const dir = path.join(elementRoot, slug)
    if (!fs.statSync(dir).isDirectory()) continue
    if (!elementSet.has(slug)) {
      fs.rmSync(dir, { recursive: true, force: true })
      stats.elements.removed++
    }
  }
  index.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
  const elementsIndex = {
    version: Number(manifest.version) || 1,
    updatedAt: isoNoMs(manifest.updatedAt || new Date()),
    elements: index
  }
  writeIfChanged(path.join(seedDir, 'library', 'elements.json'), JSON.stringify(elementsIndex, null, 2) + '\n')

  // 3. 灵感站：27 个目录原样保留，只做完整性和数量校验
  const inspirationRoot = path.join(seedDir, 'library', 'inspirations')
  const inspirations = fs.existsSync(inspirationRoot)
    ? fs.readdirSync(inspirationRoot).filter((d) => {
      try { return fs.statSync(path.join(inspirationRoot, d)).isDirectory() } catch { return false }
    })
    : []
  for (const slug of inspirations) {
    if (!fs.existsSync(path.join(inspirationRoot, slug, 'REFERENCE.md'))) {
      throw new Error(`灵感站 ${slug} 缺少 REFERENCE.md`)
    }
  }
  stats.inspirations.total = inspirations.length
  stats.inspirations.unchanged = inspirations.length

  // 4. 灵感 Feed：只规范媒体域名（实际结构是 /media/*，根域名不是 /catalog/）
  const feedPath = path.join(seedDir, 'inspiration-feed', 'feed.json')
  let feed = readJSON(feedPath)
  if (!feed) {
    const remote = await fetchTextWithFallback(FEED_URL).catch(() => '')
    try { feed = JSON.parse(remote) } catch { feed = null }
  }
  if (feed && Array.isArray(feed.items)) {
    const normalized = { ...feed, mediaBaseUrl: PRIMARY_BASE }
    stats.feed.written = writeIfChanged(feedPath, JSON.stringify(normalized, null, 2) + '\n')
  }

  // 5. 文档模板数量（不由本脚本生成，只统计）
  const templatesRoot = path.join(seedDir, 'doc-templates')
  const docTemplates = fs.existsSync(templatesRoot)
    ? fs.readdirSync(templatesRoot).filter((d) => {
      try { return fs.statSync(path.join(templatesRoot, d)).isDirectory() } catch { return false }
    }).length
    : 0

  const counts = {
    styles: manifestStyles.length,
    elements: elementEntries.length,
    inspirations: inspirations.length,
    docTemplates
  }
  const version = writeSeedVersion(seedDir, manifest, counts)
  stats.version = version.version
  stats.versionChanged = version.changed

  log(`seed: styles ${stats.styles.total}（新增 ${stats.styles.added}，更新 ${stats.styles.updated}，未变 ${stats.styles.unchanged}，移除 ${stats.styles.removed}）`)
  log(`seed: elements ${stats.elements.total}（新增 ${stats.elements.added}，更新 ${stats.elements.updated}，未变 ${stats.elements.unchanged}，移除 ${stats.elements.removed}）`)
  log(`seed: inspirations ${stats.inspirations.total}（未动）`)
  log(`seed: feed ${stats.feed.written ? '已更新' : '未变'}，mediaBaseUrl=${PRIMARY_BASE}`)
  log(`seed: version ${stats.version}${stats.versionChanged ? '（内容有变化，已递增）' : '（内容未变）'}，manifest v${manifest.version} ${manifest.updatedAt}`)
  return stats
}

// MARK: 命令行

async function main() {
  const args = process.argv.slice(2)
  if (args.includes('--check')) {
    const { runCheck } = await import('./catalog-check.mjs')
    const result = await runCheck()
    if (!result.ok) {
      for (const err of result.errors) console.error('FAIL', err)
      process.exitCode = 1
      return
    }
    console.log(`OK ${result.summary}`)
    return
  }
  const urlArg = args.find((a) => a.startsWith('--url='))
  const catalogUrl = urlArg ? urlArg.slice('--url='.length) : CATALOG_URL
  try {
    await syncSeed({ catalogUrl })
  } catch (err) {
    console.error('sync-catalog failed:', err instanceof Error ? err.message : err)
    process.exitCode = 1
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) await main()
