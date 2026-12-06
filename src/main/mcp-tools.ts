import fs from 'node:fs'
import path from 'node:path'
import type { DocItem, ElementItem, InspirationItem, Platform, ProtoItem, StyleCard, TemplateItem } from '../shared/types'
import type { LicenseService } from './license'
import type { Store } from './store'

// MCP 工具定义与执行：给 Agent 现取风格、原型、文档、元素和灵感。
// 协议、会话记录和免费额度在 mcp.ts，这里只关心「调什么工具、给 Agent 什么文字」。

export interface McpToolSpec {
  name: string
  title: string
  description: string
  inputSchema: Record<string, unknown>
}

export interface McpPromptSpec {
  name: string
  title: string
  description: string
  arguments: Array<{ name: string; description: string; required: boolean }>
}

const PLATFORM_TITLE: Record<Platform, string> = { web: '网页/PPT', app: 'APP', miniapp: '小程序' }
const PLATFORM_SPEC: Record<Platform, string> = {
  web: '桌面响应式网页，基准宽度 1280px，流式自适应',
  miniapp: '微信小程序视口，基准 390×844，顶部预留胶囊区',
  app: '原生 APP 视口，基准 393×852，含状态栏与底部安全区'
}

/** 写文档的统一要求，和原生版 DocGenerator.writingRules 一致 */
const WRITING_RULES = `- 用中文写，按模板的标题结构输出，模板里「> 填写说明：」开头的引用块和 {占位符} 写完后删掉
- 只写能从原型和需求里确认的内容；拿不准的写进「待确认问题」，不要编造数据和时间
- 交互规则对照原型里的真实区块、按钮和文案写，字段名和按钮文字跟原型保持一致
- 多用表格和列表，句子短；不用破折号，不用 emoji，不用「不是 X，是 Y」句式`

/** 连接时发给 Agent 的总说明，取自原生版 MCPServer.instructions */
export const MCP_INSTRUCTIONS = `SpaceDesign 是用户本机的设计（原型）和需求文档工具，风格卡、设计、文档都是本地文件。用户说的「设计」就是这里的原型（prototype），「风格 Skill」就是风格卡，App 里的「网页/PPT」对应 platform=web。用户通常只说一句话，你负责用下面的工具把细节取全：
- 「用 X 风格画/做 Y」：调用 create_prototype（风格给名字即可，可模糊），按返回的规则先读参考，再把单文件 HTML 写到返回的路径。
- 「主体用 X 风格，配色/字体/图标/组件/动效用 Y，某一块用 Z」：照样调用 create_prototype，style 填主风格，其余写进 mix。
- 「在 X 设计上加一页 Y」：调用 add_page，按返回的要求写新页面并接进导航。
- 「改一下 X 原型」：调用 revise_prototype，原地修改返回路径里的 HTML，只改用户提到的部分，保留风格。
- 「根据 X 原型写文档/PRD」：调用 create_doc，按返回的模板要求把 Markdown 写到返回的 doc.md。
- 「加上某个动效/组件/配色」：调用 get_element 拿代码。
- 名字匹配到多个时，工具会返回候选，请先问用户选哪一个，不要自己猜。
写完文件后 SpaceDesign 会自动刷新显示，告诉用户去 App 里看即可。界面不使用 Emoji。`

/** 斜杠命令，和原生版一致 */
export const MCP_PROMPTS: McpPromptSpec[] = [
  {
    name: 'draw_prototype',
    title: '用风格画原型',
    description: '按 SpaceDesign 里的某个风格画一个可交互原型',
    arguments: [
      { name: 'style', description: '风格名称', required: true },
      { name: 'requirement', description: '页面需求', required: true }
    ]
  },
  {
    name: 'revise_prototype',
    title: '修改原型',
    description: '修改 SpaceDesign 里已有的原型',
    arguments: [
      { name: 'prototype', description: '原型名称', required: true },
      { name: 'instruction', description: '要怎么改', required: true }
    ]
  },
  {
    name: 'write_doc',
    title: '根据原型写文档',
    description: '按模板为某个原型写需求文档',
    arguments: [
      { name: 'prototype', description: '原型名称', required: true },
      { name: 'template', description: '模板名称，可不填', required: false }
    ]
  }
]

function textProp(description: string): Record<string, unknown> {
  return { type: 'string', description }
}

function objectSchema(properties: Record<string, unknown>, required: string[] = []): Record<string, unknown> {
  const schema: Record<string, unknown> = { type: 'object', properties }
  if (required.length > 0) schema.required = required
  return schema
}

const platformEnum: Record<string, unknown> = {
  type: 'string',
  enum: ['web', 'miniapp', 'app'],
  description: '平台：web 网页/PPT / app 手机 APP / miniapp 小程序'
}

