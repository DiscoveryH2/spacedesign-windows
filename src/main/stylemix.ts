// 风格混搭：移植 space-design/Sources/SpaceProto/Services/StyleMix.swift
//
// 数据模型、来源解析（style:<slug> / element:<slug>）、中文提示词、另存为「我的风格」时的
// DESIGN.md 合并都按原生实现。字段名保持 Swift 的 palette / font / icons / components /
// motions / localStyle / localArea，方便和原生版（SPACEPROTO_MIX 的 JSON）互读。
//
// 纯函数：不依赖 electron、fs。风格卡和元素库都是调用方传进来的普通对象，
// 只读取 meta.slug / meta.name / designMD / designPath / referenceHTML 等字段。

export type StyleMix = {
  palette: string | null
  font: string | null
  icons: string[]
  components: string[]
  motions: string[]
  localStyle: string | null
  localArea: string
}

export type MixPart = 'palette' | 'font' | 'icon' | 'component' | 'motion'
export type MixSlot = MixPart | 'local'

export interface MixPartInfo {
  part: MixSlot
  /** StyleMix 里对应的字段名（图标、组件、动效是数组） */
  field: 'palette' | 'font' | 'icons' | 'components' | 'motions' | 'localStyle'
  title: string
  /** 配色、字体只能一个来源；图标、组件、动效可以多选 */
  multiple: boolean
  hint: string
  /** UI / 参数里可能用到的别名，partFromName 会识别 */
  aliases: readonly string[]
}

export interface MixStylePartInfo extends MixPartInfo {
  part: MixPart
}

export const MIX_PARTS: ReadonlyArray<MixStylePartInfo> = [
  {
    part: 'palette',
    field: 'palette',
    title: '配色',
    multiple: false,
    hint: 'YAML 里的 colors 色值',
    aliases: ['colors', 'color', 'colour']
  },
  {
    part: 'font',
    field: 'font',
    title: '字体',
    multiple: false,
    hint: 'typography 里的字体栈和引入方式',
    aliases: ['typography', 'fonts', 'type']
  },
  {
    part: 'icon',
    field: 'icons',
    title: '图标',
    multiple: true,
    hint: '图标库、线宽、尺寸和用法',
    aliases: ['icons']
  },
  {
    part: 'component',
    field: 'components',
    title: '组件',
    multiple: true,
    hint: '按钮、输入框、卡片、表格等组件的形态和写法',
    aliases: ['components']
  },
  {
    part: 'motion',
    field: 'motions',
    title: '动效',
    multiple: true,
    hint: '过渡时长、缓动曲线和关键动效',
    aliases: ['motions', 'animation', 'animations']
  }
]

export const MIX_SLOTS: ReadonlyArray<MixPartInfo> = [
  ...MIX_PARTS,
  {
    part: 'local',
    field: 'localStyle',
    title: '局部区域',
    multiple: false,
    hint: '指定一块区域改用另一套风格，其余区域保持主风格',
    aliases: ['area', 'localstyle', '局部']
  }
]

/** 新建一份空的混搭（字段和原生 StyleMix() 一致） */
export function createStyleMix(init: Partial<StyleMix> = {}): StyleMix {
  return {
    palette: init.palette ?? null,
    font: init.font ?? null,
    icons: [...(init.icons ?? [])],
    components: [...(init.components ?? [])],
    motions: [...(init.motions ?? [])],
    localStyle: init.localStyle ?? null,
    localArea: init.localArea ?? ''
  }
}

export function isEmptyMix(mix: StyleMix): boolean {
  return (
    mix.palette === null &&
    mix.font === null &&
    mix.icons.length === 0 &&
    mix.components.length === 0 &&
    mix.motions.length === 0 &&
    !hasLocal(mix)
  )
}

export function hasLocal(mix: StyleMix): boolean {
  return Boolean(mix.localStyle) && mix.localArea.trim() !== ''
}

export function partInfo(part: MixSlot): MixPartInfo | undefined {
  return MIX_SLOTS.find((info) => info.part === part)
}

export function partTitle(part: MixSlot): string {
  return partInfo(part)?.title ?? part
}

export function partHint(part: MixPart): string {
  return MIX_PARTS.find((info) => info.part === part)?.hint ?? ''
}

export function partIsMultiple(part: MixPart): boolean {
  return MIX_PARTS.find((info) => info.part === part)?.multiple ?? false
}

