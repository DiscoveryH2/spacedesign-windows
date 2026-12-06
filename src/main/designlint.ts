// DESIGN.md 规范校验器：移植 space-design/Sources/SpaceProto/Services/DesignValidator.swift
//
// 与原生版一致的部分：
// - 顶部 YAML Front Matter 和正文 ```yaml 代码块都算设计 Token；
// - 必填 name 与 colors / typography / rounded / spacing 四个顶层分组；
// - Token 引用 {a.b.c} 断链、颜色格式、正文与主按钮 WCAG 对比度、中文字体栈、正文行高、## 章节数量；
// - 文案与严重级别沿用 Swift 的 message 和 warning / info 选择（正文对比度不足是 warning，不是 error）。
//
// 在 Swift 基础上补齐的检查（原生只有上面那些）：
// - 关键 Token 缺失（colors.primary 等）、必填中文章节、本地文件链接、破折号 / emoji / 反 AI 味句式、中文正文字号下限。
//
// 纯函数：不依赖 electron、fs。本地链接存在性通过 options.resolvePath 注入。
import { parse as parseYaml } from 'yaml'

export type LintSeverity = 'error' | 'warning' | 'info'

/** 稳定错误码。Swift 的 LintFinding 只有 severity / path / message，没有 code，这里的 code 是新加的。 */
export const DESIGN_LINT_CODES = {
  documentEmpty: 'document.empty',
  yamlMissing: 'yaml.missing',
  yamlParse: 'yaml.parse',
  yamlInvalid: 'yaml.invalid',
  yamlDuplicateKey: 'yaml.duplicateKey',
  nameMissing: 'name.missing',
  tokenGroupMissing: 'tokenGroup.missing',
  tokenMissing: 'token.missing',
  tokenBrokenReference: 'token.brokenReference',
  colorFormat: 'color.format',
  contrastBody: 'contrast.body',
  contrastLargeText: 'contrast.largeText',
  contrastPrimaryButton: 'contrast.primaryButton',
  cjkFont: 'typography.cjkFont',
  bodySize: 'typography.bodySize',
  lineHeight: 'typography.lineHeight',
  markdownHeadings: 'markdown.headings',
  sectionMissing: 'section.missing',
  linkBroken: 'link.broken',
  copyDash: 'copy.dash',
  copyEmoji: 'copy.emoji',
  copyAiPhrase: 'copy.aiPhrase'
} as const

export type DesignLintCode = (typeof DESIGN_LINT_CODES)[keyof typeof DESIGN_LINT_CODES]

export interface LintFinding {
  code: DesignLintCode | string
  message: string
  /** 对应 Swift LintFinding.path：Token 路径或检查项 */
  path?: string
  /** 1 起的行号，找不到行时不带 */
  line?: number
}

export interface DesignLintResult {
  errors: LintFinding[]
  warnings: LintFinding[]
  infos: LintFinding[]
  isValid: boolean
}

export interface DesignMDValidateOptions {
  /**
   * 把 Markdown 里的本地链接解析成实际文件。返回 false 或 null / undefined 表示文件不存在，
   * 返回 true 或路径字符串表示存在。不传这个回调就跳过断链检查（模块本身不碰 fs）。
   */
  resolvePath?: (target: string) => boolean | string | null | undefined
}

interface PendingFinding extends LintFinding {
  severity: LintSeverity
}

interface YamlBlock {
  text: string
  /** 代码块第一行内容在原文里的 1 起行号 */
  startLine: number
}

interface BlockWalk {
  topKeys: Array<{ key: string; line: number }>
  /** YAML 路径到行号（同名路径取最后一次出现） */
  paths: Map<string, number>
}

const REQUIRED_GROUPS = ['colors', 'typography', 'rounded', 'spacing'] as const

