import fs from 'node:fs'
import path from 'node:path'
import { app, nativeImage, net } from 'electron'
import type {
  CreateRef, DocCreateInput, DocItem, DocTreeMap, ElementItem, FeedItem, ForkStaged, InspirationItem, Platform, ProtoItem,
  StarsCache, StyleCard, StyleMeta, TemplateItem, TemplateSlotInput
} from '../shared/types'
import type { ExtractedSample, ExtractedWebPayload, LocalFileExtraction } from './extract'
import {
  analyzeLocalHTML, applyElementToDesignMD, buildExtractedDesignMD, buildMinimalDesignMD, domTokensJSON,
  ensureLintCleanDesignMD, guessPlatformFromImage, layoutLabel, parseElementSpec, renameDesignMDName,
  sampleFromScreenshot, sampleFromWebPayload, samplePixels, bitmapToRgba
} from './extract'
import type { DesignLintResult } from './designlint'
import { validateDesignMD } from './designlint'
import { RemoteCatalog, feedItemsFromCache, type CatalogElementIndex } from './catalog'
import { skills } from '../shared/catalogs'

const KIND_TITLES: Record<string, string> = {
  comp: '组件', motion: '动效', icon: '图标', palette: '配色', font: '字体'
}
const KIND_BY_TITLE: Record<string, string> = {
  '组件': 'comp', '动效': 'motion', '图标': 'icon', '配色': 'palette', '字体': 'font'
}

interface SeedVersion {
  version: number
  contentHash?: string
  catalogVersion?: number
  catalogUpdatedAt?: string
  generatedAt?: string
  styles?: number
  elements?: number
  inspirations?: number
  docTemplates?: number
  retiredStyleSlugs?: string[]
}

function readText(file: string): string {
  try { return fs.readFileSync(file, 'utf8') } catch { return '' }
}

function readJSON<T>(file: string): T | null {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) as T } catch { return null }
}

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true })
}

function copyTreeMissing(from: string, to: string): void {
  if (!fs.existsSync(from)) return
  const stat = fs.statSync(from)
  if (stat.isDirectory()) {
    ensureDir(to)
    for (const name of fs.readdirSync(from)) copyTreeMissing(path.join(from, name), path.join(to, name))
  } else if (!fs.existsSync(to)) {
    ensureDir(path.dirname(to))
    fs.copyFileSync(from, to)
  }
}

function listDirs(dir: string): string[] {
  try {
    return fs.readdirSync(dir).filter((name) => {
      try { return fs.statSync(path.join(dir, name)).isDirectory() } catch { return false }
    })
  } catch {
    return []
  }
}

/** 内容没变就不动文件（保留 mtime，避免预览和监听器被无意义刷新） */
function copyFileIfChanged(from: string, to: string): void {
  try {
    const next = fs.readFileSync(from)
    try {
      const old = fs.readFileSync(to)
      if (old.length === next.length && old.equals(next)) return
    } catch {}
    ensureDir(path.dirname(to))
    fs.writeFileSync(to, next)
  } catch {}
}

function isoTimestamp(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z')
}

/** meta.json 能否被原生 StyleMeta 解码：缺字段或类型不对就当作没有 meta，走自愈 */
function isStyleMetaLike(value: unknown): value is StyleMeta {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const meta = value as Record<string, unknown>
  return typeof meta.slug === 'string' &&
    typeof meta.name === 'string' &&
    typeof meta.subtitle === 'string' &&
    (meta.platform === 'web' || meta.platform === 'app' || meta.platform === 'miniapp') &&
    typeof meta.isBuiltIn === 'boolean' &&
    typeof meta.sourceName === 'string' &&
    typeof meta.license === 'string' &&
    Array.isArray(meta.palette) &&
    Array.isArray(meta.tags)
}

export class Store {
  root: string
  catalog: RemoteCatalog

  constructor() {
    const env = process.env.SPACEDESIGN_ROOT
    this.root = env ? path.resolve(env) : path.join(app.getPath('documents'), 'SpaceDesign')
    this.catalog = new RemoteCatalog(this.root, { stageDelete: (dir) => this.stageDelete(dir) })
    this.bootstrap()
    this.catalog.start()
  }

  get seedDir(): string {
    return app.isPackaged
      ? path.join(process.resourcesPath, 'seed')
      : path.join(__dirname, '..', '..', 'resources', 'seed')
  }

  private bootstrap(): void {
    ensureDir(this.root)
    // seed 版本在复制前读：升级时刷新内置卡，但绝不覆盖用户自建卡
    const bundledVersion = readJSON<SeedVersion>(path.join(this.seedDir, 'seed-version.json'))
    const localVersion = readJSON<SeedVersion>(path.join(this.root, 'seed-version.json'))
    copyTreeMissing(this.seedDir, this.root)
    for (const dir of ['styles', 'prototypes', 'docs', 'doc-templates', 'library', 'inspiration-feed']) {
      ensureDir(path.join(this.root, dir))
    }
    if (bundledVersion && Number(bundledVersion.version) > Number(localVersion?.version ?? 0)) {
      this.refreshBuiltInsFromSeed()
      try {
        fs.copyFileSync(path.join(this.seedDir, 'seed-version.json'), path.join(this.root, 'seed-version.json'))
      } catch {}
    }
    this.retireBuiltInStyles()
    if (process.env.SD_CATALOG_SELFTEST === '1') this.runCatalogSelfTest()
  }

  /** seed 升级：只覆盖内置卡和内置元素库，用户自建风格保持原样 */
  private refreshBuiltInsFromSeed(): void {
    for (const slug of listDirs(path.join(this.seedDir, 'library', 'elements'))) {
      // 远端缓存里的同名元素优先，别用旧 seed 覆盖
      if (fs.existsSync(path.join(this.root, 'remote-catalog', 'elements', slug, 'ELEMENT.md'))) continue
      for (const rel of ['ELEMENT.md', 'preview.html']) {
        copyFileIfChanged(path.join(this.seedDir, 'library', 'elements', slug, rel), path.join(this.root, 'library', 'elements', slug, rel))
      }
    }
    copyFileIfChanged(path.join(this.seedDir, 'library', 'elements.json'), path.join(this.root, 'library', 'elements.json'))
    for (const slug of listDirs(path.join(this.seedDir, 'styles'))) {
      const seedMeta = readJSON<StyleMeta>(path.join(this.seedDir, 'styles', slug, 'meta.json'))
      if (!seedMeta?.isBuiltIn) continue
      const localMeta = readJSON<StyleMeta>(path.join(this.root, 'styles', slug, 'meta.json'))
      if (localMeta && localMeta.isBuiltIn === false) continue
      for (const rel of ['meta.json', 'DESIGN.md', 'preview.html']) {
        copyFileIfChanged(path.join(this.seedDir, 'styles', slug, rel), path.join(this.root, 'styles', slug, rel))
      }
    }
  }

  /** 下架的内置卡走已有删除机制（先挪走，随后进废纸篓），用户自建卡不碰 */
  private retireBuiltInStyles(): void {
    for (const slug of this.catalog.retiredStyleSlugs()) {
      if (!slug || /[/\\]|\.\./.test(slug)) continue
      const dir = path.join(this.root, 'styles', slug)
      if (!fs.existsSync(dir)) continue
      const meta = readJSON<StyleMeta>(path.join(dir, 'meta.json'))
      if (!meta?.isBuiltIn) continue
      try { this.stageDelete(dir) } catch {}
    }
  }

  /** 调试：SD_CATALOG_SELFTEST=1 时同步一次并打印结果后退出（验证编译产物里的远端同步） */
  private runCatalogSelfTest(): void {
    void this.catalog.sync(true).then((stats) => {
      const report = {
        ...stats,
        styles: this.styles().length,
        elements: this.elements().length,
        feed: this.feed().items.length
      }
      console.log('CATALOG SELFTEST', JSON.stringify(report))
      app.quit()
    }).catch((err) => {
      console.error('CATALOG SELFTEST FAIL', err instanceof Error ? err.message : err)
      app.exit(1)
    })
  }

  fileUrl(relative: string): string {
    return 'sd://data/' + relative.replace(/\\/g, '/').split('/').filter(Boolean).map(encodeURIComponent).join('/')
  }

