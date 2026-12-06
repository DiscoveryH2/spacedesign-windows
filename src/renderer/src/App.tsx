import React, { useCallback, useEffect, useMemo, useState } from 'react'
import type { AgentItem, BootInfo, EntitlementState, StyleCard, UpdateState } from '@shared/types'
import { api } from './api'
import { Featured, type Section } from './pages/Featured'
import { StylesWorkspace, type StyleMode } from './pages/Styles'
import { DesignPage, type DesignMode } from './pages/Design'
import { DocsPage } from './pages/Docs'
import { AgentsPage } from './pages/Agents'
import { SettingsPage } from './pages/Settings'
import { PaywallModal, type PaywallTrigger } from './components/PaywallModal'
import { Icon, ToastView } from './components/ui'

type Page = 'featured' | 'styles' | 'design' | 'docs' | 'agents' | 'settings'
type NavGroupKey = 'featured' | 'styles' | 'design' | 'docs'

const SECTIONS: Array<{ key: Section; title: string; icon: string }> = [
  { key: 'inspirations', title: '灵感库', icon: 'lightbulb' },
  { key: 'styles', title: '风格库', icon: 'palette' },
  { key: 'elements', title: '元素库', icon: 'layers' },
  { key: 'skills', title: 'Skill 库', icon: 'book' },
  { key: 'tools', title: '工具库', icon: 'wrench' }
]

type AgentDot = 'connected' | 'broken' | 'none'
const AGENT_DOT_TITLE: Record<AgentDot, string> = { connected: '已接入', broken: '配置需要修复', none: '未接入' }

/** 侧栏分组：点标题进入第一项，折叠箭头单独一个按钮，悬停或已折叠时才出现 */
function NavGroup({ title, icon, collapsed, folded, onTitle, onFold, children }: {
  title: string
  icon: string
  collapsed: boolean
  folded: boolean
  onTitle: () => void
  onFold: () => void
  children: React.ReactNode
}) {
  return (
    <div className="nav-group">
      {!collapsed && (
        <div className={'nav-label' + (folded ? ' is-folded' : '')}>
          <button type="button" className="nav-label-btn" onClick={onTitle}>
            <Icon name={icon} size={13} /> <span>{title}</span>
          </button>
          <button type="button" className="nav-chev" onClick={onFold} title={folded ? '展开' : '折叠'}>
            <Icon name={folded ? 'chevronRight' : 'chevronDown'} size={11} />
          </button>
        </div>
      )}
      {(collapsed || !folded) && children}
    </div>
  )
}

function NavRow({ title, icon, collapsed, on, count, onClick }: {
  title: string
  icon: string
  collapsed: boolean
  on: boolean
  count?: number
  onClick: () => void
}) {
  return (
    <button title={title} className={'nav-item' + (on ? ' on' : '')} onClick={onClick}>
      <Icon name={icon} size={14} /> {!collapsed && title}
      {!collapsed && !!count && <span className="nav-count">{count}</span>}
    </button>
  )
}

function applyTheme(theme: string) {
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}

