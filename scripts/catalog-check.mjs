// 校验 resources/seed 的结构与数据格式：字段、JSON 可解析、时间不带毫秒、slug 唯一。
//
//   node scripts/catalog-check.mjs        校验并输出 OK
//   node scripts/sync-catalog.mjs --check 同一套校验（不联网）
//
// 只做静态检查，不访问网络；失败时逐条打印 FAIL，退出码 1。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
export const SEED_DIR = path.join(here, '..', 'resources', 'seed')
export const PRIMARY_BASE = 'https://media.spacedesign.art'
const STRICT_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/
const PLATFORMS = new Set(['web', 'app', 'miniapp'])
const KIND_TITLES = { palette: '配色', font: '字体', icon: '图标', motion: '动效', component: '组件' }
const KIND_PREFIX = { palette: 'palette-', font: 'font-', icon: 'icon-', motion: 'motion-', component: 'comp-' }
const DEFAULT_STYLES = 65
const DEFAULT_ELEMENTS = 92
const DEFAULT_INSPIRATIONS = 27

function readText(file) {
  try { return fs.readFileSync(file, 'utf8') } catch { return '' }
}

function readJSON(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return null }
}

function isDir(file) {
  try { return fs.statSync(file).isDirectory() } catch { return false }
}

function listDirs(dir) {
  try {
    return fs.readdirSync(dir).filter((name) => isDir(path.join(dir, name))).sort()
  } catch {
    return []
  }
}

function isString(v) { return typeof v === 'string' }
function isStringArray(v) { return Array.isArray(v) && v.every(isString) }

