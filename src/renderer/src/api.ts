import type {
  BootInfo, DocItem, ElementItem, FeedItem, InspirationItem, Platform,
  ProtoItem, StarsCache, StyleCard, TemplateItem
} from '@shared/types'

export interface SpaceDesignBridge {
  boot(): Promise<BootInfo>
  styles(): Promise<StyleCard[]>
  styleShot(slug: string): Promise<string | null>
  prototypes(): Promise<ProtoItem[]>
  createPrototype(input: { title: string; platform: Platform; styleSlug: string; requirement: string }): Promise<ProtoItem>
  docs(): Promise<DocItem[]>
  templates(): Promise<TemplateItem[]>
  createDoc(input: { title: string; templateSlug: string; prototypeId?: string; scope: string }): Promise<DocItem>
  elements(): Promise<ElementItem[]>
  inspirations(): Promise<InspirationItem[]>
  feed(): Promise<{ items: FeedItem[]; updatedAt?: string }>
  favorites(): Promise<string[]>
  toggleFavorite(slug: string): Promise<string[]>
  stars(): Promise<StarsCache>
  refreshStars(): Promise<StarsCache>
  copy(text: string): Promise<void>
  openExternal(url: string): Promise<void>
  openPath(target: string): Promise<string>
}

declare global {
  interface Window { sd: SpaceDesignBridge }
}

export const api: SpaceDesignBridge = window.sd