/** 接受 palette / font / typography / icons / components / 局部 等写法，返回标准 Part */
export function partFromName(name: string): MixSlot | null {
  const key = name.trim().toLowerCase()
  if (!key) return null
  for (const info of MIX_SLOTS) {
    if (info.part === key || info.field.toLowerCase() === key) return info.part
    if (info.aliases.some((alias) => alias.toLowerCase() === key)) return info.part
  }
  return null
}

/** 某个 part 当前引用的全部来源 */
export function mixRefs(mix: StyleMix, part: MixPart): string[] {
  switch (part) {
    case 'palette':
      return mix.palette ? [mix.palette] : []
    case 'font':
      return mix.font ? [mix.font] : []
    case 'icon':
      return [...mix.icons]
    case 'component':
      return [...mix.components]
    case 'motion':
      return [...mix.motions]
  }
}

/** 同原生 mutating set：配色、字体只留最后一个，其余整体替换。返回新对象，不改入参。 */
export function setPart(mix: StyleMix, part: MixPart, refs: string[]): StyleMix {
  const next: StyleMix = {
    ...mix,
    icons: [...mix.icons],
    components: [...mix.components],
    motions: [...mix.motions]
  }
  switch (part) {
    case 'palette':
      next.palette = refs.length > 0 ? refs[refs.length - 1] : null
      break
    case 'font':
      next.font = refs.length > 0 ? refs[refs.length - 1] : null
      break
    case 'icon':
      next.icons = [...refs]
      break
    case 'component':
      next.components = [...refs]
      break
    case 'motion':
      next.motions = [...refs]
      break
  }
  return next
}

/** 同原生 mutating toggle：已选就移除，没选就加上（单选 part 直接替换） */
export function togglePart(mix: StyleMix, part: MixPart, ref: string): StyleMix {
  const refs = mixRefs(mix, part)
  const index = refs.indexOf(ref)
  if (index >= 0) {
    refs.splice(index, 1)
  } else if (partIsMultiple(part)) {
    refs.push(ref)
  } else {
    refs.splice(0, refs.length, ref)
  }
  return setPart(mix, part, refs)
}

// MARK: 调用方传入的风格卡与元素（结构对齐 Swift StyleCard / DesignElement）

export type PathLike = string | { path?: string | null } | null | undefined

export interface MixStyleCardMeta {
  slug: string
  name: string
}

export interface MixStyleCard {
  meta: MixStyleCardMeta
  designMD: string
  designPath?: PathLike
  referenceHTML?: PathLike
  previewUrl?: string | null
  displayUrl?: string | null
}

export interface MixElementPalette {
  primary: string
  secondary: string
  background: string
  surface: string
  text: string
  primaryText?: string
  surfaceMuted?: string
  textSecondary?: string
  border?: string
  isDark?: boolean
}

export interface MixElementFont {
  heading: string
  body: string
  importHTML?: string
}

export interface MixDesignElement {
  slug: string
  /** palette / font / icon / component / motion，允许别的值，未知值时按原值展示 */
  kind: string
  name: string
  summary?: string
  sourceName?: string
  sourceURL?: string
  license?: string
  guide?: readonly string[]
  snippet?: string
  snippetLang?: string
  palette?: MixElementPalette | null
  font?: MixElementFont | null
  /** 已拼好的规范正文；不传时按原生 DesignElement.specBody 规则生成 */
  specBody?: string
}

export const ELEMENT_KIND_TITLES: Readonly<Record<string, string>> = {
  palette: '配色',
  font: '字体',
  icon: '图标',
  component: '组件',
  motion: '动效'
}

export function elementKindTitle(kind: string): string {
  return ELEMENT_KIND_TITLES[kind] ?? kind
}

export type MixSource =
  | { kind: 'style'; name: string; style: MixStyleCard }
  | { kind: 'element'; name: string; element: MixDesignElement }

/** 解析 style:<slug> / element:<slug>，找不到返回 null（对齐原生 StyleMix.resolve）。 */
export function resolve(
  ref: string,
  styles: readonly MixStyleCard[],
  elements: readonly MixDesignElement[] = []
): MixSource | null {
  if (ref.startsWith('style:')) {
    const slug = ref.slice('style:'.length)
    const style = styles.find((item) => item.meta.slug === slug)
    return style ? { kind: 'style', name: style.meta.name, style } : null
  }
  if (ref.startsWith('element:')) {
    const slug = ref.slice('element:'.length)
    const element = elements.find((item) => item.slug === slug)
    return element ? { kind: 'element', name: element.name, element } : null
  }
  return null
}

