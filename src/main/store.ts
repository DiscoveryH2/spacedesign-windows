import fs from 'node:fs'
import path from 'node:path'
import { app, net } from 'electron'
import type {
  DocItem, ElementItem, FeedItem, InspirationItem, Platform, ProtoItem,
  StarsCache, StyleCard, StyleMeta, TemplateItem
} from '../shared/types'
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
    return 'sd://data/' + relative.split('/').map(encodeURIComponent).join('/')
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

  prototypes(): ProtoItem[] {
    return this.dirs('prototypes').map((id) => {
      const dir = path.join(this.root, 'prototypes', id)
      const meta = readJSON<any>(path.join(dir, 'meta.json'))
      const promptText = readText(path.join(dir, 'prompt.md'))
      const pages: any[] = readJSON<any[]>(path.join(dir, 'pages.json')) ?? [{ file: 'index.html', title: meta?.title ?? id }]
      const hasHTML = fs.existsSync(path.join(dir, 'index.html'))
      const item: ProtoItem = {
        meta: {
          id,
          title: meta?.title?.trim() || id,
          platform: (meta?.platform as Platform) || 'web',
          styleName: meta?.styleName ?? '',
          styleSlug: meta?.styleSlug ?? '',
          created: meta?.created,
          updated: meta?.updated
        },
        promptText,
        pages: pages.map((p) => ({ file: p.file ?? 'index.html', title: p.title ?? id, source: p.source })),
        hasHTML,
        indexUrl: hasHTML ? this.fileUrl(`prototypes/${id}/index.html`) : null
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
    fs.writeFileSync(path.join(dir, 'prompt.md'), prototypePrompt(input, style?.designMD ?? '', style?.meta.slug ?? ''))
    return this.prototypes().find((p) => p.meta.id === id)!
  }

  docs(): DocItem[] {
    return this.dirs('docs').map((id) => {
      const dir = path.join(this.root, 'docs', id)
      const meta = readJSON<any>(path.join(dir, 'meta.json'))
      return {
        meta: { id, title: meta?.title ?? id, template: meta?.template, updated: meta?.updated },
        docText: readText(path.join(dir, 'doc.md')),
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
        description: meta?.description ?? '',
        body: readText(path.join(dir, 'template.md'))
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
    fs.writeFileSync(path.join(dir, 'prompt.md'), docPrompt(input, template, proto))
    return this.docs().find((d) => d.meta.id === id)!
  }

  elements(): ElementItem[] {
    return this.dirs(path.join('library', 'elements')).length === 0 ? [] : this.dirs(path.join('library', 'elements')).map((slug) => {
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

function sanitize(title: string): string {
  return title.trim().replace(/[\\/:*?"<>|]/g, '').slice(0, 18) || '未命名'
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

function prototypePrompt(input: { title: string; platform: Platform; styleSlug: string; requirement: string }, designMD: string, styleSlug: string): string {
  return `# ${input.title}

- 编号：\`${monthDay()}-${sanitize(input.title)}\`
- 平台：${PLATFORM_SPEC[input.platform]}
- 风格卡：\`${styleSlug || '未选择'}\`

## 初始需求

${input.requirement.trim() || '（未填写，按标题做一版）'}

## 给 Agent 的说明

产物是单个 \`index.html\`，内联 CSS 与 SVG，需要的交互用原生 JS，不要引入构建工具。请先读风格卡，直接沿用其中的颜色、字体、圆角与间距：

\`\`\`markdown
${designMD}
\`\`\`

写好后把文件保存到本设计目录的 \`index.html\`，应用会自动刷新预览。
`
}

function docPrompt(input: { title: string; templateSlug: string; prototypeId?: string; scope: string }, template?: TemplateItem, proto?: ProtoItem): string {
  return `# ${input.title}

- 模板：${template?.name ?? input.templateSlug}
- 关联原型：${proto?.meta.id ?? '未关联'}
- 写作范围：${input.scope.trim() || '按原型与模板写全篇'}

## 给 Agent 的说明

按下面的模板结构写一份需求文档，保存为 \`doc.md\`。写之前先看原型的需求与修改记录：

${proto ? `- 原型提示词：\`${proto.meta.id}/prompt.md\`\n- 原型文件：\`${proto.meta.id}/index.html\`` : '- 无关联原型，按写作范围写'}

模板：

\`\`\`markdown
${template?.body ?? ''}
\`\`\`
`
}