/** 工具清单：名称、title、description、inputSchema 与原生版 MCPServer.tools 一致 */
export const MCP_TOOL_SPECS: McpToolSpec[] = [
  {
    name: 'create_prototype',
    title: '画原型',
    description: '用户想按某个风格画页面、做原型时调用。只要给需求和风格名字（如「暖纸」「Linear」），返回要写入的 HTML 路径和完整的复刻规则，照做后 SpaceDesign 会自动显示原型',
    inputSchema: objectSchema({
      requirement: textProp('页面和交互需求，用户原话即可'),
      style: textProp('风格名称或 slug，支持模糊匹配，如「暖纸智识工作台」「linear」'),
      platform: platformEnum,
      title: textProp('原型名称，可不填，会按需求自动起名'),
      mix: textProp('混搭，可不填。主风格之外要换的部分，用户原话即可，如「配色用 Linear，加灵动岛动效，侧边栏用暖纸风格」')
    }, ['requirement', 'style'])
  },
  {
    name: 'get_prototype',
    title: '读原型',
    description: '用户提到某个已有原型（「订单列表那个原型」）时调用。按名字查找，返回 HTML 路径、所用风格、原始需求；原型还没画完时返回待完成的完整提示词',
    inputSchema: objectSchema({ prototype: textProp('原型名称或 ID，支持模糊匹配') }, ['prototype'])
  },
  {
    name: 'revise_prototype',
    title: '改原型',
    description: '用户要修改已有原型时调用。给原型名字和要改什么，返回要原地修改的 HTML 路径和修改规则（保留风格、只改提到的部分）',
    inputSchema: objectSchema({
      prototype: textProp('原型名称或 ID，支持模糊匹配'),
      instruction: textProp('要怎么改，用户原话即可')
    }, ['prototype', 'instruction'])
  },
  {
    name: 'add_page',
    title: '新增页面',
    description: '用户要在已有设计（尤其是复刻来的多页产品）上加一页时调用。给设计名字、页面名称和需求，返回要写入的文件路径和沿用现有页面样式的要求',
    inputSchema: objectSchema({
      prototype: textProp('设计（原型）名称或 ID，支持模糊匹配'),
      title: textProp('新页面名称'),
      requirement: textProp('这一页要做什么，用户原话即可')
    }, ['prototype', 'title'])
  },
  {
    name: 'list_prototypes',
    title: '列出原型',
    description: '列出本地全部原型（名称、平台、风格、是否已完成），可按关键词过滤',
    inputSchema: objectSchema({ query: textProp('关键词，可不填') })
  },
  {
    name: 'create_doc',
    title: '写需求文档',
    description: '用户要根据某个原型写需求文档、PRD 时调用。给原型名字、模板名字（可不填）和重点范围，返回 doc.md 写入路径和按模板写作的完整要求，写完 SpaceDesign 会自动显示',
    inputSchema: objectSchema({
      prototype: textProp('关联原型名称或 ID，支持模糊匹配；不关联原型可不填'),
      template: textProp('模板名称，如「标准 PRD」「一页纸」，可不填'),
      scope: textProp('要写的范围或重点，用户原话即可，可不填')
    })
  },
  {
    name: 'get_doc',
    title: '读需求文档',
    description: '用户提到某份已有文档或要修改它时调用。返回 doc.md 路径、所用模板和关联原型',
    inputSchema: objectSchema({ doc: textProp('文档名称或 ID，支持模糊匹配') }, ['doc'])
  },
  {
    name: 'list_docs',
    title: '列出文档和模板',
    description: '列出已有需求文档和可用的文档模板',
    inputSchema: objectSchema({ query: textProp('关键词，可不填') })
  },
  {
    name: 'get_style',
    title: '读风格',
    description: '需要某个风格的完整规范时调用。返回 DESIGN.md 全文、参考页面源码路径和截图路径',
    inputSchema: objectSchema({ style: textProp('风格名称或 slug，支持模糊匹配') }, ['style'])
  },
  {
    name: 'list_styles',
    title: '列出风格',
    description: '列出全部风格卡（内置和我的），可按平台、关键词过滤。用户没说用哪个风格时，用它给出几个候选',
    inputSchema: objectSchema({
      platform: platformEnum,
      scope: { type: 'string', enum: ['all', 'mine', 'builtin'], description: 'all 全部 / mine 我的风格 / builtin 内置' },
      query: textProp('关键词，可不填')
    })
  },
  {
    name: 'get_element',
    title: '读设计元素',
    description: '用户要加某个动效、组件、配色、字体或图标时调用（如「加上灵动岛动效」）。返回完整代码和使用规则',
    inputSchema: objectSchema({ element: textProp('元素名称或 slug，支持模糊匹配') }, ['element'])
  },
  {
    name: 'list_elements',
    title: '列出设计元素',
    description: '浏览动效、组件、图标、配色、字体元素',
    inputSchema: objectSchema({
      kind: { type: 'string', enum: ['motion', 'component', 'icon', 'palette', 'font'], description: '分类，可不填' },
      query: textProp('关键词，可不填')
    })
  },
  {
    name: 'get_inspiration',
    title: '读灵感站点',
    description: '用户说参考某个灵感站点或产品官网时调用，返回网址和值得学的要点',
    inputSchema: objectSchema({ site: textProp('站点名称，如「Linear」「Mobbin」') }, ['site'])
  }
]