export function localStyleCard(mix: StyleMix, styles: readonly MixStyleCard[]): MixStyleCard | null {
  if (!mix.localStyle) return null
  return styles.find((item) => item.meta.slug === mix.localStyle) ?? null
}

/** 一句话说明：「配色用「Linear」，图标加上「Lucide」、动效加上「Linear」」 */
export function summary(
  mix: StyleMix,
  styles: readonly MixStyleCard[],
  elements: readonly MixDesignElement[] = []
): string {
  const parts: string[] = []
  for (const info of MIX_PARTS) {
    const names = mixRefs(mix, info.part)
      .map((ref) => resolve(ref, styles, elements)?.name)
      .filter((name): name is string => Boolean(name))
    if (names.length === 0) continue
    const quoted = names.map((name) => `「${name}」`).join('、')
    parts.push(info.multiple ? `${info.title}加上${quoted}` : `${info.title}用${quoted}`)
  }
  if (hasLocal(mix)) {
    const style = localStyleCard(mix, styles)
    if (style) {
      parts.push(`${mix.localArea.trim()}用「${style.meta.name}」风格`)
    }
  }
  return parts.join('，')
}

// MARK: 中文提示词（对齐原生 StyleMix.promptSection）

export interface BuildPromptOptions {
  /** 给不能读本地文件的通道（自带 Key 生成）把规范正文写进提示词 */
  fullText?: boolean
  elements?: readonly MixDesignElement[]
}

export function buildPromptSnippet(
  mix: StyleMix,
  styles: readonly MixStyleCard[],
  options: BuildPromptOptions = {}
): string {
  if (isEmptyMix(mix)) return ''
  const elements = options.elements ?? []
  const fullText = options.fullText === true
  const lines: string[] = ['## 混搭（在主风格基础上只替换下面这些部分，其余全部按主风格）']

  for (const info of MIX_PARTS) {
    for (const ref of mixRefs(mix, info.part)) {
      const source = resolve(ref, styles, elements)
      if (!source) continue
      if (source.kind === 'element') {
        lines.push(`\n### ${info.title}：元素库「${source.name}」`)
        lines.push(elementSpecBody(source.element))
        continue
      }
      const style = source.style
      lines.push(`\n### ${info.title}：用风格 Skill「${source.name}」的${info.title}`)
      lines.push(`- 规范：\`${styleDesignPath(style)}\`，参考页面代码：\`${styleReferencePath(style)}\``)
      lines.push(`- 只取它的${info.title}（${info.hint}），不要连带改掉主风格的其他部分`)
      if (fullText) lines.push(styleExcerpt(style, info.part))
    }
  }

  if (hasLocal(mix)) {
    const style = localStyleCard(mix, styles)
    if (style) {
      lines.push(`\n### 局部：${mix.localArea.trim()}`)
      lines.push(
        `- 这一块改用风格 Skill「${style.meta.name}」：规范 \`${styleDesignPath(style)}\`，参考页面代码 \`${styleReferencePath(style)}\``
      )
      lines.push(
        '- 其余区域按主风格；两种风格交界处用主风格的背景和分隔线过渡，不要出现割裂的拼贴感'
      )
      if (fullText) lines.push(style.designMD.slice(0, 5000))
    }
  }

  return lines.join('\n')
}

// MARK: 另存为我的风格（对齐原生 StyleMix.merged）

/**
 * 把混搭合进主风格的 DESIGN.md：配色、字体改写 YAML Token，其余部分写成带
 * <!-- spaceproto:key --> 标记的章节（做法同原生 DesignElement.applied）。
 * styles / elements 用来解析 mix 里的 ref，必须传真实数据。
 */
