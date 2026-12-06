import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CreateRef, DesignComment, ElementItem, ForkStaged, Platform, ProtoItem, ProtoPage, StyleCard, TextEdit } from '@shared/types'
import {
  buildPromptSnippet, createStyleMix, isEmptyMix, localStyleCard, mixRefs, setPart,
  summary as mixSummary, togglePart, MIX_PARTS,
  type MixDesignElement, type MixPart, type MixStyleCard, type StyleMix
} from '../../../main/stylemix'
import { api } from '../api'
import { useAsync, platformTitle } from '../hooks'
import { parseStyle } from '../lib/designMd'
import { Drawer } from '../components/Drawer'
import { StyleCover } from '../components/StyleGallery'
import { Button, Empty, Icon, PlatformBadge, Tabs, toast, toastUndoDelete } from '../components/ui'

export type DesignMode = 'mine' | 'new' | 'fork'

interface RecommendedAgent {
  id: string
  name: string
  description: string
  url?: string
}

/** 等待 Agent 写入时推荐的工具。链接都取官方站点，没有可靠链接的就不放入口 */
const RECOMMENDED_AGENTS: RecommendedAgent[] = [
  { id: 'claude-code', name: 'Claude Code', description: '终端里的编程 Agent，直接读写项目文件。', url: 'https://code.claude.com/docs/overview' },
  { id: 'codex', name: 'Codex', description: 'OpenAI 的编程 Agent，终端、编辑器和云端都能用。', url: 'https://chatgpt.com/codex' },
  { id: 'cursor', name: 'Cursor', description: '把编辑器变成 Agent 工作台，适合边看边改。', url: 'https://cursor.com' },
  { id: 'antigravity', name: 'Antigravity', description: 'Google 的 Agent 优先开发环境。', url: 'https://antigravity.google' },
  { id: 'workbuddy', name: 'WorkBuddy', description: '腾讯云 CodeBuddy 团队的桌面 Agent 工作台。', url: 'https://www.workbuddy.cn' },
  { id: 'gemini-cli', name: 'Gemini CLI', description: 'Google 开源的终端编程 Agent。', url: 'https://github.com/google-gemini/gemini-cli' },
  { id: 'qwen-code', name: 'Qwen Code', description: '通义千问开源的编程 Agent。', url: 'https://github.com/QwenLM/qwen-code' },
  { id: 'doubao-work', name: '豆包工作', description: '字节跳动的企业级 Agent 工作台，打通飞书。', url: 'https://www.doubao.com/work' },
  { id: 'deepseek-harness', name: 'DeepSeek Harness', description: 'DeepSeek 的开源 Agent 运行框架。', url: 'https://www.deepseek.com/harness/zh/' },
  { id: 'opencode', name: 'opencode', description: '开源编程 Agent，终端、桌面和移动端都能用。', url: 'https://opencode.ai' }
]

const PLATFORMS: Array<{ value: Platform; label: string }> = [
  { value: 'web', label: '网页/PPT' },
  { value: 'app', label: 'APP' },
  { value: 'miniapp', label: '小程序' }
]

const EXAMPLES: Array<{ label: string; platform: Platform; prompt: string }> = [
  {
    label: '中台权限配置',
    platform: 'web',
    prompt: '做一个企业 SaaS 成员与角色权限管理页：顶部显示席位使用量与待审批申请数，中间支持按部门和角色筛选员工列表，点击「新建角色」弹出弹窗勾选模块读写权限。'
  },
  {
    label: '门店课程预约',
    platform: 'miniapp',
    prompt: '做一个精品网球馆场地与教练预约小程序首页：顶部选择近 7 天日期，中间按时段展示可约球场卡片与价格，点击时段底部弹出确认预约单。'
  },
  {
    label: 'AI 会议纪要',
    platform: 'app',
    prompt: '做一个移动办公录音纪要 APP 主界面：顶部搜索与未整理提示，中间按「全部 / 待办跟进 / 客户访谈」切换纪要卡片，点开任意卡片查看核心结论与待办勾选列表。'
  }
]

const CREATE_STEPS = ['选择风格 Skill', '描述需求', '可选：添加参考', '复制并发送给 Agent', '在我的设计等待回写']
const FORK_STEPS = ['选择你要复刻的网页，可添加多张', '复制提示词给 Agent，等待复刻结果', '不满意的地方在 Agent 里修改，在我的设计查看修改结果']

/** 等 Agent 写入：3 分钟还没收到给出导入入口，30 分钟算超时（和原生版一致） */
const STUCK_MS = 3 * 60 * 1000
const TIMEOUT_MS = 30 * 60 * 1000

// 切走再回来，没提交的表单还在（原生版存在 AppModel 里）
const newDraft = {
  requirement: '', title: '', platform: 'web' as Platform, styleSlug: '',
  /** 风格混搭：配色、字体、图标、组件、动效与局部区域，字段和原生 StyleMix 一致 */
  mix: null as StyleMix | null,
  mixOpen: false
}
const forkDraft = { name: '', platform: 'web' as Platform, url: '' }

function errText(err: unknown): string {
  return (err instanceof Error ? err.message : String(err)).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}

/** 等待写入时标题里的短名字：api 是 App 内用 Key 生成，mcp 是 MCP 里的 Agent */
function writerShortName(writer?: string): string {
  if (!writer) return ''
  if (writer === 'api') return 'API'
  if (writer === 'mcp') return 'MCP'
  return writer
}

/** 设计信息里对 writer 的人话说明，和原生版 ProtoInfoButton 一致 */
function writerInfoLabel(writer: string): string {
  if (writer === 'api') return 'App 内用自己的 Key 生成'
  if (writer === 'mcp') return 'MCP 里的 Agent'
  return writer
}

/** 数据目录里的绝对路径，混搭提示词给 Agent 看的是本地路径 */
function joinRoot(root: string, rel: string): string {
  if (!root) return rel
  const sep = root.includes('\\') ? '\\' : '/'
  return `${root.replace(/[\\/]+$/, '')}${sep}${rel.split('/').join(sep)}`
}