// MARK: 按名字模糊查找（移植原生版 MCPServer.normalize / score / pick）

const STRIP_WORDS = ['风格卡', '风格 skill', '风格skill', '风格', '原型', '设计', '需求文档', '文档', '模板', '的', '那个', '这个', '「', '」', '"', "'", '《', '》']

/** 去掉「风格」「原型」这类口语词和标点，只留下文字和数字，用于比较名字 */
export function normalizeMcpName(value: string): string {
  let text = String(value ?? '').toLowerCase()
  for (const word of STRIP_WORDS) text = text.split(word).join('')
  return [...text].filter((char) => /[\p{L}\p{N}]/u.test(char) || (char.codePointAt(0) ?? 0) > 0x2e80).join('')
}

/** 打分：完全相同 100，一方包含另一方 60 到 80，字符重合 0 到 50 */
export function scoreMcpName(query: string, candidates: string[]): number {
  const q = normalizeMcpName(query)
  if (!q) return 0
  let best = 0
  for (const candidate of candidates) {
    const n = normalizeMcpName(candidate)
    if (!n) continue
    let value = 0
    if (n === q) value = 100
    else if (n.includes(q)) value = 60 + Math.min(20, Math.floor((q.length * 20) / Math.max(n.length, 1)))
    else if (q.includes(n)) value = 55
    else {
      const qs = new Set([...q])
      const ns = new Set([...n])
      let shared = 0
      for (const char of qs) if (ns.has(char)) shared += 1
      value = Math.floor((shared * 50) / Math.max(qs.size, 1))
    }
    if (value > best) best = value
  }
  return best
}

export type McpPick<T> =
  | { kind: 'one'; item: T }
  | { kind: 'many'; items: T[] }
  | { kind: 'none'; items: T[] }

/** 阈值 35；分数差 5 以内算并列，返回多个候选让 Agent 反问用户，不自己猜 */
export function pickMcpName<T>(query: string, items: T[], keys: (item: T) => string[]): McpPick<T> {
  const scored = items
    .map((item) => ({ item, score: scoreMcpName(query, keys(item)) }))
    .sort((a, b) => b.score - a.score)
  const best = scored[0]
  if (!best || best.score < 35) return { kind: 'none', items: scored.slice(0, 6).map((entry) => entry.item) }
  if (best.score === 100) return { kind: 'one', item: best.item }
  const close = scored.filter((entry) => entry.score >= best.score - 5 && entry.score >= 35)
  if (close.length === 1) return { kind: 'one', item: close[0].item }
  return { kind: 'many', items: close.slice(0, 6).map((entry) => entry.item) }
}

function chooseMcpName<T>(kindLabel: string, query: string, picked: McpPick<T>, label: (item: T) => string): T {
  if (picked.kind === 'one') return picked.item
  const lines = picked.items.map((item) => `- ${label(item)}`).join('\n')
  if (picked.kind === 'many') {
    throw new Error(`「${query}」匹配到多个${kindLabel}，请问用户要哪一个：\n${lines}`)
  }
  throw new Error(`没有找到「${query}」这个${kindLabel}。${lines ? `最接近的有：\n${lines}` : ''}`)
}

function platformTitle(platform: Platform): string {
  return PLATFORM_TITLE[platform] ?? platform
}

function findStyle(store: Store, query: string): StyleCard {
  const all = store.styles()
  const trimmed = query.trim()
  const exact = all.find((style) => style.meta.slug === trimmed)
  if (exact) return exact
  return chooseMcpName(
    '风格',
    trimmed,
    pickMcpName(trimmed, all, (style) => [style.meta.name, style.meta.slug, style.meta.sourceName]),
    (style) => `${style.meta.name}（${platformTitle(style.meta.platform)}，slug: ${style.meta.slug}）`
  )
}

function findPrototype(store: Store, query: string): ProtoItem {
  const all = store.prototypes()
  const trimmed = query.trim()
  const exact = all.find((item) => item.meta.id === trimmed)
  if (exact) return exact
  return chooseMcpName(
    '原型',
    trimmed,
    pickMcpName(trimmed, all, (item) => [item.meta.title, item.meta.id]),
    (item) => `${item.meta.title}（${platformTitle(item.meta.platform)}，ID: ${item.meta.id}）`
  )
}