export function applyToDesignMD(
  md: string,
  mix: StyleMix,
  styles: readonly MixStyleCard[] = [],
  elements: readonly MixDesignElement[] = []
): string {
  let out = md

  for (const info of MIX_PARTS) {
    for (const ref of mixRefs(mix, info.part)) {
      const source = resolve(ref, styles, elements)
      if (!source) continue

      if (source.kind === 'element') {
        const element = source.element
        if (element.palette) out = replaceColors(out, elementPaletteValues(element.palette))
        if (element.font) out = replaceFonts(out, element.font.heading, element.font.body)
        const key = element.kind === 'component' ? `component-${element.slug}` : element.kind
        const block = `## 设计元素 · ${elementKindTitle(element.kind)}：${element.name}\n\n${elementSpecBody(element)}`
        out = upsertSection(out, key, block)
        continue
      }

      const style = source.style
      if (info.part === 'palette') {
        const map = colorMap(style.designMD)
        if (Object.keys(map).length > 0) out = replaceColors(out, map)
      } else if (info.part === 'font') {
        const fonts = fontStacks(style.designMD)
        if (fonts) out = replaceFonts(out, fonts.heading, fonts.body)
      }
      const block =
        `## 混搭 · ${info.title}：来自「${style.meta.name}」\n\n` +
        `${info.title}按风格 Skill「${style.meta.name}」来做（${info.hint}）。` +
        `规范：\`${styleDesignPath(style)}\`，参考页面代码：\`${styleReferencePath(style)}\`。`
      out = upsertSection(out, `mix-${info.part}-${style.meta.slug}`, block)
    }
  }

  if (hasLocal(mix)) {
    const style = localStyleCard(mix, styles)
    if (style) {
      const area = mix.localArea.trim()
      const block =
        `## 混搭 · 局部：${mix.localArea}\n\n` +
        `「${area}」这一块改用风格 Skill「${style.meta.name}」（规范 \`${styleDesignPath(style)}\`，` +
        `参考页面代码 \`${styleReferencePath(style)}\`），其余区域按本风格；` +
        '交界处用本风格的背景和分隔线过渡。'
      out = upsertSection(out, 'mix-local', block)
    }
  }

  return out
}

// MARK: DESIGN.md 文本级编辑（对齐原生 DesignMDEdit）

export function replaceColors(md: string, map: Readonly<Record<string, string>>): string {
  const lines = md.split('\n')
  let inColors = false
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const indent = leadingSpaces(line)
    const trimmed = line.trim()
    if (indent === 0 && trimmed) {
      inColors = trimmed === 'colors:'
      continue
    }
    if (!inColors || indent !== 2) continue
    const colon = trimmed.indexOf(':')
    if (colon < 0) continue
    const key = trimmed.slice(0, colon)
    const value = map[key]
    if (value !== undefined) lines[i] = `  ${key}: "${value}"`
  }
  return lines.join('\n')
}

export function replaceFonts(md: string, heading: string, body: string): string {
  const lines = md.split('\n')
  let inTypography = false
  let current = ''
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const indent = leadingSpaces(line)
    const trimmed = line.trim()
    if (indent === 0 && trimmed) {
      inTypography = trimmed === 'typography:'
      continue
    }
    if (!inTypography) continue
    if (indent === 2 && trimmed.endsWith(':')) {
      current = trimmed.slice(0, -1).toLowerCase()
      continue
    }
    if (!trimmed.startsWith('fontFamily:')) continue
    const isHeading = current.startsWith('h') || current.startsWith('display') || current.startsWith('title')
    const value = (isHeading ? heading : body).replace(/"/g, "'")
    lines[i] = `${' '.repeat(indent)}fontFamily: "${value}"`
  }
  return lines.join('\n')
}

export function upsertSection(md: string, key: string, content: string): string {
  const open = `<!-- spaceproto:${key} -->`
  const close = `<!-- /spaceproto:${key} -->`
  const block = `${open}\n${content}\n${close}`
  const start = md.indexOf(open)
  if (start >= 0) {
    const end = md.indexOf(close, start + open.length)
    if (end >= 0) return md.slice(0, start) + block + md.slice(end + close.length)
  }
  const base = md.endsWith('\n') ? md : `${md}\n`
  return `${base}\n${block}\n`
}

/** 取 YAML Front Matter 里某个顶层块（colors: / typography:）的全部行 */
export function yamlBlock(md: string, key: string): string | null {
  const out: string[] = []
  let inBlock = false
  for (const line of md.split('\n')) {
    const indent = leadingSpaces(line)
    const trimmed = line.trim()
    if (indent === 0 && trimmed) {
      if (inBlock) break
      inBlock = trimmed === `${key}:`
    }
    if (inBlock) out.push(line)
  }
  return out.length > 0 ? out.join('\n') : null
}

/** colors 块里的「键: 色值」 */
export function colorMap(md: string): Record<string, string> {
  const block = yamlBlock(md, 'colors')
  if (!block) return {}
  const map: Record<string, string> = {}
  const lines = block.split('\n')
  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i]
    if (leadingSpaces(line) !== 2) continue
    const trimmed = line.trim()
    const colon = trimmed.indexOf(':')
    if (colon < 0) continue
    const value = trimQuotes(trimmed.slice(colon + 1).trim())
    if (value.startsWith('#')) map[trimmed.slice(0, colon)] = value
  }
  return map
}

