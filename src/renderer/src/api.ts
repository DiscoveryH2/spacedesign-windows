import type {
  AIConfigInput, AIConfigPublic, AIProvider, AgentItem, BootInfo, CaseInsight,
  CheckoutConfig, CheckoutOrder, CreateRef, DocCreateInput, DocItem, DocTreeMap, ElementItem, EntitlementState, FeedItem,
  BrowserHostStatus, ForkStaged, InspirationItem, Platform, PluginInboxNotice, ProtoItem, StarsCache,
  StoreChangeKind, StyleCard, TemplateItem, TemplateSlotInput, UpdateState, DocPushSettings, DocPushTarget,
  DocPushTargetInfo, DocPushResult, DesignComment, TextEdit
} from '@shared/types'
import { toast } from './components/ui'

export interface AnalyticsState {
  /** 用户开关，默认开 */
  enabled: boolean
  /** 当前环境允许并且开关打开，才会真的记录和上报 */
  active: boolean
  /** 当前环境是否允许统计（测试数据目录、SPACEDESIGN_ANALYTICS=0 时为 false） */
  available: boolean
}

export interface SpaceDesignBridge {
  boot(): Promise<BootInfo>
  setTheme(theme: string): Promise<void>
  analyticsState(): Promise<AnalyticsState>
  setAnalyticsEnabled(enabled: boolean): Promise<AnalyticsState>
  /** 记一次匿名事件；主进程校验白名单，名字不对直接丢弃 */
  track(name: string): Promise<void>
  /** 各浏览器里 Native Messaging 宿主的安装与登记状态 */
  pluginStatus(): Promise<BrowserHostStatus[]>
  /** 给已安装的浏览器登记宿主，返回登记后的状态 */
  registerPlugin(): Promise<BrowserHostStatus[]>
  /** 导出插件文件夹并选中 manifest.json，返回文件夹路径 */
  openPluginFolder(): Promise<string>
  /** 把仓库里的插件文件夹复制到数据目录，返回目标路径 */
  exportPlugin(): Promise<string>
  onPluginInbox(listener: (notice: PluginInboxNotice) => void): () => void
  styles(): Promise<StyleCard[]>
  styleShot(slug: string): Promise<string | null>
  extractStyleBrowser(url: string): Promise<void>
  extractStyleFile(kind: 'image' | 'html', platform: Platform): Promise<StyleCard | null>
  extractStylePath(filePath: string, platform: Platform): Promise<StyleCard>
  extractStyleDataUrl(input: { title: string; platform: Platform; shotDataUrl: string }): Promise<StyleCard>
  onStyleExtracted(listener: (card: StyleCard) => void): () => void
  updateStyleMD(slug: string, md: string): Promise<StyleCard>
  /** 把元素写进风格卡 DESIGN.md；created 为 true 表示内置卡另存成了新卡 */
  applyElementToStyle(slug: string, elementSlug: string): Promise<{ card: StyleCard; created: boolean; previousMD: string }>
  /** 只校验不保存，给编辑器保存前提示用 */
  lintDesignMD(md: string): Promise<{ errors: Array<{ code: string; message: string; path?: string; line?: number }>; warnings: Array<{ code: string; message: string; path?: string; line?: number }>; infos: Array<{ code: string; message: string; path?: string; line?: number }>; isValid: boolean }>
  renameStyle(slug: string, name: string): Promise<StyleCard>
  deleteStyle(slug: string): Promise<string | null>
  prototypes(): Promise<ProtoItem[]>
  /** mixNote：风格混搭的中文说明，主进程原样附在 prompt.md 的需求之后；writer：谁在写，记进 meta */
  createPrototype(input: { title: string; platform: Platform; styleSlug: string; requirement: string; refs?: string[]; mixNote?: string; writer?: string }): Promise<ProtoItem>
  renamePrototype(id: string, title: string): Promise<ProtoItem>
  deletePrototype(id: string): Promise<string | null>
  revisePrototype(id: string, instruction: string): Promise<{ prompt: string; item: ProtoItem }>
  forkStaged(): Promise<ForkStaged[]>
  forkPickFiles(kind: 'image' | 'html'): Promise<{ added: number; list: ForkStaged[] }>
  forkReadPaths(paths: string[]): Promise<{ added: number; list: ForkStaged[] }>
  forkUpdate(list: Array<{ id: string; title: string }>): Promise<ForkStaged[]>
  forkRemove(id: string): Promise<ForkStaged[]>
  forkOpenBrowser(url: string): Promise<void>
  createForkPrototype(input: { title: string; platform: Platform }): Promise<ProtoItem>
  onForkStaged(listener: (list: ForkStaged[]) => void): () => void
  createRefs(): Promise<CreateRef[]>
  pickCreateRefs(): Promise<CreateRef[]>
  addCreateRefPaths(paths: string[]): Promise<CreateRef[]>
  /** 剪贴板里是图片就加成参考，返回新列表；不是图片返回 null */
  pasteCreateRef(): Promise<CreateRef[] | null>
  removeCreateRef(id: string): Promise<CreateRef[]>
  addPrototypePage(id: string, title: string, note: string): Promise<{ item: ProtoItem; file: string; prompt: string }>
  setPrototypePages(id: string, pages: unknown[]): Promise<ProtoItem>
  importPrototypeHTML(id: string, file: string, srcPath?: string): Promise<ProtoItem | null>
  cancelPendingPage(id: string, file: string): Promise<{ kind: 'page'; previous: unknown[] } | { kind: 'design'; token: string | null }>
  prototypeAgentPrompt(id: string, kind: 'finish' | 'page' | 'handoff', file?: string): Promise<string>
  importDesignLocal(srcPath?: string): Promise<{ kind: 'design'; item: ProtoItem } | { kind: 'requirement'; text: string } | null>
  openPrototypeInBrowser(id: string, file: string): Promise<string>
  prototypeSource(id: string, file: string): Promise<string | null>
  prototypeShot(id: string): Promise<string | null>
  aiConfigured(): Promise<boolean>
  generatePrototype(input: { title: string; platform: Platform; styleSlug: string; requirement: string; refs?: string[]; mixNote?: string; writer?: string }): Promise<{ item: ProtoItem; error: string | null }>
  revisePrototypeWithKey(id: string, file: string, instruction: string): Promise<ProtoItem>
  getFilePath(file: File): string
  docs(): Promise<DocItem[]>
  templates(): Promise<TemplateItem[]>
  createDoc(input: DocCreateInput): Promise<DocItem>
  saveDoc(id: string, content: string): Promise<DocItem>
  renameDoc(id: string, title: string): Promise<DocItem>
  deleteDoc(id: string): Promise<string | null>
  /** docs/.tree.json：文档 id -> 上级 id 与同级顺序，和原生版共用 */
  docTree(): Promise<DocTreeMap>
  saveDocTree(tree: DocTreeMap): Promise<DocTreeMap>
  /** 把截图或粘贴的图片存进文档的 assets/，返回相对路径 */
  addDocImage(id: string, dataUrl: string, name?: string): Promise<string>
  createTemplate(input: { name: string; description: string; body: string }): Promise<TemplateItem>
  createTemplateSlot(input: TemplateSlotInput): Promise<TemplateItem>
  saveTemplate(slug: string, patch: { name?: string; summary?: string; body?: string }): Promise<TemplateItem>
  duplicateTemplate(slug: string): Promise<TemplateItem>
  templatePrompt(slug: string): Promise<string>
  pickTemplateSource(): Promise<string | null>
  deleteTemplate(slug: string): Promise<string | null>
  elements(): Promise<ElementItem[]>
  inspirations(): Promise<InspirationItem[]>
  feed(): Promise<{ items: FeedItem[]; updatedAt?: string }>
  favorites(): Promise<string[]>
  toggleFavorite(slug: string): Promise<string[]>
  stars(): Promise<StarsCache>
  refreshStars(): Promise<StarsCache>
  agents(): Promise<AgentItem[]>
  connectAgent(id: string): Promise<AgentItem[]>
  disconnectAgent(id: string): Promise<AgentItem[]>
  licenseState(): Promise<EntitlementState>
  activateLicense(code: string): Promise<EntitlementState>
  deactivateLicense(): Promise<EntitlementState>
  checkoutConfig(): Promise<CheckoutConfig>
  pendingOrder(): Promise<CheckoutOrder | null>
  clearPendingOrder(): Promise<void>
  createOrder(channel: string): Promise<CheckoutOrder>
  pollOrder(id: string, token: string): Promise<{ status: string; code?: string }>
  recoverOrder(orderId: string): Promise<string>
  aiGetConfig(provider?: AIProvider): Promise<AIConfigPublic>
  aiSaveConfig(input: AIConfigInput): Promise<AIConfigPublic>
  insightGet(id: string): Promise<CaseInsight | null>
  insightAnalyze(item: FeedItem, force?: boolean): Promise<CaseInsight>
  insightClear(id: string): Promise<void>
  readClipboard(): Promise<string>
  copy(text: string): Promise<void>
  openExternal(url: string): Promise<void>
  openPath(target: string): Promise<string>
  onStoreChanged(listener: (kind: StoreChangeKind) => void): () => void
  importDocPaths(paths: string[]): Promise<DocItem[]>
  importDocPick(): Promise<DocItem[]>
  /** 撤销刚才的删除（删除接口返回的 token） */
  undoDelete(token: string): Promise<boolean>
  updateState(): Promise<UpdateState>
  checkUpdate(force?: boolean): Promise<UpdateState>
  downloadUpdate(): Promise<UpdateState>
  cancelUpdate(): Promise<void>
  installUpdate(): Promise<void>
  onUpdateChanged(listener: (state: UpdateState) => void): () => void
  onMenuNavigate(listener: (route: string) => void): () => void
  pushSettings(): Promise<DocPushSettings>
  savePushSettings(next: DocPushSettings, url?: string): Promise<DocPushSettings>
  pushTargets(): Promise<DocPushTargetInfo[]>
  /** asNew 为 true 时飞书另建一份，原来那份云文档不动，meta.feishuURL 改成新地址 */
  pushDoc(target: DocPushTarget, id: string, asNew?: boolean): Promise<DocPushResult>
  pushAgentPrompt(target: DocPushTarget, id: string): Promise<string>
  pushSetupPrompt(target: DocPushTarget): Promise<string>
  /** 本机有没有装 lark-cli，设置页显示用 */
  feishuCli(): Promise<boolean>
  submitFeedback(input: { text: string; contact: string; shots: string[] }): Promise<void>
  editBegin(id: string, page: string): Promise<number>
  editSave(id: string, page: string, edits: TextEdit[]): Promise<{ applied: number; missed: number; undoToken: string | null }>
  editUndo(token: string): Promise<boolean>
  comments(id: string, page: string): Promise<DesignComment[]>
  addComment(id: string, page: string, c: Omit<DesignComment, 'id' | 'created'>): Promise<DesignComment[]>
  deleteComment(id: string, page: string, cid: string): Promise<DesignComment[]>
  clearComments(id: string, page: string): Promise<void>
  commentPrompt(id: string, page: string, title: string): Promise<string>
  renderComments(id: string, page: string, list: DesignComment[], on: boolean): Promise<boolean>
  prototypeMtime(id: string, page: string): Promise<number>
}

declare global {
  interface Window { sd: SpaceDesignBridge }
}

export const api: SpaceDesignBridge = window.sd

// 浏览器插件把页面交给 App 后，主进程处理完会发一条提示。订阅放在这里，
// 任何页面打开时都能看到提示（ToastView 常驻在 App 里）。
window.sd?.onPluginInbox?.((notice) => {
  if (notice.ok) {
    toast(notice.kind === 'fork' ? `已把「${notice.title}」存进我的设计` : `已从浏览器插件添加风格「${notice.title}」`)
  } else {
    toast(`浏览器插件处理失败：${notice.error ?? '未知错误'}`)
  }
})
