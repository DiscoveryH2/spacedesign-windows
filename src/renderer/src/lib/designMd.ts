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

export function stylePrompt(card: { meta: { slug: string; name: string }; designMD: string }): string {
  return `请按下面这张风格卡的规范做界面，颜色、字体、圆角、间距都直接取自卡里的值。\n\n# 风格卡：${card.meta.name}（${card.meta.slug}）\n\n${card.designMD}`
}