const REQUIRED_TOKENS: ReadonlyArray<{ path: string; group: string; aliases?: readonly string[] }> = [
  { path: 'colors.primary', group: 'colors' },
  { path: 'colors.background', group: 'colors' },
  { path: 'colors.surface', group: 'colors' },
  { path: 'colors.text', group: 'colors' },
  { path: 'colors.border', group: 'colors' },
  {
    path: 'typography.body.fontFamily',
    group: 'typography',
    aliases: ['typography.body-md.fontFamily']
  },
  {
    path: 'typography.body.fontSize',
    group: 'typography',
    aliases: ['typography.body-md.fontSize']
  },
  {
    path: 'typography.body.lineHeight',
    group: 'typography',
    aliases: ['typography.body-md.lineHeight']
  },
  { path: 'rounded.md', group: 'rounded' }
]

/** 必填设计说明章节：按原生 ProtoGenerator 要求的中文标题做关键词匹配，标题允许带序号或括注。 */
const REQUIRED_SECTIONS: ReadonlyArray<{ key: string; label: string; keywords: readonly string[] }> = [
  { key: 'visual', label: '视觉气质与布局骨架', keywords: ['视觉气质', '视觉'] },
  { key: 'color', label: '色彩角色与层级规则', keywords: ['色彩', '配色', '颜色'] },
  { key: 'cjk', label: '中文（CJK）排版与数字规范', keywords: ['中文', 'cjk', '排版'] },
  { key: 'antiAi', label: '反 AI 味约束清单', keywords: ['反 ai 味', '反ai味', '反ai', 'ai 味'] }
]

const NAMED_COLORS = new Set(['transparent', 'white', 'black', 'inherit', 'currentcolor'])
const EMOJI_ALLOWED = new Set(['©', '®', '™'])
const DASH_RE = /[\u2013\u2014\u2015]/
const EMOJI_RE = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3]/gu
const AI_PHRASE_RE = /不是[^。！？\n]{0,40}[，,]\s*(?:而)?是[^。！？\n]{0,40}/
const LOCAL_LINK_RE = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g

/** 校验 DESIGN.md。纯函数，不读文件、不依赖 electron。 */
export function validateDesignMD(md: string, options: DesignMDValidateOptions = {}): DesignLintResult {
  const findings: PendingFinding[] = []
  // 统一换行，yaml 包对 Front Matter 末尾的单 \r 会报错；行号仍然是逻辑行号
  const content = md.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const lines = content.split('\n')

  if (!content.trim()) {
    add(findings, 'error', DESIGN_LINT_CODES.documentEmpty, 'DESIGN.md 内容为空', 'document')
    return makeResult(findings)
  }

  const frontMatter = findFrontMatter(lines)
  const blocks: YamlBlock[] = []
  let bodyStart = 0
  if (frontMatter) {
    blocks.push({ text: frontMatter.text, startLine: frontMatter.startLine })
    bodyStart = frontMatter.bodyStart
  } else {
    bodyStart = frontMatterBodyStart(lines)
  }

  blocks.push(...findYamlCodeBlocks(lines, bodyStart))

  if (blocks.length === 0) {
    add(
      findings,
      'error',
      DESIGN_LINT_CODES.yamlMissing,
      '未找到 YAML Front Matter（---）或 ```yaml 设计 Token 代码块',
      'yaml'
    )
    return makeResult(findings)
  }

  const flatTokens = new Map<string, string>()
  const tokenLines = new Map<string, number>()
  const seenTopKeys = new Set<string>()
  const parsedTopKeys = new Set<string>()

  for (const block of blocks) {
    const walk = walkYamlBlock(block.text, block.startLine)
    const blockTopKeys = new Set<string>()
    for (const entry of walk.topKeys) {
      if (seenTopKeys.has(entry.key) && !blockTopKeys.has(entry.key)) {
        add(
          findings,
          'error',
          DESIGN_LINT_CODES.yamlDuplicateKey,
          `顶层键 \`${entry.key}\` 在多个 YAML 块中重复定义`,
          entry.key,
          entry.line
        )
      }
      blockTopKeys.add(entry.key)
      seenTopKeys.add(entry.key)
    }
    for (const [path, line] of walk.paths) tokenLines.set(path, line)

    const data = parseYamlBlock(block, findings)
    for (const key of Object.keys(data)) parsedTopKeys.add(key)
    flattenYaml(data, '', flatTokens)
  }

  checkRequired(findings, flatTokens, seenTopKeys, parsedTopKeys)
  checkTokenReferences(findings, flatTokens, tokenLines)
  checkColors(findings, flatTokens, tokenLines)
  checkContrast(findings, flatTokens)
  checkCjkTypography(findings, content, flatTokens, tokenLines)

  const prose = proseLines(lines, bodyStart)
  checkMarkdownStructure(findings, prose)
  checkLinks(findings, prose, options)
  checkCopyRules(findings, prose)

  return makeResult(findings)
}

