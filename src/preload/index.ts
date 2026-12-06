import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { ForkStaged, PluginInboxNotice, StoreChangeKind } from '../shared/types'

const api = {
  boot: () => ipcRenderer.invoke('app:boot'),
  setTheme: (theme: string) => ipcRenderer.invoke('app:set-theme', theme),
  analyticsState: () => ipcRenderer.invoke('analytics:state'),
  setAnalyticsEnabled: (enabled: boolean) => ipcRenderer.invoke('analytics:set-enabled', enabled),
  track: (name: string) => ipcRenderer.invoke('analytics:track', name),
  pluginStatus: () => ipcRenderer.invoke('plugin:status'),
  registerPlugin: () => ipcRenderer.invoke('plugin:register'),
  openPluginFolder: () => ipcRenderer.invoke('plugin:open-folder'),
  exportPlugin: () => ipcRenderer.invoke('plugin:export'),
  onPluginInbox: (listener: (notice: PluginInboxNotice) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, notice: PluginInboxNotice) => listener(notice)
    ipcRenderer.on('plugin:inbox', wrapped)
    return () => { ipcRenderer.removeListener('plugin:inbox', wrapped) }
  },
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
  applyElementToStyle: (slug: string, elementSlug: string) => ipcRenderer.invoke('styles:apply-element', slug, elementSlug),
  lintDesignMD: (md: string) => ipcRenderer.invoke('styles:lint', md),
  renameStyle: (slug: string, name: string) => ipcRenderer.invoke('styles:rename', slug, name),
  deleteStyle: (slug: string) => ipcRenderer.invoke('styles:delete', slug),
  prototypes: () => ipcRenderer.invoke('prototypes:list'),
  createPrototype: (input: unknown) => ipcRenderer.invoke('prototypes:create', input),
  renamePrototype: (id: string, title: string) => ipcRenderer.invoke('prototypes:rename', id, title),
  deletePrototype: (id: string) => ipcRenderer.invoke('prototypes:delete', id),
  revisePrototype: (id: string, instruction: string) => ipcRenderer.invoke('prototypes:revision', id, instruction),
  forkStaged: () => ipcRenderer.invoke('fork:staged'),
  forkPickFiles: (kind: 'image' | 'html') => ipcRenderer.invoke('fork:pick-files', kind),
  forkReadPaths: (paths: string[]) => ipcRenderer.invoke('fork:read-paths', paths),
  forkUpdate: (list: Array<{ id: string; title: string }>) => ipcRenderer.invoke('fork:update', list),
  forkRemove: (id: string) => ipcRenderer.invoke('fork:remove', id),
  forkOpenBrowser: (url: string) => ipcRenderer.invoke('fork:open-browser', url),
  createForkPrototype: (input: unknown) => ipcRenderer.invoke('fork:create', input),
  onForkStaged: (listener: (list: ForkStaged[]) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, list: ForkStaged[]) => listener(list)
    ipcRenderer.on('fork:staged', wrapped)
    return () => { ipcRenderer.removeListener('fork:staged', wrapped) }
  },
  createRefs: () => ipcRenderer.invoke('refs:list'),
  pickCreateRefs: () => ipcRenderer.invoke('refs:pick'),
  addCreateRefPaths: (paths: string[]) => ipcRenderer.invoke('refs:add-paths', paths),
  pasteCreateRef: () => ipcRenderer.invoke('refs:paste'),
  removeCreateRef: (id: string) => ipcRenderer.invoke('refs:remove', id),
  addPrototypePage: (id: string, title: string, note: string) => ipcRenderer.invoke('prototypes:add-page', id, title, note),
  setPrototypePages: (id: string, pages: unknown[]) => ipcRenderer.invoke('prototypes:set-pages', id, pages),
  importPrototypeHTML: (id: string, file: string, srcPath?: string) => ipcRenderer.invoke('prototypes:import-html', id, file, srcPath),
  cancelPendingPage: (id: string, file: string) => ipcRenderer.invoke('prototypes:cancel-pending', id, file),
  prototypeAgentPrompt: (id: string, kind: string, file?: string) => ipcRenderer.invoke('prototypes:agent-prompt', id, kind, file),
  importDesignLocal: (srcPath?: string) => ipcRenderer.invoke('prototypes:import-local', srcPath),
  openPrototypeInBrowser: (id: string, file: string) => ipcRenderer.invoke('prototypes:open-browser', id, file),
  prototypeSource: (id: string, file: string) => ipcRenderer.invoke('prototypes:source', id, file),
  prototypeShot: (id: string) => ipcRenderer.invoke('prototypes:shot', id),
  aiConfigured: () => ipcRenderer.invoke('ai:configured'),
  generatePrototype: (input: unknown) => ipcRenderer.invoke('prototypes:generate', input),
  revisePrototypeWithKey: (id: string, file: string, instruction: string) => ipcRenderer.invoke('prototypes:revise-key', id, file, instruction),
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
  docTree: () => ipcRenderer.invoke('docs:tree'),
  saveDocTree: (tree: unknown) => ipcRenderer.invoke('docs:save-tree', tree),
  addDocImage: (id: string, dataUrl: string, name?: string) => ipcRenderer.invoke('docs:add-image', id, dataUrl, name),
  createTemplate: (input: unknown) => ipcRenderer.invoke('templates:create', input),
  createTemplateSlot: (input: unknown) => ipcRenderer.invoke('templates:create-slot', input),
  saveTemplate: (slug: string, patch: unknown) => ipcRenderer.invoke('templates:save', slug, patch),
  duplicateTemplate: (slug: string) => ipcRenderer.invoke('templates:duplicate', slug),
  templatePrompt: (slug: string) => ipcRenderer.invoke('templates:prompt', slug),
  pickTemplateSource: () => ipcRenderer.invoke('templates:pick-source'),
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
  importDocPaths: (paths: string[]) => ipcRenderer.invoke('docs:import-paths', paths),
  importDocPick: () => ipcRenderer.invoke('docs:import-pick'),
  undoDelete: (token: string) => ipcRenderer.invoke('trash:undo', token),
  updateState: () => ipcRenderer.invoke('update:state'),
  checkUpdate: (force?: boolean) => ipcRenderer.invoke('update:check', force),
  downloadUpdate: () => ipcRenderer.invoke('update:download'),
  cancelUpdate: () => ipcRenderer.invoke('update:cancel'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdateChanged: (listener: (state: unknown) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, state: unknown) => listener(state)
    ipcRenderer.on('update:changed', wrapped)
    return () => { ipcRenderer.removeListener('update:changed', wrapped) }
  },
  onMenuNavigate: (listener: (route: string) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, route: string) => listener(route)
    ipcRenderer.on('menu:navigate', wrapped)
    return () => { ipcRenderer.removeListener('menu:navigate', wrapped) }
  },
  pushSettings: () => ipcRenderer.invoke('push:settings'),
  savePushSettings: (next: unknown, url?: string) => ipcRenderer.invoke('push:save', next, url),
  pushTargets: () => ipcRenderer.invoke('push:targets'),
  pushDoc: (target: string, id: string, asNew?: boolean) => ipcRenderer.invoke('push:doc', target, id, asNew),
  feishuCli: () => ipcRenderer.invoke('push:feishu-cli'),
  pushAgentPrompt: (target: string, id: string) => ipcRenderer.invoke('push:agent-prompt', target, id),
  pushSetupPrompt: (target: string) => ipcRenderer.invoke('push:setup-prompt', target),
  submitFeedback: (input: unknown) => ipcRenderer.invoke('feedback:submit', input),
  editBegin: (id: string, page: string) => ipcRenderer.invoke('design:edit-begin', id, page),
  editSave: (id: string, page: string, edits: unknown) => ipcRenderer.invoke('design:edit-save', id, page, edits),
  editUndo: (token: string) => ipcRenderer.invoke('design:edit-undo', token),
  comments: (id: string, page: string) => ipcRenderer.invoke('comments:list', id, page),
  addComment: (id: string, page: string, c: unknown) => ipcRenderer.invoke('comments:add', id, page, c),
  deleteComment: (id: string, page: string, cid: string) => ipcRenderer.invoke('comments:delete', id, page, cid),
  clearComments: (id: string, page: string) => ipcRenderer.invoke('comments:clear', id, page),
  commentPrompt: (id: string, page: string, title: string) => ipcRenderer.invoke('comments:prompt', id, page, title),
  renderComments: (id: string, page: string, list: unknown, on: boolean) => ipcRenderer.invoke('comments:render', id, page, list, on),
  prototypeMtime: (id: string, page: string) => ipcRenderer.invoke('prototypes:mtime', id, page),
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