/** 界面里的 sd://data/... 地址换成本地路径，Agent 才能直接读 */
function dataUrlToPath(root: string, url: string | null | undefined): string | null {
  if (!url) return null
  if (!url.startsWith('sd://data/')) return null
  try {
    const rel = decodeURIComponent(url.slice('sd://data/'.length)).split(/[?#]/)[0]
    return rel ? joinRoot(root, rel) : null
  } catch {
    return null
  }
}

export function DesignPage({ styles, favorites, mode, setMode, onPaywall, onUsageChanged, onGoStyleLibrary, onOpenAgents, onOpenSettings }: {
  styles: StyleCard[]
  favorites: string[]
  mode: DesignMode
  setMode: (mode: DesignMode) => void
  onPaywall: (trigger: 'prototype') => void
  onUsageChanged: () => void
  onGoStyleLibrary: (platform: Platform) => void
  onOpenAgents: () => void
  onOpenSettings: () => void
}) {
  const { data, reload } = useAsync(api.prototypes)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [fallbackSelected, setFallbackSelected] = useState<ProtoItem | null>(null)
  const [platformFilter, setPlatformFilter] = useState('all')
  const [reloadTick, setReloadTick] = useState(0)
  const [root, setRoot] = useState('')

  useEffect(() => { api.boot().then((info) => setRoot(info.root)).catch(() => {}) }, [])

  // 预览只在页面文件真的被改过时重载（评论写 comments.json 不该刷掉预览）
  const lastMtime = useRef(0)
  const pageKeyRef = useRef({ id: '', page: 'index.html' })
  useEffect(() => {
    return api.onStoreChanged(async (kind) => {
      if (kind !== 'prototypes') return
      void reload()
      const { id, page } = pageKeyRef.current
      if (!id) return
      const m = await api.prototypeMtime(id, page).catch(() => 0)
      if (m && m !== lastMtime.current) {
        lastMtime.current = m
        setReloadTick((n) => n + 1)
      }
    })
  }, [reload])

  const selected = useMemo(() => {
    if (!selectedId) return null
    return (data ?? []).find((p) => p.meta.id === selectedId) ?? (fallbackSelected?.meta.id === selectedId ? fallbackSelected : null)
  }, [data, selectedId, fallbackSelected])

  const openItem = useCallback((item: ProtoItem) => {
    setSelectedId(item.meta.id)
    setFallbackSelected(item)
  }, [])

  const closeItem = () => { setSelectedId(null); setFallbackSelected(null) }

  // 新建好设计后直接打开它，等 Agent 写入
  const onCreated = (item: ProtoItem) => {
    void reload()
    onUsageChanged()
    setPlatformFilter('all')
    setMode('mine')
    openItem(item)
  }

  async function handleDelete(item: ProtoItem) {
    try {
      const token = await api.deletePrototype(item.meta.id)
      closeItem()
      void reload()
      onUsageChanged()
      toastUndoDelete('已移到' + (navigator.platform.includes('Mac') ? '废纸篓' : '回收站'), token, () => void reload())
    } catch (err) {
      toast('删除失败：' + errText(err))
    }
  }

  const list = (data ?? []).filter((p) => platformFilter === 'all' || (p.meta.platform || 'web') === platformFilter)

  return (
    <>
      {mode === 'mine' ? (
        <header className="topbar">
          <Tabs
            items={[{ value: 'all', title: '全部' }, ...PLATFORMS.map((p) => ({ value: p.value as string, title: p.label }))]}
            value={platformFilter}
            onChange={setPlatformFilter}
          />
          <div className="trailing">
            <Button tone="ghost" onClick={() => api.openPath('prototypes').then((err) => { if (err) toast('打开失败：' + err) })}>
              <Icon name="folder" size={13} /> 打开文件夹
            </Button>
          </div>
        </header>
      ) : <header className="topbar is-strip" />}
      <div className="content">
        {mode === 'new' ? (
          <NewPrototype
            styles={styles}
            favorites={favorites}
            root={root}
            onPaywall={onPaywall}
            onCreated={onCreated}
            onGoStyleLibrary={onGoStyleLibrary}
            onOpenSettings={onOpenSettings}
          />
        ) : mode === 'fork' ? (
          <ForkPanel onPaywall={onPaywall} onCreated={onCreated} />
        ) : (data ?? []).length === 0 ? (
          <div className="empty">
            <div className="empty-title">还没有设计</div>
            <div className="empty-hint">写一句需求，交给 Agent 或用自己的 Key 生成</div>
            <Button tone="primary" onClick={() => setMode('new')}><Icon name="plus" size={13} /> 新建设计</Button>
          </div>
        ) : (
          <ProtoGrid list={list} grouped={platformFilter === 'all'} onOpen={openItem} />
        )}
      </div>

      <Drawer full backLabel="我的设计" open={!!selected} onClose={closeItem} title={selected ? <ProtoTitle item={selected} /> : ''}
        actions={null}>
        {selected && (
          <ProtoDetail
            key={selected.meta.id}
            item={selected}
            styles={styles}
            root={root}
            reloadTick={reloadTick}
            bumpReload={() => setReloadTick((n) => n + 1)}
            lastMtime={lastMtime}
            pageKeyRef={pageKeyRef}
            onChanged={(item) => { if (item) setFallbackSelected(item); void reload() }}
            onDelete={() => void handleDelete(selected)}
            onRemoved={() => { closeItem(); void reload(); onUsageChanged() }}
            onOpenAgents={onOpenAgents}
          />
        )}
      </Drawer>
    </>
  )
}

function ProtoTitle({ item }: { item: ProtoItem }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
      <span className={'dot' + (item.hasHTML ? '' : ' pending')} />
      <span className="ellipsis" title={item.meta.title}>{item.meta.title}</span>
      <PlatformBadge platform={item.meta.platform} />
    </div>
  )
}

/* ---------------- 我的设计：按平台分组平铺，封面是页面截图 ---------------- */

function ProtoGrid({ list, grouped, onOpen }: { list: ProtoItem[]; grouped: boolean; onOpen: (item: ProtoItem) => void }) {
  const groups = PLATFORMS
    .map((p) => ({ ...p, items: list.filter((x) => (x.meta.platform || 'web') === p.value) }))
    .filter((g) => g.items.length > 0)
  if (!groups.length) return <Empty title="这个平台还没有设计" />
  return (
    <div className="style-groups">
      {groups.map((g) => (
        <section key={g.value}>
          {grouped && <div className="style-group-title">{g.label}</div>}
          <div className={g.value === 'web' ? 'gallery-web' : 'gallery-app'}>
            {g.items.map((item) => <ProtoCard key={item.meta.id} item={item} onOpen={() => onOpen(item)} />)}
          </div>
        </section>
      ))}
    </div>
  )
}

function ProtoCard({ item, onOpen }: { item: ProtoItem; onOpen: () => void }) {
  const [shot, setShot] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const stamp = item.meta.updated ?? ''
  useEffect(() => {
    const el = ref.current
    if (!el || !item.hasHTML) { setShot(null); return }
    let alive = true
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return
      io.disconnect()
      api.prototypeShot(item.meta.id).then((url) => { if (alive) setShot(url) }).catch(() => {})
    }, { rootMargin: '320px' })
    io.observe(el)
    return () => { alive = false; io.disconnect() }
  }, [item.meta.id, item.hasHTML, stamp])
  const web = (item.meta.platform || 'web') === 'web'
  const waited = Date.now() - new Date(item.meta.updated ?? Date.now()).getTime()
  return (
    <div className="gallery-card" onClick={onOpen} title={item.meta.title}>
      <div ref={ref} className={'gallery-cover ' + (web ? 'web' : 'app')}>
        {shot ? <img src={shot} alt="" loading="lazy" /> : item.hasHTML ? <div className="shimmer" /> : (
          <div className="proto-pending">
            <span className="proto-pending-dot" />
            {waited > TIMEOUT_MS ? '写入超时' : '等待写入'}
          </div>
        )}
      </div>
      <div className="gallery-name">{item.meta.title}</div>
      <div className="gallery-sub">{item.meta.styleName}{item.pages.length > 1 ? ` · ${item.pages.length} 页` : ''}</div>
    </div>
  )
}

/* ---------------- 设计详情：预览、页面切换、改字、评论、继续修改、交给 Agent ---------------- */