function findDoc(store: Store, query: string): DocItem {
  const all = store.docs()
  const trimmed = query.trim()
  const exact = all.find((item) => item.meta.id === trimmed)
  if (exact) return exact
  return chooseMcpName(
    '文档',
    trimmed,
    pickMcpName(trimmed, all, (item) => [item.meta.title, item.meta.id]),
    (item) => `${item.meta.title}（模板：${readDocMeta(store, item.meta.id).templateName || item.meta.template || '未记录'}，ID: ${item.meta.id}）`
  )
}

function findTemplate(store: Store, query: string): TemplateItem {
  const all = store.templates()
  const trimmed = query.trim()
  const exact = all.find((item) => item.slug === trimmed)
  if (exact) return exact
  return chooseMcpName(
    '模板',
    trimmed,
    pickMcpName(trimmed, all, (item) => [item.name, item.slug]),
    (item) => `${item.name}（slug: ${item.slug}）`
  )
}

function findElement(store: Store, query: string): ElementItem {
  const all = store.elements()
  const trimmed = query.trim()
  const exact = all.find((item) => item.slug === trimmed)
  if (exact) return exact
  return chooseMcpName(
    '设计元素',
    trimmed,
    pickMcpName(trimmed, all, (item) => [item.name, item.slug]),
    (item) => `${item.name}（${item.kindTitle}，slug: ${item.slug}）`
  )
}

function findInspiration(store: Store, query: string): InspirationItem {
  const all = store.inspirations()
  const trimmed = query.trim()
  const exact = all.find((item) => item.slug === trimmed || item.url === trimmed)
  if (exact) return exact
  return chooseMcpName(
    '灵感站点',
    trimmed,
    pickMcpName(trimmed, all, (item) => [item.name, item.url, item.slug]),
    (item) => `${item.name}（${domainOf(item.url)}）`
  )
}

// MARK: 路径与提示词

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function protoDir(store: Store, id: string): string {
  return path.join(store.root, 'prototypes', id)
}

function docDir(store: Store, id: string): string {
  return path.join(store.root, 'docs', id)
}

function readDocMeta(store: Store, id: string): { templateName: string; templateSlug: string; prototypeId: string; scope: string } {
  const meta = readJson(path.join(docDir(store, id), 'meta.json'))
  const one = (value: unknown) => (typeof value === 'string' ? value : '')
  return {
    templateName: one(meta?.templateName) || one(meta?.template),
    templateSlug: one(meta?.templateSlug),
    prototypeId: one(meta?.protoID),
    scope: one(meta?.scope)
  }
}

function readJson(file: string): Record<string, any> | null {
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'))
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null
  } catch {
    return null
  }
}

function fileSizeHint(file: string): string {
  try {
    const kb = Math.max(1, Math.round(fs.statSync(file).size / 1024))
    return kb > 200
      ? `文件约 ${kb} KB，比较大：先看 <style> 里的 :root 变量和按钮、输入框、卡片、表格、导航的样式，再按需查找其他部分。`
      : `文件约 ${kb} KB，请完整阅读。`
  } catch {
    return ''
  }
}

interface StyleFiles {
  dir: string
  designPath: string
  referenceHTML: string | null
  screenshots: string[]
}

function styleFiles(store: Store, slug: string): StyleFiles {
  const dir = path.join(store.root, 'styles', slug)
  const referenceHTML = ['source/page-full.html', 'source/page.html', 'preview.html']
    .map((rel) => path.join(dir, rel))
    .find((file) => fs.existsSync(file)) ?? null
  const screenshots = ['source/capture.png', 'source/capture.jpg', 'source/capture.webp', 'capture.png']
    .map((rel) => path.join(dir, rel))
    .filter((file) => fs.existsSync(file))
  return { dir, designPath: path.join(dir, 'DESIGN.md'), referenceHTML, screenshots }
}