  resolveSafe(relative: string): string | null {
    const cleaned = String(relative || '').replace(/^[/\\]+/, '')
    const abs = path.resolve(this.root, cleaned)
    const rel = path.relative(this.root, abs)
    if (rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))) return abs
    return null
  }

  // MARK: 删除可撤销：先挪到数据目录里的 .trash-pending，提示条消失后再放进废纸篓 / 回收站；撤销就挪回原处

  private get pendingRoot(): string { return path.join(this.root, '.trash-pending') }

  /** 先把要删的目录挪走，返回撤销用的 token */
  stageDelete(dir: string): string {
    const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    const holder = path.join(this.pendingRoot, token)
    ensureDir(holder)
    const rel = path.relative(this.root, dir)
    fs.writeFileSync(path.join(holder, '.origin'), rel)
    fs.renameSync(dir, path.join(holder, path.basename(dir)))
    return token
  }

  /** 撤销删除：挪回原处，原处已被占用就加后缀 */
  restoreDelete(token: string): boolean {
    if (!/^[a-z0-9-]+$/.test(token)) return false
    const holder = path.join(this.pendingRoot, token)
    const rel = readText(path.join(holder, '.origin')).trim()
    const target = rel ? this.resolveSafe(rel) : null
    if (!target) return false
    const staged = path.join(holder, path.basename(target))
    if (!fs.existsSync(staged)) return false
    let dest = target
    let n = 2
    while (fs.existsSync(dest)) dest = `${target}-${n++}`
    ensureDir(path.dirname(dest))
    fs.renameSync(staged, dest)
    fs.rmSync(holder, { recursive: true, force: true })
    return true
  }

  /** 真正删除：放进系统废纸篓 / 回收站 */
  async flushDelete(token: string, trash: (target: string) => Promise<void>): Promise<void> {
    if (!/^[a-z0-9-]+$/.test(token)) return
    const holder = path.join(this.pendingRoot, token)
    if (!fs.existsSync(holder)) return
    for (const name of fs.readdirSync(holder)) {
      if (name === '.origin') continue
      try { await trash(path.join(holder, name)) } catch {}
    }
    try { fs.rmSync(path.join(holder, '.origin'), { force: true }); fs.rmdirSync(holder) } catch {}
  }

  /** 启动和退出时把上次没处理完的删除都放进废纸篓 */
  async flushAllDeletes(trash: (target: string) => Promise<void>): Promise<void> {
    if (!fs.existsSync(this.pendingRoot)) return
    for (const token of fs.readdirSync(this.pendingRoot)) await this.flushDelete(token, trash)
    try { if (fs.readdirSync(this.pendingRoot).length === 0) fs.rmdirSync(this.pendingRoot) } catch {}
  }

  stylePreviewInfo(slug: string): { file: string; platform: Platform; stamp: string; fallbackUrl: string | null } | null {
    if (!slug || /[/\\]|\.\./.test(slug)) return null
    const dir = this.resolveSafe(path.join('styles', slug))
    if (!dir) return null
    const rel = styleDisplayFile(dir)
    if (!rel) return null
    const file = path.join(dir, rel)
    const meta = readJSON<StyleMeta>(path.join(dir, 'meta.json'))
    // 新位置是 source/capture.png；旧版本把截图写在卡根，读取时兼容
    const capture = fs.existsSync(path.join(dir, 'source', 'capture.png'))
      ? `styles/${slug}/source/capture.png`
      : fs.existsSync(path.join(dir, 'capture.png')) ? `styles/${slug}/capture.png` : null
    return {
      file,
      platform: (meta?.platform as Platform) || 'web',
      stamp: Math.round(fs.statSync(file).mtimeMs).toString(36),
      fallbackUrl: capture ? this.fileUrl(capture) : null
    }
  }

  private dirs(name: string): string[] {
    const dir = path.join(this.root, name)
    if (!fs.existsSync(dir)) return []
    return fs.readdirSync(dir).filter((slug) => {
      try { return fs.statSync(path.join(dir, slug)).isDirectory() } catch { return false }
    })
  }

  styles(): StyleCard[] {
    const retired = this.catalog.retiredStyleSlugs()
    return this.dirs('styles').map((slug) => {
      const dir = path.join(this.root, 'styles', slug)
      const rawMeta = readJSON<unknown>(path.join(dir, 'meta.json'))
      const meta = isStyleMetaLike(rawMeta) ? rawMeta : this.healStyleMeta(slug, dir)
      if (!meta) return null
      // 下架的内置卡不再展示；用户自建卡即使 slug 撞了也不过滤
      if (meta.isBuiltIn && retired.has(slug)) return null
      meta.slug ||= slug
      meta.palette ||= []
      meta.tags ||= []
      const designMD = readText(path.join(dir, 'DESIGN.md'))
      const preview = fs.existsSync(path.join(dir, 'preview.html'))
        ? this.fileUrl(`styles/${slug}/preview.html`)
        : null
      const display = styleDisplayFile(dir)
      return { meta, designMD, previewUrl: preview, displayUrl: display ? this.fileUrl(`styles/${slug}/${display}`) : null }
    }).filter(Boolean) as StyleCard[]
  }

  /**
   * 有 DESIGN.md 但没有 meta.json（Agent 直接在 styles/<slug>/ 里写文件）时自动补一份「我的风格」，
   * 行为对齐原生 ProtoStore.loadStyles：名字取一级标题，platform 默认 web，palette 从 DESIGN.md 提取。
   */
  private healStyleMeta(slug: string, dir: string): StyleMeta | null {
    const mdPath = path.join(dir, 'DESIGN.md')
    const designMD = readText(mdPath)
    if (!designMD.trim()) return null
    const heading = designMD.match(/^#\s+(.+)$/m)?.[1]?.trim()
    const frontName = designMD.match(/^\s*name:\s*["']?(.+?)["']?\s*$/m)?.[1]?.trim()
    const description = designMD.match(/^\s*description:\s*["']?(.+?)["']?\s*$/m)?.[1]?.trim()
    const platformMatch = designMD.match(/^\s*platform:\s*["']?(web|app|miniapp)\b/m)
    const palette = extractPaletteFromDesignMD(designMD)
    const meta: StyleMeta = {
      slug,
      name: (heading || frontName || slug).slice(0, 60),
      subtitle: description || '自定义提炼风格 Skill',
      platform: (platformMatch?.[1] as Platform) || 'web',
      isBuiltIn: false,
      sourceName: '本地 / Agent 创建',
      license: '自定义',
      palette,
      tags: ['自定义'],
      lintErrors: 0,
      lintWarnings: 0,
      updated: (() => {
        try { return isoTimestamp(new Date(fs.statSync(mdPath).mtimeMs)) } catch { return isoNow() }
      })()
    }
    try {
      fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
    } catch {}
    return meta
  }

  /** 由视觉基因生成 DESIGN.md，落盘前用 designlint 自检，errors 必须为 0 */
  private designMDForSample(input: {
    name: string
    sample: ExtractedSample
    platform: Platform
    sourceUrl?: string
    sourceName?: string
    note?: string
  }): { designMD: string; lint: DesignLintResult } {
    const built = buildExtractedDesignMD(input)
    return ensureLintCleanDesignMD(built, input.name, () => buildMinimalDesignMD(input.name))
  }

  private writeStyleMetaFile(dir: string, meta: StyleMeta): void {
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
  }

  /** 写 DESIGN.md 与 meta 里的 lint 计数（同一份 meta 里已有的字段，不新增未知字段） */
  private writeStyleMD(slug: string, designMD: string, lint: DesignLintResult = validateDesignMD(designMD)): void {
    const dir = this.resolveSafe(path.join('styles', slug))
    if (!dir || !fs.existsSync(dir)) throw new Error('风格不存在')
    fs.writeFileSync(path.join(dir, 'DESIGN.md'), designMD, 'utf8')
    const metaPath = path.join(dir, 'meta.json')
    const meta = readJSON<any>(metaPath)
    if (!meta) return
    meta.lintErrors = lint.errors.length
    meta.lintWarnings = lint.warnings.length
    const palette = extractPaletteFromDesignMD(designMD)
    if (palette.length > 0) meta.palette = palette
    meta.updated = isoNow()
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2))
  }

  /** 存一份新的「我的风格」，行为对齐原生 ProtoStore.saveCustomStyle */
  private saveCustomStyle(input: {
    name: string
    subtitle: string
    platform: Platform
    sourceName: string
    sourceURL?: string
    tags: string[]
    designMD: string
    lint: DesignLintResult
    palette: string[]
  }): StyleCard {
    const slug = this.uniqueSlug('styles', sanitizeSlug(input.name) || 'custom-style')
    const dir = path.join(this.root, 'styles', slug)
    ensureDir(dir)
    const meta: StyleMeta = {
      slug,
      name: input.name,
      subtitle: input.subtitle,
      platform: input.platform,
      isBuiltIn: false,
      sourceName: input.sourceName,
      ...(input.sourceURL ? { sourceURL: input.sourceURL } : {}),
      license: '自有提炼',
      palette: input.palette.length > 0 ? input.palette : extractPaletteFromDesignMD(input.designMD),
      tags: input.tags,
      lintErrors: input.lint.errors.length,
      lintWarnings: input.lint.warnings.length,
      updated: isoNow()
    }
    fs.writeFileSync(path.join(dir, 'DESIGN.md'), input.designMD, 'utf8')
    this.writeStyleMetaFile(dir, meta)
    return this.styles().find((s) => s.meta.slug === slug)!
  }

  createExtractedStyleFromWeb(payload: ExtractedWebPayload): StyleCard {
    const baseName = payload.title.trim() || (() => { try { return new URL(payload.url).hostname } catch { return '提取风格' } })()
    const baseSlug = sanitizeSlug(baseName) || 'custom-style'
    const slug = this.uniqueSlug('styles', baseSlug)
    const dir = path.join(this.root, 'styles', slug)
    ensureDir(dir)
    const now = isoNow()
    const host = (() => { try { return new URL(payload.url).hostname.replace(/^www\./, '') } catch { return '网页提取' } })()
    const sample = sampleFromWebPayload(payload)
    const { designMD, lint } = this.designMDForSample({
      name: baseName.slice(0, 28),
      sample,
      platform: payload.platform,
      sourceUrl: payload.url,
      sourceName: host
    })
    const meta: StyleMeta = {
      slug,
      name: baseName.slice(0, 28),
      subtitle: `提炼自 ${host} · ${layoutLabel(sample.layout)}`,
      platform: payload.platform,
      isBuiltIn: false,
      sourceName: host,
      sourceURL: payload.url,
      license: '自有提炼',
      palette: sample.palette,
      tags: ['网页提取', layoutLabel(sample.layout), sample.darkRatio > 0 ? '暗色' : '浅色'],
      lintErrors: lint.errors.length,
      lintWarnings: lint.warnings.length,
      updated: now
    }
    this.writeStyleMetaFile(dir, meta)
    fs.writeFileSync(path.join(dir, 'DESIGN.md'), designMD, 'utf8')
    const sourceDir = path.join(dir, 'source')
    ensureDir(sourceDir)
    // 和原生版共用 source/dom-tokens.json：Agent 精修时读这份真实采样
    fs.writeFileSync(path.join(sourceDir, 'dom-tokens.json'), domTokensJSON(sample), 'utf8')
    if (payload.html) {
      fs.writeFileSync(path.join(dir, 'preview.html'), payload.html, 'utf8')
    }
    if (payload.shotDataUrl) {
      const b64 = payload.shotDataUrl.replace(/^data:image\/[^;]+;base64,/, '')
      fs.writeFileSync(path.join(sourceDir, 'capture.png'), Buffer.from(b64, 'base64'))
    }
    return this.styles().find((s) => s.meta.slug === slug)!
  }

  createExtractedStyleFromFile(input: {
    kind: 'image' | 'html'
    title: string
    /** 调用方选定的平台；不传时按截图比例或 HTML 骨架猜 */
    platform?: Platform
    html?: string
    shotDataUrl?: string
    palette?: string[]
    fonts?: string[]
    sample?: ExtractedSample
  } & Partial<Pick<LocalFileExtraction, 'platformGuess'>>): StyleCard {
    const baseName = input.title.trim() || (input.kind === 'html' ? 'HTML 风格' : '截图风格')
    const slug = this.uniqueSlug('styles', sanitizeSlug(baseName) || 'custom-style')
    const dir = path.join(this.root, 'styles', slug)
    ensureDir(dir)
    const now = isoNow()
    const palette = input.palette ?? []
    const fonts = input.fonts ?? []
    let sample: ExtractedSample | null = input.sample ?? null
    let platform: Platform = input.platform ?? input.platformGuess ?? 'web'

    if (input.kind === 'html' && !sample) {
      sample = analyzeLocalHTML(input.html ?? '', baseName).sample
    }
    if (input.kind === 'image' && input.shotDataUrl) {
      const decoded = decodeShotBitmap(input.shotDataUrl)
      if (decoded) {
        const pixel = samplePixels({ width: decoded.width, height: decoded.height, pixels: decoded.pixels })
        // 按截图比例猜平台：宽小于 560 或高宽比大于 1.5 判 APP。
        // 调用方明确选了网页时按截图纠正成 APP，手机截图不会被写成桌面侧栏骨架。
        const guessed = guessPlatformFromImage(decoded.width, decoded.height)
        if (!input.platform || input.platform === 'web') platform = guessed
        sample = sampleFromScreenshot({ pixel, title: baseName, platform, width: decoded.width, height: decoded.height })
      }
    }
    if (!sample) {
      // 图片解不开（少见格式）时退回调用方给的色板，仍然走同一套 DESIGN.md 生成与校验
      sample = sampleFromWebPayload({
        title: baseName,
        url: '',
        platform,
        palette: palette.length > 0 ? palette : ['#1F1E1D', '#F9F8F6', '#FFFFFF', '#E6E3DD'],
        fonts: fonts.length > 0 ? fonts : ['system-ui'],
        radii: ['10px'],
        bg: palette[1] || '#F9F8F6',
        surface: palette[2] || '#FFFFFF',
        text: '#1F1E1D',
        textSecondary: '#6E6C66',
        border: palette[3] || '#E6E3DD',
        primary: palette[0] || '#1F1E1D',
        html: '',
        shotDataUrl: ''
      })
    }
    const { designMD, lint } = this.designMDForSample({
      name: baseName.slice(0, 28),
      sample,
      platform,
      sourceName: input.kind === 'html' ? '本地 HTML' : '参考截图',
      note: input.kind === 'image'
        ? `请结合同目录参考截图 \`${path.join(dir, 'source', 'capture.png')}\` 补全配色、排版与组件细节。`
        : undefined
    })
    const meta: StyleMeta = {
      slug,
      name: baseName.slice(0, 28),
      subtitle: input.kind === 'html'
        ? `提取自本地 HTML · ${layoutLabel(sample.layout)}`
        : '提取自参考截图，像素真实取色，可交给 Agent 进一步细化',
      platform,
      isBuiltIn: false,
      sourceName: input.kind === 'html' ? '本地 HTML' : '参考截图',
      license: '自有提炼',
      palette: sample.palette,
      tags: [input.kind === 'html' ? 'HTML 提取' : '截图提取', layoutLabel(sample.layout)],
      lintErrors: lint.errors.length,
      lintWarnings: lint.warnings.length,
      updated: now
    }
    this.writeStyleMetaFile(dir, meta)
    fs.writeFileSync(path.join(dir, 'DESIGN.md'), designMD, 'utf8')
    ensureDir(path.join(dir, 'source'))
    fs.writeFileSync(path.join(dir, 'source', 'dom-tokens.json'), domTokensJSON(sample), 'utf8')
    if (input.html) {
      fs.writeFileSync(path.join(dir, 'preview.html'), input.html, 'utf8')
    } else if (input.shotDataUrl) {
      const b64 = input.shotDataUrl.replace(/^data:image\/[^;]+;base64,/, '')
      fs.writeFileSync(path.join(dir, 'source', 'capture.png'), Buffer.from(b64, 'base64'))
      fs.writeFileSync(path.join(dir, 'preview.html'), `<!doctype html><html><body style="margin:0;background:#f9f8f6;display:grid;place-items:center;min-height:100vh"><img src="./source/capture.png" style="max-width:100%;height:auto;display:block"/></body></html>`, 'utf8')
    }
    return this.styles().find((s) => s.meta.slug === slug)!
  }

  /**
   * 保存 DESIGN.md：用 designlint 计算 lintErrors / lintWarnings 写回 meta（替换原来恒为 0 的占位），
   * 只更新 meta 里本来就有的字段，不新增未知字段。返回值额外带 lint，供界面提示用（不落盘）。
   */
  updateStyleMD(slug: string, designMD: string): StyleCard & { lint: DesignLintResult } {
    const lint = validateDesignMD(designMD)
    this.writeStyleMD(slug, designMD, lint)
    const card = this.styles().find((s) => s.meta.slug === slug)!
    return Object.assign(card, { lint })
  }

  renameStyle(slug: string, name: string): StyleCard {
    const dir = this.resolveSafe(path.join('styles', slug))
    if (!dir || !fs.existsSync(dir)) throw new Error('风格不存在')
    const trimmed = name.trim()
    if (!trimmed) throw new Error('名称不能为空')
    // 同步修改 DESIGN.md 里的 name 字段与一级标题，和原生 ProtoStore.renameStyle 一致
    const mdPath = path.join(dir, 'DESIGN.md')
    const md = readText(mdPath)
    if (md.trim()) fs.writeFileSync(mdPath, renameDesignMDName(md, trimmed), 'utf8')
    const metaPath = path.join(dir, 'meta.json')
    const meta = readJSON<any>(metaPath) || { slug }
    meta.name = trimmed
    meta.updated = isoNow()
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2))
    return this.styles().find((s) => s.meta.slug === slug)!
  }

  /**
   * 元素套用到风格卡（内核）。配色与字体改写 YAML Token，其余写带 spaceproto 标记的章节，
   * 写完重新算 lint。内置卡不改原卡，另存一张到「我的风格」，和原生 AppModel.applyElement 一致。
   *
   * 接线代理需要补的 IPC（本次没改 index.ts / preload / api.ts）：
   * - index.ts：ipcMain.handle('styles:apply-element', (_e, slug: string, elementSlug: string) => store.applyElementToStyle(slug, elementSlug))
   * - preload：applyElementToStyle: (slug, elementSlug) => ipcRenderer.invoke('styles:apply-element', slug, elementSlug)
   * - api.ts：applyElementToStyle(slug: string, elementSlug: string): Promise<{ card: StyleCard; created: boolean; previousMD: string }>
   *
   * 返回说明：card 是套用后的卡（内置卡会变成新卡，slug 不同）；created 为 true 时撤销用 deleteStyle(card.meta.slug)；
   * previousMD 是套用前的 DESIGN.md，撤销时回写 updateStyleMD(card.meta.slug, previousMD)。
   * 界面入口（Featured 元素详情的「套用到风格」弹层）等 IPC 接好后补，本次只做内核。
   */
  applyElementToStyle(slug: string, elementSlug: string): { card: StyleCard; created: boolean; previousMD: string } {
    const element = this.elements().find((item) => item.slug === elementSlug)
    if (!element) throw new Error('元素不存在')
    const card = this.styles().find((item) => item.meta.slug === slug)
    if (!card) throw new Error('风格不存在')
    const spec = parseElementSpec({
      slug: element.slug,
      kind: element.kind,
      name: element.name,
      elementMD: element.elementMD,
      summary: element.summary
    })
    const next = applyElementToDesignMD(card.designMD, spec)
    // 套用是在用户已有的卡上改，不能因为卡本身不规范就整份换成模板；
    // 缺章节能补就补，剩下的交给 lint 计数显示。
    const built = ensureLintCleanDesignMD(next, card.meta.name)
    if (card.meta.isBuiltIn) {
      const created = this.saveCustomStyle({
        name: `${card.meta.name} · ${element.name}`,
        subtitle: `基于 ${card.meta.name}，套用${element.kindTitle}「${element.name}」`,
        platform: card.meta.platform,
        sourceName: card.meta.sourceName,
        sourceURL: card.meta.sourceURL,
        tags: [...card.meta.tags, element.kindTitle],
        designMD: built.designMD,
        lint: built.lint,
        palette: card.meta.palette
      })
      return { card: created, created: true, previousMD: card.designMD }
    }
    this.writeStyleMD(slug, built.designMD, built.lint)
    return { card: this.styles().find((s) => s.meta.slug === slug)!, created: false, previousMD: card.designMD }
  }

  deleteStyle(slug: string): string | null {
    const dir = this.resolveSafe(path.join('styles', slug))
    if (!dir || !fs.existsSync(dir)) return null
    const meta = readJSON<StyleMeta>(path.join(dir, 'meta.json'))
    if (meta?.isBuiltIn) throw new Error('内置风格不支持删除')
    return this.stageDelete(dir)
  }

  prototypes(): ProtoItem[] {
    return this.dirs('prototypes').map((id) => {
      const dir = path.join(this.root, 'prototypes', id)
      const meta = readJSON<any>(path.join(dir, 'meta.json'))
      const promptText = readText(path.join(dir, 'prompt.md'))
      const rawPages: any[] = readJSON<any[]>(path.join(dir, 'pages.json')) ?? [{ file: 'index.html', title: meta?.title ?? id }]
      const pages = rawPages.map((p) => {
        const file = String(p?.file ?? 'index.html').replace(/^[/\\]+/, '')
        const abs = this.resolveSafe(path.join('prototypes', id, file))
        return {
          file,
          title: p?.title ?? id,
          url: this.fileUrl(`prototypes/${id}/${file}`),
          ...(p?.source ? { source: String(p.source) } : {}),
          ...(p?.note ? { note: String(p.note) } : {}),
          exists: !!abs && fs.existsSync(abs)
        }
      })
      const indexFile = path.join(dir, 'index.html')
      const hasHTML = fs.existsSync(indexFile) || pages.some((p) => {
        const safe = this.resolveSafe(path.join('prototypes', id, p.file))
        return !!safe && fs.existsSync(safe)
      })
      const updated = latestIso(meta?.updated, indexFile, dir)
      const item: ProtoItem = {
        meta: {
          id,
          title: meta?.title?.trim() || id,
          platform: (meta?.platform as Platform) || 'web',
          styleName: meta?.styleName ?? '',
          styleSlug: meta?.styleSlug ?? '',
          created: meta?.created,
          updated,
          ...(typeof meta?.writer === 'string' && meta.writer ? { writer: meta.writer } : {})
        },
        promptText,
        pages,
        hasHTML,
        indexUrl: fs.existsSync(indexFile) ? this.fileUrl(`prototypes/${id}/index.html`) : (pages[0]?.url ?? null),
        isFork: meta?.styleSlug === 'fork'
      }
      return item
    }).sort((a, b) => (b.meta.updated ?? '').localeCompare(a.meta.updated ?? ''))
  }

  /**
   * 新建设计。mixNote 是「风格混搭」的中文说明（stylemix.buildPromptSnippet 生成），
   * 原样附在 prompt.md 的需求之后；writer 记录谁在写（api / mcp），只在有值时写进 meta.json。
   */
  createPrototype(input: {
    title: string
    platform: Platform
    styleSlug: string
    requirement: string
    refs?: string[]
    mixNote?: string
    writer?: string
  }): ProtoItem {
    const styles = this.styles()
    const style = styles.find((s) => s.meta.slug === input.styleSlug) ?? styles[0]
    const id = this.uniqueId('prototypes', `${monthDay()}-${sanitize(input.title)}`)
    const dir = path.join(this.root, 'prototypes', id)
    ensureDir(dir)
    const now = isoNow()
    const meta = {
      id,
      title: input.title,
      platform: input.platform,
      styleName: style?.meta.name ?? '未选择',
      styleSlug: style?.meta.slug ?? '',
      created: now,
      updated: now,
      ...(input.writer ? { writer: input.writer } : {})
    }
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
    let prompt = prototypePrompt(id, dir, input, style?.designMD ?? '', style?.meta.slug ?? '')
    const refNote = this.attachCreateRefs(input.refs ?? [], dir)
    if (refNote) prompt += '\n' + refNote + '\n'
    fs.writeFileSync(path.join(dir, 'prompt.md'), prompt)
    return this.prototypes().find((p) => p.meta.id === id)!
  }

  // MARK: 新建设计的参考：截图或 HTML，先放在 .create-refs，创建时拷进设计的 refs/（和原生版同一个目录）

  private get refsDir(): string { return path.join(this.root, '.create-refs') }

  createRefs(): CreateRef[] {
    if (!fs.existsSync(this.refsDir)) return []
    return fs.readdirSync(this.refsDir).filter((f) => !f.startsWith('.')).sort().map((f) => {
      const ext = path.extname(f).toLowerCase()
      return {
        id: f,
        name: path.basename(f, ext).replace(/^\d+-/, ''),
        isHTML: ext === '.html' || ext === '.htm',
        url: this.fileUrl(`.create-refs/${f}`)
      }
    })
  }

  private refTarget(name: string, ext: string): string {
    ensureDir(this.refsDir)
    const clean = name.replace(/[\\/]/g, ' ').slice(0, 40)
    return path.join(this.refsDir, `${Date.now()}-${clean}.${ext}`)
  }

  addCreateRefFiles(paths: string[]): number {
    let added = 0
    for (const fp of paths) {
      try {
        const ext = path.extname(fp).toLowerCase().slice(1)
        if (!REF_IMAGE_EXTS.includes(ext) && ext !== 'html' && ext !== 'htm') continue
        if (!fs.statSync(fp).isFile()) continue
        fs.copyFileSync(fp, this.refTarget(path.basename(fp, path.extname(fp)), ext))
        added++
      } catch {}
    }
    return added
  }

  addCreateRefImage(png: Buffer, name = '截图'): void {
    fs.writeFileSync(this.refTarget(name, 'png'), png)
  }

  removeCreateRef(id: string): void {
    const file = path.join(this.refsDir, path.basename(id))
    try { fs.unlinkSync(file) } catch {}
  }

  /** 把 .create-refs 里选中的参考拷进设计的 refs/，返回写进提示词的一段 */
  private attachCreateRefs(ids: string[], dir: string): string {
    const files = ids.map((id) => path.join(this.refsDir, path.basename(id))).filter((f) => fs.existsSync(f))
    if (!files.length) return ''
    const out = path.join(dir, 'refs')
    ensureDir(out)
    const lines: string[] = []
    files.forEach((f, i) => {
      const ext = path.extname(f).toLowerCase()
      const name = path.basename(f, ext).replace(/^\d+-/, '')
      const target = path.join(out, `${String(i + 1).padStart(2, '0')}-${name}${ext}`)
      try {
        fs.copyFileSync(f, target)
        fs.unlinkSync(f)
        lines.push(`- ${ext === '.html' || ext === '.htm' ? '参考 HTML' : '参考图'}：\`${target}\``)
      } catch {}
    })
    if (!lines.length) return ''
    return `## 用户给的参考（先看一遍）\n${lines.join('\n')}\n参考它们的版式、模块和内容组织；配色、字体和组件样式仍以选定的风格 Skill 为准，除非需求里另有说明。`
  }

  /** 本地 HTML 直接存成一份设计 */
  importDesignHTML(filePath: string): ProtoItem {
    const html = readTextAuto(filePath)
    const title = (html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] ?? path.basename(filePath, path.extname(filePath))).trim() || '本地设计'
    const id = this.uniqueId('prototypes', `${monthDay()}-${sanitize(title)}`)
    const dir = path.join(this.root, 'prototypes', id)
    ensureDir(dir)
    fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf8')
    copyRelativeAssets(html, path.dirname(filePath), dir)
    const now = isoNow()
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ id, title, platform: 'web', styleName: '本地导入', styleSlug: '', created: now, updated: now }, null, 2))
    fs.writeFileSync(path.join(dir, 'prompt.md'), `# ${title}\n\n从本地导入的 HTML：\`${filePath}\`\n`, 'utf8')
    return this.prototypes().find((p) => p.meta.id === id)!
  }

  // MARK: 设计的页面：pages.json 和原生版同一格式（title、file、source、note）

  private protoDir(id: string): string {
    const dir = this.resolveSafe(path.join('prototypes', id))
    if (!dir || !fs.existsSync(dir)) throw new Error('设计不存在')
    return dir
  }

  private rawPages(dir: string, fallbackTitle: string): Array<{ title: string; file: string; source?: string; note?: string }> {
    const raw = readJSON<any[]>(path.join(dir, 'pages.json'))
    if (!Array.isArray(raw) || raw.length === 0) return [{ title: fallbackTitle, file: 'index.html' }]
    return raw.map((p) => ({
      title: String(p?.title ?? fallbackTitle),
      file: String(p?.file ?? 'index.html').replace(/^[/\\]+/, ''),
      ...(p?.source ? { source: String(p.source) } : {}),
      ...(p?.note ? { note: String(p.note) } : {})
    }))
  }

  private touchMeta(dir: string): void {
    const metaPath = path.join(dir, 'meta.json')
    const meta = readJSON<any>(metaPath)
    if (!meta) return
    meta.updated = isoNow()
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2))
  }

  setPrototypePages(id: string, pages: Array<{ title: string; file: string; source?: string; note?: string }>): ProtoItem {
    const dir = this.protoDir(id)
    fs.writeFileSync(path.join(dir, 'pages.json'), JSON.stringify(pages, null, 2))
    this.touchMeta(dir)
    return this.prototypes().find((p) => p.meta.id === id)!
  }

  /** 在设计末尾加一页（还没写，等 Agent），返回给 Agent 的提示词 */
  addPrototypePage(id: string, title: string, note: string): { item: ProtoItem; file: string; prompt: string } {
    const dir = this.protoDir(id)
    const t = title.trim()
    if (!t) throw new Error('先写页面名称')
    const item = this.prototypes().find((p) => p.meta.id === id)!
    const pages = this.rawPages(dir, item.meta.title)
    let n = pages.length + 1
    let file = `page-${String(n).padStart(2, '0')}.html`
    while (pages.some((p) => p.file === file) || fs.existsSync(path.join(dir, file))) { n++; file = `page-${String(n).padStart(2, '0')}.html` }
    pages.push({ title: t, file, ...(note.trim() ? { note: note.trim() } : {}) })
    const updated = this.setPrototypePages(id, pages)
    return { item: updated, file, prompt: this.prototypeAgentPrompt(id, 'page', file) }
  }

  /** Agent 写到别处了：把它做好的 HTML 直接导入成这一页 */
  importPrototypeHTML(id: string, file: string, srcPath: string): ProtoItem {
    const dir = this.protoDir(id)
    const item = this.prototypes().find((p) => p.meta.id === id)!
    const page = item.pages.find((p) => p.file === file) ?? item.pages[0]
    const target = this.resolveSafe(path.join('prototypes', id, page?.file ?? 'index.html'))
    if (!target) throw new Error('页面路径不对')
    const html = readTextAuto(srcPath)
    fs.writeFileSync(target, html, 'utf8')
    copyRelativeAssets(html, path.dirname(srcPath), dir)
    this.touchMeta(dir)
    return this.prototypes().find((p) => p.meta.id === id)!
  }

  /** 取消等待：已有别的页面写好时只去掉这一页（返回原来的页面列表，撤销用）；整个设计都没写就移到废纸篓 */
  cancelPendingPage(id: string, file: string): { kind: 'page'; previous: Array<{ title: string; file: string; source?: string; note?: string }> } | { kind: 'design'; token: string | null } {
    const dir = this.protoDir(id)
    const item = this.prototypes().find((p) => p.meta.id === id)!
    const others = item.pages.filter((p) => p.file !== file)
    const page = item.pages.find((p) => p.file === file)
    if (page && !page.exists && others.some((p) => p.exists)) {
      const previous = this.rawPages(dir, item.meta.title)
      this.setPrototypePages(id, previous.filter((p) => p.file !== file))
      return { kind: 'page', previous }
    }
    return { kind: 'design', token: this.deletePrototype(id) }
  }

  /** 给 Agent 的提示词：finish 写还没写的页面，page 写新增的一页，handoff 按设计实现功能 */
  prototypeAgentPrompt(id: string, kind: 'finish' | 'page' | 'handoff', file?: string): string {
    const dir = this.protoDir(id)
    const item = this.prototypes().find((p) => p.meta.id === id)!
    const fileOf = (f: string) => path.join(dir, f)
    if (kind === 'handoff') {
      return `请按以下已确认的高保真交互原型实现功能：\n- 原型名称：${item.meta.title}（${PLATFORM_TITLE[item.meta.platform]}）\n- 所用风格：${item.meta.styleName}\n- 交互原型文件：${fileOf(item.pages[0]?.file ?? 'index.html')}\n- 需求说明文件：${fileOf('prompt.md')}`
    }
    const page = item.pages.find((p) => p.file === file)
    if (kind === 'page' || (page && !page.source && page.file !== 'index.html')) {
      const target = page ?? item.pages[item.pages.length - 1]
      const existing = item.pages.filter((p) => p.file !== target.file).map((p) => `「${p.title}」\`${fileOf(p.file)}\``).join('\n- ')
      const shared = fileOf('shared.css')
      return [
        `请在 SpaceDesign 设计「${item.meta.title}」里新增一页「${target.title}」。`,
        '',
        `需求：${target.note || '按页面名称设计'}`,
        '',
        `- 写到：\`${fileOf(target.file)}\``,
        '- 先读现有页面，沿用它们的样式、组件和布局习惯，看起来要像同一个产品里的一页：',
        `- ${existing}`,
        fs.existsSync(shared) ? `- 公共样式在 \`${shared}\`，用 \`<link rel="stylesheet" href="shared.css">\` 引用，不要改坏其他页面` : null,
        `- 在其他页面的导航或合适的按钮上加上到这一页的入口（链接到 ${target.file}），这一页也要能跳回去`,
        '- 不使用 Emoji，写完 SpaceDesign 会自动显示'
      ].filter((l): l is string => l !== null).join('\n')
    }
    if (item.isFork) return forkPrompt(item, dir)
    return item.promptText
  }

  // MARK: 复刻页面：收集的页面先放在 .fork-staging/<编号>/（shot.png、page.html、info.json），和原生版同一个目录，退出再打开还在

  private get forkStagingDir(): string { return path.join(this.root, '.fork-staging') }

  forkStaged(): ForkStaged[] {
    if (!fs.existsSync(this.forkStagingDir)) return []
    return fs.readdirSync(this.forkStagingDir).filter((d) => !d.startsWith('.')).map((id) => {
      const dir = path.join(this.forkStagingDir, id)
      const info = readJSON<any>(path.join(dir, 'info.json'))
      if (!info || typeof info.title !== 'string' || !['web', 'screenshot', 'html'].includes(info.kind)) return null
      const shot = path.join(dir, 'shot.png')
      const staged: ForkStaged & { order: number } = {
        id,
        kind: info.kind,
        title: info.title,
        ...(info.url ? { url: String(info.url) } : {}),
        ...(fs.existsSync(shot) ? { shotUrl: this.fileUrl(`.fork-staging/${id}/shot.png`) + `?v=${Math.round(fs.statSync(shot).mtimeMs)}` } : {}),
        order: Number(info.order ?? 0)
      }
      return staged
    }).filter((x): x is ForkStaged & { order: number } => !!x).sort((a, b) => a.order - b.order).map(({ order, ...rest }) => rest)
  }

  /** 加一页：shot 是 PNG，page 是页面 HTML（网页快照或用户的 HTML 文件） */
  forkStage(input: { kind: ForkStaged['kind']; title: string; url?: string; shotPng?: Buffer; pageHTML?: string }): ForkStaged[] {
    const id = Math.random().toString(16).slice(2, 10)
    const dir = path.join(this.forkStagingDir, id)
    ensureDir(dir)
    if (input.shotPng?.length) fs.writeFileSync(path.join(dir, 'shot.png'), input.shotPng)
    if (input.pageHTML) fs.writeFileSync(path.join(dir, 'page.html'), input.pageHTML, 'utf8')
    const order = this.forkStaged().length
    const title = (input.title || `页面 ${order + 1}`).replace(/\//g, ' ').slice(0, 30)
    fs.writeFileSync(path.join(dir, 'info.json'), JSON.stringify({ title, kind: input.kind, order, ...(input.url ? { url: input.url } : {}) }))
    return this.forkStaged()
  }

  /** 按传进来的顺序和标题写回 */
  forkUpdate(list: Array<{ id: string; title: string }>): ForkStaged[] {
    const current = new Map(this.forkStaged().map((s) => [s.id, s]))
    list.forEach((item, order) => {
      const s = current.get(item.id)
      if (!s) return
      const title = (item.title || s.title).replace(/\//g, ' ')
      fs.writeFileSync(path.join(this.forkStagingDir, s.id, 'info.json'), JSON.stringify({ title, kind: s.kind, order, ...(s.url ? { url: s.url } : {}) }))
    })
    return this.forkStaged()
  }

  forkRemove(id: string): ForkStaged[] {
    const dir = path.join(this.forkStagingDir, path.basename(id))
    fs.rmSync(dir, { recursive: true, force: true })
    return this.forkStaged()
  }

  /** 新建一个多页复刻设计：来源拷进 fork-sources/NN，pages.json 列出每一页要写到哪个文件；HTML 文件原样作为这一页 */
  createForkPrototype(input: { title: string; platform: Platform }): ProtoItem {
    const sources = this.forkStaged()
    if (sources.length === 0) throw new Error('先打开网页加入要复刻的页面，或添加截图、HTML')
    const title = (input.title.trim() || sources[0].title || '复刻').trim()
    const id = this.uniqueId('prototypes', `${monthDay()}-${sanitize(title)}`)
    const dir = path.join(this.root, 'prototypes', id)
    ensureDir(path.join(dir, 'fork-sources'))
    const pages: Array<{ title: string; file: string; source: string }> = []
    sources.forEach((s, i) => {
      const folder = String(i + 1).padStart(2, '0')
      const from = path.join(this.forkStagingDir, s.id)
      const target = path.join(dir, 'fork-sources', folder)
      fs.cpSync(from, target, { recursive: true })
      try { fs.unlinkSync(path.join(target, 'info.json')) } catch {}
      fs.writeFileSync(path.join(target, 'source.json'), JSON.stringify({ title: s.title, kind: s.kind, ...(s.url ? { url: s.url } : {}) }, null, 2))
      const file = i === 0 ? 'index.html' : `page-${String(i + 1).padStart(2, '0')}.html`
      pages.push({ title: s.title, file, source: folder })
      const page = path.join(from, 'page.html')
      if (s.kind === 'html' && fs.existsSync(page)) fs.copyFileSync(page, path.join(dir, file))
    })
    const now = isoNow()
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ id, title, platform: input.platform, styleSlug: 'fork', styleName: '1:1 复刻', created: now, updated: now }, null, 2))
    fs.writeFileSync(path.join(dir, 'pages.json'), JSON.stringify(pages, null, 2))
    const item = this.prototypes().find((p) => p.meta.id === id)!
    if (item.pages.some((p) => !p.exists)) fs.writeFileSync(path.join(dir, 'prompt.md'), forkPrompt(item, dir), 'utf8')
    for (const s of sources) fs.rmSync(path.join(this.forkStagingDir, s.id), { recursive: true, force: true })
    return this.prototypes().find((p) => p.meta.id === id)!
  }

  renamePrototype(id: string, title: string): ProtoItem {
    const dir = this.resolveSafe(path.join('prototypes', id))
    if (!dir || !fs.existsSync(dir)) throw new Error('设计不存在')
    const trimmed = title.trim()
    if (!trimmed) throw new Error('标题不能为空')
    const metaPath = path.join(dir, 'meta.json')
    const meta = readJSON<any>(metaPath) || { id }
    meta.title = trimmed
    meta.updated = isoNow()
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2))
    return this.prototypes().find((p) => p.meta.id === id)!
  }

  deletePrototype(id: string): string | null {
    const dir = this.resolveSafe(path.join('prototypes', id))
    if (!dir || !fs.existsSync(dir)) return null
    return this.stageDelete(dir)
  }

  appendPrototypeRevision(id: string, instruction: string): { prompt: string; item: ProtoItem } {
    const dir = this.resolveSafe(path.join('prototypes', id))
    if (!dir || !fs.existsSync(dir)) throw new Error('设计不存在')
    const clean = instruction.trim()
    if (!clean) throw new Error('请先输入修改要求')
    const stamp = new Date().toLocaleString('zh-CN', { hour12: false })
    const promptPath = path.join(dir, 'prompt.md')
    const prev = readText(promptPath)
    const entry = `\n\n## 修改记录（${stamp}）\n\n${clean}\n`
    fs.writeFileSync(promptPath, prev + entry, 'utf8')
    const metaPath = path.join(dir, 'meta.json')
    const meta = readJSON<any>(metaPath)
    if (meta) {
      meta.updated = isoNow()
      fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2))
    }
    const item = this.prototypes().find((p) => p.meta.id === id)!
    const copyText = `请直接修改设计「${item.meta.title}」的本地文件：\n- 目标文件：\`${path.join(dir, 'index.html')}\`\n- 完整需求与修改记录：\`${promptPath}\`\n\n本次修改要求：\n${clean}\n\n改完直接覆盖保存原 HTML 文件，应用会自动刷新预览。`
    return { prompt: copyText, item }
  }

  // MARK: 需求文档（docs/ 与 doc-templates/，格式与原生版 DocStore / DocModels 一致）

  docs(): DocItem[] {
    return this.dirs('docs').map((id) => {
      const dir = path.join(this.root, 'docs', id)
      const meta = readJSON<Record<string, unknown>>(path.join(dir, 'meta.json'))
      const docFile = path.join(dir, 'doc.md')
      const str = (v: unknown): string => typeof v === 'string' ? v : ''
      const updated = latestIso(str(meta?.updated) || undefined, docFile)
      const templateName = str(meta?.templateName) || str(meta?.template)
      const feishuURL = str(meta?.feishuURL)
      return {
        meta: {
          id,
          title: str(meta?.title).trim() || id,
          template: str(meta?.template) || templateName,
          templateSlug: str(meta?.templateSlug),
          templateName,
          protoID: str(meta?.protoID) || null,
          scope: str(meta?.scope),
          created: str(meta?.created) || updated,
          updated,
          ...(feishuURL ? { feishuURL } : {})
        },
        docText: readText(docFile),
        promptText: readText(path.join(dir, 'prompt.md'))
      }
    }).sort((a, b) => (b.meta.updated ?? '').localeCompare(a.meta.updated ?? ''))
  }

  templates(): TemplateItem[] {
    const out = this.dirs('doc-templates').map((slug) => {
      const dir = path.join(this.root, 'doc-templates', slug)
      const metaPath = path.join(dir, 'meta.json')
      const meta = readJSON<Record<string, unknown>>(metaPath)
      const body = readText(path.join(dir, 'template.md'))
      const str = (v: unknown): string => typeof v === 'string' ? v : ''
      const isBuiltIn = docTemplateIsBuiltIn(slug, meta)
      const summary = str(meta?.summary) || str(meta?.description)
      return {
        slug,
        name: str(meta?.name).trim() || slug,
        description: summary,
        summary,
        source: str(meta?.source) || (isBuiltIn ? '内置' : '外部创建'),
        body,
        isBuiltIn,
        isReady: body.trim().length > 0,
        updated: latestIso(str(meta?.updated) || undefined, metaPath, path.join(dir, 'template.md'), path.join(dir, 'source.md'))
      }
    })
    // 我的模板按更新时间新到旧，内置模板按固定顺序放后面（和原生版 loadTemplates 一致）
    const rank = (slug: string): number => {
      const i = BUILTIN_DOC_TEMPLATE_SLUGS.indexOf(slug)
      return i < 0 ? 99 : i
    }
    return out.sort((a, b) => {
      if (!!a.isBuiltIn !== !!b.isBuiltIn) return a.isBuiltIn ? 1 : -1
      if (a.isBuiltIn) return rank(a.slug) - rank(b.slug)
      return (b.updated ?? '').localeCompare(a.updated ?? '')
    })
  }

  createDoc(input: DocCreateInput): DocItem {
    const template = this.templates().find((t) => t.slug === input.templateSlug && t.isReady) ?? this.templates().find((t) => t.isReady)
    if (!template) throw new Error('先选一个模板')
    const proto = input.prototypeId ? this.prototypes().find((p) => p.meta.id === input.prototypeId) : undefined
    if (input.prototypeId && !proto) throw new Error('选的设计不存在')
    const scope = (input.scope ?? '').trim()
    // 界面只让选已经画好的设计；MCP 允许先把文档框架搭起来，只要有写作范围就不拦
    if (proto && !proto.hasHTML && !scope) throw new Error('这个设计还没写好，先写好页面再写文档')
    // 和原生版一样：没选设计也没写范围时拦住，避免生成一份不知道写什么的空文档
    if (!proto && !scope) throw new Error('选一个设计，或者写一句要写的范围')
    const rawTitle = (input.title ?? '').trim()
    const title = sanitizeDocTitle(rawTitle || docTitleFor(scope, proto?.meta.title, template.name))
    const id = this.uniqueId('docs', `${monthDay()}-${title}`)
    const dir = path.join(this.root, 'docs', id)
    ensureDir(dir)
    const now = isoNow()
    // 字段与 macOS 原生版 DocMeta 一致（templateSlug、templateName、protoID、scope 必填），template 留给旧版 Windows 读
    const meta = {
      id,
      title,
      templateSlug: template.slug,
      templateName: template.name,
      template: template.name,
      protoID: proto?.meta.id ?? null,
      scope: input.scope ?? '',
      created: now,
      updated: now
    }
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
    fs.writeFileSync(path.join(dir, 'prompt.md'), docPrompt({ root: this.root, dir, id, title, scope: input.scope ?? '', template, proto }))
    return this.docs().find((d) => d.meta.id === id)!
  }

  /** 本地 Markdown 原样存成文档（与 macOS 原生版 DocStore.createImportedDoc 一致），相对路径引用的图片一起拷过来 */
  importMarkdownDocs(files: string[]): DocItem[] {
    const out: DocItem[] = []
    for (const file of files) {
      if (!/\.(md|markdown|mdown|mkd)$/i.test(file)) continue
      const body = readTextAuto(file)
      if (!body.trim()) continue
      const title = sanitize(markdownTitle(body) ?? path.basename(file).replace(/\.[^.]+$/, ''))
      const id = this.uniqueId('docs', `${monthDay()}-${title}`)
      const dir = path.join(this.root, 'docs', id)
      ensureDir(dir)
      const now = isoNow()
      const meta = { id, title, templateSlug: 'import', templateName: '本地导入', template: '本地导入', protoID: null, scope: '', created: now, updated: now }
      fs.writeFileSync(path.join(dir, 'prompt.md'), `# ${title}\n\n- 编号：\`${id}\`\n- 来源：从本地导入（\`${file}\`）\n`)
      fs.writeFileSync(path.join(dir, 'doc.md'), body)
      fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
      copyRelativeAssets(body, path.dirname(file), dir)
      const item = this.docs().find((d) => d.meta.id === id)
      if (item) out.push(item)
    }
    return out
  }

  /** 写 meta 前补齐原生 DocMeta 必填字段，避免老文档被写坏后原生版读不出 */
  private docMetaForWrite(dir: string, id: string): Record<string, unknown> {
    const meta = readJSON<Record<string, unknown>>(path.join(dir, 'meta.json')) ?? {}
    const str = (v: unknown): string => typeof v === 'string' ? v : ''
    if (typeof meta.id !== 'string' || !meta.id) meta.id = id
    if (typeof meta.title !== 'string' || !meta.title.trim()) meta.title = id
    if (typeof meta.templateSlug !== 'string') meta.templateSlug = ''
    if (typeof meta.templateName !== 'string') meta.templateName = str(meta.template)
    if (typeof meta.template !== 'string') meta.template = str(meta.templateName)
    if (typeof meta.scope !== 'string') meta.scope = ''
    if (typeof meta.created !== 'string' || !meta.created) meta.created = isoNow()
    if (typeof meta.updated !== 'string' || !meta.updated) meta.updated = isoNow()
    return meta
  }

  saveDocContent(id: string, content: string): DocItem {
    const dir = this.resolveSafe(path.join('docs', id))
    if (!dir || !fs.existsSync(dir)) throw new Error('文档不存在')
    fs.writeFileSync(path.join(dir, 'doc.md'), content, 'utf8')
    const meta = this.docMetaForWrite(dir, id)
    meta.updated = isoNow()
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
    return this.docs().find((d) => d.meta.id === id)!
  }

  renameDoc(id: string, title: string): DocItem {
    const dir = this.resolveSafe(path.join('docs', id))
    if (!dir || !fs.existsSync(dir)) throw new Error('文档不存在')
    const trimmed = title.trim()
    if (!trimmed) throw new Error('标题不能为空')
    const meta = this.docMetaForWrite(dir, id)
    meta.title = trimmed
    meta.updated = isoNow()
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
    return this.docs().find((d) => d.meta.id === id)!
  }

  deleteDoc(id: string): string | null {
    const dir = this.resolveSafe(path.join('docs', id))
    if (!dir || !fs.existsSync(dir)) return null
    return this.stageDelete(dir)
  }

  /** 推送成功后把飞书文档地址写回 meta.json（和原生版 DocStore.updateDocMeta 一致） */
  setDocFeishuURL(id: string, url: string | null): DocItem | null {
    const dir = this.resolveSafe(path.join('docs', id))
    if (!dir || !fs.existsSync(dir)) return null
    const meta = this.docMetaForWrite(dir, id)
    const clean = (url ?? '').trim()
    if (clean) meta.feishuURL = clean
    else delete meta.feishuURL
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
    return this.docs().find((d) => d.meta.id === id) ?? null
  }

  /** 截图或粘贴的图片存进文档目录的 assets/，返回相对路径（编辑器里写进 Markdown 的就是这个） */
  addDocImage(id: string, dataUrl: string, name?: string): string {
    const dir = this.resolveSafe(path.join('docs', id))
    if (!dir || !fs.existsSync(dir)) throw new Error('文档不存在')
    const m = /^data:image\/(png|jpe?g|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(dataUrl ?? ''))
    if (!m) throw new Error('只支持 PNG、JPG、WebP、GIF 图片')
    const ext = m[1].toLowerCase().replace('jpeg', 'jpg')
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, '').replace('T', '-')
    const base = sanitize(String(name ?? '').replace(/\.[^.]+$/, '')).replace(/^未命名$/, '')
    const file = `${base ? `${base}-` : ''}shot-${stamp}.${ext}`
    const assets = path.join(dir, 'assets')
    ensureDir(assets)
    fs.writeFileSync(path.join(assets, file), Buffer.from(m[2].replace(/\s+/g, ''), 'base64'))
    return `assets/${file}`
  }

  /** docs/.tree.json：文档 id -> 上级 id 与同级顺序，和原生版 DocTreeStore 共用 */
  docTree(): DocTreeMap {
    const raw = readJSON<Record<string, unknown>>(path.join(this.root, 'docs', '.tree.json'))
    const valid = new Set(this.dirs('docs'))
    const out: DocTreeMap = {}
    for (const id of Object.keys(raw ?? {}).sort()) {
      const node = raw?.[id]
      if (!valid.has(id) || !node || typeof node !== 'object' || Array.isArray(node)) continue
      const rec = node as Record<string, unknown>
      const order = Number(rec.order)
      if (!Number.isFinite(order)) continue
      const parent = typeof rec.parent === 'string' && valid.has(rec.parent) && rec.parent !== id ? rec.parent : null
      out[id] = parent ? { parent, order } : { order }
    }
    return out
  }

  saveDocTree(tree: DocTreeMap): DocTreeMap {
    const valid = new Set(this.dirs('docs'))
    const out: DocTreeMap = {}
    for (const id of Object.keys(tree ?? {}).sort()) {
      const node = tree[id]
      if (!valid.has(id) || !node || !Number.isFinite(Number(node.order))) continue
      const parent = typeof node.parent === 'string' && valid.has(node.parent) && node.parent !== id ? node.parent : null
      out[id] = parent ? { parent, order: Number(node.order) } : { order: Number(node.order) }
    }
    const file = path.join(this.root, 'docs', '.tree.json')
    ensureDir(path.dirname(file))
    fs.writeFileSync(file, JSON.stringify(out, null, 2) + '\n')
    return out
  }

  /** 手写模板：直接写 template.md，并补全 meta.json（和原生版 DocStore.saveTemplate 的文件结构一致） */
  createTemplate(input: { name: string; description: string; body: string }): TemplateItem {
    const name = input.name.trim()
    if (!name) throw new Error('请填写模板名称')
    const slug = this.uniqueSlug('doc-templates', `${monthDay()}-${sanitize(name)}`)
    const dir = path.join(this.root, 'doc-templates', slug)
    ensureDir(dir)
    const now = isoNow()
    const meta = {
      slug,
      name,
      summary: input.description.trim() || '自定义需求文档模板',
      isBuiltIn: false,
      source: '自定义',
      updated: now
    }
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
    fs.writeFileSync(path.join(dir, 'template.md'), input.body.trim() || `# ${name}\n\n## 背景与目标\n\n## 核心流程\n\n## 验收标准\n`, 'utf8')
    return this.templates().find((t) => t.slug === slug)!
  }

  /**
   * 从素材新建模板：素材写进 source.md，template.md 先留空，等 Agent 提取（和原生版 createTemplateSlot 一致）。
   * 不需要 AI Key，复制提示词给 Agent 即可。
   */
  createTemplateSlot(input: TemplateSlotInput): TemplateItem {
    const kind = input.kind === 'link' || input.kind === 'file' ? input.kind : 'text'
    const value = String(input.value ?? '').trim()
    if (!value) throw new Error('先粘贴文档内容、链接，或选一个文件')
    const name = sanitizeDocTitle(String(input.name ?? '').trim() || '新模板')
    const slug = this.uniqueSlug('doc-templates', `${monthDay()}-${name}`)
    const dir = path.join(this.root, 'doc-templates', slug)
    ensureDir(dir)
    const now = isoNow()
    const label = kind === 'link' ? value : kind === 'file' ? path.basename(value) : '粘贴的文章'
    const record = kind === 'link' ? `来源链接：${value}\n` : kind === 'file' ? `来源文件：${value}\n` : value
    const meta = { slug, name, summary: '', isBuiltIn: false, source: label, updated: now }
    fs.writeFileSync(path.join(dir, 'source.md'), record, 'utf8')
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
    return this.templates().find((t) => t.slug === slug)!
  }

  /** 保存自定义模板：可以只改名称、说明，也可以改正文；内置模板不允许改 */
  saveTemplate(slug: string, patch: { name?: string; summary?: string; body?: string }): TemplateItem {
    const current = this.templates().find((t) => t.slug === slug)
    if (!current) throw new Error('模板不存在')
    if (current.isBuiltIn) throw new Error('内置模板只读，先复制一份再改')
    const dir = path.join(this.root, 'doc-templates', slug)
    const metaPath = path.join(dir, 'meta.json')
    const meta = readJSON<Record<string, unknown>>(metaPath) ?? { slug, name: current.name }
    if (typeof meta.slug !== 'string' || !meta.slug) meta.slug = slug
    if (typeof meta.name !== 'string' || !meta.name) meta.name = current.name
    if (typeof meta.summary !== 'string') meta.summary = typeof meta.description === 'string' ? meta.description : ''
    if (typeof meta.source !== 'string') meta.source = '自定义'
    const name = patch.name?.trim()
    if (name) meta.name = name
    if (patch.summary !== undefined) meta.summary = patch.summary.trim()
    meta.isBuiltIn = false
    meta.updated = isoNow()
    if (patch.body !== undefined && patch.body.trim()) fs.writeFileSync(path.join(dir, 'template.md'), patch.body, 'utf8')
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2))
    return this.templates().find((t) => t.slug === slug)!
  }

  /** 复制一份：内置也变成可编辑的自定义模板（和原生版 duplicateTemplate 一致） */
  duplicateTemplate(slug: string): TemplateItem {
    const src = this.templates().find((t) => t.slug === slug)
    if (!src) throw new Error('模板不存在')
    const name = `${src.name} 副本`
    const copySlug = this.uniqueSlug('doc-templates', `${monthDay()}-${sanitize(name)}`)
    const dir = path.join(this.root, 'doc-templates', copySlug)
    ensureDir(dir)
    const meta = {
      slug: copySlug,
      name,
      summary: src.summary ?? src.description,
      isBuiltIn: false,
      source: `复制自「${src.name}」`,
      updated: isoNow()
    }
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
    if (src.body.trim()) fs.writeFileSync(path.join(dir, 'template.md'), src.body, 'utf8')
    const sourceFile = path.join(this.root, 'doc-templates', slug, 'source.md')
    if (fs.existsSync(sourceFile)) fs.copyFileSync(sourceFile, path.join(dir, 'source.md'))
    return this.templates().find((t) => t.slug === copySlug)!
  }

  /** 等 Agent 提取模板时复制的提示词（本地拼好，不需要 AI Key） */
  templatePrompt(slug: string): string {
    const item = this.templates().find((t) => t.slug === slug)
    if (!item) throw new Error('模板不存在')
    const dir = path.join(this.root, 'doc-templates', slug)
    const src = readText(path.join(dir, 'source.md'))
    let material: string
    if (src.startsWith('来源链接：')) {
      const url = src.slice('来源链接：'.length).trim()
      material = `素材是这个网页：${url}。请打开读取正文（需要登录时用浏览器工具），原始链接也记在 \`${path.join(dir, 'source.md')}\`。`
    } else if (src.startsWith('来源文件：')) {
      const file = src.slice('来源文件：'.length).trim()
      material = `素材是这个文件：\`${file}\`，请完整阅读（PDF、Word 等格式用合适的工具读取）。`
    } else {
      material = `素材已保存在 \`${path.join(dir, 'source.md')}\`，请完整阅读。`
    }
    return `请帮我从一份需求文档素材里提取出可以复用的文档模板，写回 SpaceDesign。

${material}

要求：
${DOC_TEMPLATE_RULES}

写完后保存两个文件：
1. 模板正文写到 \`${path.join(dir, 'template.md')}\`
2. 更新 \`${path.join(dir, 'meta.json')}\`：把 name 改成简短的模板名（如「后台功能 PRD」），summary 写一句话说明适合写什么，其他字段不动

保存后 SpaceDesign 会自动显示这个模板。`
  }

  deleteTemplate(slug: string): string | null {
    const dir = this.resolveSafe(path.join('doc-templates', slug))
    if (!dir || !fs.existsSync(dir)) return null
    if (this.templates().find((t) => t.slug === slug)?.isBuiltIn) throw new Error('内置模板不支持删除')
    return this.stageDelete(dir)
  }

  /**
   * 元素库：seed 内置元素 + 远端已下载元素（remote-catalog/elements/<slug>）。
   * 远端同 slug 覆盖 seed，新增追加，整体按 updatedAt 新到旧排。
   */
  elements(): ElementItem[] {
    const retired = this.catalog.retiredElementSlugs()
    const seedIndex = readJSON<CatalogElementIndex>(path.join(this.root, 'library', 'elements.json'))
    const remoteIndex = this.catalog.elementIndex()
    const order = new Map<string, number>()
    const updated = new Map<string, string>()
    for (const [i, entry] of (seedIndex?.elements ?? []).entries()) {
      order.set(entry.slug, i)
      updated.set(entry.slug, entry.updatedAt)
    }
    for (const [i, entry] of (remoteIndex?.elements ?? []).entries()) {
      if (!order.has(entry.slug)) order.set(entry.slug, 100000 + i)
      updated.set(entry.slug, entry.updatedAt)
    }
    const remoteSlugs = new Set((remoteIndex?.elements ?? []).map((e) => e.slug))
    const merged = new Map<string, { item: ElementItem; updatedAt: string; rank: number }>()
    const consider = (slug: string, dir: string, prefix: string, isRemote: boolean): void => {
      if (!slug || retired.has(slug)) return
      if (isRemote && remoteIndex && !remoteSlugs.has(slug)) return
      const item = this.readElementDir(slug, dir, prefix)
      if (!item) return
      merged.set(slug, {
        item,
        updatedAt: updated.get(slug) ?? '',
        rank: order.get(slug) ?? 999999
      })
    }
    for (const slug of this.dirs(path.join('library', 'elements'))) {
      consider(slug, path.join(this.root, 'library', 'elements', slug), `library/elements/${slug}`, false)
    }
    for (const slug of this.dirs(path.join('remote-catalog', 'elements'))) {
      consider(slug, path.join(this.root, 'remote-catalog', 'elements', slug), `remote-catalog/elements/${slug}`, true)
    }
    return [...merged.values()]
      .sort((a, b) => {
        const byTime = (b.updatedAt || '').localeCompare(a.updatedAt || '')
        if (byTime !== 0) return byTime
        if (a.rank !== b.rank) return a.rank - b.rank
        return a.item.slug.localeCompare(b.item.slug)
      })
      .map((entry) => entry.item)
  }

  private readElementDir(slug: string, dir: string, prefix: string): ElementItem | null {
    const md = readText(path.join(dir, 'ELEMENT.md'))
    if (!md.trim()) return null
    // 名字本身可能带括号，例如「命令面板（⌘K）（组件）」，取最后一组 kind 标题
    const headingMatch = md.match(/^# 设计元素：(.+)（(配色|字体|图标|动效|组件)）$/m)
    const heading = headingMatch?.[1]?.trim() ?? slug
    const title = headingMatch?.[2]
    const prefixKind = slug.split('-')[0]
    const kind = KIND_TITLES[prefixKind] ? prefixKind : (title ? KIND_BY_TITLE[title] : undefined) ?? prefixKind
    const summary = firstParagraph(md)
    const colors = [...md.matchAll(/#[0-9a-fA-F]{6}/g)].map((m) => m[0]).filter((c, i, a) => a.indexOf(c) === i).slice(0, 6)
    return {
      slug,
      kind,
      kindTitle: KIND_TITLES[kind] ?? '元素',
      name: heading,
      summary,
      colors,
      elementMD: md,
      previewUrl: this.fileUrl(`${prefix}/preview.html`)
    }
  }

  inspirations(): InspirationItem[] {
    return this.dirs(path.join('library', 'inspirations')).map((slug) => {
      const dir = path.join(this.root, 'library', 'inspirations', slug)
      const md = readText(path.join(dir, 'REFERENCE.md'))
      const name = md.match(/# (?:参考页面|灵感站点)：(.+)/)?.[1]?.trim() ?? slug
      const url = md.match(/网址：(\S+)/)?.[1]?.trim() ?? ''
      const summary = firstParagraph(md, true)
      return {
        slug,
        name,
        url,
        summary,
        category: '灵感站点',
        referenceMD: md,
        thumbUrl: fs.existsSync(path.join(dir, 'thumb.png')) ? this.fileUrl(`library/inspirations/${slug}/thumb.png`) : null,
        faviconUrl: fs.existsSync(path.join(dir, 'favicon.png')) ? this.fileUrl(`library/inspirations/${slug}/favicon.png`) : null
      }
    })
  }

  favorites(): string[] {
    return readJSON<string[]>(path.join(this.root, 'favorites.json')) ?? []
  }

  toggleFavorite(slug: string): string[] {
    const list = new Set(this.favorites())
    if (list.has(slug)) list.delete(slug)
    else list.add(slug)
    const next = [...list]
    fs.writeFileSync(path.join(this.root, 'favorites.json'), JSON.stringify(next, null, 2))
    return next
  }

  /** 灵感 feed：优先用远端同步下来的缓存，缓存缺失时退回 seed；媒体地址统一到主域名 */
  feed(): { items: FeedItem[]; updatedAt?: string } {
    const cached = feedItemsFromCache(path.join(this.root, 'inspiration-feed', 'feed.json'))
    if (cached.items.length > 0) return cached
    return feedItemsFromCache(path.join(this.seedDir, 'inspiration-feed', 'feed.json'))
  }

  stars(): StarsCache {
    return readJSON<StarsCache>(path.join(this.root, 'skill-stars.json')) ?? { counts: {} }
  }

  async refreshStars(): Promise<StarsCache> {
    const repos = [...new Set(skills.map((s) => s.repo))]
    const cache = this.stars()
    const fresh: Record<string, number> = {}
    let failures = 0
    let limited = false
    for (const chunk of chunked(repos, 4)) {
      const results = await Promise.all(chunk.map((repo) => fetchStars(repo)))
      for (const [i, result] of results.entries()) {
        if (result.limited) { limited = true; continue }
        if (result.stars === null) { failures++; continue }
        fresh[chunk[i]] = result.stars
      }
      if (limited) break
    }
    if (Object.keys(fresh).length > 0) {
      cache.counts = { ...cache.counts, ...fresh }
      cache.updatedAt = isoNow()
      fs.writeFileSync(path.join(this.root, 'skill-stars.json'), JSON.stringify(cache, null, 2))
    }
    return cache
  }

  private uniqueId(kind: 'prototypes' | 'docs', base: string): string {
    let id = base
    let n = 2
    while (fs.existsSync(path.join(this.root, kind, id))) { id = `${base}-${n++}` }
    return id
  }

  private uniqueSlug(kind: 'styles' | 'doc-templates', base: string): string {
    let slug = base
    let n = 2
    while (fs.existsSync(path.join(this.root, kind, slug))) { slug = `${base}-${n++}` }
    return slug
  }
}

function sanitizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28)
}

/** 截图像素采样：nativeImage 解出的位图是预乘 BGRA（Linux 可能 RGBA），通道顺序先实测再转换 */
let bitmapChannelOrder: 'rgba' | 'bgra' | null = null

function detectBitmapChannelOrder(): 'rgba' | 'bgra' {
  if (bitmapChannelOrder) return bitmapChannelOrder
  // 1×1 不透明纯红 PNG：红通道落在哪个字节，位图就是哪种顺序，不靠猜平台
  const redPixel =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC'
  try {
    const probe = nativeImage.createFromDataURL(redPixel).toBitmap()
    bitmapChannelOrder = probe.length >= 3 && probe[0] === 255 ? 'rgba' : 'bgra'
  } catch {
    bitmapChannelOrder = 'bgra'
  }
  return bitmapChannelOrder
}

/** 把截图 data URL 解成 RGBA 像素；解不开返回 null，调用方退回占位色板 */
function decodeShotBitmap(dataUrl: string): { width: number; height: number; pixels: Uint8Array } | null {
  try {
    const image = nativeImage.createFromDataURL(dataUrl)
    if (image.isEmpty()) return null
    const size = image.getSize()
    if (!size.width || !size.height) return null
    const bitmap = image.toBitmap()
    const pixelCount = size.width * size.height
    if (bitmap.length < pixelCount * 4) return null
    return {
      width: size.width,
      height: size.height,
      pixels: bitmapToRgba(bitmap, pixelCount, detectBitmapChannelOrder())
    }
  } catch {
    return null
  }
}

/** 和 macOS 原生版 JSONEncoder .iso8601 一样的时间格式：不带毫秒，否则原生版解码失败 */
export function isoNow(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
}

function chunked<T>(list: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

async function fetchStars(repo: string): Promise<{ stars: number | null; limited: boolean }> {
  try {
    const res = await net.fetch(`https://api.github.com/repos/${repo}`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'SpaceDesign' }
    })
    if (res.status === 403 || res.status === 429) return { stars: null, limited: true }
    if (!res.ok) return { stars: null, limited: false }
    const json: any = await res.json()
    return { stars: typeof json.stargazers_count === 'number' ? json.stargazers_count : null, limited: false }
  } catch {
    return { stars: null, limited: false }
  }
}