export async function runCheck({ seedDir = SEED_DIR, log = console.log } = {}) {
  const errors = []
  const fail = (msg) => errors.push(msg)

  if (!isDir(seedDir)) {
    fail(`seed 目录不存在：${seedDir}`)
    return { ok: false, errors, summary: '' }
  }

  // seed 版本
  const versionFile = path.join(seedDir, 'seed-version.json')
  const version = readJSON(versionFile)
  if (!version) fail('seed-version.json 缺失或不是合法 JSON')
  if (version) {
    if (!Number.isInteger(version.version) || version.version < 1) fail('seed-version.version 必须是正整数')
    if (!/^[0-9a-f]{64}$/.test(String(version.contentHash || ''))) fail('seed-version.contentHash 必须是 sha256 十六进制')
    if (version.catalogUpdatedAt && !STRICT_ISO.test(String(version.catalogUpdatedAt))) fail('seed-version.catalogUpdatedAt 带毫秒或格式不对')
    if (!Array.isArray(version.retiredStyleSlugs)) fail('seed-version.retiredStyleSlugs 必须是数组')
  }
  const expectedStyles = Number(version?.styles) || DEFAULT_STYLES
  const expectedElements = Number(version?.elements) || DEFAULT_ELEMENTS
  const expectedInspirations = Number(version?.inspirations) || DEFAULT_INSPIRATIONS
  const retired = new Set((version?.retiredStyleSlugs || []).map(String))

  // 风格
  const styleRoot = path.join(seedDir, 'styles')
  const styleSlugs = listDirs(styleRoot)
  if (styleSlugs.length !== expectedStyles) fail(`styles 目录应有 ${expectedStyles} 个，实际 ${styleSlugs.length}`)
  const styleNames = new Set()
  for (const slug of styleSlugs) {
    const dir = path.join(styleRoot, slug)
    if (retired.has(slug)) fail(`styles 里仍有已下架风格：${slug}`)
    for (const file of ['meta.json', 'DESIGN.md', 'preview.html']) {
      if (!fs.existsSync(path.join(dir, file))) fail(`styles/${slug} 缺少 ${file}`)
    }
    const md = readText(path.join(dir, 'DESIGN.md'))
    const preview = readText(path.join(dir, 'preview.html'))
    if (!md.trim()) fail(`styles/${slug}/DESIGN.md 为空`)
    if (!/<!doctype html/i.test(preview) || !/<\/html>/i.test(preview)) fail(`styles/${slug}/preview.html 不是完整 HTML`)
    const meta = readJSON(path.join(dir, 'meta.json'))
    if (!meta || typeof meta !== 'object') {
      fail(`styles/${slug}/meta.json 不是合法 JSON`)
      continue
    }
    for (const key of ['slug', 'name', 'subtitle', 'platform', 'sourceName', 'license']) {
      if (!isString(meta[key])) fail(`styles/${slug}/meta.json 字段 ${key} 必须是字符串`)
    }
    if (meta.slug !== slug) fail(`styles/${slug}/meta.json 的 slug 与目录名不一致`)
    if (meta.isBuiltIn !== true) fail(`styles/${slug}/meta.json 的 isBuiltIn 必须是 true`)
    if (!PLATFORMS.has(meta.platform)) fail(`styles/${slug}/meta.json 的 platform 非法：${meta.platform}`)
    if (!isStringArray(meta.palette) || meta.palette.length === 0) fail(`styles/${slug}/meta.json 的 palette 必须是非空字符串数组`)
    if (!isStringArray(meta.tags)) fail(`styles/${slug}/meta.json 的 tags 必须是字符串数组`)
    if (typeof meta.lintErrors !== 'number' || typeof meta.lintWarnings !== 'number') fail(`styles/${slug}/meta.json 的 lint 计数必须是数字`)
    if (!STRICT_ISO.test(String(meta.updated || ''))) fail(`styles/${slug}/meta.json 的 updated 必须是带 Z 且不带毫秒的 ISO8601`)
    if (meta.sourceURL !== undefined && !isString(meta.sourceURL)) fail(`styles/${slug}/meta.json 的 sourceURL 必须是字符串`)
    if (styleNames.has(meta.name)) fail(`风格名称重复：${meta.name}`)
    styleNames.add(meta.name)
  }

  // 元素
  const elementRoot = path.join(seedDir, 'library', 'elements')
  const elementSlugs = listDirs(elementRoot)
  if (elementSlugs.length !== expectedElements) fail(`library/elements 应有 ${expectedElements} 个，实际 ${elementSlugs.length}`)
  const kindCounts = {}
  for (const slug of elementSlugs) {
    const dir = path.join(elementRoot, slug)
    for (const file of ['ELEMENT.md', 'preview.html']) {
      if (!fs.existsSync(path.join(dir, file))) fail(`library/elements/${slug} 缺少 ${file}`)
    }
    const md = readText(path.join(dir, 'ELEMENT.md'))
    const preview = readText(path.join(dir, 'preview.html'))
    if (!md.startsWith('# 设计元素：')) fail(`library/elements/${slug}/ELEMENT.md 缺少「# 设计元素：」标题`)
    const heading = md.match(/^# 设计元素：(.+)（(配色|字体|图标|动效|组件)）$/m)
    if (!heading) fail(`library/elements/${slug}/ELEMENT.md 标题格式不对`)
    const title = heading?.[2]
    const kind = Object.keys(KIND_TITLES).find((k) => KIND_TITLES[k] === title)
    if (!kind) fail(`library/elements/${slug} 的 kind 标题无法识别：${title}`)
    if (kind) {
      kindCounts[kind] = (kindCounts[kind] || 0) + 1
      if (!slug.startsWith(KIND_PREFIX[kind])) fail(`library/elements/${slug} 的前缀与 kind ${kind} 不一致`)
    }
    if (!/:root\s*\{/.test(preview)) fail(`library/elements/${slug}/preview.html 缺少 :root CSS 变量`)
    if (!/<div class="stage">/.test(preview)) fail(`library/elements/${slug}/preview.html 缺少 .stage 包裹`)
    if (!/<\/html>/i.test(preview)) fail(`library/elements/${slug}/preview.html 不是完整 HTML`)
    if (!md.includes('```')) fail(`library/elements/${slug}/ELEMENT.md 缺少源码块`)
  }
  if (elementSlugs.length && Object.keys(kindCounts).length === 0) fail('元素 kind 统计为空')

  const indexFile = path.join(seedDir, 'library', 'elements.json')
  const index = readJSON(indexFile)
  if (!index || !Array.isArray(index.elements)) {
    fail('library/elements.json 缺失或缺少 elements 数组')
  } else {
    const indexSlugs = new Set()
    for (const item of index.elements) {
      if (!isString(item.slug) || !isString(item.kind) || !isString(item.name) || !isString(item.summary)) {
        fail('library/elements.json 条目字段不完整')
        continue
      }
      if (indexSlugs.has(item.slug)) fail(`library/elements.json slug 重复：${item.slug}`)
      indexSlugs.add(item.slug)
      if (!STRICT_ISO.test(String(item.updatedAt || ''))) fail(`library/elements.json 的 ${item.slug}.updatedAt 必须不带毫秒`)
      if (!KIND_TITLES[item.kind]) fail(`library/elements.json 的 ${item.slug}.kind 非法：${item.kind}`)
    }
    for (const slug of elementSlugs) if (!indexSlugs.has(slug)) fail(`library/elements/${slug} 不在 elements.json 里`)
    for (const slug of indexSlugs) if (!elementSlugs.includes(slug)) fail(`elements.json 里的 ${slug} 没有对应目录`)
    const sorted = [...index.elements].map((e) => String(e.updatedAt || ''))
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i] > sorted[i - 1]) fail('library/elements.json 未按 updatedAt 从新到旧排序')
    }
  }

  // 灵感站
  const inspirationRoot = path.join(seedDir, 'library', 'inspirations')
  const inspirations = listDirs(inspirationRoot)
  if (inspirations.length !== expectedInspirations) fail(`library/inspirations 应有 ${expectedInspirations} 个，实际 ${inspirations.length}`)
  for (const slug of inspirations) {
    const ref = readText(path.join(inspirationRoot, slug, 'REFERENCE.md'))
    if (!ref.trim()) fail(`library/inspirations/${slug}/REFERENCE.md 缺失或为空`)
    if (!/^# (参考页面|灵感站点)：/m.test(ref)) fail(`library/inspirations/${slug}/REFERENCE.md 标题格式不对`)
  }

  // 灵感 Feed
  const feed = readJSON(path.join(seedDir, 'inspiration-feed', 'feed.json'))
  if (!feed) {
    fail('inspiration-feed/feed.json 缺失或不是合法 JSON')
  } else {
    if (!Array.isArray(feed.items) || feed.items.length === 0) fail('inspiration-feed/feed.json 的 items 必须是非空数组')
    if (String(feed.mediaBaseUrl || '').replace(/\/$/, '') !== PRIMARY_BASE) fail(`feed.mediaBaseUrl 应为 ${PRIMARY_BASE}，实际 ${feed.mediaBaseUrl}`)
    if (feed.updatedAt && !STRICT_ISO.test(String(feed.updatedAt))) fail('feed.updatedAt 带毫秒或格式不对')
    const ids = new Set()
    for (const item of feed.items || []) {
      if (!isString(item.id) || !item.id) fail('feed item 缺少 id')
      else if (ids.has(item.id)) fail(`feed item id 重复：${item.id}`)
      else ids.add(item.id)
      if (!isString(item.posterUrl) || !item.posterUrl) fail(`feed item ${item.id} 缺少 posterUrl`)
      if (!isString(item.title)) fail(`feed item ${item.id} 缺少 title`)
    }
    if (feed.items.length < 100) fail(`feed items 数量异常：${feed.items.length}`)
  }

  const summary = [
    `styles=${styleSlugs.length}`,
    `elements=${elementSlugs.length}`,
    `inspirations=${inspirations.length}`,
    `feed=${feed?.items?.length ?? 0}`,
    `version=${version?.version ?? 0}`,
    `kinds=${Object.entries(kindCounts).map(([k, v]) => `${k}:${v}`).join(',')}`
  ].join(' ')
  if (errors.length === 0) log(`catalog-check OK ${summary}`)
  return { ok: errors.length === 0, errors, summary }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const result = await runCheck()
  if (!result.ok) {
    for (const err of result.errors) console.error('FAIL', err)
    process.exitCode = 1
  }
}