// MARK: 解析

interface ParsedFrontMatter {
  text: string
  /** Front Matter 内容第一行的 1 起行号 */
  startLine: number
  /** 正文第一行在 lines 里的下标（0 起） */
  bodyStart: number
}

function findFrontMatter(lines: string[]): ParsedFrontMatter | null {
  let first = 0
  while (first < lines.length && !lines[first].trim()) first += 1
  if (first >= lines.length || lines[first].trim() !== '---') return null

  let end = first + 1
  while (end < lines.length && lines[end].trim() !== '---') end += 1

  if (end >= lines.length) {
    // 没有结束的 ---，原生 extractYAMLBlocks 不会把这段当 Front Matter
    return null
  }

  return {
    text: lines.slice(first + 1, end).join('\n'),
    startLine: first + 2,
    bodyStart: end + 1
  }
}

function frontMatterBodyStart(lines: string[]): number {
  const first = lines.findIndex((line) => line.trim() !== '')
  if (first < 0 || lines[first].trim() !== '---') return 0
  let end = first + 1
  while (end < lines.length && lines[end].trim() !== '---') end += 1
  // 未闭合的 Front Matter 整段都被原生忽略，正文从文件末尾算，等于不再扫 yaml 代码块
  return end >= lines.length ? lines.length : 0
}

function findYamlCodeBlocks(lines: string[], from: number): YamlBlock[] {
  const blocks: YamlBlock[] = []
  let i = from
  while (i < lines.length) {
    const trimmed = lines[i].trim()
    if (trimmed.startsWith('```yaml') || trimmed.startsWith('```yml')) {
      i += 1
      const startLine = i + 1
      const block: string[] = []
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        block.push(lines[i])
        i += 1
      }
      blocks.push({ text: block.join('\n'), startLine })
    }
    i += 1
  }
  return blocks
}

function parseYamlBlock(block: YamlBlock, findings: PendingFinding[]): Record<string, unknown> {
  if (!block.text.trim()) return {}
  try {
    const parsed: unknown = parseYaml(block.text)
    if (parsed == null) return {}
    if (!isRecord(parsed)) {
      add(
        findings,
        'error',
        DESIGN_LINT_CODES.yamlInvalid,
        'YAML 顶层不是键值对象，无法读取设计 Token',
        'yaml',
        block.startLine
      )
      return {}
    }
    return parsed
  } catch (err) {
    add(
      findings,
      'error',
      DESIGN_LINT_CODES.yamlParse,
      `YAML 解析失败：${errorMessage(err)}`,
      'yaml',
      yamlErrorLine(err, block.startLine)
    )
    return {}
  }
}

function walkYamlBlock(text: string, startLine: number): BlockWalk {
  const stack: Array<{ indent: number; key: string }> = []
  const paths = new Map<string, number>()
  const topKeys: Array<{ key: string; line: number }> = []

  const lines = text.split('\n')
  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i].replace(/\t/g, '  ')
    const clean = stripYamlComment(raw)
    if (!clean.trim()) continue

    const indent = raw.length - raw.trimStart().length
    const stripped = clean.trim()
    const colon = stripped.indexOf(':')
    if (colon < 0) continue

    const key = stripped.slice(0, colon).trim()
    if (!key) continue

    while (stack.length > 0 && stack[stack.length - 1].indent >= indent) stack.pop()
    if (indent === 0) topKeys.push({ key, line: startLine + i })
    stack.push({ indent, key })

    const value = stripped.slice(colon + 1).trim()
    if (value) paths.set(stack.map((item) => item.key).join('.'), startLine + i)
  }

  return { topKeys, paths }
}

