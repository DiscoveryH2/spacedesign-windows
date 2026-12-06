import fs from 'node:fs'
import path from 'node:path'
import { app, net } from 'electron'
import type {
  DocItem, ElementItem, FeedItem, ForkSourceInput, InspirationItem, Platform, ProtoItem,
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

  stylePreviewInfo(slug: string): { file: string; platform: Platform } | null {
    if (!slug || /[/\\]|\.\./.test(slug)) return null
    const dir = this.resolveSafe(path.join('styles', slug))
    if (!dir) return null
    const previewFile = path.join(dir, 'preview.html')
    if (!fs.existsSync(previewFile)) return null
    const meta = readJSON<StyleMeta>(path.join(dir, 'meta.json'))
    return { file: previewFile, platform: (meta?.platform as Platform) || 'web' }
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
      return { meta, designMD, previewUrl: preview }
    }).filter(Boolean) as StyleCard[]
  }

  createExtractedStyleFromWeb(payload: ExtractedWebPayload): StyleCard {
    const baseName = payload.title.trim() || (() => { try { return new URL(payload.url).hostname } catch { return '提取风格' } })()
    const baseSlug = sanitizeSlug(baseName) || 'custom-style'
    const slug = this.uniqueSlug('styles', baseSlug)
    const dir = path.join(this.root, 'styles', slug)
    ensureDir(dir)
    const now = new Date().toISOString()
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
    const now = new Date().toISOString()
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
      meta.updated = new Date().toISOString()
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
    meta.updated = new Date().toISOString()
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2))
    return this.styles().find((s) => s.meta.slug === slug)!
  }

  deleteStyle(slug: string): void {
    const dir = this.resolveSafe(path.join('styles', slug))
    if (!dir || !fs.existsSync(dir)) return
    const meta = readJSON<StyleMeta>(path.join(dir, 'meta.json'))
    if (meta?.isBuiltIn) throw new Error('内置风格不支持删除')
    fs.rmSync(dir, { recursive: true, force: true })
  }

  prototypes(): ProtoItem[] {
    return this.dirs('prototypes').map((id) => {
      const dir = path.join(this.root, 'prototypes', id)
      const meta = readJSON<any>(path.join(dir, 'meta.json'))
      const promptText = readText(path.join(dir, 'prompt.md'))
      const rawPages: any[] = readJSON<any[]>(path.join(dir, 'pages.json')) ?? [{ file: 'index.html', title: meta?.title ?? id }]
      const pages = rawPages.map((p) => {
        const file = String(p?.file ?? 'index.html').replace(/^[/\\]+/, '')
        return {
          file,
          title: p?.title ?? id,
          url: this.fileUrl(`prototypes/${id}/${file}`),
          source: p?.source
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
        indexUrl: fs.existsSync(indexFile) ? this.fileUrl(`prototypes/${id}/index.html`) : (pages[0]?.url ?? null)
      }
      return item
    }).sort((a, b) => (b.meta.updated ?? '').localeCompare(a.meta.updated ?? ''))
  }

  createPrototype(input: { title: string; platform: Platform; styleSlug: string; requirement: string }): ProtoItem {
    const styles = this.styles()
    const style = styles.find((s) => s.meta.slug === input.styleSlug) ?? styles[0]
    const id = this.uniqueId('prototypes', `${monthDay()}-${sanitize(input.title)}`)
    const dir = path.join(this.root, 'prototypes', id)
    ensureDir(dir)
    const now = new Date().toISOString()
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
    fs.writeFileSync(path.join(dir, 'prompt.md'), prototypePrompt(id, dir, input, style?.designMD ?? '', style?.meta.slug ?? ''))
    return this.prototypes().find((p) => p.meta.id === id)!
  }

  createForkPrototype(input: { title: string; platform: Platform; sources: ForkSourceInput[] }): ProtoItem {
    const sources = input.sources ?? []
    if (sources.length === 0) throw new Error('请先添加至少一个要复刻的页面')
    const baseTitle = input.title.trim() || sources[0].title || '复刻设计'
    const id = this.uniqueId('prototypes', `${monthDay()}-${sanitize(baseTitle)}`)
    const dir = path.join(this.root, 'prototypes', id)
    ensureDir(dir)

    const now = new Date().toISOString()
    const allHtml = sources.every((s) => s.kind === 'html' && (s.html || (s.filePath && fs.existsSync(s.filePath))))
    const pages: Array<{ file: string; title: string; source?: string }> = []
    const sourceNotes: string[] = []

    if (allHtml) {
      sources.forEach((s, i) => {
        const file = i === 0 ? 'index.html' : `page-${i + 1}.html`
        const content = s.html ?? (s.filePath ? readText(s.filePath) : '')
        fs.writeFileSync(path.join(dir, file), content, 'utf8')
        pages.push({ file, title: s.title || `页面 ${i + 1}`, source: s.url || s.filePath })
        sourceNotes.push(`- 页面 ${i + 1}（${s.title}）：\`${path.join(dir, file)}\``)
      })
    } else {
      const srcDir = path.join(dir, 'sources')
      ensureDir(srcDir)
      sources.forEach((s, i) => {
        const idx = i + 1
        const pageFile = i === 0 ? 'index.html' : `page-${idx}.html`
        pages.push({ file: pageFile, title: s.title || `页面 ${idx}`, source: s.url || s.filePath })

        const parts: string[] = []
        if (s.url) parts.push(`来源网址：${s.url}`)
        if (s.shotDataUrl) {
          const b64 = s.shotDataUrl.replace(/^data:image\/[^;]+;base64,/, '')
          const ext = s.shotDataUrl.startsWith('data:image/jpeg') ? 'jpg' : s.shotDataUrl.startsWith('data:image/webp') ? 'webp' : 'png'
          const shotFile = path.join(srcDir, `source-${idx}.${ext}`)
          fs.writeFileSync(shotFile, Buffer.from(b64, 'base64'))
          parts.push(`参考截图：\`${shotFile}\``)
        } else if (s.kind === 'image' && s.filePath && fs.existsSync(s.filePath)) {
          const ext = path.extname(s.filePath) || '.png'
          const shotFile = path.join(srcDir, `source-${idx}${ext}`)
          fs.copyFileSync(s.filePath, shotFile)
          parts.push(`参考截图：\`${shotFile}\``)
        }
        if (s.html) {
          const htmlFile = path.join(srcDir, `source-${idx}.html`)
          fs.writeFileSync(htmlFile, s.html, 'utf8')
          parts.push(`原始 HTML 快照：\`${htmlFile}\``)
        } else if (s.kind === 'html' && s.filePath && fs.existsSync(s.filePath)) {
          const htmlFile = path.join(srcDir, `source-${idx}.html`)
          fs.copyFileSync(s.filePath, htmlFile)
          parts.push(`原始 HTML 快照：\`${htmlFile}\``)
        }
        sourceNotes.push(`### 第 ${idx} 页：${s.title}\n- 目标文件：\`${path.join(dir, pageFile)}\`\n${parts.map((p) => `- ${p}`).join('\n')}`)
      })
    }

    const meta = {
      id,
      title: baseTitle,
      platform: input.platform,
      styleName: '1:1 复刻页面',
      styleSlug: '',
      created: now,
      updated: now
    }
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
    fs.writeFileSync(path.join(dir, 'pages.json'), JSON.stringify(pages, null, 2))

    const prompt = allHtml
      ? `# ${baseTitle}（1:1 复刻设计）\n\n- 编号：\`${id}\`\n- 平台：${PLATFORM_SPEC[input.platform]}\n- 已直接导入 ${pages.length} 个 HTML 页面：\n${sourceNotes.join('\n')}\n\n你可以在现有页面基础上继续调整布局、文案或新增页面，改完保存后应用会自动刷新预览。\n`
      : `# ${baseTitle}（1:1 复刻页面）\n\n- 编号：\`${id}\`\n- 平台：${PLATFORM_SPEC[input.platform]}\n- 设计目录：\`${dir}\`\n\n## 待复刻来源（共 ${sources.length} 页）\n\n${sourceNotes.join('\n\n')}\n\n## 给 Agent 的说明\n\n请参考上面目录里的截图与 HTML 快照，1:1 复刻成可独立运行的单文件 HTML（内联 CSS、SVG 与原生交互 JS，不引入外部构建工具），分别写入对应的目标文件路径。写完 \`index.html\` 后应用会自动刷新预览。\n`

    fs.writeFileSync(path.join(dir, 'prompt.md'), prompt, 'utf8')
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
    meta.updated = new Date().toISOString()
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2))
    return this.prototypes().find((p) => p.meta.id === id)!
  }

  deletePrototype(id: string): void {
    const dir = this.resolveSafe(path.join('prototypes', id))
    if (!dir || !fs.existsSync(dir)) return
    fs.rmSync(dir, { recursive: true, force: true })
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
      meta.updated = new Date().toISOString()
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
        meta: { id, title: meta?.title ?? id, template: meta?.template, updated: latestIso(meta?.updated, docFile, dir) },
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
    const now = new Date().toISOString()
    const template = this.templates().find((t) => t.slug === input.templateSlug)
    const proto = input.prototypeId ? this.prototypes().find((p) => p.meta.id === input.prototypeId) : undefined
    const meta = { id, title: input.title, template: template?.name ?? '', updated: now }
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
    fs.writeFileSync(path.join(dir, 'prompt.md'), docPrompt(this.root, dir, input, template, proto))
    return this.docs().find((d) => d.meta.id === id)!
  }

  saveDocContent(id: string, content: string): DocItem {
    const dir = this.resolveSafe(path.join('docs', id))
    if (!dir || !fs.existsSync(dir)) throw new Error('文档不存在')
    fs.writeFileSync(path.join(dir, 'doc.md'), content, 'utf8')
    const metaPath = path.join(dir, 'meta.json')
    const meta = readJSON<any>(metaPath)
    if (meta) {
      meta.updated = new Date().toISOString()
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
    meta.updated = new Date().toISOString()
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2))
    return this.docs().find((d) => d.meta.id === id)!
  }

  deleteDoc(id: string): void {
    const dir = this.resolveSafe(path.join('docs', id))
    if (!dir || !fs.existsSync(dir)) return
    fs.rmSync(dir, { recursive: true, force: true })
  }

  createTemplate(input: { name: string; description: string; body: string }): TemplateItem {
    const name = input.name.trim()
    if (!name) throw new Error('请填写模板名称')
    const slug = this.uniqueSlug('doc-templates', `${monthDay()}-${sanitize(name)}`)
    const dir = path.join(this.root, 'doc-templates', slug)
    ensureDir(dir)
    const now = new Date().toISOString()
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

  deleteTemplate(slug: string): void {
    const dir = this.resolveSafe(path.join('doc-templates', slug))
    if (!dir || !fs.existsSync(dir)) return
    const meta = readJSON<any>(path.join(dir, 'meta.json'))
    if (meta?.isBuiltIn) throw new Error('内置模板不支持删除')
    fs.rmSync(dir, { recursive: true, force: true })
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
      cache.updatedAt = new Date().toISOString()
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
