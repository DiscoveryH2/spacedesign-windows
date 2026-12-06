import type {
  AIConfigInput, AIConfigPublic, AIProvider, AgentItem, BootInfo, CaseInsight,
  CheckoutConfig, CheckoutOrder, DocItem, ElementItem, EntitlementState, FeedItem,
  CreateRef, ForkStaged, InspirationItem, Platform, ProtoItem, StarsCache,
  StoreChangeKind, StyleCard, TemplateItem, UpdateState, DocPushSettings, DocPushTarget,
  DocPushTargetInfo, DocPushResult, DesignComment, TextEdit
} from '@shared/types'

export interface SpaceDesignBridge {
  boot(): Promise<BootInfo>
  setTheme(theme: string): Promise<void>
  styles(): Promise<StyleCard[]>
  styleShot(slug: string): Promise<string | null>
  extractStyleBrowser(url: string): Promise<void>
  extractStyleFile(kind: 'image' | 'html', platform: Platform): Promise<StyleCard | null>
  extractStylePath(filePath: string, platform: Platform): Promise<StyleCard>
  extractStyleDataUrl(input: { title: string; platform: Platform; shotDataUrl: string }): Promise<StyleCard>
  onStyleExtracted(listener: (card: StyleCard) => void): () => void
  updateStyleMD(slug: string, md: string): Promise<StyleCard>
  renameStyle(slug: string, name: string): Promise<StyleCard>
  deleteStyle(slug: string): Promise<string | null>
  prototypes(): Promise<ProtoItem[]>
  createPrototype(input: { title: string; platform: Platform; styleSlug: string; requirement: string; refs?: string[] }): Promise<ProtoItem>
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
  generatePrototype(input: { title: string; platform: Platform; styleSlug: string; requirement: string; refs?: string[] }): Promise<{ item: ProtoItem; error: string | null }>
  revisePrototypeWithKey(id: string, file: string, instruction: string): Promise<ProtoItem>
  getFilePath(file: File): string
  docs(): Promise<DocItem[]>
  templates(): Promise<TemplateItem[]>
  createDoc(input: { title: string; templateSlug: string; prototypeId?: string; scope: string }): Promise<DocItem>
  saveDoc(id: string, content: string): Promise<DocItem>
  renameDoc(id: string, title: string): Promise<DocItem>
  deleteDoc(id: string): Promise<string | null>
  createTemplate(input: { name: string; description: string; body: string }): Promise<TemplateItem>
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
  pushDoc(target: DocPushTarget, id: string): Promise<DocPushResult>
  pushAgentPrompt(target: DocPushTarget, id: string): Promise<string>
  pushSetupPrompt(target: DocPushTarget): Promise<string>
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