/** 与原生 stripYAMLComment 一致：引号里的 # 不算注释，行首或空白后的 # 截断。 */
function stripYamlComment(line: string): string {
  let inSingle = false
  let inDouble = false
  const chars: string[] = []
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i]
    if (char === "'" && !inDouble) inSingle = !inSingle
    else if (char === '"' && !inSingle) inDouble = !inDouble
    else if (char === '#' && !inSingle && !inDouble) {
      if (i === 0 || /\s/.test(line[i - 1] ?? '')) break
    }
    chars.push(char)
  }
  return chars.join('')
}

function flattenYaml(value: unknown, prefix: string, out: Map<string, string>): void {
  if (value === null || value === undefined || Array.isArray(value)) return
  if (typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      flattenYaml(child, prefix ? `${prefix}.${key}` : key, out)
    }
    return
  }
  if (prefix) out.set(prefix, String(value))
}

// MARK: 必填 Token 与分组

function checkRequired(
  findings: PendingFinding[],
  flatTokens: Map<string, string>,
  seenTopKeys: Set<string>,
  parsedTopKeys: Set<string>
): void {
  const name = flatTokens.get('name')?.trim() ?? ''
  if (!name) {
    add(findings, 'error', DESIGN_LINT_CODES.nameMissing, '缺少必填字段 `name`（设计系统名称）', 'name')
  }

  const topKeys = new Set<string>([...seenTopKeys, ...parsedTopKeys])
  for (const group of REQUIRED_GROUPS) {
    if (!topKeys.has(group)) {
      add(
        findings,
        'error',
        DESIGN_LINT_CODES.tokenGroupMissing,
        `缺少核心 Token 分组 \`${group}\``,
        group
      )
    }
  }

  for (const token of REQUIRED_TOKENS) {
    if (!topKeys.has(token.group)) continue
    const candidates = [token.path, ...(token.aliases ?? [])]
    const present = candidates.some((path) => (flatTokens.get(path) ?? '').trim() !== '')
    if (!present) {
      // 缺失的 Token 没有行号
      add(findings, 'error', DESIGN_LINT_CODES.tokenMissing, `缺少必填 Token \`${token.path}\``, token.path)
    }
  }
}

// MARK: 断链 Token 引用

function checkTokenReferences(
  findings: PendingFinding[],
  flatTokens: Map<string, string>,
  tokenLines: Map<string, number>
): void {
  const refPattern = /\{([a-zA-Z0-9_.-]+)\}/g
  for (const [path, value] of sortedEntries(flatTokens)) {
    for (const match of value.matchAll(refPattern)) {
      const target = match[1]
      if (!flatTokens.has(target)) {
        add(
          findings,
          'error',
          DESIGN_LINT_CODES.tokenBrokenReference,
          `断链 Token 引用 \`{${target}}\` 未定义`,
          path,
          tokenLines.get(path)
        )
      }
    }
  }
}

// MARK: 颜色格式与对比度

function checkColors(
  findings: PendingFinding[],
  flatTokens: Map<string, string>,
  tokenLines: Map<string, number>
): void {
  for (const [path, value] of sortedEntries(flatTokens)) {
    if (!path.startsWith('colors.') || value.startsWith('{')) continue
    const lower = value.toLowerCase()
    if (
      parseColor(value) !== null ||
      lower.startsWith('oklch(') ||
      lower.startsWith('hsl(') ||
      lower.startsWith('color-mix(') ||
      NAMED_COLORS.has(lower)
    ) {
      continue
    }
    add(
      findings,
      'warning',
      DESIGN_LINT_CODES.colorFormat,
      `颜色值 \`${value}\` 不是标准 Hex 或 RGB 格式`,
      path,
      tokenLines.get(path)
    )
  }
}

