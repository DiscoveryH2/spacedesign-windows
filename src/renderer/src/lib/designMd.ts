import YAML from 'yaml'

export interface StyleTokens {
  name: string
  primary: string
  primaryText: string
  background: string
  surface: string
  text: string
  textSecondary: string
  border: string
  accent: string
  radius: string
  fontSans: string
  bodySize: string
  isDark: boolean
  layout: string
}

function luminance(hex: string): number {
  const clean = hex.replace('#', '')
  if (clean.length < 6) return 0.5
  const r = parseInt(clean.slice(0, 2), 16) / 255
  const g = parseInt(clean.slice(2, 4), 16) / 255
  const b = parseInt(clean.slice(4, 6), 16) / 255
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function parseStyle(md: string, fallbackName = '风格'): StyleTokens {
  const match = md.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  const data: any = match ? (YAML.parse(match[1]) ?? {}) : {}
  const colors = data.colors ?? {}
  const typography = data.typography ?? {}
  const body = typography.body ?? {}
  const rounded = data.rounded ?? {}
  const components = data.components ?? {}
  const background = colors.background ?? '#F5F5F5'
  return {
    name: data.name ?? fallbackName,
    primary: colors.primary ?? '#1677FF',
    primaryText: colors.primaryText ?? '#FFFFFF',
    background,
    surface: colors.surface ?? '#FFFFFF',
    text: colors.text ?? '#1F1F1F',
    textSecondary: colors.textSecondary ?? '#595959',
    border: colors.border ?? '#D9D9D9',
    accent: colors.secondary ?? colors.primary ?? '#1677FF',
    radius: rounded.md ?? '6px',
    fontSans: body.fontFamily ?? 'system-ui, sans-serif',
    bodySize: body.fontSize ?? '14px',
    isDark: luminance(background) < 0.4,
    layout: components?.page?.layout ?? 'sidebar-light'
  }
}

export function stylePrompt(card: {
  meta: { slug: string; name: string; platform?: string; sourceURL?: string }
  designMD: string
  displayUrl?: string | null
  previewUrl?: string | null
}, dataRoot = ''): string {
  const platform = card.meta.platform === 'app' ? 'APP' : card.meta.platform === 'miniapp' ? '小程序' : '网页/PPT'
  // 风格卡的展示页就是主进程实际保存的参考源码（提取页是 page.html，内置卡是 preview.html）
  const reference = fileUrlPath(card.displayUrl, dataRoot) ?? fileUrlPath(card.previewUrl, dataRoot)
  const lines = [
    `# 设计规范：${card.meta.name}（适用平台：${platform}）`,
    '',
    '请把下面这份 DESIGN.md 当作接下来所有界面代码的设计规范：严格使用 YAML 里的精确色值、圆角、间距和中文字体栈，遵守文末的「反 AI 味约束清单」，不使用任何 Emoji，图标统一用线性内联 SVG 或规范里指定的图标库。',
    '',
    '<DESIGN.md>',
    card.designMD,
    '</DESIGN.md>'
  ]
  if (reference) {
    lines.push('', `参考页面代码：\`${reference}\`。能读取本地文件的话，请先完整阅读它，直接复用里面的 CSS 和组件写法，这样复刻最准。`)
  }
  if (card.meta.sourceURL) {
    lines.push('', `原网页地址：${card.meta.sourceURL}`)
  }
  lines.push(
    '',
    '硬性要求：界面不使用 Emoji；色值、字号、行高、圆角、间距与阴影一律取自这份规范，禁止默认紫色渐变、夸张大圆角和廉价阴影；数字使用 tabular-nums。'
  )
  return lines.join('\n')
}

/** 主进程给的是 sd://data 或 file:// URL，还原成本地路径供 Agent 直接读取 */
function fileUrlPath(url?: string | null, dataRoot = ''): string | null {
  if (!url) return null
  try {
    if (url.startsWith('sd://data/')) {
      const relative = url.replace(/^sd:\/\/data\//, '').split(/[?#]/)[0]
        .split('/').filter(Boolean).map((part) => decodeURIComponent(part)).join('/')
      if (!dataRoot) return null
      const sep = dataRoot.includes('\\') ? '\\' : '/'
      return `${dataRoot.replace(/[\\/]+$/, '')}${sep}${relative.replace(/\//g, sep)}`
    }
    if (!url.startsWith('file://')) return null
    let raw = url
    const cut = raw.search(/[?#]/)
    if (cut >= 0) raw = raw.slice(0, cut)
    let p = decodeURIComponent(raw.replace(/^file:\/\/[^/]*/, ''))
    if (p.startsWith('/') && /^\/[A-Za-z]:/.test(p)) p = p.slice(1)
    return /^[A-Za-z]:[\\/]/.test(p) ? p.replace(/\//g, '\\') : p
  } catch {
    return null
  }
}