/** 从 DESIGN.md 的 colors YAML 里取主色板；没有 front matter 时退回正文里前几个色值 */
function extractPaletteFromDesignMD(md: string): string[] {
  const front = md.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? ''
  const colorsBlock = front.match(/(?:^|\r?\n)colors:\s*\r?\n((?:[ \t]+.*(?:\r?\n|$))+)/)?.[1] ?? ''
  const out: string[] = []
  for (const key of ['primary', 'background', 'surface', 'text']) {
    const m = colorsBlock.match(new RegExp(`^\\s*${key}:\\s*["']?(#[0-9a-fA-F]{3,8})`, 'm'))
    if (m) out.push(m[1])
  }
  if (out.length > 0) return [...new Set(out)]
  return [...md.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => m[0]).filter((c, i, a) => a.indexOf(c) === i).slice(0, 4)
}

function monthDay(): string {
  const d = new Date()
  return `${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
}

function latestIso(metaIso?: string, ...paths: string[]): string | undefined {
  let latest = metaIso ? Date.parse(metaIso) : Number.NaN
  for (const p of paths) {
    try {
      const mtime = fs.statSync(p).mtimeMs
      if (Number.isNaN(latest) || mtime > latest) latest = mtime
    } catch {}
  }
  return Number.isNaN(latest) ? metaIso : new Date(latest).toISOString()
}

function sanitize(title: string): string {
  let clean = title
    .trim()
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '')
    .replace(/[. ]+$/g, '')
    .slice(0, 18)
  if (!clean) return '未命名'
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(clean)) clean += '-item'
  return clean
}

// MARK: 需求文档命名与模板判定（和原生版 DocStore / DocModels 一致）

/** 内置文档模板的 slug：只有 meta 缺 isBuiltIn 且 slug 命中这里，才算内置 */
export const BUILTIN_DOC_TEMPLATE_SLUGS = ['prd-standard', 'one-pager', 'iteration-change', 'tracking-spec']

function docTemplateIsBuiltIn(slug: string, meta: Record<string, unknown> | null): boolean {
  if (meta && typeof meta.isBuiltIn === 'boolean') return meta.isBuiltIn
  return BUILTIN_DOC_TEMPLATE_SLUGS.includes(slug)
}

/** 文档名用的短标题：照搬原生版 ProtoStore.summarizeTitle 的口语开头、分句和 16 字规则 */
export function summarizeDocTitle(raw: string): string {
  const firstLine = raw.split(/\r?\n/).find((line) => line.trim().length > 0) ?? ''
  let trimmed = firstLine.replace(/#/g, '').trim()
  for (const prefix of ['请帮我', '帮我', '我想要', '我想', '我要', '需要', '做一个', '做个', '设计一个', '设计个', '画一个', '画个', '生成一个', '一个']) {
    if (trimmed.startsWith(prefix)) trimmed = trimmed.slice(prefix.length).trim()
  }
  const cut = [...trimmed].findIndex((ch) => /[\uFF1A:,\uFF0C\u3002.;\uFF1B\uFF08(]/.test(ch))
  if (cut >= 2) trimmed = [...trimmed].slice(0, cut).join('')
  const short = [...trimmed].slice(0, 16).join('').replace(/[\uFF1A:,\uFF0C\u3002.;\uFF1B\u3001 ]+$/g, '')
  return short || '新文档'
}

function docTitleFor(scope: string, protoTitle: string | undefined, templateName: string | undefined): string {
  const s = scope.trim()
  if (s) return summarizeDocTitle(s)
  if (protoTitle) return `${protoTitle} ${templateName ?? ''}`.trim()
  return templateName?.trim() || '新文档'
}

function sanitizeDocTitle(title: string): string {
  const clean = String(title ?? '')
    .trim()
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '')
    .replace(/[. ]+$/g, '')
    .slice(0, 24)
  if (!clean) return '未命名文档'
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(clean)) return `${clean}-doc`
  return clean
}

function firstParagraph(md: string, skipHeadings = false): string {
  const lines = md.split('\n').map((l) => l.trim())
  let started = false
  for (const line of lines) {
    if (!line) continue
    if (line.startsWith('#')) {
      if (skipHeadings && started) break
      continue
    }
    if (line.startsWith('-') || line.startsWith('采用') || line.startsWith('来源') || line.startsWith('使用规则')) {
      if (started) break
      continue
    }
    if (!started) { started = true }
    return line.replace(/\*\*/g, '')
  }
  return ''
}

const REF_IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'gif']

const PLATFORM_TITLE: Record<Platform, string> = { web: '网页/PPT', app: 'APP', miniapp: '小程序' }

/** 复刻提示词，和原生版 ProtoGenerator.agentForkPrompt 一致 */
function forkPrompt(item: ProtoItem, dir: string): string {
  const todo = item.pages.filter((p) => !p.exists)
  const done = item.pages.filter((p) => p.exists)
  const fileOf = (f: string) => path.join(dir, f)
  const doneNote = done.length ? '\n\n## 已经放好的页面（用户导入的 HTML，原样保留，不要改写）\n' + done.map((p) => `- 「${p.title}」\`${fileOf(p.file)}\``).join('\n') : ''
  const list = todo.map((p, i) => {
    const src = path.join(dir, 'fork-sources', p.source ?? '')
    const refs: string[] = []
    if (fs.existsSync(path.join(src, 'page.html'))) refs.push(`原页面代码 \`${path.join(src, 'page.html')}\``)
    if (fs.existsSync(path.join(src, 'shot.png'))) refs.push(`截图 \`${path.join(src, 'shot.png')}\``)
    return `${i + 1}. 「${p.title}」→ 写到 \`${fileOf(p.file)}\`\n   参考：${refs.join('，')}`
  }).join('\n')
  const nav = item.pages.map((p) => `「${p.title}」= ${p.file}`).join('，')
  return `请把下面 ${todo.length} 个页面 1:1 复刻成一套能点击的多页 HTML 原型（SpaceDesign 设计「${item.meta.title}」）。

## 页面和参考
${list}${doneNote}

## 复刻要求（准确度第一，宁可慢，不能走样）
- 1:1：布局、间距、字号、字重、行高、颜色、圆角、阴影、图标位置、组件形态都和原页面一致，文字内容逐字保留，页面从上到下的每个区块都要有，不合并、不省略、不缩短。有原页面代码时直接照搬它的 CSS 数值和 DOM 结构，再对照截图核对；只有截图的页面按截图逐块还原。
- 一页一页做：写某一页之前，先重新读这一页的原页面代码和截图，不要凭前面页面的印象写。写完立刻和截图逐块对比，有出入就改，确认一致再做下一页。
- 页面多也不能降低标准：后面的页面和第一页一样完整，不要因为篇幅把后面的页面写简单。上下文不够时，先把当前这页做完整，告诉用户还剩哪几页，让用户再让你继续。
- 每页的样式写在本页 \`<style>\` 里，保证每一页单独打开都和原页面一致。只有多页完全相同的部分（比如同一个顶栏）可以抽到 \`${fileOf('shared.css')}\`，用 \`<link rel="stylesheet" href="shared.css">\` 引用，不要为了共用样式改动任何一页的细节。
- 页面之间能跳转：导航、按钮、列表项用相对链接互相连起来。文件对应：${nav}。
- 把原产品的 Logo、品牌名换成占位（如「Logo」「产品名」），图片和插画用色块或 CSS 渐变占位；不要照搬原页面的脚本、埋点和外链资源。
- 关键交互用原生 JS 跑通（Tab 切换、弹窗、筛选等），不使用 Emoji。
- 目标平台：${PLATFORM_TITLE[item.meta.platform]}（${PLATFORM_SPEC[item.meta.platform]}）。
- 先写 index.html，再按上面的顺序依次写其他页。每写完一页，SpaceDesign 就会显示出来。`
}