function checkContrast(findings: PendingFinding[], flatTokens: Map<string, string>): void {
  const bgHex = pickToken(flatTokens, 'colors.background', 'colors.neutral', 'colors.surface')
  const fgHex = pickToken(flatTokens, 'colors.text', 'colors.textPrimary', 'colors.ink')

  if (bgHex && fgHex) {
    const ratio = contrastRatio(fgHex, bgHex)
    if (ratio !== null) {
      if (ratio < 4.5) {
        add(
          findings,
          'warning',
          DESIGN_LINT_CODES.contrastBody,
          `正文色 (${fgHex}) 与背景色 (${bgHex}) 对比度为 ${ratio.toFixed(2)}:1，低于 WCAG AA 4.5:1 标准`,
          'colors.text'
        )
      } else {
        add(
          findings,
          'info',
          DESIGN_LINT_CODES.contrastBody,
          `正文与背景对比度 ${ratio.toFixed(2)}:1，通过 WCAG AA 标准`,
          'colors.text'
        )
      }
    }
  }

  // 大字号 3:1：原生只检查主按钮；这里再覆盖显式声明了标题色的风格卡
  const headingFg = pickToken(flatTokens, 'typography.h1.color', 'colors.heading')
  if (bgHex && headingFg) {
    const ratio = contrastRatio(headingFg, bgHex)
    if (ratio !== null && ratio < 3) {
      add(
        findings,
        'warning',
        DESIGN_LINT_CODES.contrastLargeText,
        `大字号文字色 (${headingFg}) 与背景色 (${bgHex}) 对比度为 ${ratio.toFixed(2)}:1，低于 WCAG AA 大字号 3:1 标准`,
        'typography.h1.color'
      )
    }
  }

  const primaryBg = pickToken(flatTokens, 'colors.primary')
  const primaryFg = pickToken(flatTokens, 'colors.primaryText', 'components.button-primary.textColor')
  if (primaryBg && primaryFg) {
    const ratio = contrastRatio(primaryFg, primaryBg)
    if (ratio === null) return
    if (ratio < 2.2) {
      add(
        findings,
        'warning',
        DESIGN_LINT_CODES.contrastPrimaryButton,
        `主按钮文字 (${primaryFg}) 与主色 (${primaryBg}) 对比度仅 ${ratio.toFixed(2)}:1，建议调高对比`,
        'components.button-primary'
      )
    } else if (ratio < 3) {
      add(
        findings,
        'info',
        DESIGN_LINT_CODES.contrastPrimaryButton,
        `主按钮文字与品牌主色对比度 ${ratio.toFixed(2)}:1，建议按钮字重不低于 500`,
        'components.button-primary'
      )
    }
  }
}

// MARK: 中文排版

function checkCjkTypography(
  findings: PendingFinding[],
  content: string,
  flatTokens: Map<string, string>,
  tokenLines: Map<string, number>
): void {
  const lower = content.toLowerCase()
  const hasCjkFont = ['pingfang', 'hiragino', 'microsoft yahei', 'noto sans sc', 'system-ui'].some((font) =>
    lower.includes(font)
  )
  if (!hasCjkFont) {
    add(
      findings,
      'warning',
      DESIGN_LINT_CODES.cjkFont,
      '建议在字体栈中声明 PingFang SC / Microsoft YaHei 等中文回退字体',
      'typography.cjk'
    )
  }

  const lineHeightPath = pickPath(flatTokens, 'typography.body.lineHeight', 'typography.body-md.lineHeight')
  if (lineHeightPath) {
    const raw = flatTokens.get(lineHeightPath) ?? ''
    const value = Number(raw.replace(/rem/g, '').trim())
    if (Number.isFinite(value) && value < 1.45) {
      add(
        findings,
        'warning',
        DESIGN_LINT_CODES.lineHeight,
        `中文正文行高当前为 ${raw}，建议不少于 1.5 以保证多行可读性`,
        'typography.body.lineHeight',
        tokenLines.get(lineHeightPath)
      )
    }
  }

  const bodySizePath = pickPath(flatTokens, 'typography.body.fontSize', 'typography.body-md.fontSize')
  if (bodySizePath) {
    const raw = flatTokens.get(bodySizePath) ?? ''
    const match = /^\s*([0-9.]+)\s*px\s*$/i.exec(raw)
    if (match) {
      const size = Number(match[1])
      if (Number.isFinite(size) && size < 13) {
        add(
          findings,
          'warning',
          DESIGN_LINT_CODES.bodySize,
          `中文正文字号当前为 ${raw}，建议不少于 13px`,
          'typography.body.fontSize',
          tokenLines.get(bodySizePath)
        )
      }
    }
  }
}

// MARK: Markdown 章节

interface ProseLine {
  line: number
  text: string
}

