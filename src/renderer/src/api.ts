import type {
  AIConfigInput, AIConfigPublic, AIProvider, AgentItem, BootInfo, CaseInsight,
  CheckoutConfig, CheckoutOrder, DocItem, ElementItem, EntitlementState, FeedItem,
  ForkSourceInput, InspirationItem, Platform, ProtoItem, StarsCache,
  StoreChangeKind, StyleCard, TemplateItem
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
  deleteStyle(slug: string): Promise<void>
  prototypes(): Promise<ProtoItem[]>
  createPrototype(input: { title: string; platform: Platform; styleSlug: string; requirement: string }): Promise<ProtoItem>
  renamePrototype(id: string, title: string): Promise<ProtoItem>
  deletePrototype(id: string): Promise<void>
  revisePrototype(id: string, instruction: string): Promise<{ prompt: string; item: ProtoItem }>
  forkPickFiles(kind: 'image' | 'html'): Promise<ForkSourceInput[]>
  forkReadPaths(paths: string[]): Promise<ForkSourceInput[]>
  forkOpenBrowser(url: string): Promise<void>
  createForkPrototype(input: { title: string; platform: Platform; sources: ForkSourceInput[] }): Promise<ProtoItem>
  onForkCaptured(listener: (source: ForkSourceInput) => void): () => void
  getFilePath(file: File): string
  docs(): Promise<DocItem[]>
  templates(): Promise<TemplateItem[]>
  createDoc(input: { title: string; templateSlug: string; prototypeId?: string; scope: string }): Promise<DocItem>
  saveDoc(id: string, content: string): Promise<DocItem>
  renameDoc(id: string, title: string): Promise<DocItem>
  deleteDoc(id: string): Promise<void>
  createTemplate(input: { name: string; description: string; body: string }): Promise<TemplateItem>
  deleteTemplate(slug: string): Promise<void>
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
}

declare global {
  interface Window { sd: SpaceDesignBridge }
}

export const api: SpaceDesignBridge = window.sd
