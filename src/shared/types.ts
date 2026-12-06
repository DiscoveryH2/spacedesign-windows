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
  url: string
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
  isBuiltIn?: boolean
}

export interface ElementItem {
  slug: string
  kind: string
  kindTitle: string
  name: string
  summary: string
  colors: string[]
  elementMD: string
  previewUrl: string
}

export interface InspirationItem {
  slug: string
  name: string
  url: string
  summary: string
  category: string
  referenceMD: string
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

export type StoreChangeKind = 'styles' | 'prototypes' | 'docs'

export type AgentConfigState = 'none' | 'ok' | 'broken' | 'unreadable' | 'manual'

export interface AgentItem {
  id: string
  name: string
  installed: boolean
  state: AgentConfigState
  configPath: string
  snippet: string
  needsRestart: boolean
  hint?: string
  command?: string
}

export type GatedAction = 'prototype' | 'doc' | 'insight'

export interface EntitlementState {
  isPro: boolean
  edition?: string
  serial?: string
  issued?: string
  expiry?: string | null
  used: Record<GatedAction, number>
  remaining: Record<GatedAction, number>
}

export type AIProvider = 'anthropic' | 'openai'

export interface AIConfigPublic {
  provider: AIProvider
  baseUrl: string
  model: string
  hasKey: boolean
}

export interface AIConfigInput {
  provider: AIProvider
  baseUrl: string
  model: string
  apiKey?: string
}

export interface CaseInsightPoint {
  title: string
  detail: string
}

export interface CaseInsightKeyword {
  zh: string
  en: string
  meaning: string
}

export interface CaseInsight {
  summary: string
  highlights: CaseInsightPoint[]
  techniques: CaseInsightPoint[]
  prompt: string
  promptEn: string
  keywords: CaseInsightKeyword[]
  scenarios: string[]
  avoid: string[]
  practice: string
}

export interface CheckoutConfig {
  price: string
  originalPrice: string
  earlyBird: boolean
  channels: string[]
}

export interface CheckoutOrder {
  id: string
  token: string
  qrcodeUrl: string
  amount: string
  channel: string
  createdAt: number
}

export interface ForkSourceInput {
  id: string
  kind: 'web' | 'image' | 'html'
  title: string
  url?: string
  filePath?: string
  html?: string
  shotDataUrl?: string
  previewUrl?: string
}