const PLATFORM_SPEC: Record<Platform, string> = {
  web: '桌面响应式网页，基准宽度 1280px，流式自适应',
  miniapp: '微信小程序视口，基准 390×844，顶部预留胶囊区',
  app: '原生 APP 视口，基准 393×852，含状态栏与底部安全区'
}

function prototypePrompt(id: string, dir: string, input: { title: string; platform: Platform; styleSlug: string; requirement: string; mixNote?: string }, designMD: string, styleSlug: string): string {
  const outFile = path.join(dir, 'index.html')
  const mixNote = (input.mixNote ?? '').trim()
  return `# ${input.title}

- 编号：\`${id}\`
- 平台：${PLATFORM_SPEC[input.platform]}
- 风格卡：\`${styleSlug || '未选择'}\`
- 输出路径：\`${outFile}\`

## 初始需求

${input.requirement.trim() || '（未填写，按标题做一版）'}
${mixNote ? '\n' + mixNote : ''}

## 给 Agent 的说明

产物是单个 \`index.html\`，内联 CSS 与 SVG，需要的交互用原生 JS，不要引入构建工具。请先读风格卡，直接沿用其中的颜色、字体、圆角与间距：

\`\`\`markdown
${designMD}
\`\`\`

写好后把文件保存到 \`${outFile}\`，应用会自动刷新预览。
`
}

