export type Platform = 'web' | 'app' | 'miniapp'

export interface StyleMeta {
  slug: string
  name: string
  subtitle: string
  platform: Platform
  isBuiltIn: boolean
  sourceName: string
  sourceURL?: string
  license: string
  palette: string[]
  tags: string[]
  lintErrors: number
  lintWarnings: number
  updated?: string
}

export interface StyleCard {
  meta: StyleMeta
  designMD: string
  previewUrl: string | null
}

export interface ProtoPage {
  file: string
  title: string
  source?: string
}

export interface ProtoMeta {
  id: string
  title: string
  platform: Platform
  styleName: string
  styleSlug: string
  created?: string
  updated?: string
}

export interface ProtoItem {
  meta: ProtoMeta
  promptText: string
  pages: ProtoPage[]
  hasHTML: boolean
  indexUrl: string | null
}

export interface DocMeta {
  id: string
  title: string
  template?: string
  updated?: string
}

export interface DocItem {
  meta: DocMeta
  docText: string
  promptText: string
}

export interface TemplateItem {
  slug: string
  name: string
  description: string
  body: string
}

export interface ElementItem {
  slug: string
  kind: string
  kindTitle: string
  name: string
  summary: string
  colors: string[]
  previewUrl: string
}

export interface InspirationItem {
  slug: string
  name: string
  url: string
  summary: string
  category: string
  thumbUrl: string | null
  faviconUrl: string | null
}

export interface FeedItem {
  id: string
  title: string
  category: string
  creatorName: string
  sourceUrl: string
  isVideo: boolean
  posterUrl: string
  videoUrl?: string
  aspectW: number
  aspectH: number
}

export interface BootInfo {
  root: string
  version: string
  platform: string
  route: string
  themes: string
  theme?: string
}

export interface StarsCache {
  counts: Record<string, number>
  updatedAt?: string
}