function proseLines(lines: string[], bodyStart: number): ProseLine[] {
  const out: ProseLine[] = []
  let inFence = false
  for (let i = bodyStart; i < lines.length; i += 1) {
    const raw = lines[i]
    const trimmed = raw.trim()
    if (trimmed.startsWith('```')) {
      inFence = !inFence
      continue
    }
    if (inFence) continue
    // 行内代码里的破折号、链接、emoji 都是代码样例，不算文案
    out.push({ line: i + 1, text: raw.replace(/`[^`\n]*`/g, '') })
  }
  return out
}

function checkMarkdownStructure(findings: PendingFinding[], prose: ProseLine[]): void {
  const headings = prose.filter((entry) => /^##\s+/.test(entry.text))
  if (headings.length < 2) {
    add(
      findings,
      'warning',
      DESIGN_LINT_CODES.markdownHeadings,
      '建议至少包含 2 个 `##` 设计原则章节（如配色角色、中文排版、组件规范）',
      'markdown'
    )
  }

  for (const section of REQUIRED_SECTIONS) {
    const found = headings.some((entry) => {
      const title = entry.text.toLowerCase()
      return section.keywords.some((keyword) => title.includes(keyword.toLowerCase()))
    })
    if (!found) {
      add(
        findings,
        'error',
        DESIGN_LINT_CODES.sectionMissing,
        `缺少必填设计说明章节「${section.label}」（需要一个包含「${section.keywords[0]}」的 \`##\` 标题）`,
        `section.${section.key}`
      )
    }
  }
}

// MARK: 本地链接

function checkLinks(
  findings: PendingFinding[],
  prose: ProseLine[],
  options: DesignMDValidateOptions
): void {
  const resolvePath = options.resolvePath
  if (!resolvePath) return

  for (const entry of prose) {
    for (const match of entry.text.matchAll(LOCAL_LINK_RE)) {
      const target = normalizeLocalTarget(match[1])
      if (!target) continue

      let result: boolean | string | null | undefined
      try {
        result = resolvePath(target)
      } catch {
        result = false
      }
      if (result === false || result === null || result === undefined || result === '') {
        add(
          findings,
          'error',
          DESIGN_LINT_CODES.linkBroken,
          `引用的本地文件 \`${target}\` 不存在`,
          target,
          entry.line
        )
      }
    }
  }
}

/** 返回需要检查的本地路径；外链、锚点、Token 引用返回 null。 */
function normalizeLocalTarget(raw: string): string | null {
  let target = raw.trim().replace(/^<|>$/g, '')
  if (!target || target.startsWith('#')) return null
  if (/^(https?:|mailto:|tel:|data:|javascript:|chrome:|extension:)/i.test(target)) return null
  if (target.startsWith('//')) return null
  if (target.includes('{') || target.includes('}')) return null
  const cut = target.search(/[?#]/)
  if (cut >= 0) target = target.slice(0, cut)
  target = target.replace(/^file:\/\/(?:localhost)?/i, '')
  if (/^\/[A-Za-z]:/.test(target)) target = target.slice(1)
  if (!target) return null
  try {
    return decodeURIComponent(target)
  } catch {
    return target
  }
}

// MARK: 文案规则（作者的写作规则：不用破折号、不用 emoji、不用「不是 X，是 Y」）

function checkCopyRules(findings: PendingFinding[], prose: ProseLine[]): void {
  for (const entry of prose) {
    if (!entry.text.trim()) continue

    const dash = DASH_RE.exec(entry.text)
    if (dash) {
      add(
        findings,
        'warning',
        DESIGN_LINT_CODES.copyDash,
        `正文使用了破折号「${dash[0]}」，写作规则要求不用破折号`,
        'markdown',
        entry.line
      )
    }

    for (const emoji of entry.text.matchAll(EMOJI_RE)) {
      if (EMOJI_ALLOWED.has(emoji[0])) continue
      add(
        findings,
        'warning',
        DESIGN_LINT_CODES.copyEmoji,
        `正文使用了 emoji「${emoji[0]}」，界面与提示词不使用 emoji`,
        'markdown',
        entry.line
      )
      break
    }

    const aiPhrase = AI_PHRASE_RE.exec(entry.text)
    if (aiPhrase) {
      add(
        findings,
        'warning',
        DESIGN_LINT_CODES.copyAiPhrase,
        `正文出现「不是 X，是 Y」句式：${truncate(aiPhrase[0], 60)}`,
        'markdown',
        entry.line
      )
    }
  }
}

// MARK: 颜色工具（对齐原生 ColorUtil）

export interface RGB {
  r: number
  g: number
  b: number
}

export function parseColor(raw: string): RGB | null {
  const value = raw.trim().toLowerCase()
  if (value.startsWith('#')) {
    const hex = value.slice(1)
    if (!/^[0-9a-f]+$/.test(hex)) return null
    if (hex.length === 3) {
      const r = Number.parseInt(hex[0] + hex[0], 16)
      const g = Number.parseInt(hex[1] + hex[1], 16)
      const b = Number.parseInt(hex[2] + hex[2], 16)
      if ([r, g, b].some((part) => Number.isNaN(part))) return null
      return { r: r / 255, g: g / 255, b: b / 255 }
    }
    if (hex.length === 6 || hex.length === 8) {
      const rgb = Number.parseInt(hex.slice(0, 6), 16)
      if (Number.isNaN(rgb)) return null
      return {
        r: ((rgb >> 16) & 0xff) / 255,
        g: ((rgb >> 8) & 0xff) / 255,
        b: (rgb & 0xff) / 255
      }
    }
    return null
  }
  if (value.startsWith('rgb')) {
    const left = value.indexOf('(')
    const right = value.lastIndexOf(')')
    if (left < 0 || right < 0) return null
    const parts = value
      .slice(left + 1, right)
      .split(/[,/\s]+/)
      .map((part) => Number.parseFloat(part))
      .filter((part) => Number.isFinite(part))
    if (parts.length < 3) return null
    return {
      r: clamp01(parts[0] / 255),
      g: clamp01(parts[1] / 255),
      b: clamp01(parts[2] / 255)
    }
  }
  return null
}

export function contrastRatio(a: string, b: string): number | null {
  const rgbA = parseColor(a)
  const rgbB = parseColor(b)
  if (!rgbA || !rgbB) return null
  const l1 = luminance(rgbA)
  const l2 = luminance(rgbB)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

function luminance(rgb: RGB): number {
  const linear = (channel: number): number =>
    channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  return 0.2126 * linear(rgb.r) + 0.7152 * linear(rgb.g) + 0.0722 * linear(rgb.b)
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

// MARK: 小工具

function add(
  findings: PendingFinding[],
  severity: LintSeverity,
  code: DesignLintCode | string,
  message: string,
  path?: string,
  line?: number
): void {
  const finding: PendingFinding = { severity, code, message }
  if (path !== undefined) finding.path = path
  if (line !== undefined) finding.line = line
  findings.push(finding)
}

function makeResult(findings: PendingFinding[]): DesignLintResult {
  const errors: LintFinding[] = []
  const warnings: LintFinding[] = []
  const infos: LintFinding[] = []
  for (const finding of findings) {
    const { severity, ...rest } = finding
    if (severity === 'error') errors.push(rest)
    else if (severity === 'warning') warnings.push(rest)
    else infos.push(rest)
  }
  return { errors, warnings, infos, isValid: errors.length === 0 }
}

function pickToken(tokens: Map<string, string>, ...paths: string[]): string | undefined {
  for (const path of paths) {
    const value = tokens.get(path)
    if (value !== undefined && value.trim() !== '') return value
  }
  return undefined
}

function pickPath(tokens: Map<string, string>, ...paths: string[]): string | undefined {
  return paths.find((path) => (tokens.get(path) ?? '').trim() !== '')
}

function sortedEntries(map: Map<string, string>): Array<[string, string]> {
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  return String(err)
}

function yamlErrorLine(err: unknown, blockStartLine: number): number | undefined {
  const linePos = (err as { linePos?: Array<{ line?: number }> } | null)?.linePos
  const relative = linePos?.[0]?.line
  if (typeof relative !== 'number' || relative < 1) return undefined
  return blockStartLine + relative - 1
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max)}…` : value
}
