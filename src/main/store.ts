import fs from 'node:fs'
import path from 'node:path'
import { app, net } from 'electron'
import type {
  CreateRef, DocItem, ElementItem, FeedItem, ForkStaged, InspirationItem, Platform, ProtoItem,
  StarsCache, StyleCard, StyleMeta, TemplateItem
} from '../shared/types'
import type { ExtractedWebPayload } from './extract'
import { skills } from '../shared/catalogs'

const KIND_TITLES: Record<string, string> = {
  comp: '组件', motion: '动效', icon: '图标', palette: '配色', font: '字体'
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

export class Store {
  root: string

  constructor() {
    const env = process.env.SPACEDESIGN_ROOT
    this.root = env ? path.resolve(env) : path.join(app.getPath('documents'), 'SpaceDesign')
    this.bootstrap()
  }

  get seedDir(): string {
    return app.isPackaged
      ? path.join(process.resourcesPath, 'seed')
      : path.join(__dirname, '..', '..', 'resources', 'seed')
  }

  private bootstrap(): void {
    ensureDir(this.root)
    copyTreeMissing(this.seedDir, this.root)
    for (const dir of ['styles', 'prototypes', 'docs', 'doc-templates', 'library', 'inspiration-feed']) {
      ensureDir(path.join(this.root, dir))
    }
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
    const capture = path.join(dir, 'source', 'capture.png')
    return {
      file,
      platform: (meta?.platform as Platform) || 'web',
      stamp: Math.round(fs.statSync(file).mtimeMs).toString(36),
      fallbackUrl: fs.existsSync(capture) ? this.fileUrl(`styles/${slug}/source/capture.png`) : null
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
    return this.dirs('styles').map((slug) => {
      const dir = path.join(this.root, 'styles', slug)
      const meta = readJSON<StyleMeta>(path.join(dir, 'meta.json'))
      if (!meta) return null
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

  createExtractedStyleFromWeb(payload: ExtractedWebPayload): StyleCard {
    const baseName = payload.title.trim() || (() => { try { return new URL(payload.url).hostname } catch { return '提取风格' } })()
    const baseSlug = sanitizeSlug(baseName) || 'custom-style'
    const slug = this.uniqueSlug('styles', baseSlug)
    const dir = path.join(this.root, 'styles', slug)
    ensureDir(dir)
    const now = isoNow()
    const host = (() => { try { return new URL(payload.url).hostname.replace(/^www\./, '') } catch { return '网页提取' } })()
    const meta: StyleMeta = {
      slug,
      name: baseName.slice(0, 28),
      subtitle: `提取自 ${host} · 配色 ${payload.palette.slice(0, 3).join(' ')}`,
      platform: payload.platform,
      isBuiltIn: false,
      sourceName: host,
      sourceURL: payload.url,
      license: '自有提炼',
      palette: payload.palette,
      tags: ['网页提取', payload.platform === 'web' ? '网页' : '移动端'],
      lintErrors: 0,
      lintWarnings: 0,
      updated: now
    }
    const designMD = buildExtractedDesignMD({
      name: meta.name,
      sourceUrl: payload.url,
      platform: payload.platform,
      primary: payload.primary,
      bg: payload.bg,
      surface: payload.surface,
      text: payload.text,
      textSecondary: payload.textSecondary,
      border: payload.border,
      fonts: payload.fonts,
      radii: payload.radii,
      palette: payload.palette
    })
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
    fs.writeFileSync(path.join(dir, 'DESIGN.md'), designMD, 'utf8')
    if (payload.html) {
      fs.writeFileSync(path.join(dir, 'preview.html'), payload.html, 'utf8')
    }
    if (payload.shotDataUrl) {
      const b64 = payload.shotDataUrl.replace(/^data:image\/[^;]+;base64,/, '')
      fs.writeFileSync(path.join(dir, 'capture.png'), Buffer.from(b64, 'base64'))
    }
    return this.styles().find((s) => s.meta.slug === slug)!
  }

  createExtractedStyleFromFile(input: { kind: 'image' | 'html'; title: string; platform: Platform; html?: string; shotDataUrl?: string; palette: string[]; fonts: string[] }): StyleCard {
    const baseName = input.title.trim() || (input.kind === 'html' ? 'HTML 风格' : '截图风格')
    const slug = this.uniqueSlug('styles', sanitizeSlug(baseName) || 'custom-style')
    const dir = path.join(this.root, 'styles', slug)
    ensureDir(dir)
    const now = isoNow()
    const meta: StyleMeta = {
      slug,
      name: baseName.slice(0, 28),
      subtitle: input.kind === 'html' ? '提取自本地 HTML 源码' : '提取自参考截图，可交给 Agent 进一步细化',
      platform: input.platform,
      isBuiltIn: false,
      sourceName: input.kind === 'html' ? '本地 HTML' : '参考截图',
      license: '自有提炼',
      palette: input.palette,
      tags: [input.kind === 'html' ? 'HTML 提取' : '截图提取'],
      lintErrors: 0,
      lintWarnings: 0,
      updated: now
    }
    const designMD = buildExtractedDesignMD({
      name: meta.name,
      platform: input.platform,
      primary: input.palette[0] || '#1F1E1D',
      bg: input.palette[1] || '#F9F8F6',
      surface: input.palette[2] || '#FFFFFF',
      text: '#1F1E1D',
      textSecondary: '#6E6C66',
      border: input.palette[3] || '#E6E3DD',
      fonts: input.fonts,
      radii: ['10px'],
      palette: input.palette,
      note: input.kind === 'image' ? `请结合同目录参考截图 \`${path.join(dir, 'capture.png')}\` 补全配色、排版与组件细节。` : undefined
    })
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
    fs.writeFileSync(path.join(dir, 'DESIGN.md'), designMD, 'utf8')
    if (input.html) {
      fs.writeFileSync(path.join(dir, 'preview.html'), input.html, 'utf8')
    } else if (input.shotDataUrl) {
      const b64 = input.shotDataUrl.replace(/^data:image\/[^;]+;base64,/, '')
      fs.writeFileSync(path.join(dir, 'capture.png'), Buffer.from(b64, 'base64'))
      fs.writeFileSync(path.join(dir, 'preview.html'), `<!doctype html><html><body style="margin:0;background:#f9f8f6;display:grid;place-items:center;min-height:100vh"><img src="./capture.png" style="max-width:100%;height:auto;display:block"/></body></html>`, 'utf8')
    }
    return this.styles().find((s) => s.meta.slug === slug)!
  }

  updateStyleMD(slug: string, designMD: string): StyleCard {
    const dir = this.resolveSafe(path.join('styles', slug))
    if (!dir || !fs.existsSync(dir)) throw new Error('风格不存在')
    fs.writeFileSync(path.join(dir, 'DESIGN.md'), designMD, 'utf8')
    const metaPath = path.join(dir, 'meta.json')
    const meta = readJSON<any>(metaPath)
    if (meta) {
      meta.updated = isoNow()
      fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2))
    }
    return this.styles().find((s) => s.meta.slug === slug)!
  }

  renameStyle(slug: string, name: string): StyleCard {
    const dir = this.resolveSafe(path.join('styles', slug))
    if (!dir || !fs.existsSync(dir)) throw new Error('风格不存在')
    const trimmed = name.trim()
    if (!trimmed) throw new Error('名称不能为空')
    const metaPath = path.join(dir, 'meta.json')
    const meta = readJSON<any>(metaPath) || { slug }
    meta.name = trimmed
    meta.updated = isoNow()
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2))
    return this.styles().find((s) => s.meta.slug === slug)!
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
          updated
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

  createPrototype(input: { title: string; platform: Platform; styleSlug: string; requirement: string; refs?: string[] }): ProtoItem {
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
      updated: now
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

  docs(): DocItem[] {
    return this.dirs('docs').map((id) => {
      const dir = path.join(this.root, 'docs', id)
      const meta = readJSON<any>(path.join(dir, 'meta.json'))
      const docFile = path.join(dir, 'doc.md')
      return {
        meta: { id, title: meta?.title ?? id, template: meta?.template ?? meta?.templateName, updated: latestIso(meta?.updated, docFile, dir) },
        docText: readText(docFile),
        promptText: readText(path.join(dir, 'prompt.md'))
      }
    }).sort((a, b) => (b.meta.updated ?? '').localeCompare(a.meta.updated ?? ''))
  }

  templates(): TemplateItem[] {
    return this.dirs('doc-templates').map((slug) => {
      const dir = path.join(this.root, 'doc-templates', slug)
      const meta = readJSON<any>(path.join(dir, 'meta.json'))
      return {
        slug,
        name: meta?.name ?? slug,
        description: meta?.description || meta?.summary || '',
        body: readText(path.join(dir, 'template.md')),
        isBuiltIn: meta?.isBuiltIn !== false
      }
    })
  }

  createDoc(input: { title: string; templateSlug: string; prototypeId?: string; scope: string }): DocItem {
    const id = this.uniqueId('docs', `${monthDay()}-${sanitize(input.title)}`)
    const dir = path.join(this.root, 'docs', id)
    ensureDir(dir)
    const now = isoNow()
    const template = this.templates().find((t) => t.slug === input.templateSlug)
    const proto = input.prototypeId ? this.prototypes().find((p) => p.meta.id === input.prototypeId) : undefined
    // 字段与 macOS 原生版 DocMeta 一致（templateSlug、templateName、protoID、scope 必填），template 留给旧版 Windows 读
    const meta = {
      id,
      title: input.title,
      templateSlug: template?.slug ?? input.templateSlug ?? '',
      templateName: template?.name ?? '',
      template: template?.name ?? '',
      protoID: proto?.meta.id ?? null,
      scope: input.scope ?? '',
      created: now,
      updated: now
    }
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
    fs.writeFileSync(path.join(dir, 'prompt.md'), docPrompt(this.root, dir, input, template, proto))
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

  saveDocContent(id: string, content: string): DocItem {
    const dir = this.resolveSafe(path.join('docs', id))
    if (!dir || !fs.existsSync(dir)) throw new Error('文档不存在')
    fs.writeFileSync(path.join(dir, 'doc.md'), content, 'utf8')
    const metaPath = path.join(dir, 'meta.json')
    const meta = readJSON<any>(metaPath)
    if (meta) {
      meta.updated = isoNow()
      fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2))
    }
    return this.docs().find((d) => d.meta.id === id)!
  }

  renameDoc(id: string, title: string): DocItem {
    const dir = this.resolveSafe(path.join('docs', id))
    if (!dir || !fs.existsSync(dir)) throw new Error('文档不存在')
    const trimmed = title.trim()
    if (!trimmed) throw new Error('标题不能为空')
    const metaPath = path.join(dir, 'meta.json')
    const meta = readJSON<any>(metaPath) || { id }
    meta.title = trimmed
    meta.updated = isoNow()
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2))
    return this.docs().find((d) => d.meta.id === id)!
  }

  deleteDoc(id: string): string | null {
    const dir = this.resolveSafe(path.join('docs', id))
    if (!dir || !fs.existsSync(dir)) return null
    return this.stageDelete(dir)
  }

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

  deleteTemplate(slug: string): string | null {
    const dir = this.resolveSafe(path.join('doc-templates', slug))
    if (!dir || !fs.existsSync(dir)) return null
    const meta = readJSON<any>(path.join(dir, 'meta.json'))
    if (meta?.isBuiltIn) throw new Error('内置模板不支持删除')
    return this.stageDelete(dir)
  }

  elements(): ElementItem[] {
    const slugs = this.dirs(path.join('library', 'elements'))
    return slugs.map((slug) => {
      const kind = slug.split('-')[0]
      const dir = path.join(this.root, 'library', 'elements', slug)
      const md = readText(path.join(dir, 'ELEMENT.md'))
      const heading = md.match(/# 设计元素：([^（(\n]+)/)?.[1]?.trim() ?? slug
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
        previewUrl: this.fileUrl(`library/elements/${slug}/preview.html`)
      }
    })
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

  feed(): { items: FeedItem[]; updatedAt?: string } {
    const feed = readJSON<any>(path.join(this.root, 'inspiration-feed', 'feed.json'))
    if (!feed) return { items: [] }
    const base = feed.mediaBaseUrl ?? ''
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

function buildExtractedDesignMD(input: {
  name: string
  sourceUrl?: string
  platform: Platform
  primary: string
  bg: string
  surface: string
  text: string
  textSecondary: string
  border: string
  fonts: string[]
  radii: string[]
  palette: string[]
  note?: string
}): string {
  const fontMain = input.fonts[0] || 'system-ui, sans-serif'
  const radiusMd = input.radii[0] || '10px'
  return `---
name: ${JSON.stringify(input.name)}
platform: ${input.platform}
colors:
  primary: ${JSON.stringify(input.primary)}
  primaryText: "#FFFFFF"
  background: ${JSON.stringify(input.bg)}
  surface: ${JSON.stringify(input.surface)}
  text: ${JSON.stringify(input.text)}
  textSecondary: ${JSON.stringify(input.textSecondary)}
  border: ${JSON.stringify(input.border)}
typography:
  body:
    fontFamily: ${JSON.stringify(fontMain)}
    fontSize: "14px"
rounded:
  md: ${JSON.stringify(radiusMd)}
---

# ${input.name}

${input.sourceUrl ? `- 来源网址：${input.sourceUrl}\n` : ''}- 目标平台：${PLATFORM_SPEC[input.platform]}
- 主色板：${input.palette.join(' / ')}
- 字体族：${input.fonts.join(', ')}
- 圆角：${input.radii.join(', ')}

${input.note ? `## 补充说明\n\n${input.note}\n\n` : ''}## 视觉与组件约束

- 画布底色使用 \`${input.bg}\`，卡片与面板使用 \`${input.surface}\`，描边使用 1px \`${input.border}\`。
- 主要强调色与主按钮使用 \`${input.primary}\`，正文使用 \`${input.text}\`，次要说明文字使用 \`${input.textSecondary}\`。
- 保持信息层级清晰克制，不使用多余渐变、重阴影或 Emoji。
`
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

function absoluteMedia(base: string, raw?: string): string {
  if (!raw) return ''
  if (/^https?:/.test(raw)) return raw
  return base.replace(/\/$/, '') + '/' + raw.replace(/^\//, '')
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

function prototypePrompt(id: string, dir: string, input: { title: string; platform: Platform; styleSlug: string; requirement: string }, designMD: string, styleSlug: string): string {
  const outFile = path.join(dir, 'index.html')
  return `# ${input.title}

- 编号：\`${id}\`
- 平台：${PLATFORM_SPEC[input.platform]}
- 风格卡：\`${styleSlug || '未选择'}\`
- 输出路径：\`${outFile}\`

## 初始需求

${input.requirement.trim() || '（未填写，按标题做一版）'}

## 给 Agent 的说明

产物是单个 \`index.html\`，内联 CSS 与 SVG，需要的交互用原生 JS，不要引入构建工具。请先读风格卡，直接沿用其中的颜色、字体、圆角与间距：

\`\`\`markdown
${designMD}
\`\`\`

写好后把文件保存到 \`${outFile}\`，应用会自动刷新预览。
`
}

function docPrompt(root: string, dir: string, input: { title: string; templateSlug: string; prototypeId?: string; scope: string }, template?: TemplateItem, proto?: ProtoItem): string {
  const outFile = path.join(dir, 'doc.md')
  const protoDir = proto ? path.join(root, 'prototypes', proto.meta.id) : ''
  return `# ${input.title}

- 模板：${template?.name ?? input.templateSlug}
- 关联原型：${proto?.meta.id ?? '未关联'}
- 写作范围：${input.scope.trim() || '按原型与模板写全篇'}
- 输出路径：\`${outFile}\`

## 给 Agent 的说明

按下面的模板结构写一份需求文档，保存到 \`${outFile}\`。写之前先看原型的需求与修改记录：

${proto ? `- 原型提示词：\`${path.join(protoDir, 'prompt.md')}\`\n- 原型文件：\`${path.join(protoDir, 'index.html')}\`` : '- 无关联原型，按写作范围写'}

模板：

\`\`\`markdown
${template?.body ?? ''}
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