function ProtoDetail({ item, styles, root, reloadTick, bumpReload, lastMtime, pageKeyRef, onChanged, onDelete, onRemoved, onOpenAgents }: {
  item: ProtoItem
  styles: StyleCard[]
  root: string
  reloadTick: number
  bumpReload: () => void
  lastMtime: React.MutableRefObject<number>
  pageKeyRef: React.MutableRefObject<{ id: string; page: string }>
  onChanged: (item?: ProtoItem) => void
  onDelete: () => void
  onRemoved: () => void
  onOpenAgents: () => void
}) {
  const [activeFile, setActiveFile] = useState(item.pages[0]?.file ?? 'index.html')
  const [stage, setStage] = useState<'preview' | 'source'>('preview')
  const [deviceFrame, setDeviceFrame] = useState(item.meta.platform !== 'web')
  const [renaming, setRenaming] = useState(false)
  const [renameText, setRenameText] = useState(item.meta.title)
  const [menu, setMenu] = useState<'revise' | 'addPage' | 'more' | null>(null)
  const [infoOpen, setInfoOpen] = useState(false)
  const [source, setSource] = useState<string | null>(null)
  const [aiReady, setAiReady] = useState(false)
  const [busy, setBusy] = useState(false)

  const styleCard = styles.find((s) => s.meta.slug === item.meta.styleSlug)
  const tokens = useMemo(() => (styleCard ? parseStyle(styleCard.designMD, styleCard.meta.name) : null), [styleCard])
  // 状态栏与底部指示条的底色跟风格卡 token 走，没有对应风格卡时用中性色
  const chrome = useMemo(() => {
    if (!tokens) return { top: '#FFFFFF', bottom: '#FFFFFF', fg: '#111111', home: 'rgba(17,17,17,0.82)' }
    const usesBgTop = ['app-editorial', 'app-ai', 'app-media-dark', 'sidebar-dark', 'app-notes', 'app-raycast-dark', 'app-fitness-dark'].includes(tokens.layout)
    const usesBgBottom = tokens.layout === 'app-notes' || tokens.layout === 'miniapp-order'
    return {
      top: usesBgTop ? tokens.background : tokens.surface,
      bottom: usesBgBottom ? tokens.background : tokens.surface,
      fg: tokens.isDark ? '#FFFFFF' : '#111111',
      home: tokens.isDark ? 'rgba(255,255,255,0.82)' : 'rgba(17,17,17,0.82)'
    }
  }, [tokens])

  useEffect(() => { api.aiConfigured().then(setAiReady).catch(() => {}) }, [])

  const page: ProtoPage = item.pages.find((p) => p.file === activeFile) ?? item.pages[0]
  const pageFile = page?.file ?? 'index.html'
  pageKeyRef.current = { id: item.meta.id, page: pageFile }
  useEffect(() => {
    api.prototypeMtime(item.meta.id, pageFile).then((m) => { lastMtime.current = m }).catch(() => {})
  }, [item.meta.id, pageFile])

  // 新增页面后跳到最后一页
  const pageCount = item.pages.length
  const prevCount = useRef(pageCount)
  useEffect(() => {
    if (pageCount > prevCount.current) setActiveFile(item.pages[pageCount - 1].file)
    prevCount.current = pageCount
  }, [pageCount])

  useEffect(() => {
    if (stage !== 'source' || !page?.exists) { setSource(null); return }
    api.prototypeSource(item.meta.id, pageFile).then(setSource).catch(() => setSource(null))
  }, [stage, item.meta.id, pageFile, page?.exists, reloadTick])

  // MARK: 改文字与评论（规则同 macOS 原生版：改字按原文定位写回，评论复制给 Agent，文件改了就清除）
  const frameRef = useRef<HTMLIFrameElement | null>(null)
  const [editing, setEditing] = useState(false)
  const [edits, setEdits] = useState<TextEdit[]>([])
  const [commentOn, setCommentOn] = useState(false)
  const [comments, setComments] = useState<DesignComment[]>([])
  const [waitingAgent, setWaitingAgent] = useState(false)
  const toolState = useRef({ commentOn, comments, editing })
  toolState.current = { commentOn, comments, editing }

  useEffect(() => {
    setEditing(false); setEdits([]); setCommentOn(false); setWaitingAgent(false)
    api.comments(item.meta.id, pageFile).then(setComments).catch(() => setComments([]))
  }, [item.meta.id, pageFile])

  const renderComments = (list: DesignComment[], on: boolean) => {
    void api.renderComments(item.meta.id, pageFile, list, on).catch(() => {})
  }
  useEffect(() => { renderComments(comments, commentOn) }, [comments, commentOn])

  useEffect(() => {
    const onMessage = async (e: MessageEvent) => {
      if (!frameRef.current || e.source !== frameRef.current.contentWindow) return
      const d = e.data
      if (!d || typeof d !== 'object') return
      if (d.__sd === 'edit' && Array.isArray(d.edits)) setEdits(d.edits)
      if (d.__sd === 'comment') {
        const id = item.meta.id
        if (d.type === 'ready') renderComments(toolState.current.comments, toolState.current.commentOn)
        else if (d.type === 'add' && typeof d.text === 'string') {
          setComments(await api.addComment(id, pageFile, { selector: d.selector, tag: d.tag ?? '', snippet: d.snippet ?? '', rx: Number(d.rx) || 0.5, ry: Number(d.ry) || 0.5, text: d.text }))
        } else if (d.type === 'delete' && typeof d.id === 'string') {
          setComments(await api.deleteComment(id, pageFile, d.id))
        }
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [item.meta.id, pageFile])

  async function startEditing() {
    setStage('preview')
    setCommentOn(false)
    const n = await api.editBegin(item.meta.id, pageFile).catch(() => 0)
    if (n > 0) { setEdits([]); setEditing(true) } else toast('这个页面里没有能直接改的文字')
  }

  async function saveEdits(silent = false) {
    const list = edits
    setEditing(false); setEdits([])
    if (!list.length) { if (!silent) bumpReload(); return }
    try {
      const r = await api.editSave(item.meta.id, pageFile, list)
      if (r.applied === 0) { toast('这些文字是页面脚本生成的，没法直接改，可以用「继续修改」交给 Agent 改'); bumpReload(); return }
      const msg = r.missed ? `已保存 ${r.applied} 处，${r.missed} 处是脚本生成的文字，没改动` : `已保存 ${r.applied} 处文字修改`
      toast(msg, r.undoToken ? { label: '撤销', run: async () => { if (await api.editUndo(r.undoToken!)) toast('已撤销') } } : undefined)
    } catch (err) {
      toast('保存失败：' + errText(err))
    }
  }

  function cancelEdits() {
    setEditing(false); setEdits([])
    bumpReload()
  }

  // 切走（换页面、关详情）时自动保存改字
  const editsRef = useRef(edits)
  editsRef.current = edits
  useEffect(() => () => { if (editsRef.current.length) void saveEdits(true) }, [item.meta.id, pageFile])

  async function copyCommentsToAgent() {
    if (!comments.length) return
    const prompt = await api.commentPrompt(item.meta.id, pageFile, item.meta.title)
    await api.copy(prompt)
    setCommentOn(false)
    setWaitingAgent(true)
    toast(`已复制 ${comments.length} 条评论，粘贴给 Agent 修改`)
  }

  useEffect(() => {
    if (!waitingAgent) return
    const id = item.meta.id
    let base = 0
    let stopped = false
    void api.prototypeMtime(id, pageFile).then((m) => { base = m })
    const timer = setInterval(async () => {
      const m = await api.prototypeMtime(id, pageFile).catch(() => 0)
      if (stopped || !base || !m || m <= base) return
      const n = toolState.current.comments.length
      await api.clearComments(id, pageFile)
      setComments([]); setWaitingAgent(false)
      toast(`Agent 已按 ${n} 条评论改好，评论已清除`)
    }, 1500)
    return () => { stopped = true; clearInterval(timer) }
  }, [waitingAgent, item.meta.id, pageFile])

  const iframeSrc = page?.exists ? `${page.url}?v=${encodeURIComponent(`${item.meta.updated ?? ''}-${reloadTick}`)}` : null

  // MARK: 交给 Agent

  async function copyAgent(kind: 'finish' | 'page' | 'handoff', okText: string, agent?: RecommendedAgent) {
    try {
      const prompt = await api.prototypeAgentPrompt(item.meta.id, kind, pageFile)
      await api.copy(prompt)
      void api.track('feat.copyAgent')
      if (agent) {
        void api.track('feat.design.agent')
        void api.track('btn.wait.agent')
        if (agent.url) await api.openExternal(agent.url).catch(() => {})
        toast(`已复制提示词，正在打开 ${agent.name}，粘贴即可`)
      } else {
        toast(okText)
      }
    } catch (err) {
      toast('复制失败：' + errText(err))
    }
  }

  async function reviseForAgent(text: string) {
    try {
      const res = await api.revisePrototype(item.meta.id, text)
      await api.copy(res.prompt)
      void api.track('feat.design.revise')
      onChanged(res.item)
      toast('已复制修改要求，粘贴给 Agent，改好后这里会自动刷新')
    } catch (err) {
      toast('复制失败：' + errText(err))
    }
  }

  async function reviseWithKey(text: string) {
    setBusy(true)
    try {
      const updated = await api.revisePrototypeWithKey(item.meta.id, pageFile, text)
      void api.track('feat.design.revise')
      onChanged(updated)
      bumpReload()
      toast('已按要求改好')
    } catch (err) {
      const msg = errText(err)
      toast(msg === 'NO_API_KEY' ? '还没填 API Key，先在设置里填写，或复制给 Agent' : '修改失败：' + msg)
    } finally {
      setBusy(false)
    }
  }

  async function importHTML(srcPath?: string) {
    try {
      const updated = await api.importPrototypeHTML(item.meta.id, pageFile, srcPath)
      if (!updated) return
      void api.track('feat.design.importHTML')
      onChanged(updated)
      bumpReload()
      toast(`已导入到设计「${item.meta.title}」`)
    } catch (err) {
      toast('导入失败：' + errText(err))
    }
  }

  async function cancelPending() {
    try {
      const r = await api.cancelPendingPage(item.meta.id, pageFile)
      if (r.kind === 'page') {
        const previous = r.previous
        setActiveFile(item.pages[0].file)
        onChanged()
        toast(`已移除等待写入的页面「${page.title}」`, {
          label: '撤销',
          run: async () => { onChanged(await api.setPrototypePages(item.meta.id, previous)); toast('已恢复') }
        })
      } else {
        onRemoved()
        toastUndoDelete('已移到' + (navigator.platform.includes('Mac') ? '废纸篓' : '回收站'), r.token, () => onChanged())
      }
    } catch (err) {
      toast('移除失败：' + errText(err))
    }
  }

  async function commitRename() {
    const t = renameText.trim()
    if (!t || t === item.meta.title) { setRenaming(false); return }
    try {
      onChanged(await api.renamePrototype(item.meta.id, t))
      setRenaming(false)
      toast('已重命名')
    } catch (err) {
      toast('重命名失败：' + errText(err))
    }
  }

  const showPageBar = item.hasHTML || item.pages.length > 1
  const addingPage = !page?.source && pageFile !== 'index.html'

  return (
    <div className="proto-stage">
      <div className="proto-tools-bar">
        {renaming ? (
          <>
            <input className="input" style={{ height: 28, padding: '0 8px', width: 240 }} value={renameText} autoFocus
              onChange={(e) => setRenameText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void commitRename(); if (e.key === 'Escape') setRenaming(false) }} />
            <Button tone="primary" className="sm" onClick={() => void commitRename()}>保存</Button>
            <Button tone="ghost" className="sm" onClick={() => setRenaming(false)}>取消</Button>
          </>
        ) : editing ? (
          <span className="tool-hint">{edits.length ? `已改 ${edits.length} 处` : '点页面上的文字直接改，回车确认'}</span>
        ) : commentOn ? (
          <span className="tool-hint">{comments.length ? `已有 ${comments.length} 条评论，继续点元素添加` : '点页面上的元素添加评论'}</span>
        ) : (
          <Tabs items={[{ value: 'preview', title: '页面' }, { value: 'source', title: page?.exists ? 'HTML 源码' : '需求提示词' }]}
            value={stage} onChange={(v) => setStage(v as 'preview' | 'source')} />
        )}
        <span className="spacer" />
        {editing ? (
          <>
            <Button tone="ghost" onClick={cancelEdits}>{edits.length ? '放弃修改' : '退出'}</Button>
            <Button tone="primary" onClick={() => void saveEdits()}><Icon name="check" size={13} /> {edits.length ? '保存' : '完成'}</Button>
          </>
        ) : (
          <>
            {page?.exists && (
              <>
                <IconTool icon="pen" title={commentOn ? '退出评论' : '评论：点页面元素添加评论'} on={commentOn}
                  onClick={() => { setStage('preview'); setCommentOn((v) => !v) }} />
                <IconTool icon="text" title="在预览里直接点文字修改并写回源码" onClick={() => void startEditing()} />
                {item.meta.platform !== 'web' && (
                  <IconTool icon="window" title={deviceFrame ? '去掉手机外框' : '套上手机外框'} on={deviceFrame} onClick={() => setDeviceFrame((v) => !v)} />
                )}
                <IconTool icon="external" title="在默认浏览器中打开" onClick={() => api.openPrototypeInBrowser(item.meta.id, pageFile).then((err) => { if (err) toast(err) })} />
              </>
            )}
            <IconTool icon="folder" title="打开设计文件夹" onClick={() => api.openPath(`prototypes/${item.meta.id}`).then((err) => { if (err) toast('打开失败：' + err) })} />
            <button type="button" className={'icon-tool' + (infoOpen ? ' on' : '')} title="设计信息" aria-label="设计信息" onClick={() => setInfoOpen(true)}>
              <svg className="icon" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 11v5" />
                <path d="M12 8h.01" />
              </svg>
            </button>
            <div className="pop-anchor">
              <IconTool icon="more" title="更多" onClick={() => setMenu(menu === 'more' ? null : 'more')} />
              {menu === 'more' && (
                <Popover onClose={() => setMenu(null)} width={160}>
                  <button className="menu-item" onClick={() => { setMenu(null); setRenameText(item.meta.title); setRenaming(true) }}>重命名</button>
                  <button className="menu-item danger" onClick={() => { setMenu(null); onDelete() }}>移到{navigator.platform.includes('Mac') ? '废纸篓' : '回收站'}</button>
                </Popover>
              )}
            </div>
            <span className="bar-divider" />
            {page?.exists && (
              <div className="pop-anchor">
                <Button tone="secondary" disabled={busy} onClick={() => setMenu(menu === 'revise' ? null : 'revise')}>
                  {busy ? '正在修改…' : '继续修改'}
                </Button>
                {menu === 'revise' && (
                  <RevisePopover aiReady={aiReady} onClose={() => setMenu(null)}
                    onAgent={(t) => { setMenu(null); void reviseForAgent(t) }}
                    onKey={(t) => { setMenu(null); void reviseWithKey(t) }} />
                )}
              </div>
            )}
            <Button tone="primary" onClick={() => void (item.hasHTML && page?.exists
              ? copyAgent('handoff', '已复制设计路径与说明，粘贴给 Agent 按此开发')
              : copyAgent(addingPage ? 'page' : 'finish', '已复制提示词，粘贴给 Agent，写好后这里会自动出现'))}
              title={item.hasHTML && page?.exists ? '复制设计路径与说明给 Agent 按此开发' : '复制设计生成提示词，粘贴给 Agent 写入 HTML'}>
              <Icon name="copy" size={13} /> 复制给 Agent
            </Button>
          </>
        )}
      </div>

      {showPageBar && (
        <div className="proto-pages-bar">
          <div className="page-chips">
            {item.pages.map((p) => (
              <button key={p.file} className={'page-chip' + (p.file === pageFile ? ' on' : '')} onClick={() => setActiveFile(p.file)}
                title={p.exists ? p.file : `${p.file}，还没写`}>
                <span className={'page-dot' + (p.exists ? ' ok' : '')} />{p.title}
              </button>
            ))}
          </div>
          <div className="pop-anchor">
            <Button tone="ghost" className="sm" onClick={() => setMenu(menu === 'addPage' ? null : 'addPage')}><Icon name="plus" size={12} /> 新增页面</Button>
            {menu === 'addPage' && (
              <AddPagePopover onClose={() => setMenu(null)} onSubmit={async (title, note) => {
                setMenu(null)
                try {
                  const r = await api.addPrototypePage(item.meta.id, title, note)
                  await api.copy(r.prompt)
                  onChanged(r.item)
                  setActiveFile(r.file)
                  toast('已复制新增页面的提示词，粘贴给 Agent')
                } catch (err) {
                  toast('新增失败：' + errText(err))
                }
              }} />
            )}
          </div>
        </div>
      )}

      {stage === 'source' && !editing ? (
        <pre className="code-view">{page?.exists ? (source ?? '读取中…') : item.promptText}</pre>
      ) : page?.exists && iframeSrc ? (
        <div className="proto-preview">
          {deviceFrame && item.meta.platform !== 'web' ? (
            <div className="proto-device-wrap">
              <div className="proto-device-frame">
                <div className="proto-status-bar" style={{ background: chrome.top, color: chrome.fg }}>
                  <span className="proto-status-time">9:41</span>
                  <div className="proto-status-icons">
                    <span className="proto-signal" aria-hidden="true">
                      <i style={{ height: 4.5 }} /><i style={{ height: 6.5 }} /><i style={{ height: 8.5 }} /><i style={{ height: 10.5 }} />
                    </span>
                    <svg className="proto-wifi" width="15" height="11" viewBox="0 0 15 11" aria-hidden="true">
                      <path d="M1 3.2a9.4 9.4 0 0 1 13 0" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                      <path d="M3.6 6a5.6 5.6 0 0 1 7.8 0" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                      <circle cx="7.5" cy="9.1" r="1.2" fill="currentColor" />
                    </svg>
                    <span className="proto-battery" aria-hidden="true">
                      <i style={{ width: '78%' }} />
                    </span>
                  </div>
                </div>
                <div className="proto-device-notch" />
                <iframe ref={frameRef} onLoad={() => renderComments(comments, commentOn)} className="iframe-frame" src={iframeSrc} title={item.meta.title} />
                <div className="proto-home-bar" style={{ background: chrome.bottom }}>
                  <span style={{ background: chrome.home }} />
                </div>
              </div>
            </div>
          ) : (
            <iframe ref={frameRef} onLoad={() => renderComments(comments, commentOn)} className="iframe-frame" src={iframeSrc} title={item.meta.title} />
          )}
          {(waitingAgent || comments.length > 0) && (
            <div className="comment-pill">
              {waitingAgent ? (
                <>
                  <span className="spinner" />
                  <span>等待 Agent 按评论修改，改好后自动清除评论</span>
                  <Button tone="ghost" className="sm" onClick={() => setWaitingAgent(false)}>不等了</Button>
                </>
              ) : (
                <>
                  <strong>{comments.length} 条评论</strong>
                  <Button tone="primary" className="sm" onClick={() => void copyCommentsToAgent()}><Icon name="copy" size={12} /> 复制评论给 Agent 修改</Button>
                  <Button tone="ghost" className="sm" onClick={async () => { await api.clearComments(item.meta.id, pageFile); setComments([]) }}>清空</Button>
                </>
              )}
            </div>
          )}
        </div>
      ) : (
        <WaitingPane item={item} page={page} addingPage={addingPage}
          onCopy={() => void copyAgent(addingPage ? 'page' : 'finish', '已复制提示词，粘贴给 Agent，写好后这里会自动出现')}
          onPickAgent={(agent) => void copyAgent(addingPage ? 'page' : 'finish', '已复制提示词', agent)}
          onImport={(p) => void importHTML(p)}
          onCancel={() => void cancelPending()}
          onOpenAgents={onOpenAgents} />
      )}

      {infoOpen && <DesignInfoModal item={item} root={root} onClose={() => setInfoOpen(false)} />}
    </div>
  )
}

/** 设计信息：名称、平台、风格、时间、每页状态、原始需求和可复制的设计目录 */
function formatDateTime(iso?: string): string {
  if (!iso) return '-'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '-'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function designDir(root: string, id: string): string {
  if (!root) return `prototypes/${id}`
  const sep = root.includes('\\') ? '\\' : '/'
  return `${root.replace(/[\\/]+$/, '')}${sep}prototypes${sep}${id}`
}

function DesignInfoModal({ item, root, onClose }: { item: ProtoItem; root: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const dir = designDir(root, item.meta.id)
  const requirement = item.promptText.trim()
  const summary = requirement.length > 260 ? `${requirement.slice(0, 260)}...` : requirement
  const written = item.pages.filter((p) => p.exists).length

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function copyDir() {
    try {
      await api.copy(dir)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      toast('复制失败，请重试')
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="design-info-panel" onClick={(e) => e.stopPropagation()}>
        <div className="design-info-head">
          <div>
            <div className="design-info-kicker">设计信息</div>
            <h3>{item.meta.title}</h3>
          </div>
          <button className="btn ghost icon" onClick={onClose} aria-label="关闭"><Icon name="close" size={14} /></button>
        </div>
        <div className="design-info-body">
          <div className="design-info-grid">
            <span>平台</span><strong>{platformTitle(item.meta.platform)}</strong>
            <span>风格</span><strong>{item.meta.styleName}{item.meta.styleSlug ? `（${item.meta.styleSlug}）` : ''}</strong>
            <span>创建时间</span><strong>{formatDateTime(item.meta.created)}</strong>
            <span>更新时间</span><strong>{formatDateTime(item.meta.updated)}</strong>
            {item.meta.writer && <><span>使用的 Agent</span><strong>{writerInfoLabel(item.meta.writer)}</strong></>}
            <span>页面</span><strong>{item.pages.length} 页，已写入 {written} 页</strong>
          </div>

          <div className="design-info-section">
            <div className="design-info-label">每页状态</div>
            <div className="design-info-pages">
              {item.pages.map((p) => (
                <div key={p.file} className="design-info-page">
                  <span className={'page-dot' + (p.exists ? ' ok' : '')} />
                  <span className="design-info-page-title">{p.title}</span>
                  <code>{p.file}</code>
                  <span className={'design-info-page-state' + (p.exists ? ' ok' : '')}>{p.exists ? '已写入' : '等待写入'}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="design-info-section">
            <div className="design-info-label">原始需求</div>
            {summary ? <p className="design-info-requirement">{summary}</p> : <p className="design-info-muted">没有记录需求</p>}
          </div>

          <div className="design-info-section">
            <div className="design-info-label">设计目录</div>
            <div className="design-info-path">
              <code>{dir}</code>
              <Button tone="secondary" className="sm" onClick={() => void copyDir()}>{copied ? '已复制' : '复制路径'}</Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/** 等待 Agent 写入：先说清楚下一步，3 分钟还没收到给出导入入口，30 分钟算超时 */
function WaitingPane({ item, page, addingPage, onCopy, onPickAgent, onImport, onCancel, onOpenAgents }: {
  item: ProtoItem
  page: ProtoPage
  addingPage: boolean
  onCopy: () => void
  onPickAgent: (agent: RecommendedAgent) => void
  onImport: (path?: string) => void
  onCancel: () => void
  onOpenAgents: () => void
}) {
  const [now, setNow] = useState(Date.now())
  const [dropping, setDropping] = useState(false)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(t)
  }, [])
  const since = new Date(item.meta.updated ?? item.meta.created ?? Date.now()).getTime()
  const waited = Math.max(0, now - since)
  const stuck = waited > STUCK_MS
  const timedOut = waited > TIMEOUT_MS
  const minutes = Math.floor(waited / 60000)
  const what = item.pages.length > 1 ? `「${page.title}」` : '设计'
  const othersWritten = item.pages.some((p) => p.file !== page.file && p.exists)
  const writer = writerShortName(item.meta.writer)

  return (
    <div className={'waiting-pane' + (dropping ? ' is-drop' : '')}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropping(true) } }}
      onDragLeave={() => setDropping(false)}
      onDrop={(e) => {
        e.preventDefault(); setDropping(false)
        const file = [...e.dataTransfer.files].find((f) => /\.html?$/i.test(f.name))
        const p = file ? api.getFilePath(file) : ''
        if (p) onImport(p); else toast('拖进来的不是 HTML 文件')
      }}>
      <div className="waiting-head">
        {timedOut ? <Icon name="close" size={18} /> : <span className="spinner lg" />}
        <div className="waiting-title">{timedOut ? `等了 ${minutes} 分钟还没写入${what}` : writer ? `等待 ${writer} 写入${what}` : `等待 Agent 写入${what}`}</div>
        <div className="waiting-sub">
          {timedOut
            ? '可以重新复制提示词交给 Agent，或者移除'
            : item.meta.writer === 'api'
              ? '正在用你配置的 Key 生成，写好之后这里会自动出现'
              : item.meta.writer === 'mcp'
                ? 'MCP 里的 Agent 正在写，写好之后这里会自动出现'
                : addingPage ? '把提示词交给 Agent，写好后这一页会自动出现' : '把提示词复制给 Claude Code、Codex 等 Agent，写好后这里会自动出现'}
        </div>
        {stuck && !timedOut && <div className="waiting-sub">还没收到？Agent 可能写到了别处，可以把做好的 HTML 导入或拖进来</div>}
      </div>
      <div className="waiting-actions">
        <Button tone="primary" onClick={onCopy}><Icon name="copy" size={13} /> {timedOut ? '重新复制提示词' : '复制提示词'}</Button>
        {stuck && <Button tone="secondary" onClick={() => onImport()}><Icon name="arrowDown" size={13} /> 导入 HTML</Button>}
        {stuck && !timedOut && <Button tone="ghost" onClick={onOpenAgents}>接入 Agent</Button>}
      </div>

      <div className="agent-recommend">
        <div className="agent-recommend-title"><span />推荐在这些 Agent 里使用<span /></div>
        <div className="agent-recommend-grid">
          {RECOMMENDED_AGENTS.map((agent) => (
            <button key={agent.id} type="button" className="agent-recommend-item" onClick={() => onPickAgent(agent)}
              title={agent.url ? `复制提示词并打开 ${agent.name}` : `复制提示词，打开 ${agent.name} 粘贴即可`}>
              <span className="agent-recommend-copy">
                <strong>{agent.name}</strong>
                <small>{agent.description}</small>
              </span>
              {agent.url && <span className="agent-recommend-open">打开 <Icon name="external" size={10} /></span>}
            </button>
          ))}
        </div>
      </div>

      <button className={'text-link' + (timedOut ? ' danger' : '')} onClick={onCancel}
        title={othersWritten ? '只移除这一页，其他页面保留' : '整个设计移到废纸篓，可以撤销'}>
        {timedOut ? '移除' : '取消等待并移除'}
      </button>
    </div>
  )
}

function IconTool({ icon, title, onClick, on }: { icon: string; title: string; onClick: () => void; on?: boolean }) {
  return (
    <button type="button" className={'icon-tool' + (on ? ' on' : '')} title={title} aria-label={title} onClick={onClick}>
      <Icon name={icon} size={14} />
    </button>
  )
}

function Popover({ children, onClose, width = 340, style }: { children: React.ReactNode; onClose: () => void; width?: number; style?: React.CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose() }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    const t = setTimeout(() => document.addEventListener('mousedown', onDown), 0)
    window.addEventListener('keydown', onKey, true)
    return () => { clearTimeout(t); document.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey, true) }
  }, [onClose])
  return <div ref={ref} className="popover" style={{ width, ...style }}>{children}</div>
}

function RevisePopover({ aiReady, onClose, onAgent, onKey }: { aiReady: boolean; onClose: () => void; onAgent: (t: string) => void; onKey: (t: string) => void }) {
  const [text, setText] = useState('')
  const empty = !text.trim()
  return (
    <Popover onClose={onClose} width={360}>
      <div className="popover-title">一句话继续修改设计</div>
      <input className="input" autoFocus value={text} onChange={(e) => setText(e.target.value)}
        placeholder="例如：增加按日期筛选、把状态列改成胶囊标签…"
        onKeyDown={(e) => { if (e.key === 'Enter' && !empty) { if (aiReady) onKey(text.trim()); else onAgent(text.trim()) } }} />
      <div className="popover-actions">
        <Button tone={aiReady ? 'secondary' : 'primary'} disabled={empty} onClick={() => onAgent(text.trim())}><Icon name="copy" size={12} /> 复制给 Agent</Button>
        {aiReady && <Button tone="primary" disabled={empty} onClick={() => onKey(text.trim())}><Icon name="sparkles" size={12} /> 用 Key 修改</Button>}
      </div>
    </Popover>
  )
}

function AddPagePopover({ onClose, onSubmit }: { onClose: () => void; onSubmit: (title: string, note: string) => void }) {
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  return (
    <Popover onClose={onClose} width={340}>
      <div className="popover-title">在这个设计上新增一页</div>
      <input className="input" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="页面名称，比如「批量导出」" />
      <textarea className="textarea" style={{ minHeight: 70 }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="这一页要做什么" />
      <div className="popover-actions">
        <Button tone="primary" disabled={!title.trim()} onClick={() => onSubmit(title.trim(), note.trim())}><Icon name="copy" size={12} /> 交给 Agent</Button>
      </div>
    </Popover>
  )
}

/* ---------------- 新建设计：平台、风格 Skill、需求、参考，复制给 Agent 或用自己的 Key 生成 ---------------- */

function NewPrototype({ styles, favorites, root, onPaywall, onCreated, onGoStyleLibrary, onOpenSettings }: {
  styles: StyleCard[]
  favorites: string[]
  root: string
  onPaywall: (trigger: 'prototype') => void
  onCreated: (item: ProtoItem) => void
  onGoStyleLibrary: (platform: Platform) => void
  onOpenSettings: () => void
}) {
  const [requirement, setRequirementState] = useState(newDraft.requirement)
  const [title, setTitle] = useState(newDraft.title)
  const [platform, setPlatformState] = useState<Platform>(newDraft.platform)
  const [styleSlug, setStyleSlug] = useState(newDraft.styleSlug)
  const [refs, setRefs] = useState<CreateRef[]>([])
  const [elements, setElements] = useState<ElementItem[]>([])
  const [mix, setMix] = useState<StyleMix>(() => newDraft.mix ?? createStyleMix())
  const [mixOpen, setMixOpen] = useState(newDraft.mixOpen)
  const [busy, setBusy] = useState<'agent' | 'key' | null>(null)
  const [aiReady, setAiReady] = useState(false)
  const [dropping, setDropping] = useState(false)
  const reqRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    Object.assign(newDraft, { requirement, title, platform, styleSlug, mix, mixOpen })
  }, [requirement, title, platform, styleSlug, mix, mixOpen])
  useEffect(() => {
    api.createRefs().then(setRefs).catch(() => {})
    api.aiConfigured().then(setAiReady).catch(() => {})
    // 混搭按元素里挑图标、组件、动效，和风格卡一起构成可选项
    api.elements().then(setElements).catch(() => setElements([]))
  }, [])

  // 风格 Skill 来自我的风格：自己提取的加上在风格库收藏的
  const myStyles = useMemo(() => styles.filter((s) => !s.meta.isBuiltIn || favorites.includes(s.meta.slug)), [styles, favorites])
  const platformStyles = myStyles.filter((s) => (s.meta.platform || 'web') === platform)
  const selectedStyle = myStyles.find((s) => s.meta.slug === styleSlug) ?? null

  // 换平台时，当前风格不是这个平台的就换成这个平台的第一张
  useEffect(() => {
    const cur = myStyles.find((s) => s.meta.slug === styleSlug)
    if (cur && (cur.meta.platform || 'web') === platform) return
    const match = myStyles.find((s) => (s.meta.platform || 'web') === platform)
    if (match) setStyleSlug(match.meta.slug)
  }, [platform, myStyles])

  const setRequirement = (v: string) => {
    setRequirementState(v)
    // 示例自带名称；改过需求内容后名称回到按第一句自动起
    if (title && !EXAMPLES.some((ex) => ex.prompt === v)) setTitle('')
  }

  const finalTitle = title.trim() || deriveTitle(requirement) || '新设计'

  /** 混搭的中文说明：调 stylemix.buildPromptSnippet 生成，附在 prompt.md 的需求之后 */
  function buildMixNote(): string {
    if (isEmptyMix(mix)) return ''
    const cards: MixStyleCard[] = styles.map((card) => ({
      meta: { slug: card.meta.slug, name: card.meta.name },
      designMD: card.designMD,
      designPath: joinRoot(root, `styles/${card.meta.slug}/DESIGN.md`),
      referenceHTML: dataUrlToPath(root, card.displayUrl) ?? dataUrlToPath(root, card.previewUrl) ?? undefined
    }))
    const mixElements: MixDesignElement[] = elements.map((el) => ({
      slug: el.slug,
      kind: el.kind,
      name: el.name,
      summary: el.summary,
      specBody: el.elementMD
    }))
    // 用自己的 Key 生成时模型读不到本地文件，把规范正文一起带上
    return buildPromptSnippet(mix, cards, { elements: mixElements, fullText: true })
  }

  function checkReady(): boolean {
    if (!requirement.trim()) {
      reqRef.current?.focus()
      toast('先写一句需求，比如：会员中心，展示等级、积分和权益')
      return false
    }
    if (!selectedStyle) {
      toast(`先选一个风格 Skill，我的风格里还没有${platformTitle(platform)}风格的话，去风格库收藏一个`)
      return false
    }
    return true
  }

  function resetForm() {
    setRequirementState('')
    setTitle('')
    setRefs([])
  }

  async function createForAgent() {
    if (!checkReady() || busy) return
    void api.track('btn.create.copyAgent')
    setBusy('agent')
    try {
      const mixNote = buildMixNote()
      const item = await api.createPrototype({
        title: finalTitle, platform, styleSlug: selectedStyle!.meta.slug, requirement,
        refs: refs.map((r) => r.id),
        ...(mixNote ? { mixNote } : {})
      })
      void api.track('feat.design.agent')
      await api.copy(item.promptText)
      resetForm()
      onCreated(item)
      toast('已复制提示词，粘贴给 Agent，写好后这里会自动出现')
    } catch (err) {
      const msg = errText(err)
      if (msg.includes('PAYWALL_REQUIRED')) onPaywall('prototype')
      else toast('创建设计失败：' + msg)
    } finally {
      setBusy(null)
    }
  }

  async function createWithKey() {
    if (!checkReady() || busy) return
    void api.track('btn.create.useKey')
    setBusy('key')
    try {
      const mixNote = buildMixNote()
      const { item, error } = await api.generatePrototype({
        title: finalTitle, platform, styleSlug: selectedStyle!.meta.slug, requirement,
        refs: refs.map((r) => r.id),
        ...(mixNote ? { mixNote } : {}),
        // 记下是 App 内用 Key 生成的，等待页显示「等待 API 写入」
        writer: 'api'
      })
      if (!error) void api.track('feat.design.key')
      resetForm()
      onCreated(item)
      if (error) toast('生成失败：' + (error === 'NO_API_KEY' ? '还没填 API Key' : error) + '。设计已建好，可以复制提示词交给 Agent')
      else toast('已生成设计')
    } catch (err) {
      const msg = errText(err)
      if (msg.includes('PAYWALL_REQUIRED')) onPaywall('prototype')
      else toast('生成失败：' + msg)
    } finally {
      setBusy(null)
    }
  }

  // ⌘/Ctrl + 回车：创建并复制给 Agent
  const createRef = useRef(createForAgent)
  createRef.current = createForAgent
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); void createRef.current() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // 复制截图后粘贴直接加成参考；剪贴板是文字就照常粘贴到需求框
  async function onPaste(e: React.ClipboardEvent) {
    if (![...e.clipboardData.items].some((i) => i.type.startsWith('image/'))) return
    e.preventDefault()
    const next = await api.pasteCreateRef().catch(() => null)
    if (next) { setRefs(next); toast('已加入参考截图') }
  }

  async function importLocal(srcPath?: string) {
    const r = await api.importDesignLocal(srcPath).catch((err) => { toast('导入失败：' + errText(err)); return null })
    if (!r) return
    if (r.kind === 'design') {
      onCreated(r.item)
      toast('已导入成一份设计')
    } else {
      setRequirement(r.text)
      toast('已把文件内容填进需求')
    }
  }

  async function onDrop(e: React.DragEvent) {
    e.preventDefault()
    setDropping(false)
    const paths = [...e.dataTransfer.files].map((f) => api.getFilePath(f)).filter(Boolean)
    if (!paths.length) return
    const html = paths.filter((p) => /\.html?$/i.test(p))
    const md = paths.find((p) => /\.(md|markdown|txt)$/i.test(p))
    const images = paths.filter((p) => /\.(png|jpe?g|webp|gif)$/i.test(p))
    if (images.length) { setRefs(await api.addCreateRefPaths(images)); toast(`已加入 ${images.length} 张参考图`) }
    if (md) void importLocal(md)
    if (html.length) void importLocal(html[0])
  }

  return (
    <div className={'form form-wide create-form' + (dropping ? ' is-dragging' : '')} onPaste={onPaste}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropping(true) } }}
      onDragLeave={() => setDropping(false)} onDrop={onDrop}>
      <div className="flow-head">
        <div>
          <h2>按选择的 Skill 风格，输出你的设计</h2>
          <p className="hint-line">推荐用 Agent 来制作</p>
        </div>
        <Button tone="ghost" onClick={() => void importLocal()} title="HTML 直接存成一份设计，Markdown 填进需求。也可以把文件拖进来">
          <Icon name="arrowDown" size={13} /> 导入本地文件
        </Button>
      </div>
      <FlowSteps steps={CREATE_STEPS} />

      <div className="field">
        <label className="label">平台</label>
        <PlatformPicker value={platform} onChange={setPlatformState} />
      </div>

      <div className="field">
        <div className="picker-head">
          <label className="label">风格 Skill</label>
          <span className="hint-line">来自我的风格 · {platformStyles.length} 张</span>
        </div>
        {platformStyles.length === 0 ? (
          <div className="inline-note">
            <span>我的风格里还没有{platformTitle(platform)}风格</span>
            <Button tone="ghost" className="sm" onClick={() => onGoStyleLibrary(platform)}><Icon name="bookmark" size={12} /> 去风格库收藏</Button>
          </div>
        ) : (
          <div className={'style-pick-grid ' + (platform === 'web' ? 'is-web' : 'is-app')}>
            {platformStyles.map((s) => (
              <StylePickTile key={s.meta.slug} card={s} selected={s.meta.slug === styleSlug} onSelect={() => setStyleSlug(s.meta.slug)} />
            ))}
          </div>
        )}
      </div>

      <StyleMixPanel
        mix={mix}
        onChange={setMix}
        open={mixOpen}
        setOpen={setMixOpen}
        styles={styles}
        elements={elements}
        mainSlug={selectedStyle?.meta.slug ?? ''}
      />

      <div className="field">
        <div className="picker-head">
          <label className="label">需求</label>
          <span className="hint-line">名称按第一句自动起</span>
        </div>
        <textarea
          ref={reqRef}
          className="textarea"
          style={{ minHeight: 140 }}
          value={requirement}
          onChange={(e) => setRequirement(e.target.value)}
          placeholder={'描述你要的页面：给谁用，页面上放哪些内容，点了会发生什么。\n例如：会员中心，展示等级、积分和权益，点权益卡片弹出详情。'}
        />
        <div className="example-chips">
          <span className="hint-line">试试</span>
          {EXAMPLES.map((ex) => (
            <button key={ex.label} type="button" className="example-chip"
              onClick={() => { setPlatformState(ex.platform); setRequirementState(ex.prompt); setTitle(ex.label) }}>
              {ex.label}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <div className="picker-head">
          <label className="label">参考</label>
          <span className="hint-line">可选 · 截图或 HTML，{navigator.platform.includes('Mac') ? '⌘V' : 'Ctrl+V'} 粘贴截图</span>
        </div>
        <div className="ref-row">
          {refs.map((r) => (
            <div key={r.id} className="ref-thumb" title={r.name}>
              {r.isHTML ? <div className="ref-html"><Icon name="code" size={14} /><span>{r.name}</span></div> : <img src={r.url} alt="" />}
              <button className="ref-remove" aria-label="移除" onClick={async () => setRefs(await api.removeCreateRef(r.id))}><Icon name="close" size={10} /></button>
            </div>
          ))}
          <button type="button" className="ref-add" onClick={async () => setRefs(await api.pickCreateRefs())}>
            <Icon name="plus" size={14} /><span>添加</span>
          </button>
        </div>
      </div>

      <div className="create-actions">
        <Button tone="primary" className="wide" disabled={!!busy} onClick={() => void createForAgent()}
          title={navigator.platform.includes('Mac') ? '⌘ 回车' : 'Ctrl+回车'}>
          <Icon name="copy" size={13} /> {busy === 'agent' ? '正在创建…' : '创建并复制提示词给 Agent'}
        </Button>
        {aiReady ? (
          <Button tone="secondary" className="wide" disabled={!!busy} onClick={() => void createWithKey()}>
            {busy === 'key' ? <><span className="spinner" /> 正在生成…</> : <><Icon name="sparkles" size={13} /> 用我的 Key 生成</>}
          </Button>
        ) : (
          <button type="button" className="text-link" onClick={onOpenSettings}>填入 API Key 后可直接在 App 内生成</button>
        )}
      </div>
    </div>
  )
}

/* ---------------- 新建设计：混搭（配色、字体、图标、组件、动效、局部） ---------------- */

/** 图标、组件、动效从元素库挑；配色、字体、局部从别的风格 Skill 挑 */
const MIX_ELEMENT_KIND: Partial<Record<MixPart, string>> = { icon: 'icon', component: 'comp', motion: 'motion' }

function mixRefName(ref: string, styles: StyleCard[], elements: ElementItem[]): string | null {
  if (ref.startsWith('style:')) return styles.find((s) => s.meta.slug === ref.slice(6))?.meta.name ?? null
  if (ref.startsWith('element:')) return elements.find((el) => el.slug === ref.slice(8))?.name ?? null
  return null
}

const MIX_LABEL_STYLE: React.CSSProperties = { width: 34, flex: '0 0 auto', fontSize: 11.5, fontWeight: 600, color: 'var(--secondary)' }

function StyleMixPanel({ mix, onChange, open, setOpen, styles, elements, mainSlug }: {
  mix: StyleMix
  onChange: (next: StyleMix) => void
  open: boolean
  setOpen: (open: boolean) => void
  styles: StyleCard[]
  elements: ElementItem[]
  mainSlug: string
}) {
  const [picker, setPicker] = useState<MixPart | 'local' | null>(null)
  const mixed = !isEmptyMix(mix)
  const styleChoices = styles.filter((s) => s.meta.slug !== mainSlug)
  const localCard = localStyleCard(mix, styles)
  const closePicker = () => setPicker(null)

  return (
    <div style={{ background: 'var(--well)', borderRadius: 10, padding: '4px 11px', display: 'flex', flexDirection: 'column' }}>
      <button type="button" aria-expanded={open}
        style={{ appearance: 'none', border: 0, background: 'transparent', display: 'flex', alignItems: 'center', gap: 8, height: 34, padding: 0, cursor: 'pointer', textAlign: 'left', color: 'var(--text)', font: 'inherit' }}
        onClick={() => setOpen(!open)}>
        <span style={{ display: 'inline-flex', color: 'var(--secondary)' }}><Icon name="layers" size={12} /></span>
        <span style={{ fontSize: 12, fontWeight: 600, flex: '0 0 auto' }}>混搭</span>
        <span style={{ fontSize: 11.5, color: mixed ? 'var(--accent)' : 'var(--tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
          {mixed ? mixSummary(mix, styles, elements) : '可选：配色、字体、图标、组件、动效换成别的风格或元素'}
        </span>
        <span style={{ flex: 1 }} />
        <span style={{ display: 'inline-flex', color: 'var(--tertiary)', transform: open ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform .15s' }}>
          <Icon name="chevronDown" size={10} />
        </span>
      </button>

      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7, paddingTop: 2, paddingBottom: 11 }}>
          {MIX_PARTS.map((info) => {
            const refs = mixRefs(mix, info.part)
            const kind = MIX_ELEMENT_KIND[info.part]
            const options = kind
              ? elements.filter((el) => el.kind === kind).map((el) => ({ ref: `element:${el.slug}`, name: el.name }))
              : styleChoices.map((s) => ({ ref: `style:${s.meta.slug}`, name: s.meta.name }))
            return (
              <div key={info.part} style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minHeight: 24 }}>
                <span style={MIX_LABEL_STYLE}>{info.title}</span>
                {refs.length === 0 ? (
                  <span style={{ fontSize: 11.5, color: 'var(--tertiary)' }}>跟主风格</span>
                ) : refs.map((ref) => (
                  <span key={ref} style={{
                    display: 'inline-flex', alignItems: 'center', gap: 4, height: 22, padding: '0 7px',
                    borderRadius: 999, background: 'var(--panel)', border: '1px solid var(--border)', fontSize: 11
                  }}>
                    {mixRefName(ref, styles, elements) ?? ref}
                    <button type="button" aria-label={`移除${info.title}来源`} title="移除"
                      style={{ appearance: 'none', border: 0, background: 'transparent', padding: 0, cursor: 'pointer', color: 'var(--tertiary)', display: 'inline-flex' }}
                      onClick={() => onChange(togglePart(mix, info.part, ref))}>
                      <Icon name="close" size={9} />
                    </button>
                  </span>
                ))}
                <span style={{ flex: 1 }} />
                <div className="pop-anchor">
                  <button type="button" className="text-link" style={{ fontWeight: 600, color: 'var(--secondary)' }}
                    onClick={() => setPicker(picker === info.part ? null : info.part)}>
                    {refs.length ? '更换' : '选择'}
                  </button>
                  {picker === info.part && (
                    <Popover onClose={closePicker} width={250} style={{ left: 0, right: 'auto', maxHeight: 300, overflowY: 'auto', padding: 6 }}>
                      <div className="hint-line" style={{ padding: '4px 8px' }}>{kind ? `元素库 · ${info.title}` : '别的风格 Skill'}</div>
                      {options.length === 0 ? (
                        <div className="hint-line" style={{ padding: '4px 8px' }}>{kind ? '元素库里还没有这类元素' : '没有别的风格可选'}</div>
                      ) : options.map((opt) => {
                        const selected = refs.includes(opt.ref)
                        return (
                          <button key={opt.ref} type="button" className="menu-item"
                            style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%' }}
                            onClick={() => onChange(togglePart(mix, info.part, opt.ref))}>
                            <span style={{ width: 13, display: 'inline-flex', color: 'var(--accent)' }}>{selected ? <Icon name="check" size={11} /> : null}</span>
                            <span style={{ flex: 1, textAlign: 'left' }}>{opt.name}</span>
                            {info.multiple && selected && <span className="badge">已选</span>}
                          </button>
                        )
                      })}
                      {refs.length > 0 && (
                        <button type="button" className="menu-item" style={{ color: 'var(--tertiary)' }}
                          onClick={() => { onChange(setPart(mix, info.part, [])); closePicker() }}>
                          清空这一项
                        </button>
                      )}
                    </Popover>
                  )}
                </div>
              </div>
            )
          })}

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minHeight: 24 }}>
            <span style={MIX_LABEL_STYLE}>局部</span>
            <input className="input" value={mix.localArea}
              onChange={(e) => onChange({ ...mix, localArea: e.target.value })}
              placeholder="哪一块，例如侧边栏和顶部导航"
              style={{ height: 26, flex: '1 1 180px', minWidth: 120, fontSize: 11.5, padding: '0 8px' }} />
            <span style={{ fontSize: 11.5, color: 'var(--secondary)' }}>用</span>
            <div className="pop-anchor">
              <button type="button" className="text-link" style={{ fontWeight: 600 }}
                onClick={() => setPicker(picker === 'local' ? null : 'local')}>
                {localCard?.meta.name ?? '选风格'}
              </button>
              {picker === 'local' && (
                <Popover onClose={closePicker} width={250} style={{ left: 0, right: 'auto', maxHeight: 300, overflowY: 'auto', padding: 6 }}>
                  <button type="button" className="menu-item" style={{ width: '100%', textAlign: 'left' }}
                    onClick={() => { onChange({ ...mix, localStyle: null }); closePicker() }}>
                    不用
                  </button>
                  <div className="hint-line" style={{ padding: '4px 8px' }}>这一块改用哪套风格</div>
                  {styleChoices.map((s) => (
                    <button key={s.meta.slug} type="button" className="menu-item"
                      style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%' }}
                      onClick={() => { onChange({ ...mix, localStyle: s.meta.slug }); closePicker() }}>
                      <span style={{ width: 13, display: 'inline-flex', color: 'var(--accent)' }}>{mix.localStyle === s.meta.slug ? <Icon name="check" size={11} /> : null}</span>
                      {s.meta.name}
                    </button>
                  ))}
                </Popover>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingTop: 2 }}>
            <span className="hint-line" style={{ flex: 1 }}>生成时只替换选了的部分，其余按主风格</span>
            {mixed && (
              <button type="button" className="text-link" onClick={() => { onChange(createStyleMix()); closePicker() }}>清空</button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/** 选风格：截图本身就是卡片，下面只写名称；选中时左上角一个勾（和原生版一样） */
function StylePickTile({ card, selected, onSelect }: { card: StyleCard; selected: boolean; onSelect: () => void }) {
  return (
    <button type="button" className={'pick-cover-card' + (selected ? ' on' : '')} onClick={onSelect} title={card.meta.name}>
      <StyleCover card={card}>
        {selected && <span className="pick-cover-check"><Icon name="check" size={10} /></span>}
      </StyleCover>
      <span className="pick-cover-name">{card.meta.name}</span>
    </button>
  )
}

function FlowSteps({ steps }: { steps: string[] }) {
  return (
    <ol className="flow-steps">
      {steps.map((s, i) => <li key={s}><span className="flow-step-num">{i + 1}</span>{s}</li>)}
    </ol>
  )
}

function PlatformPicker({ value, onChange }: { value: Platform; onChange: (p: Platform) => void }) {
  return (
    <div className="seg-pills" role="radiogroup" aria-label="平台">
      {PLATFORMS.map((p) => (
        <button key={p.value} type="button" className={'seg-pill' + (value === p.value ? ' on' : '')} onClick={() => onChange(p.value)}>
          {p.label}
        </button>
      ))}
    </div>
  )
}

/* ---------------- 复刻页面：收集一个产品的多个页面，交给 Agent 1:1 复刻成多页设计 ---------------- */

function ForkPanel({ onPaywall, onCreated }: {
  onPaywall: (trigger: 'prototype') => void
  onCreated: (item: ProtoItem) => void
}) {
  const [urlInput, setUrlInput] = useState(forkDraft.url)
  const [sources, setSources] = useState<ForkStaged[]>([])
  const [name, setName] = useState(forkDraft.name)
  const [platform, setPlatform] = useState<Platform>(forkDraft.platform)
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => { Object.assign(forkDraft, { url: urlInput, name, platform }) }, [urlInput, name, platform])

  // 收集的页面在主进程的 .fork-staging 里，浏览器窗口里加的页面会推过来
  useEffect(() => {
    api.forkStaged().then(setSources).catch(() => {})
    let prev = -1
    return api.onForkStaged((list) => {
      if (prev >= 0 && list.length > prev) toast(`已加入第 ${list.length} 页「${list[list.length - 1].title}」`)
      prev = list.length
      setSources(list)
    })
  }, [])

  function openBrowser() {
    let s = urlInput.trim()
    if (!s) s = 'https://'
    else if (!s.includes('://')) s = 'https://' + s
    void api.forkOpenBrowser(s)
  }

  async function addFiles(kind: 'image' | 'html') {
    const r = await api.forkPickFiles(kind)
    setSources(r.list)
    if (r.added) toast(`已加入 ${r.added} 页`)
  }

  async function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setDragging(false)
    const paths = [...e.dataTransfer.files].map((f) => api.getFilePath(f)).filter(Boolean)
    if (!paths.length) return
    const r = await api.forkReadPaths(paths)
    setSources(r.list)
    toast(r.added ? `已加入 ${r.added} 页` : '只能加截图（PNG、JPG、WebP）或 HTML 文件')
  }

  async function move(idx: number, delta: number) {
    const target = idx + delta
    if (target < 0 || target >= sources.length) return
    const next = [...sources]
    ;[next[idx], next[target]] = [next[target], next[idx]]
    setSources(next)
    setSources(await api.forkUpdate(next.map((s) => ({ id: s.id, title: s.title }))))
  }

  function rename(id: string, title: string) {
    setSources((prev) => prev.map((s) => s.id === id ? { ...s, title } : s))
  }

  async function commitTitles() {
    if (sources.some((s) => !s.title.trim())) return
    await api.forkUpdate(sources.map((s) => ({ id: s.id, title: s.title.trim() })))
  }

  async function remove(id: string) {
    setSources(await api.forkRemove(id))
  }

  const allHtml = sources.length > 0 && sources.every((s) => s.kind === 'html')

  async function startFork() {
    if (sources.length === 0) {
      toast('先打开网页加入要复刻的页面，或添加截图、HTML')
      return
    }
    void api.track('btn.fork.start')
    setBusy(true)
    try {
      await commitTitles()
      const item = await api.createForkPrototype({ title: name.trim(), platform })
      void api.track('feat.design.fork')
      const pending = item.pages.some((p) => !p.exists)
      if (pending) await api.copy(await api.prototypeAgentPrompt(item.meta.id, 'finish'))
      setName('')
      setUrlInput('')
      onCreated(item)
      toast(pending
        ? '已复制复刻提示词，粘贴给 Agent。复刻页面依赖模型的编码能力，请选择编码旗舰模型'
        : `已加入我的设计（${item.pages.length} 页）`)
    } catch (err) {
      const msg = errText(err)
      if (msg.includes('PAYWALL_REQUIRED')) onPaywall('prototype')
      else toast('新建复刻失败：' + msg)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className={'form form-wide fork-form' + (dragging ? ' is-dragging' : '')}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragging(true) } }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      <div className="flow-head">
        <div>
          <h2>把现成产品 1:1 复刻成你的设计</h2>
          <p className="hint-line">复刻的页面会保存到我的设计，可以在上面继续加页面。</p>
        </div>
      </div>
      <FlowSteps steps={FORK_STEPS} />

      <div className={'fork-source-box card' + (dragging ? ' is-drop-active' : '')}>
        <div className="fork-url-row">
          <div className="fork-url-input">
            <Icon name="globe" size={14} />
            <input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') openBrowser() }}
              placeholder="粘贴网址，逛到哪页就加哪页"
            />
          </div>
          <Button tone="primary" onClick={openBrowser}>打开网页</Button>
        </div>
        <div className="fork-tools-row">
          <Button onClick={() => void addFiles('image')}><Icon name="image" size={13} /> 添加截图</Button>
          <Button onClick={() => void addFiles('html')}><Icon name="code" size={13} /> 添加 HTML</Button>
          <span className="hint-line" style={{ marginLeft: 'auto' }}>也可以把文件拖进来</span>
        </div>
      </div>

      {sources.length > 0 && (
        <div className="field">
          <label className="label">已收集 {sources.length} 页</label>
          <div className="fork-list card">
            {sources.map((s, idx) => (
              <div key={s.id} className="fork-row">
                <span className="fork-idx">{idx + 1}</span>
                <div className="fork-thumb">
                  {s.shotUrl ? <img src={s.shotUrl} alt="" /> : <Icon name="code" size={15} />}
                </div>
                <div className="fork-meta">
                  <input className="fork-title-input" value={s.title} placeholder="页面名称"
                    onChange={(e) => rename(s.id, e.target.value)} onBlur={() => void commitTitles()}
                    onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
                  <div className="fork-sub">{s.url || (s.kind === 'html' ? 'HTML' : '截图')}</div>
                </div>
                <div className="fork-row-actions">
                  <button type="button" className="btn ghost icon sm" disabled={idx === 0} onClick={() => void move(idx, -1)} aria-label="上移" title="上移"><Icon name="arrowUp" size={12} /></button>
                  <button type="button" className="btn ghost icon sm" disabled={idx === sources.length - 1} onClick={() => void move(idx, 1)} aria-label="下移" title="下移"><Icon name="arrowDown" size={12} /></button>
                  <button type="button" className="btn ghost icon sm" onClick={() => void remove(s.id)} aria-label="移除" title="移除"><Icon name="trash" size={12} /></button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="fork-name-row">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="设计名称（可不填）" />
        <PlatformPicker value={platform} onChange={setPlatform} />
      </div>

      <Button tone="primary" className="wide" disabled={busy} onClick={() => void startFork()}>
        {busy ? '正在创建…' : allHtml
          ? <><Icon name="arrowDown" size={13} /> 加入我的设计（{sources.length} 页）</>
          : <><Icon name="copy" size={13} /> {sources.length ? `创建并复制提示词给 Agent（${sources.length} 页）` : '创建并复制提示词给 Agent'}</>}
      </Button>
    </div>
  )
}

function deriveTitle(requirement: string): string {
  const first = requirement.trim().split(/[。\n，,：:]/)[0] ?? ''
  return first.replace(/^(帮我|请|想|要|做一?个|来一?个)\s*/g, '').slice(0, 18)
}
