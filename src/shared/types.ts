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
  /** 展示用页面：提取的风格是原网页快照，内置风格是示例页 */
  displayUrl: string | null
}

export interface ProtoPage {
  file: string
  title: string
  url: string
  /** 复刻来源（fork-sources 里的子目录名），新增的页面为空 */
  source?: string
  /** 新增页面时写的需求 */
  note?: string
  /** 这一页的 HTML 写好了没有 */
  exists: boolean
}

export interface ProtoMeta {
  id: string
  title: string
  platform: Platform
  styleName: string
  styleSlug: string
  created?: string
  updated?: string
  /**
   * 谁在写这份设计（等待写入时显示）：api 表示 App 内用自己的 Key 生成，
   * mcp 表示 MCP 里的 Agent。原生版有这一项，只在有值时写进 meta.json。
   */
  writer?: string
}

export interface ProtoItem {
  meta: ProtoMeta
  promptText: string
  pages: ProtoPage[]
  hasHTML: boolean
  indexUrl: string | null
  /** 复刻来的设计（风格记为 fork） */
  isFork: boolean
}

/** 复刻页面时已收集、还没开始复刻的一页，放在数据目录的 .fork-staging 里，和原生版共用 */
export interface ForkStaged {
  id: string
  kind: 'web' | 'screenshot' | 'html'
  title: string
  url?: string
  shotUrl?: string
}

/** 新建设计时附带的参考（截图或 HTML），先放在 .create-refs 里，创建时拷进设计的 refs/ */
export interface CreateRef {
  id: string
  name: string
  isHTML: boolean
  url: string
}

export interface DocMeta {
  id: string
  title: string
  /** 旧版 Windows 读的模板名，保留兼容 */
  template?: string
  /** 以下字段与 macOS 原生版 DocMeta 一致 */
  templateSlug?: string
  templateName?: string
  protoID?: string | null
  scope?: string
  created?: string
  updated?: string
  /** 推送到飞书后的云文档地址，再次推送覆盖同一份 */
  feishuURL?: string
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
  summary?: string
  source?: string
  body: string
  /** 明确为 false 的模板可以删除和修改；缺字段时只有命中内置列表才算内置 */
  isBuiltIn?: boolean
  /** template.md 有内容才算提取完成 */
  isReady?: boolean
  updated?: string
}

/** 目录树：文档 id -> 上级 id 和同级顺序，存在 docs/.tree.json，与原生版共用 */
export interface DocTreeNode {
  parent?: string | null
  order: number
}

export type DocTreeMap = Record<string, DocTreeNode>

export interface DocCreateInput {
  /** 留空时按写作范围首句或设计加模板名自动起名 */
  title?: string
  templateSlug: string
  prototypeId?: string
  scope: string
}

export interface TemplateSlotInput {
  name?: string
  kind: 'text' | 'link' | 'file'
  value: string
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
  creatorAvatar?: string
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
  /** 快捷键修饰键：macOS 是 ⌘，Windows 是 Ctrl+ */
  modKey: string
  /** 废纸篓（macOS）或回收站（Windows） */
  trashName: string
  /** 推送飞书只做试运行（测试用，不真建文档） */
  feishuDryRun?: boolean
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

// MARK: 检查更新

export interface UpdateRelease {
  version: string
  notes: string
  page: string
  assetName?: string
  assetUrl?: string
  assetSize?: number
  sigUrl?: string
  /** 有本平台安装包、有签名、能原地替换，才在 App 内安装 */
  inApp: boolean
}

export interface UpdateState {
  phase: 'idle' | 'checking' | 'latest' | 'available' | 'downloading' | 'verifying' | 'ready' | 'installing' | 'failed'
  current: string
  release?: UpdateRelease
  progress?: number
  error?: string
}

// MARK: 推送文档

export type DocPushTarget = 'feishu' | 'dingdoc' | 'tencentdoc' | 'custom'

export interface CloudDocPush {
  enabled: boolean
  mode: 'agent' | 'command'
  /** 命令里可用 {file}（doc.md 路径）、{title}、{dir}（文档文件夹） */
  command: string
}

export interface DocPushSettings {
  feishu: boolean
  dingdoc: CloudDocPush
  tencentdoc: CloudDocPush
  custom: { enabled: boolean; name: string; mode: 'webhook' | 'command'; command: string; hasURL: boolean }
}

export interface DocPushResult {
  message: string
  url?: string
}

export interface DocPushTargetInfo {
  id: DocPushTarget
  title: string
  viaAgent: boolean
}

// MARK: 设计预览：改文字与评论

export interface TextEdit {
  orig: string
  now: string
  k: number
}

export interface DesignComment {
  id: string
  selector: string
  tag: string
  snippet: string
  rx: number
  ry: number
  text: string
  created: string
}

// MARK: 浏览器插件

/** Native Messaging 宿主在每个浏览器里的安装与登记状态 */
export interface BrowserHostStatus {
  name: string
  installed: boolean
  registered: boolean
}

/** 收件箱处理完发给界面的提示 */
export interface PluginInboxNotice {
  ok: boolean
  kind: 'extract' | 'fork'
  title: string
  id?: string
  error?: string
}