/** 从 prompt.md 里取回用户最初写的需求 */
function extractRequirement(promptText: string): string {
  const match = promptText.match(/##\s*初始需求\s*\r?\n+([\s\S]*?)(?=\r?\n##\s|\r?\n```|$)/)
  if (match?.[1]?.trim()) return match[1].trim()
  const trimmed = promptText.trim()
  return trimmed ? trimmed.slice(0, 400) : ''
}

/** 名称按需求第一句自动起，规则和原生版 ProtoStore.summarizeTitle 一致 */
function summarizeTitle(requirement: string): string {
  const lines = requirement.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  let trimmed = (lines[0] ?? '新建设计').replace(/#/g, '').trim()
  for (const prefix of ['请帮我', '帮我', '我想要', '我想', '我要', '需要', '做一个', '做个', '设计一个', '设计个', '画一个', '画个', '生成一个', '一个']) {
    if (trimmed.startsWith(prefix)) trimmed = trimmed.slice(prefix.length).trim()
  }
  const chars = [...trimmed]
  const cut = chars.findIndex((char) => '：:，,。.；;（('.includes(char))
  if (cut >= 2) trimmed = chars.slice(0, cut).join('')
  const short = [...trimmed].slice(0, 16).join('').replace(/[：:，,。.；;、\s]+$/g, '')
  return short || '新建设计'
}

/** 文档名：有范围说明取第一句，否则用原型名加模板名，和原生版 DocStore.docTitle 一致 */
function docTitle(scope: string, proto: ProtoItem | null, template: TemplateItem): string {
  const trimmed = scope.trim()
  const raw = trimmed ? summarizeTitle(trimmed) : proto ? `${proto.meta.title} ${template.name}` : template.name
  const cleaned = raw.replace(/[/\\?%*|"<>:\n\r\t]/g, '').trim()
  return [...(cleaned || '未命名文档')].slice(0, 24).join('')
}

function createPrototypeRules(store: Store, item: ProtoItem, style: StyleCard, mix: string): string {
  const dir = protoDir(store, item.meta.id)
  const files = styleFiles(store, style.meta.slug)
  const htmlPath = path.join(dir, 'index.html')
  const promptPath = path.join(dir, 'prompt.md')
  const references: string[] = []
  if (files.referenceHTML) {
    references.push(`- 参考页面源码（最重要）：\`${files.referenceHTML}\`。${fileSizeHint(files.referenceHTML)}`)
  } else {
    references.push('- 参考页面：风格卡目录里没有示例页，按 DESIGN.md 从零实现。')
  }
  if (files.screenshots.length > 0) {
    references.push(`- 原页面截图：${files.screenshots.map((file) => `\`${file}\``).join('、')}，用来核对视觉效果。`)
  }
  references.push(`- 风格卡规范（补充用）：\`${files.designPath}\`（slug: ${style.meta.slug}）`)
  references.push(`- 需求存档：\`${promptPath}\``)

  const mixBlock = mix
    ? `
## 混搭（在主风格基础上只替换下面这些部分，其余全部按主风格）
用户要求：${mix}
先用 get_style 取提到的风格卡、用 get_element 取提到的配色、字体、图标、组件、动效，只替换对应部分；指定了局部区域的，只有那一块改用另一个风格，交界处用主风格的背景和分隔线过渡。
`
    : ''

  return `## MCP 制作规则

1. 先读这些资料：
${references.join('\n')}
2. 目标平台：${platformTitle(item.meta.platform)}（${PLATFORM_SPEC[item.meta.platform]}）。
3. 把完整单文件 HTML 写到：\`${htmlPath}\`
4. 复刻方式：直接拷贝参考页面里的 CSS（:root 变量、字体、按钮、输入框、卡片、表格、导航、标签、间距、圆角与阴影），沿用它的类名写法和组件结构，只替换内容和信息架构来满足需求。参考页面里没有的组件按 DESIGN.md 补齐，保持同一套视觉语言。不要凭印象重画样式，不要搬用参考页面的品牌 Logo 和文案。
5. 产物要求：单文件，内联 CSS 与原生 JS；除风格卡指定的字体和图标 CDN 外不引入外部依赖；图标用 1.5px 线性内联 SVG，不用 Emoji；数字和金额统一设置 font-variant-numeric: tabular-nums。
6. 交互要求：Tab 切换、筛选、弹窗表单提交、状态流转等关键交互用原生 JS 跑通，点开就能体验完整闭环。
${mixBlock}
写完保存后 SpaceDesign 会自动刷新预览，告诉用户去 App 的「原型」页查看。`
}

function createDocPrompt(store: Store, doc: DocItem, template: TemplateItem, proto: ProtoItem | null, scope: string): string {
  const templatePath = path.join(store.root, 'doc-templates', template.slug, 'template.md')
  const docPath = path.join(docDir(store, doc.meta.id), 'doc.md')
  const protoPart = proto
    ? `参考原型：
- 页面：\`${path.join(protoDir(store, proto.meta.id), 'index.html')}\`（完整阅读，按里面的真实区块、按钮、文案和交互写）
- 需求与修改记录：\`${path.join(protoDir(store, proto.meta.id), 'prompt.md')}\``
    : '没有关联原型。'
  const scopeText = scope.trim()
    ? scope.trim()
    : proto
      ? '用户没有写范围：请按原型新增的内容写。原型的 prompt.md 里有初始需求和每一次修改记录，以这些为准，原型页面里出现的区块和交互都要覆盖。'
      : '用户没有写范围，请按模板写一份完整的需求文档框架，具体内容留空并列出待确认问题。'
  return `请帮我按模板写一份需求文档，写回 SpaceDesign。

文档模板：\`${templatePath}\`（「${template.name}」）
${protoPart}

写作范围：
${scopeText}

要求：
${WRITING_RULES}

写完保存到 \`${docPath}\`，第一行是 \`# ${doc.meta.title}\`。保存后 SpaceDesign 会自动显示，可以继续编辑和推送到飞书。`
}

function parsePlatform(value: string): Platform | null {
  return value === 'web' || value === 'app' || value === 'miniapp' ? value : null
}

/** 免费次数用完时返回给 Agent 的提示，Agent 会原样转告用户 */
export function mcpUpgradeMessage(action: 'prototype' | 'doc'): string {
  const title = action === 'prototype' ? '新建原型' : '新建需求文档'
  // 早鸟价截止到北京时间 2026-12-16 0 点，和原生版 Purchase 一致
  const earlyBird = Date.now() < 1_797_350_400 * 1000
  const price = earlyBird ? '¥99 买断，早鸟价 12 月 15 日截止' : '¥199 买断'
  return `SpaceDesign 免费版的「${title}」体验次数已用完，这次没有新建。
请原样告诉用户：免费体验次数已用完，请到 SpaceDesign 的「设置 › Pro」升级，或打开 https://design.konge.space/#pricing 购买 SpaceDesign Pro（${price}，永久使用），升级后不限次数。
读取风格、原型、文档和修改已有原型不受影响，可以继续用。`
}

// MARK: 执行工具

export function callMcpTool(store: Store, license: LicenseService, name: string, rawArguments: unknown): string {
  const args: Record<string, unknown> = rawArguments && typeof rawArguments === 'object' && !Array.isArray(rawArguments)
    ? rawArguments as Record<string, unknown>
    : {}
  const str = (key: string): string => (typeof args[key] === 'string' ? String(args[key]).trim() : '')

  switch (name) {
    case 'create_prototype': {
      const requirement = str('requirement')
      const styleQuery = str('style')
      if (!requirement || !styleQuery) throw new Error('需要 requirement（需求）和 style（风格名称）')
      if (!license.canUse('prototype')) throw new Error(mcpUpgradeMessage('prototype'))
      const style = findStyle(store, styleQuery)
      const platform = parsePlatform(str('platform')) ?? style.meta.platform
      const title = str('title') || summarizeTitle(requirement)
      const mix = str('mix')
      const item = store.createPrototype({ title, platform, styleSlug: style.meta.slug, requirement, writer: 'mcp' })
      const dir = protoDir(store, item.meta.id)
      const promptPath = path.join(dir, 'prompt.md')
      const htmlPath = path.join(dir, 'index.html')
      // store.createPrototype 已经写了一份含 DESIGN.md 的提示词，这里补上 MCP 的路径与复刻规则，
      // 让 Agent 只读这一份文件就能动手
      const base = store.prototypeAgentPrompt(item.meta.id, 'finish').trim()
      const prompt = `${base}\n\n${createPrototypeRules(store, item, style, mix)}`.trim()
      fs.writeFileSync(promptPath, prompt + '\n', 'utf8')
      license.recordUse('prototype')
      return `已在 SpaceDesign 新建原型「${item.meta.title}」（${platformTitle(platform)}，风格：${style.meta.name}），ID：\`${item.meta.id}\`。
把单文件 HTML 写到：\`${htmlPath}\`
写完后 SpaceDesign 会自动显示，告诉用户去 App 的「原型」页查看。

下面是完整的制作规则，请先读完再动手：

${prompt}`
    }

    case 'get_prototype': {
      const query = str('prototype') || str('id')
      if (!query) throw new Error('需要 prototype（原型名称或 ID）')
      const item = findPrototype(store, query)
      const dir = protoDir(store, item.meta.id)
      const pending = item.pages.filter((page) => !page.exists)
      let pendingPrompt: string | null = null
      if (pending.length > 0) {
        const added = pending.find((page) => !page.source)
        const prompt = item.pages.length > 1 && added
          ? store.prototypeAgentPrompt(item.meta.id, 'page', added.file)
          : item.promptText
        if (prompt.trim()) pendingPrompt = prompt
      }
      return JSON.stringify({
        id: item.meta.id,
        title: item.meta.title,
        platform: item.meta.platform,
        platformTitle: platformTitle(item.meta.platform),
        styleName: item.meta.styleName,
        styleSlug: item.meta.styleSlug,
        done: item.hasHTML,
        htmlPath: path.join(dir, 'index.html'),
        promptPath: path.join(dir, 'prompt.md'),
        dir,
        // 保留旧字段，老版本 Agent 仍能读
        prompt: item.promptText,
        index: item.hasHTML ? path.join(dir, 'index.html') : null,
        pages: item.pages.map((page) => ({
          title: page.title,
          file: page.file,
          path: path.join(dir, page.file),
          exists: page.exists,
          ...(page.note ? { note: page.note } : {}),
          ...(page.source ? { source: page.source } : {})
        })),
        requirement: extractRequirement(item.promptText),
        ...(item.isFork ? { isFork: true } : {}),
        ...(pendingPrompt ? { pendingPrompt } : {})
      }, null, 2)
    }

    case 'revise_prototype': {
      const query = str('prototype')
      const instruction = str('instruction')
      if (!instruction) throw new Error('需要 instruction（要怎么改）')
      if (!query) throw new Error('需要 prototype（原型名称或 ID）')
      const found = findPrototype(store, query)
      const { prompt, item } = store.appendPrototypeRevision(found.meta.id, instruction)
      const style = store.styles().find((entry) => entry.meta.slug === item.meta.styleSlug)
      const files = style ? styleFiles(store, style.meta.slug) : null
      const stylePart = files
        ? `\n\n- 风格卡：\`${files.designPath}\`\n- 参考页面代码（新增部分照它的 CSS 和组件写法来做）：\`${files.referenceHTML ?? files.designPath}\``
        : ''
      return `要修改的原型「${item.meta.title}」：\`${path.join(protoDir(store, item.meta.id), 'index.html')}\`
原地修改这个文件，只改用户提到的部分，其余保持不变。改完 SpaceDesign 会自动刷新。

${prompt}${stylePart}

注意：保持单文件内联 CSS 与 JS，不用 Emoji（图标用线性内联 SVG），严格遵循风格卡的色值与圆角。`
    }

    case 'add_page': {
      const query = str('prototype')
      const title = str('title')
      const requirement = str('requirement')
      if (!query) throw new Error('需要 prototype（原型名称或 ID）')
      if (!title) throw new Error('需要 title（新页面名称）')
      const found = findPrototype(store, query)
      const { item, file, prompt } = store.addPrototypePage(found.meta.id, title, requirement)
      const pagePath = path.join(protoDir(store, item.meta.id), file)
      return `已在设计「${item.meta.title}」新增一页「${title}」。
把这一页写成单文件 HTML，保存到：\`${pagePath}\`
沿用现有页面的样式、组件和布局习惯，看起来要像同一个产品里的一页。

下面是这一页的要求：

${prompt}`
    }

    case 'list_prototypes': {
      const query = str('query')
      const items = store.prototypes()
        .filter((item) => !query || scoreMcpName(query, [item.meta.title, item.meta.id]) >= 35)
        .map((item) => ({
          id: item.meta.id,
          title: item.meta.title,
          platform: item.meta.platform,
          platformTitle: platformTitle(item.meta.platform),
          style: item.meta.styleName,
          styleName: item.meta.styleName,
          styleSlug: item.meta.styleSlug,
          done: item.hasHTML,
          hasHTML: item.hasHTML,
          htmlPath: path.join(protoDir(store, item.meta.id), 'index.html'),
          dir: protoDir(store, item.meta.id),
          updated: item.meta.updated
        }))
      return JSON.stringify({ count: items.length, prototypes: items }, null, 2)
    }

    case 'create_doc': {
      if (!license.canUse('doc')) throw new Error(mcpUpgradeMessage('doc'))
      const protoQuery = str('prototype')
      const proto = protoQuery ? findPrototype(store, protoQuery) : null
      const templateQuery = str('template')
      let template: TemplateItem
      if (templateQuery) {
        template = findTemplate(store, templateQuery)
      } else {
        const first = store.templates()[0]
        if (!first) throw new Error('没有可用的文档模板')
        template = first
      }
      const scope = str('scope')
      const title = docTitle(scope, proto, template)
      const doc = store.createDoc({ title, templateSlug: template.slug, prototypeId: proto?.meta.id, scope })
      const dir = docDir(store, doc.meta.id)
      const docPath = path.join(dir, 'doc.md')
      const promptPath = path.join(dir, 'prompt.md')
      // store.createDoc 已按模板字段写了一份 prompt.md，这里换成和原生版一致的写作要求
      const prompt = createDocPrompt(store, doc, template, proto, scope)
      fs.writeFileSync(promptPath, prompt + '\n', 'utf8')
      license.recordUse('doc')
      return `已在 SpaceDesign 新建需求文档「${doc.meta.title}」（模板：${template.name}${proto ? `，关联原型：${proto.meta.title}` : ''}），ID：\`${doc.meta.id}\`。
把 Markdown 写到：\`${docPath}\`
第一行写 \`# ${doc.meta.title}\`。写完后 SpaceDesign 会自动显示，告诉用户去 App 的「文档」页查看。

下面是完整的写作要求：

${prompt}`
    }

    case 'get_doc': {
      const query = str('doc') || str('id')
      if (!query) throw new Error('需要 doc（文档名称或 ID）')
      const doc = findDoc(store, query)
      const dir = docDir(store, doc.meta.id)
      const meta = readDocMeta(store, doc.meta.id)
      return JSON.stringify({
        id: doc.meta.id,
        title: doc.meta.title,
        template: meta.templateName || doc.meta.template || '',
        templateSlug: meta.templateSlug,
        prototypeId: meta.prototypeId || null,
        scope: meta.scope,
        done: doc.docText.trim().length > 0,
        docPath: path.join(dir, 'doc.md'),
        promptPath: path.join(dir, 'prompt.md'),
        dir,
        markdown: doc.docText,
        prompt: doc.promptText
      }, null, 2)
    }

    case 'list_docs': {
      const query = str('query')
      const docs = store.docs()
        .filter((doc) => !query || scoreMcpName(query, [doc.meta.title, doc.meta.id]) >= 35)
        .map((doc) => {
          const meta = readDocMeta(store, doc.meta.id)
          return {
            id: doc.meta.id,
            title: doc.meta.title,
            template: meta.templateName || doc.meta.template || '',
            templateSlug: meta.templateSlug,
            prototypeId: meta.prototypeId || null,
            done: doc.docText.trim().length > 0,
            hasContent: doc.docText.trim().length > 0,
            docPath: path.join(docDir(store, doc.meta.id), 'doc.md'),
            dir: docDir(store, doc.meta.id),
            updated: doc.meta.updated
          }
        })
      const templates = store.templates().map((template) => ({
        slug: template.slug,
        name: template.name,
        summary: template.description,
        path: path.join(store.root, 'doc-templates', template.slug, 'template.md')
      }))
      return JSON.stringify({ count: docs.length, docs, templates }, null, 2)
    }

    case 'get_style': {
      const query = str('style') || str('slug')
      if (!query) throw new Error('需要 style（风格名称或 slug）')
      const style = findStyle(store, query)
      const files = styleFiles(store, style.meta.slug)
      return JSON.stringify({
        meta: style.meta,
        designMD: style.designMD,
        designPath: files.designPath,
        referenceHTML: files.referenceHTML,
        screenshots: files.screenshots,
        dir: files.dir,
        preview: path.join(files.dir, 'preview.html')
      }, null, 2)
    }

    case 'list_styles': {
      const platform = str('platform')
      const scope = str('scope') || 'all'
      const query = str('query')
      const favorites = store.favorites()
      const styles = store.styles()
        .filter((style) => {
          if (platform && style.meta.platform !== platform) return false
          const mine = !style.meta.isBuiltIn || favorites.includes(style.meta.slug)
          if (scope === 'mine' && !mine) return false
          if (scope === 'builtin' && style.meta.isBuiltIn !== true) return false
          return !query || scoreMcpName(query, [style.meta.name, style.meta.subtitle, style.meta.slug]) >= 35
        })
        .map((style) => ({
          slug: style.meta.slug,
          name: style.meta.name,
          platform: style.meta.platform,
          mine: !style.meta.isBuiltIn || favorites.includes(style.meta.slug),
          summary: style.meta.subtitle,
          tags: style.meta.tags,
          path: path.join(store.root, 'styles', style.meta.slug, 'DESIGN.md')
        }))
      return JSON.stringify({ count: styles.length, styles }, null, 2)
    }

    case 'get_element': {
      const query = str('element') || str('slug')
      if (!query) throw new Error('需要 element（元素名称或 slug）')
      const element = findElement(store, query)
      const libraryDir = path.join(store.root, 'library', 'elements', element.slug)
      const remoteDir = path.join(store.root, 'remote-catalog', 'elements', element.slug)
      const dir = fs.existsSync(libraryDir) ? libraryDir : remoteDir
      return JSON.stringify({
        slug: element.slug,
        kind: element.kind,
        kindTitle: element.kindTitle,
        name: element.name,
        summary: element.summary,
        colors: element.colors,
        elementMD: element.elementMD,
        elementPath: path.join(dir, 'ELEMENT.md'),
        dir,
        preview: path.join(dir, 'preview.html')
      }, null, 2)
    }

    case 'list_elements': {
      const rawKind = str('kind')
      const kind = rawKind === 'component' ? 'comp' : rawKind
      const query = str('query')
      const elements = store.elements()
        .filter((element) => (!kind || element.kind === kind) &&
          (!query || scoreMcpName(query, [element.name, element.summary, element.slug]) >= 35))
        .map((element) => ({
          slug: element.slug,
          kind: element.kind,
          kindTitle: element.kindTitle,
          name: element.name,
          summary: element.summary
        }))
      return JSON.stringify({ count: elements.length, elements }, null, 2)
    }

    case 'get_inspiration': {
      const query = str('site')
      if (!query) throw new Error('需要 site（站点名称）')
      const inspiration = findInspiration(store, query)
      const dir = path.join(store.root, 'library', 'inspirations', inspiration.slug)
      return JSON.stringify({
        slug: inspiration.slug,
        name: inspiration.name,
        url: inspiration.url,
        summary: inspiration.summary,
        category: inspiration.category,
        referenceMD: inspiration.referenceMD,
        dir,
        thumb: fs.existsSync(path.join(dir, 'thumb.png')) ? path.join(dir, 'thumb.png') : null,
        favicon: fs.existsSync(path.join(dir, 'favicon.png')) ? path.join(dir, 'favicon.png') : null
      }, null, 2)
    }

    default:
      throw new Error(`未知工具：${name}`)
  }
}
