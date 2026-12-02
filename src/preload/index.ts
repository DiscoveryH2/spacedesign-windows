import { contextBridge, ipcRenderer } from 'electron'

const api = {
  boot: () => ipcRenderer.invoke('app:boot'),
  styles: () => ipcRenderer.invoke('styles:list'),
  styleShot: (slug: string) => ipcRenderer.invoke('styles:shot', slug),
  prototypes: () => ipcRenderer.invoke('prototypes:list'),
  createPrototype: (input: unknown) => ipcRenderer.invoke('prototypes:create', input),
  docs: () => ipcRenderer.invoke('docs:list'),
  templates: () => ipcRenderer.invoke('docs:templates'),
  createDoc: (input: unknown) => ipcRenderer.invoke('docs:create', input),
  elements: () => ipcRenderer.invoke('library:elements'),
  inspirations: () => ipcRenderer.invoke('library:inspirations'),
  feed: () => ipcRenderer.invoke('feed:load'),
  favorites: () => ipcRenderer.invoke('favorites:get'),
  toggleFavorite: (slug: string) => ipcRenderer.invoke('favorites:toggle', slug),
  stars: () => ipcRenderer.invoke('stars:get'),
  refreshStars: () => ipcRenderer.invoke('stars:refresh'),
  copy: (text: string) => ipcRenderer.invoke('clipboard:write', text),
  openExternal: (url: string) => ipcRenderer.invoke('shell:open-external', url),
  openPath: (target: string) => ipcRenderer.invoke('shell:open-path', target)
}

contextBridge.exposeInMainWorld('sd', api)

export type SpaceDesignAPI = typeof api