/** 写文档的统一要求，Agent 和「用 Key 生成」两条路共用（照搬原生版 DocGenerator.writingRules） */
export const DOC_WRITING_RULES = `- 用中文写，按模板的标题结构输出，模板里「> 填写说明：」开头的引用块和 {占位符} 写完后删掉
- 只写能从原型和需求里确认的内容；拿不准的写进「待确认问题」，不要编造数据和时间
- 交互规则对照原型里的真实区块、按钮和文案写，字段名和按钮文字跟原型保持一致
- 多用表格和列表，句子短；不用破折号，不用 emoji，不用「不是 X，是 Y」句式`

/** 从素材提取模板的统一要求（照搬原生版 DocGenerator.templateRules） */
export const DOC_TEMPLATE_RULES = `- 输出一份 Markdown 模板：一级标题是 \`# {需求名称}\`，下面用二级、三级标题搭出文档骨架
- 每一节下面放一个「> 填写说明：」开头的引用块，用一两句话说清楚这一节写什么、怎么写
- 素材里固定的表格（文档信息、改动清单、事件表等）保留表头，内容留空
- 去掉素材里具体业务的内容，只保留结构和写法；不用破折号，不用 emoji`

function docPrompt(input: {
  root: string
  dir: string
  id: string
  title: string
  scope: string
  template?: TemplateItem
  proto?: ProtoItem
}): string {
  const outFile = path.join(input.dir, 'doc.md')
  const protoDir = input.proto ? path.join(input.root, 'prototypes', input.proto.meta.id) : ''
  const scope = input.scope.trim()
  return `# ${input.title}

- 编号：\`${input.id}\`
- 模板：${input.template?.name ?? '未选择'}（\`${path.join(input.root, 'doc-templates', input.template?.slug ?? '', 'template.md')}\`）
- 设计：${input.proto ? `${input.proto.meta.title}（\`${path.join(protoDir, 'index.html')}\`）` : '未选择'}
- 写作范围：${scope || '未填写，按设计新增的内容写。'}
- 输出路径：\`${outFile}\`

## 给 Agent 的说明

按模板写一份需求文档，保存到 \`${outFile}\`，第一行是 \`# ${input.title}\`。

写作要求：
${DOC_WRITING_RULES}

${input.proto
    ? `写之前先读设计的需求与修改记录，按页面里真实出现的区块、按钮和文案写：