export default function App() {
  const [boot, setBoot] = useState<BootInfo | null>(null)
  const [styles, setStyles] = useState<StyleCard[] | null>(null)
  const [favorites, setFavorites] = useState<string[]>([])
  const [entitlement, setEntitlement] = useState<EntitlementState | null>(null)
  const [agentList, setAgentList] = useState<AgentItem[]>([])
  const [designCount, setDesignCount] = useState(0)
  const [docCount, setDocCount] = useState(0)
  const [paywallTrigger, setPaywallTrigger] = useState<PaywallTrigger | null>(null)
  const [page, setPage] = useState<Page>('featured')
  const [section, setSection] = useState<Section>('inspirations')
  const [styleMode, setStyleMode] = useState<StyleMode>('extract')
  const [designMode, setDesignMode] = useState<DesignMode>('new')
  const [stylePlatform, setStylePlatform] = useState<string>('app')
  const [docsMode, setDocsMode] = useState<'mine' | 'new' | 'templates'>('new')
  const [theme, setThemeState] = useState(() => localStorage.getItem('sd-theme') || 'light')
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sd-sidebar-collapsed') === '1')
  const [update, setUpdate] = useState<UpdateState | null>(null)
  const isMac = boot?.platform === 'darwin'
  const sidebarShortcut = isMac ? '⌃⌘S' : 'Ctrl+Shift+S'
  const [folded, setFolded] = useState<Record<NavGroupKey, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('sd-sidebar-folded') || '{}')
    } catch {
      return {} as Record<NavGroupKey, boolean>
    }
  })

  const refreshStyles = useCallback(() => {
    api.styles().then(setStyles).catch(() => setStyles([]))
  }, [])

  const refreshEntitlement = useCallback(() => {
    api.licenseState().then(setEntitlement).catch(() => {})
  }, [])

  useEffect(() => {
    localStorage.setItem('sd-sidebar-collapsed', collapsed ? '1' : '0')
  }, [collapsed])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault()
        setCollapsed((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    api.updateState().then(setUpdate).catch(() => {})
    return api.onUpdateChanged(setUpdate)
  }, [])

  // macOS 菜单「前往」：⌘1 到 ⌘4、⌘,、⌃⌘S
  useEffect(() => api.onMenuNavigate((route) => {
    if (route === 'featured') setPage('featured')
    else if (route === 'styles') setPage('styles')
    else if (route === 'design') setPage('design')
    else if (route === 'docs') setPage('docs')
    else if (route === 'settings') setPage('settings')
    else if (route === 'toggle-sidebar') setCollapsed((v) => !v)
  }), [])

  useEffect(() => {
    applyTheme(theme)
    localStorage.setItem('sd-theme', theme)
    void api.setTheme(theme).catch(() => {})
    if (theme !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyTheme('system')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [theme])

  useEffect(() => {
    api.boot().then((info) => {
      setBoot(info)
      if (info.theme) setThemeState(info.theme)
      const route = info.route
      if (!route) return
      if (route === 'mine') { setPage('styles'); setStyleMode('mine') }
      else if (route === 'styles-extract') { setPage('styles'); setStyleMode('extract') }
      else if (route === 'design') { setPage('design'); setDesignMode('mine') }
      else if (route === 'design-new') { setPage('design'); setDesignMode('new') }
      else if (route === 'design-fork') { setPage('design'); setDesignMode('fork') }
      else if (route === 'docs') { setPage('docs'); setDocsMode('mine') }
      else if (route === 'docs-new') { setPage('docs'); setDocsMode('new') }
      else if (route === 'docs-templates') { setPage('docs'); setDocsMode('templates') }
      else if (route === 'agents') setPage('agents')
      else if (route === 'settings') setPage('settings')
      else if (SECTIONS.some((s) => s.key === route)) { setPage('featured'); setSection(route as Section) }
    })
    refreshStyles()
    api.favorites().then(setFavorites).catch(() => setFavorites([]))
    api.agents().then(setAgentList).catch(() => {})
    const countDesigns = () => { api.prototypes().then((l) => setDesignCount(l.length)).catch(() => {}) }
    const countDocs = () => { api.docs().then((l) => setDocCount(l.length)).catch(() => {}) }
    countDesigns()
    countDocs()
    refreshEntitlement()
    return api.onStoreChanged((kind) => {
      if (kind === 'styles') refreshStyles()
      else if (kind === 'prototypes') countDesigns()
      else if (kind === 'docs') countDocs()
    })
  }, [refreshEntitlement, refreshStyles])

  const toggleFavorite = useMemo(() => async (slug: string) => {
    const next = await api.toggleFavorite(slug)
    setFavorites(next)
  }, [])

  const toggleFold = (key: NavGroupKey) => {
    setFolded((prev) => {
      const next = { ...prev, [key]: !prev[key] }
      localStorage.setItem('sd-sidebar-folded', JSON.stringify(next))
      return next
    })
  }

  // 和原生版一样：绿色已在用，蓝色已接入，橙色配置坏了，灰色没接
  const installedAgents = agentList.filter((a) => a.installed)
  const agentDot: AgentDot = installedAgents.some((a) => a.state === 'broken') ? 'broken'
    : installedAgents.some((a) => a.state === 'ok' || a.state === 'manual') ? 'connected' : 'none'

  const myStylesCount = useMemo(() => {
    return (styles ?? []).filter((s) => !s.meta.isBuiltIn || favorites.includes(s.meta.slug)).length
  }, [styles, favorites])

  return (
    <div className={'app' + (collapsed ? ' is-collapsed' : '') + (boot ? ` platform-${boot.platform}` : '')}>
      <aside className="sidebar">
        <div className="brand" aria-label="SpaceDesign">
          <svg className="brand-mark" width="16" height="16" viewBox="0 0 100 100" aria-hidden="true">
            <g stroke="var(--bg)" strokeWidth="3.2" strokeLinejoin="round">
              <path d="M62.16 4.60A47 47 0 0 1 95.40 37.84L67.46 58.14L65.79 38.95Z" fill="#7C5CFF" />
              <path d="M95.40 37.84A47 47 0 0 1 83.23 83.23L51.68 69.20L67.46 58.14Z" fill="#3D8BFF" />
              <path d="M83.23 83.23A47 47 0 0 1 37.84 95.40L34.21 61.05L51.68 69.20Z" fill="#22C7B8" />
              <path d="M37.84 95.40A47 47 0 0 1 4.60 62.16L32.54 41.86L34.21 61.05Z" fill="#F5C23E" />
              <path d="M4.60 62.16A47 47 0 0 1 16.77 16.77L48.32 30.80L32.54 41.86Z" fill="#FF7A45" />
              <path d="M16.77 16.77A47 47 0 0 1 62.16 4.60L65.79 38.95L48.32 30.80Z" fill="#F0509B" />
            </g>
          </svg>
          {!collapsed && <div className="brand-name"><span className="brand-u">_</span>SpaceDesign</div>}
          <button
            type="button"
            className="sidebar-collapse-btn"
            title={collapsed ? `展开侧栏（${sidebarShortcut}）` : `收起侧栏（${sidebarShortcut}）`}
            onClick={() => setCollapsed((v) => !v)}
          >
            <Icon name="sidebar" size={14} />
          </button>
        </div>

        <div className="sidebar-scroll">
          <NavGroup title="素材" icon="grid" collapsed={collapsed} folded={!!folded.featured}
            onTitle={() => { setPage('featured'); setSection(SECTIONS[0].key) }} onFold={() => toggleFold('featured')}>
            {SECTIONS.map((item) => (
              <NavRow key={item.key} title={item.title} icon={item.icon} collapsed={collapsed}
                on={page === 'featured' && section === item.key}
                onClick={() => { setPage('featured'); setSection(item.key) }} />
            ))}
          </NavGroup>

          <NavGroup title="风格" icon="palette" collapsed={collapsed} folded={!!folded.styles}
            onTitle={() => { setPage('styles'); setStyleMode('extract') }} onFold={() => toggleFold('styles')}>
            <NavRow title="提取风格" icon="sparkles" collapsed={collapsed} on={page === 'styles' && styleMode === 'extract'}
              onClick={() => { setPage('styles'); setStyleMode('extract') }} />
            <NavRow title="我的风格" icon="stack" collapsed={collapsed} on={page === 'styles' && styleMode === 'mine'} count={myStylesCount}
              onClick={() => { setPage('styles'); setStyleMode('mine') }} />
          </NavGroup>

          <NavGroup title="设计" icon="window" collapsed={collapsed} folded={!!folded.design}
            onTitle={() => { setPage('design'); setDesignMode('new') }} onFold={() => toggleFold('design')}>
            <NavRow title="新建设计" icon="plus" collapsed={collapsed} on={page === 'design' && designMode === 'new'}
              onClick={() => { setPage('design'); setDesignMode('new') }} />
            <NavRow title="复刻页面" icon="fork" collapsed={collapsed} on={page === 'design' && designMode === 'fork'}
              onClick={() => { setPage('design'); setDesignMode('fork') }} />
            <NavRow title="我的设计" icon="window" collapsed={collapsed} on={page === 'design' && designMode === 'mine'} count={designCount}
              onClick={() => { setPage('design'); setDesignMode('mine') }} />
          </NavGroup>

          <NavGroup title="文档" icon="doc" collapsed={collapsed} folded={!!folded.docs}
            onTitle={() => { setPage('docs'); setDocsMode('new') }} onFold={() => toggleFold('docs')}>
            <NavRow title="新建文档" icon="pen" collapsed={collapsed} on={page === 'docs' && docsMode === 'new'}
              onClick={() => { setPage('docs'); setDocsMode('new') }} />
            <NavRow title="模板管理" icon="copy" collapsed={collapsed} on={page === 'docs' && docsMode === 'templates'}
              onClick={() => { setPage('docs'); setDocsMode('templates') }} />
            <NavRow title="我的文档" icon="doc" collapsed={collapsed} on={page === 'docs' && docsMode === 'mine'} count={docCount}
              onClick={() => { setPage('docs'); setDocsMode('mine') }} />
          </NavGroup>
        </div>

        <div className="nav-foot">
          {update && ['available', 'downloading', 'verifying', 'ready'].includes(update.phase) && (
            <button title={`新版本 ${update.release?.version ?? ''}`} className="nav-item nav-foot-item nav-update-btn" onClick={() => setPage('settings')}>
              <Icon name="arrowUp" size={14} /> {!collapsed && (update.phase === 'ready' ? '重启完成更新' : `更新到 ${update.release?.version ?? ''}`)}
              {!collapsed && <span className="update-dot" />}
            </button>
          )}
          <button title={`连接 Agent（${AGENT_DOT_TITLE[agentDot]}）`} className={'nav-item nav-foot-item' + (page === 'agents' ? ' on' : '')} onClick={() => setPage('agents')}>
            <Icon name="agent" size={14} /> {!collapsed && '连接 Agent'}
            <span className={'agent-status-dot ' + agentDot} />
          </button>
          <button title="设置" className={'nav-item nav-foot-item' + (page === 'settings' ? ' on' : '')} onClick={() => setPage('settings')}>
            <Icon name="settings" size={14} /> {!collapsed && '设置'}
          </button>
        </div>
      </aside>

      <main className="main">
        {page === 'featured' && (
          <Featured
            section={section}
            stylePlatform={stylePlatform}
            setStylePlatform={setStylePlatform}
            styles={styles}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            onOpenDesign={() => { setPage('design'); setDesignMode('mine') }}
            onPaywall={(tr) => setPaywallTrigger(tr)}
            onUsageChanged={refreshEntitlement}
            onOpenSettings={() => setPage('settings')}
          />
        )}
        {page === 'styles' && (
          <StylesWorkspace
            mode={styleMode}
            setMode={setStyleMode}
            styles={styles ?? []}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            onStylesChanged={refreshStyles}
          />
        )}
        {page === 'design' && (
          <DesignPage
            styles={styles ?? []}
            favorites={favorites}
            mode={designMode}
            setMode={setDesignMode}
            onPaywall={(tr) => setPaywallTrigger(tr)}
            onUsageChanged={refreshEntitlement}
            onGoStyleLibrary={(p) => { setStylePlatform(p); setPage('featured'); setSection('styles') }}
            onOpenAgents={() => setPage('agents')}
            onOpenSettings={() => setPage('settings')}
          />
        )}
        {page === 'docs' && (
          <DocsPage
            mode={docsMode}
            setMode={setDocsMode}
            onPaywall={(tr) => setPaywallTrigger(tr)}
            onUsageChanged={refreshEntitlement}
          />
        )}
        {page === 'agents' && (
          <AgentsPage onListChange={setAgentList} />
        )}
        {page === 'settings' && (
          <SettingsPage
            boot={boot}
            theme={theme}
            setTheme={setThemeState}
            entitlement={entitlement}
            onOpenPaywall={() => setPaywallTrigger('upgrade')}
            onOpenAgents={() => setPage('agents')}
            onEntitlementChange={setEntitlement}
            update={update}
          />
        )}
        <PaywallModal
          open={paywallTrigger !== null}
          trigger={paywallTrigger ?? 'upgrade'}
          onClose={() => setPaywallTrigger(null)}
          onActivated={setEntitlement}
        />
        <ToastView />
      </main>
    </div>
  )
}