export interface FontStacks {
  heading: string
  body: string
}

/** typography 里标题和正文的字体栈 */
export function fontStacks(md: string): FontStacks | null {
  const block = yamlBlock(md, 'typography')
  if (!block) return null
  let current = ''
  let heading: string | undefined
  let body: string | undefined
  for (const line of block.split('\n')) {
    const indent = leadingSpaces(line)
    const trimmed = line.trim()
    if (indent === 2 && trimmed.endsWith(':')) {
      current = trimmed.slice(0, -1).toLowerCase()
      continue
    }
    if (!trimmed.startsWith('fontFamily:')) continue
    const value = trimQuotes(trimmed.slice('fontFamily:'.length).trim())
    const isHeading = current.startsWith('h') || current.startsWith('display') || current.startsWith('title')
    if (isHeading) heading = heading ?? value
    else body = body ?? value
  }
  const resolvedBody = body ?? heading
  if (!resolvedBody) return null
  return { heading: heading ?? resolvedBody, body: resolvedBody }
}

// MARK: 元素规范正文（对齐原生 DesignElement.specBody）

export function elementSpecBody(element: MixDesignElement): string {
  if (element.specBody && element.specBody.trim()) return element.specBody

  let body = `${element.summary ?? ''}\n\n来源：${elementSourceLine(element)}\n\n`
  if (element.palette) {
    const values = elementPaletteValues(element.palette)
    body += '| 角色 | 色值 |\n|---|---|\n'
    body += `| 主色 primary | \`${values.primary}\` |\n`
    body += `| 辅助色 secondary | \`${values.secondary}\` |\n`
    body += `| 页面背景 background | \`${values.background}\` |\n`
    body += `| 卡片 surface | \`${values.surface}\` |\n`
    body += `| 主文字 text | \`${values.text}\` |\n`
    body += `| 次级文字 | \`${values.textSecondary}\` |\n`
    body += `| 描边 | \`${values.border}\` |\n`
    body += `| 主色上的文字 | \`${values.primaryText}\` |\n\n`
  }
  if (element.font) {
    body += `- 标题字体栈：\`${element.font.heading}\`\n`
    body += `- 正文字体栈：\`${element.font.body}\`\n`
    if (element.font.importHTML) body += `- 在 HTML \`<head>\` 中引入：\`${element.font.importHTML}\`\n`
    body += '\n'
  }
  const guide = element.guide ?? []
  body += `使用规则：\n${guide.map((item) => `- ${item}`).join('\n')}`
  body += `\n\n\`\`\`${element.snippetLang ?? 'html'}\n${element.snippet ?? ''}\n\`\`\``
  return body
}

function elementSourceLine(element: MixDesignElement): string {
  const name = element.sourceName ?? ''
  const license = element.license ?? ''
  if (element.sourceURL) return `${name}（${license}）：${element.sourceURL}`
  return `${name}（${license}）`
}

/** 元素色板补齐原生 ElementPalette 的派生色值（主色上的文字、次级文字、描边、浅层表面）。 */
function elementPaletteValues(palette: MixElementPalette): Record<string, string> {
  const dark = palette.isDark ?? isDark(palette.background)
  return {
    primary: palette.primary,
    primaryText: palette.primaryText ?? idealTextOn(palette.primary),
    secondary: palette.secondary,
    background: palette.background,
    surface: palette.surface,
    surfaceMuted: palette.surfaceMuted ?? mix(palette.background, palette.text, dark ? 0.06 : 0.035),
    sidebar: dark ? palette.surface : palette.background,
    text: palette.text,
    textSecondary: palette.textSecondary ?? mix(palette.text, palette.background, 0.42),
    border: palette.border ?? mix(palette.background, palette.text, dark ? 0.14 : 0.11)
  }
}

// MARK: 提示词用的路径与片段

function styleDesignPath(style: MixStyleCard): string {
  return pathText(style.designPath, `styles/${style.meta.slug}/DESIGN.md`)
}

function styleReferencePath(style: MixStyleCard): string {
  return (
    pathText(style.referenceHTML, '') ||
    pathText(style.previewUrl, '') ||
    pathText(style.displayUrl, '') ||
    `styles/${style.meta.slug}/preview.html`
  )
}