- 需求与修改记录：\`${path.join(protoDir, 'prompt.md')}\`
- 页面：\`${path.join(protoDir, 'index.html')}\``
    : '没有关联设计，按写作范围写，拿不准的列进「待确认问题」。'}

模板结构（章节标题和表格照这个来，填写说明引用块和占位符删掉）：
\`\`\`markdown
${input.template?.body ?? ''}
\`\`\`
`
}

/** 读文本：先按 UTF-8，有乱码再按 GB18030（Windows 记事本存的中文常见） */
export function readTextAuto(file: string): string {
  const buf = fs.readFileSync(file)
  const utf8 = buf.toString('utf8')
  if (!utf8.includes('\uFFFD')) return utf8.replace(/^\uFEFF/, '')
  try { return new TextDecoder('gb18030').decode(buf) } catch { return utf8 }
}

/** 第一个一级或二级标题 */
export function markdownTitle(md: string): string | null {
  for (const line of md.split(/\r?\n/)) {
    const t = line.trim()
    if (t.startsWith('# ') || t.startsWith('## ')) {
      const s = t.replace(/^#+/, '').trim()
      if (s) return s
    }
  }
  return null
}

/** 把相对路径引用的本地图片、样式、脚本一起拷过来；跳出原文件夹（../）的引用不拷 */
export function copyRelativeAssets(text: string, srcDir: string, dstDir: string): void {
  const patterns = [/(?:src|href|poster)\s*=\s*["']([^"'#?]+)/gi, /url\(\s*["']?([^"')#?]+)/gi, /!\[[^\]]*\]\(\s*<?([^)\s>]+)/gi]
  const seen = new Set<string>()
  for (const re of patterns) {
    for (const m of text.matchAll(re)) {
      let rel = m[1].trim()
      try { rel = decodeURIComponent(rel) } catch {}
      if (!rel || seen.has(rel) || rel.includes(':') || rel.startsWith('/') || rel.split(/[\\/]/).includes('..')) continue
      seen.add(rel)
      const src = path.join(srcDir, rel)
      const dst = path.join(dstDir, rel)
      try {
        if (!fs.statSync(src).isFile() || fs.existsSync(dst)) continue
        ensureDir(path.dirname(dst))
        fs.copyFileSync(src, dst)
      } catch {}
    }
  }
}

/** 风格卡展示用的页面，和原生版 StyleCard.displayHTML 一致：高保真快照 > 原页面源码 > 生成的示例页 */
function styleDisplayFile(dir: string): string | null {
  for (const rel of ['source/page-full.html', 'source/page.html', 'preview.html']) {
    if (fs.existsSync(path.join(dir, rel))) return rel
  }
  return null
}
