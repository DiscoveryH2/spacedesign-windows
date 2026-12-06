import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { AgentItem, BootInfo, EntitlementState, StyleCard, UpdateState } from '@shared/types'
import { api } from './api'
import { Featured, type Section } from './pages/Featured'
import { StylesWorkspace, type StyleMode } from './pages/Styles'
import { DesignPage, type DesignMode } from './pages/Design'
import { DocsPage } from './pages/Docs'
import { AgentsPage } from './pages/Agents'
import { SettingsPage } from './pages/Settings'
import { PaywallModal, type PaywallTrigger } from './components/PaywallModal'
import { Icon, ToastView, toast } from './components/ui'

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

/** 品牌字标；收起侧栏的图标条和浮出面板顶部用同一个 */
function BrandMark() {
  return (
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
  )
}

/** 侧栏菜单的一项：图标条和浮出面板共用同一份数据，点击后由调用方决定是否收起面板 */
interface NavItemSpec { key: string; title: string; icon: string; on: boolean; count?: number; run: () => void }
interface NavGroupSpec {
  key: NavGroupKey
  title: string
  icon: string
  folded: boolean
  run: () => void
  onFold: () => void
  items: NavItemSpec[]
}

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
  // 首次启动和原生版一样默认收起侧栏；用户切换过就按记住的来
  const [collapsed, setCollapsed] = useState(() => {
    const saved = localStorage.getItem('sd-sidebar-collapsed')
    return saved === null ? true : saved === '1'
  })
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
  // 收起后鼠标停在图标条上 150ms 浮出整份菜单；移开面板 250ms 收回，点项目、按 Esc 或展开侧栏都收起
  const [peek, setPeek] = useState(false)
  const peekTimers = useRef<{ open: number | null; close: number | null }>({ open: null, close: null })
  const peekPanelRef = useRef<HTMLDivElement | null>(null)
  const sidebarRef = useRef<HTMLElement | null>(null)

  const clearPeekTimers = () => {
    if (peekTimers.current.open !== null) window.clearTimeout(peekTimers.current.open)
    if (peekTimers.current.close !== null) window.clearTimeout(peekTimers.current.close)
    peekTimers.current = { open: null, close: null }
  }
  const openPeek = () => {
    clearPeekTimers()
    setPeek(true)
  }
  const closePeek = () => {
    clearPeekTimers()
    setPeek(false)
  }
  /** 鼠标进入图标条：等 150ms 再浮出，路过时不打断 */
  const scheduleOpenPeek = () => {
    if (!collapsed) return
    clearPeekTimers()
    peekTimers.current.open = window.setTimeout(() => setPeek(true), 150)
  }
  /** 鼠标离开图标条或面板：留 250ms 给「从图标条移到面板」这一下 */
  const scheduleClosePeek = () => {
    if (!collapsed) return
    clearPeekTimers()
    peekTimers.current.close = window.setTimeout(() => setPeek(false), 250)
  }
  /** 面板里点了菜单项：先跳转再收起，和原生版一致 */
  const runFromPeek = (run: () => void) => {
    run()
    closePeek()
  }

  // Esc 关闭浮出面板，点面板和图标条以外的地方也收起
  useEffect(() => {
    if (!peek) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      closePeek()
    }
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null
      if (!target) return
      if (peekPanelRef.current?.contains(target) || sidebarRef.current?.contains(target)) return
      closePeek()
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [peek])

  // 展开后浮出面板就没有意义了；切页面（快捷键、菜单）也一起收起
  useEffect(() => {
    if (!collapsed) closePeek()
  }, [collapsed])
  useEffect(() => {
    closePeek()
  }, [page, section, styleMode, designMode, docsMode])
  useEffect(() => () => clearPeekTimers(), [])

  const refreshStyles = useCallback(() => {
    api.styles().then(setStyles).catch(() => setStyles([]))
  }, [])

  const refreshEntitlement = useCallback(() => {
    api.licenseState().then((next) => {
      setEntitlement(next)
      // 授权被停用或已在别的电脑激活时，主进程会带一条原因过来，别静默回免费版
      const notice = (next as EntitlementState & { notice?: string }).notice
      if (notice) toast(notice)
    }).catch(() => {})
  }, [])

  useEffect(() => {
    localStorage.setItem('sd-sidebar-collapsed', collapsed ? '1' : '0')
  }, [collapsed])

  useEffect(() => {
    // macOS 菜单里是 ⌃⌘S，Windows 菜单里是 Ctrl+Shift+S，有系统菜单的平台都交给菜单加速键
    const menuHandlesShortcut = !!boot && boot.platform !== 'darwin'
    const onKey = (e: KeyboardEvent) => {
      if (menuHandlesShortcut) return
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault()
        setCollapsed((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [boot?.platform])

  // 切页面的快捷键和 Windows 菜单里的加速键一致；菜单栏隐藏时渲染层这份仍然生效
  useEffect(() => {
    const mac = boot?.modKey === '⌘'
    const onKey = (e: KeyboardEvent) => {
      if (!(mac ? e.metaKey : e.ctrlKey) || e.altKey || e.shiftKey) return
      if (e.key === '1') { e.preventDefault(); setPage('featured') }
      else if (e.key === '2') { e.preventDefault(); setPage('styles') }
      else if (e.key === '3') { e.preventDefault(); setPage('design') }
      else if (e.key === '4') { e.preventDefault(); setPage('docs') }
      else if (e.key === ',' || e.code === 'Comma') { e.preventDefault(); setPage('settings') }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [boot?.modKey])

  // 切回窗口时刷新授权：最多 10 分钟一次。主进程同时会核对激活状态，降级会再推一次刷新
  useEffect(() => {
    let last = Date.now()
    const onFocus = () => {
      const now = Date.now()
      if (now - last < 10 * 60 * 1000) return
      last = now
      refreshEntitlement()
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refreshEntitlement])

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

  // 匿名统计：页面浏览。一级菜单和二级页面变了记一次，400ms 内连续切换只记最后一次
  useEffect(() => {
    const event = page === 'featured' ? `page.featured.${section}`
      : page === 'styles' ? `page.myStyles.${styleMode}`
        : page === 'design' ? `page.create.${designMode}`
          : page === 'docs' ? `page.docs.${docsMode === 'new' ? 'docs' : docsMode}`
            : page === 'agents' ? 'page.agents'
              : 'page.settings.general'
    const timer = window.setTimeout(() => { void api.track(event) }, 400)
    return () => window.clearTimeout(timer)
  }, [page, section, styleMode, designMode, docsMode])

  // 匿名统计：升级弹窗出现时记一次页面浏览
  useEffect(() => {
    if (paywallTrigger) void api.track('page.paywall')
  }, [paywallTrigger])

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
      // 授权状态变化（被停用、在别的电脑激活）：主进程发现后让界面马上刷新
      else if ((kind as string) === 'license') refreshEntitlement()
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

  const updateAvailable = !!update && ['available', 'downloading', 'verifying', 'ready'].includes(update.phase)
  const updateTitle = update?.phase === 'ready' ? '重启完成更新' : `更新到 ${update?.release?.version ?? ''}`

  // 侧栏菜单只维护一份：展开时是文字导航，收起时是图标条，悬停浮出的面板也是这份数据
  const navGroups: NavGroupSpec[] = [
    {
      key: 'featured',
      title: '素材',
      icon: 'grid',
      folded: !!folded.featured,
      run: () => { setPage('featured'); setSection(SECTIONS[0].key) },
      onFold: () => toggleFold('featured'),
      items: SECTIONS.map((item) => ({
        key: item.key,
        title: item.title,
        icon: item.icon,
        on: page === 'featured' && section === item.key,
        run: () => { setPage('featured'); setSection(item.key) }
      }))
    },
    {
      key: 'styles',
      title: '风格',
      icon: 'palette',
      folded: !!folded.styles,
      run: () => { setPage('styles'); setStyleMode('extract') },
      onFold: () => toggleFold('styles'),
      items: [
        { key: 'extract', title: '提取风格', icon: 'sparkles', on: page === 'styles' && styleMode === 'extract', run: () => { setPage('styles'); setStyleMode('extract') } },
        { key: 'mine', title: '我的风格', icon: 'stack', on: page === 'styles' && styleMode === 'mine', count: myStylesCount, run: () => { setPage('styles'); setStyleMode('mine') } }
      ]
    },
    {
      key: 'design',
      title: '设计',
      icon: 'window',
      folded: !!folded.design,
      run: () => { setPage('design'); setDesignMode('new') },
      onFold: () => toggleFold('design'),
      items: [
        { key: 'new', title: '新建设计', icon: 'plus', on: page === 'design' && designMode === 'new', run: () => { setPage('design'); setDesignMode('new') } },
        { key: 'fork', title: '复刻页面', icon: 'fork', on: page === 'design' && designMode === 'fork', run: () => { setPage('design'); setDesignMode('fork') } },
        { key: 'mine', title: '我的设计', icon: 'window', on: page === 'design' && designMode === 'mine', count: designCount, run: () => { setPage('design'); setDesignMode('mine') } }
      ]
    },
    {
      key: 'docs',
      title: '文档',
      icon: 'doc',
      folded: !!folded.docs,
      run: () => { setPage('docs'); setDocsMode('new') },
      onFold: () => toggleFold('docs'),
      items: [
        { key: 'new', title: '新建文档', icon: 'pen', on: page === 'docs' && docsMode === 'new', run: () => { setPage('docs'); setDocsMode('new') } },
        { key: 'templates', title: '模板管理', icon: 'copy', on: page === 'docs' && docsMode === 'templates', run: () => { setPage('docs'); setDocsMode('templates') } },
        { key: 'mine', title: '我的文档', icon: 'doc', on: page === 'docs' && docsMode === 'mine', count: docCount, run: () => { setPage('docs'); setDocsMode('mine') } }
      ]
    }
  ]

  return (
    <div className={'app' + (collapsed ? ' is-collapsed' : '') + (boot ? ` platform-${boot.platform}` : '')}>
      <aside className="sidebar" ref={sidebarRef}
        onMouseEnter={scheduleOpenPeek}
        onMouseLeave={scheduleClosePeek}
        onFocusCapture={() => { if (collapsed) openPeek() }}>
        <div className="brand" aria-label="SpaceDesign">
          <BrandMark />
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
          {navGroups.map((group) => (
            <NavGroup key={group.key} title={group.title} icon={group.icon} collapsed={collapsed}
              folded={group.folded} onTitle={group.run} onFold={group.onFold}>
              {group.items.map((item) => (
                <NavRow key={item.key} title={item.title} icon={item.icon} collapsed={collapsed}
                  on={item.on} count={item.count} onClick={item.run} />
              ))}
            </NavGroup>
          ))}
        </div>

        <div className="nav-foot">
          {updateAvailable && (
            <button title={`新版本 ${update?.release?.version ?? ''}`} className="nav-item nav-foot-item nav-update-btn" onClick={() => setPage('settings')}>
              <Icon name="arrowUp" size={14} /> {!collapsed && updateTitle}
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

      {/* 收起后的浮出菜单：fixed 定位在图标条右侧，不参与主区布局，鼠标移开 250ms 收回 */}
      {collapsed && peek && createPortal(
        <div
          className="rail-peek"
          role="menu"
          aria-label="侧栏菜单"
          ref={peekPanelRef}
          onMouseEnter={openPeek}
          onMouseLeave={scheduleClosePeek}
          onFocusCapture={openPeek}
        >
          <div className="rail-peek-brand">
            <BrandMark />
            <span className="rail-peek-name"><span className="brand-u">_</span>SpaceDesign</span>
          </div>

          {navGroups.map((group) => (
            <div className="rail-peek-group" key={group.key}>
              <button type="button" role="menuitem" className="rail-peek-head" onClick={() => runFromPeek(group.run)}>
                <Icon name={group.icon} size={13} />
                <span>{group.title}</span>
              </button>
              {group.items.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  role="menuitem"
                  className={'rail-peek-item' + (item.on ? ' on' : '')}
                  onClick={() => runFromPeek(item.run)}
                >
                  <Icon name={item.icon} size={13} />
                  <span>{item.title}</span>
                  {!!item.count && <span className="rail-peek-count">{item.count}</span>}
                </button>
              ))}
            </div>
          ))}

          <div className="rail-peek-foot">
            {updateAvailable && (
              <button type="button" role="menuitem" className="rail-peek-item rail-peek-update" onClick={() => runFromPeek(() => setPage('settings'))}>
                <Icon name="arrowUp" size={13} />
                <span>{updateTitle}</span>
                <span className="update-dot" />
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              className={'rail-peek-item' + (page === 'agents' ? ' on' : '')}
              onClick={() => runFromPeek(() => setPage('agents'))}
            >
              <Icon name="agent" size={13} />
              <span>连接 Agent</span>
              <span className={'agent-status-dot ' + agentDot} title={AGENT_DOT_TITLE[agentDot]} />
            </button>
            <button
              type="button"
              role="menuitem"
              className={'rail-peek-item' + (page === 'settings' ? ' on' : '')}
              onClick={() => runFromPeek(() => setPage('settings'))}
            >
              <Icon name="settings" size={13} />
              <span>设置</span>
            </button>
          </div>
        </div>,
        document.body
      )}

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
