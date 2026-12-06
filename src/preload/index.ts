import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { ForkSourceInput, StoreChangeKind } from '../shared/types'

const api = {
  boot: () => ipcRenderer.invoke('app:boot'),
  setTheme: (theme: string) => ipcRenderer.invoke('app:set-theme', theme),
  styles: () => ipcRenderer.invoke('styles:list'),
  styleShot: (slug: string) => ipcRenderer.invoke('styles:shot', slug),
  extractStyleBrowser: (url: string) => ipcRenderer.invoke('styles:extract-browser', url),
  extractStyleFile: (kind: 'image' | 'html', platform: string) => ipcRenderer.invoke('styles:extract-file', kind, platform),
  extractStylePath: (filePath: string, platform: string) => ipcRenderer.invoke('styles:extract-path', filePath, platform),
  extractStyleDataUrl: (input: unknown) => ipcRenderer.invoke('styles:extract-dataurl', input),
  onStyleExtracted: (listener: (card: unknown) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, card: unknown) => listener(card)
    ipcRenderer.on('style:extracted', wrapped)
    return () => {
      ipcRenderer.removeListener('style:extracted', wrapped)
    }
  },
  updateStyleMD: (slug: string, md: string) => ipcRenderer.invoke('styles:update-md', slug, md),
  renameStyle: (slug: string, name: string) => ipcRenderer.invoke('styles:rename', slug, name),
  deleteStyle: (slug: string) => ipcRenderer.invoke('styles:delete', slug),
  prototypes: () => ipcRenderer.invoke('prototypes:list'),
  createPrototype: (input: unknown) => ipcRenderer.invoke('prototypes:create', input),
  renamePrototype: (id: string, title: string) => ipcRenderer.invoke('prototypes:rename', id, title),
  deletePrototype: (id: string) => ipcRenderer.invoke('prototypes:delete', id),
  revisePrototype: (id: string, instruction: string) => ipcRenderer.invoke('prototypes:revision', id, instruction),
  forkPickFiles: (kind: 'image' | 'html') => ipcRenderer.invoke('fork:pick-files', kind),
  forkReadPaths: (paths: string[]) => ipcRenderer.invoke('fork:read-paths', paths),
  forkOpenBrowser: (url: string) => ipcRenderer.invoke('fork:open-browser', url),
  createForkPrototype: (input: unknown) => ipcRenderer.invoke('fork:create', input),
  onForkCaptured: (listener: (source: ForkSourceInput) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, source: ForkSourceInput) => listener(source)
    ipcRenderer.on('fork:captured', wrapped)
    return () => {
      ipcRenderer.removeListener('fork:captured', wrapped)
    }
  },
  getFilePath: (file: File) => {
    try {
      return webUtils.getPathForFile(file)
    } catch {
      return ''
    }
  },
  docs: () => ipcRenderer.invoke('docs:list'),
  templates: () => ipcRenderer.invoke('docs:templates'),
  createDoc: (input: unknown) => ipcRenderer.invoke('docs:create', input),
  saveDoc: (id: string, content: string) => ipcRenderer.invoke('docs:save', id, content),
  renameDoc: (id: string, title: string) => ipcRenderer.invoke('docs:rename', id, title),
  deleteDoc: (id: string) => ipcRenderer.invoke('docs:delete', id),
  createTemplate: (input: unknown) => ipcRenderer.invoke('templates:create', input),
  deleteTemplate: (slug: string) => ipcRenderer.invoke('templates:delete', slug),
  elements: () => ipcRenderer.invoke('library:elements'),
  inspirations: () => ipcRenderer.invoke('library:inspirations'),
  feed: () => ipcRenderer.invoke('feed:load'),
  favorites: () => ipcRenderer.invoke('favorites:get'),
  toggleFavorite: (slug: string) => ipcRenderer.invoke('favorites:toggle', slug),
  stars: () => ipcRenderer.invoke('stars:get'),
  refreshStars: () => ipcRenderer.invoke('stars:refresh'),
  agents: () => ipcRenderer.invoke('agents:list'),
  connectAgent: (id: string) => ipcRenderer.invoke('agents:connect', id),
  disconnectAgent: (id: string) => ipcRenderer.invoke('agents:disconnect', id),
  licenseState: () => ipcRenderer.invoke('license:state'),
  activateLicense: (code: string) => ipcRenderer.invoke('license:activate', code),
  deactivateLicense: () => ipcRenderer.invoke('license:deactivate'),
  checkoutConfig: () => ipcRenderer.invoke('license:config'),
  pendingOrder: () => ipcRenderer.invoke('license:pending'),
  clearPendingOrder: () => ipcRenderer.invoke('license:clear-order'),
  createOrder: (channel: string) => ipcRenderer.invoke('license:create-order', channel),
  pollOrder: (id: string, token: string) => ipcRenderer.invoke('license:poll-order', id, token),
  recoverOrder: (orderId: string) => ipcRenderer.invoke('license:recover', orderId),
  aiGetConfig: (provider?: string) => ipcRenderer.invoke('ai:get-config', provider),
  aiSaveConfig: (input: unknown) => ipcRenderer.invoke('ai:save-config', input),
  insightGet: (id: string) => ipcRenderer.invoke('insight:get', id),
  insightAnalyze: (item: unknown, force?: boolean) => ipcRenderer.invoke('insight:analyze', item, force),
  insightClear: (id: string) => ipcRenderer.invoke('insight:clear', id),
  readClipboard: () => ipcRenderer.invoke('clipboard:read'),
  copy: (text: string) => ipcRenderer.invoke('clipboard:write', text),
  openExternal: (url: string) => ipcRenderer.invoke('shell:open-external', url),
  openPath: (target: string) => ipcRenderer.invoke('shell:open-path', target),
  onStoreChanged: (listener: (kind: StoreChangeKind) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, kind: StoreChangeKind) => listener(kind)
    ipcRenderer.on('store:changed', wrapped)
    return () => {
      ipcRenderer.removeListener('store:changed', wrapped)
    }
  }
}

contextBridge.exposeInMainWorld('sd', api)

export type SpaceDesignAPI = typeof api