function pathText(value: PathLike, fallback: string): string {
  if (typeof value === 'string' && value.trim()) return fileUrlToPath(value) ?? value
  if (value && typeof value === 'object' && typeof value.path === 'string' && value.path.trim()) {
    return fileUrlToPath(value.path) ?? value.path
  }
  return fallback
}

/** 提示词里给 Agent 看的是本地路径，file:// URL 还原成路径（纯字符串处理，不碰 fs）。 */
function fileUrlToPath(value: string): string | null {
  if (!value.startsWith('file://')) return null
  try {
    let raw = value
    const cut = raw.search(/[?#]/)
    if (cut >= 0) raw = raw.slice(0, cut)
    let resolved = decodeURIComponent(raw.replace(/^file:\/\/[^/]*/, ''))
    if (resolved.startsWith('/') && /^\/[A-Za-z]:/.test(resolved)) resolved = resolved.slice(1)
    return /^[A-Za-z]:[\\/]/.test(resolved) ? resolved.replace(/\//g, '\\') : resolved
  } catch {
    return null
  }
}

function styleExcerpt(style: MixStyleCard, part: MixPart): string {
  const md = style.designMD
  if (part === 'palette') {
    const block = yamlBlock(md, 'colors')
    return block ? `\`\`\`yaml\n${block}\n\`\`\`` : ''
  }
  if (part === 'font') {
    const block = yamlBlock(md, 'typography')
    return block ? `\`\`\`yaml\n${block}\n\`\`\`` : ''
  }
  return md.slice(0, 4000)
}

// MARK: 颜色工具（对齐原生 ColorUtil，仅本模块需要）

interface RGB {
  r: number
  g: number
  b: number
}

function parseColor(raw: string): RGB | null {
  const value = raw.trim().toLowerCase()
  if (!value.startsWith('#')) return null
  const hex = value.slice(1)
  if (!/^[0-9a-f]+$/.test(hex)) return null
  if (hex.length === 3) {
    return {
      r: Number.parseInt(hex[0] + hex[0], 16) / 255,
      g: Number.parseInt(hex[1] + hex[1], 16) / 255,
      b: Number.parseInt(hex[2] + hex[2], 16) / 255
    }
  }
  if (hex.length !== 6 && hex.length !== 8) return null
  const rgb = Number.parseInt(hex.slice(0, 6), 16)
  return {
    r: ((rgb >> 16) & 0xff) / 255,
    g: ((rgb >> 8) & 0xff) / 255,
    b: (rgb & 0xff) / 255
  }
}

function mix(hexA: string, hexB: string, ratio: number): string {
  const a = parseColor(hexA)
  const b = parseColor(hexB)
  if (!a || !b) return hexA
  const t = Math.min(1, Math.max(0, ratio))
  return hexFromRGB(a.r * (1 - t) + b.r * t, a.g * (1 - t) + b.g * t, a.b * (1 - t) + b.b * t)
}

function hexFromRGB(r: number, g: number, b: number): string {
  const toHex = (channel: number): string =>
    Math.round(Math.min(1, Math.max(0, channel)) * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase()
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

function luminance(rgb: RGB): number {
  const linear = (channel: number): number =>
    channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  return 0.2126 * linear(rgb.r) + 0.7152 * linear(rgb.g) + 0.0722 * linear(rgb.b)
}

function isDark(hex: string): boolean {
  const rgb = parseColor(hex)
  return rgb ? luminance(rgb) < 0.22 : false
}

function contrastRatio(a: string, b: string): number | null {
  const rgbA = parseColor(a)
  const rgbB = parseColor(b)
  if (!rgbA || !rgbB) return null
  const l1 = luminance(rgbA)
  const l2 = luminance(rgbB)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

function idealTextOn(background: string): string {
  const white = contrastRatio('#FFFFFF', background)
  const black = contrastRatio('#0A0A0A', background)
  if (white === null || black === null) return '#FFFFFF'
  return white >= black ? '#FFFFFF' : '#0A0A0A'
}

function leadingSpaces(line: string): number {
  let count = 0
  while (count < line.length && line[count] === ' ') count += 1
  return count
}

function trimQuotes(value: string): string {
  // 原生用 CharacterSet 把首尾所有引号都剥掉，字栈以单引号开头时会丢掉左引号；
  // 这里只剥成对的外层引号，避免把 'Inter' 变成 Inter'。
  const first = value[0]
  if ((first === '"' || first === "'") && value.length >= 2 && value[value.length - 1] === first) {
    return value.slice(1, -1)
  }
  return value
}
