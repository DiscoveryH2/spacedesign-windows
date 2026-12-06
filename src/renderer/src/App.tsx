import React, { useCallback, useEffect, useMemo, useState } from 'react'
import type { BootInfo, EntitlementState, StyleCard } from '@shared/types'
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

function applyTheme(theme: string) {
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}

export default function App() {
  const [boot, setBoot] = useState<BootInfo | null>(null)
  const [styles, setStyles] = useState<StyleCard[] | null>(null)
  const [favorites, setFavorites] = useState<string[]>([])
  const [entitlement, setEntitlement] = useState<EntitlementState | null>(null)
  const [connectedAgents, setConnectedAgents] = useState(0)
  const [paywallTrigger, setPaywallTrigger] = useState<PaywallTrigger | null>(null)
  const [page, setPage] = useState<Page>('featured')
  const [section, setSection] = useState<Section>('inspirations')
  const [styleMode, setStyleMode] = useState<StyleMode>('extract')
  const [designMode, setDesignMode] = useState<DesignMode>('new')
  const [docsMode, setDocsMode] = useState<'mine' | 'new' | 'templates'>('new')
  const [theme, setThemeState] = useState(() => localStorage.getItem('sd-theme') || 'light')
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sd-sidebar-collapsed') === '1')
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
    api.agents().then((list) => setConnectedAgents(list.filter((a) => a.state === 'ok').length)).catch(() => {})
    refreshEntitlement()
    return api.onStoreChanged((kind) => {
      if (kind === 'styles') refreshStyles()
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

  const myStylesCount = useMemo(() => {
    return (styles ?? []).filter((s) => !s.meta.isBuiltIn || favorites.includes(s.meta.slug)).length
  }, [styles, favorites])

  return (
    <div className={'app' + (collapsed ? ' is-collapsed' : '')}>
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
            title={collapsed ? '展开侧栏（Ctrl+Shift+S）' : '收起侧栏（Ctrl+Shift+S）'}
            onClick={() => setCollapsed((v) => !v)}
          >
            <Icon name="sidebar" size={14} />
          </button>
        </div>

        <div className="sidebar-scroll">
          <div className="nav-group">
            {!collapsed && (
              <button type="button" className="nav-label nav-label-btn" onClick={() => toggleFold('featured')}>
                <Icon name="grid" size={13} /> <span>素材</span>
                <span className={'nav-chev' + (folded.featured ? ' folded' : '')}><Icon name="chevronDown" size={12} /></span>
              </button>
            )}
            {(collapsed || !folded.featured) && SECTIONS.map((item) => (
              <button key={item.key} title={item.title} className={'nav-item' + (page === 'featured' && section === item.key ? ' on' : '')}
                onClick={() => { setPage('featured'); setSection(item.key) }}>
                <Icon name={item.icon} size={14} /> {!collapsed && item.title}
              </button>
            ))}
          </div>

          <div className="nav-group">
            {!collapsed && (
              <button type="button" className="nav-label nav-label-btn" onClick={() => toggleFold('styles')}>
                <Icon name="palette" size={13} /> <span>风格</span>
                <span className={'nav-chev' + (folded.styles ? ' folded' : '')}><Icon name="chevronDown" size={12} /></span>
              </button>
            )}
            {(collapsed || !folded.styles) && (
              <>
                <button title="提取风格" className={'nav-item' + (page === 'styles' && styleMode === 'extract' ? ' on' : '')}
                  onClick={() => { setPage('styles'); setStyleMode('extract') }}>
                  <Icon name="sparkles" size={14} /> {!collapsed && '提取风格'}
                </button>
                <button title="我的风格" className={'nav-item' + (page === 'styles' && styleMode === 'mine' ? ' on' : '')}
                  onClick={() => { setPage('styles'); setStyleMode('mine') }}>
                  <Icon name="book" size={14} /> {!collapsed && '我的风格'}
                  {!collapsed && myStylesCount > 0 && <span className="nav-count">{myStylesCount}</span>}
                </button>
              </>
            )}
          </div>

          <div className="nav-group">
            {!collapsed && (
              <button type="button" className="nav-label nav-label-btn" onClick={() => toggleFold('design')}>
                <Icon name="window" size={13} /> <span>设计</span>
                <span className={'nav-chev' + (folded.design ? ' folded' : '')}><Icon name="chevronDown" size={12} /></span>
              </button>
            )}
            {(collapsed || !folded.design) && (
              <>
                <button title="新建设计" className={'nav-item' + (page === 'design' && designMode === 'new' ? ' on' : '')}
                  onClick={() => { setPage('design'); setDesignMode('new') }}>
                  <Icon name="plus" size={14} /> {!collapsed && '新建设计'}
                </button>
                <button title="复刻页面" className={'nav-item' + (page === 'design' && designMode === 'fork' ? ' on' : '')}
                  onClick={() => { setPage('design'); setDesignMode('fork') }}>
                  <Icon name="fork" size={14} /> {!collapsed && '复刻页面'}
                </button>
                <button title="我的设计" className={'nav-item' + (page === 'design' && designMode === 'mine' ? ' on' : '')}
                  onClick={() => { setPage('design'); setDesignMode('mine') }}>
                  <Icon name="window" size={14} /> {!collapsed && '我的设计'}
                </button>
              </>
            )}
          </div>

          <div className="nav-group">
            {!collapsed && (
              <button type="button" className="nav-label nav-label-btn" onClick={() => toggleFold('docs')}>
                <Icon name="doc" size={13} /> <span>文档</span>
                <span className={'nav-chev' + (folded.docs ? ' folded' : '')}><Icon name="chevronDown" size={12} /></span>
              </button>
            )}
            {(collapsed || !folded.docs) && (
              <>
                <button title="新建文档" className={'nav-item' + (page === 'docs' && docsMode === 'new' ? ' on' : '')}
                  onClick={() => { setPage('docs'); setDocsMode('new') }}>
                  <Icon name="plus" size={14} /> {!collapsed && '新建文档'}
                </button>
                <button title="我的文档" className={'nav-item' + (page === 'docs' && docsMode === 'mine' ? ' on' : '')}
                  onClick={() => { setPage('docs'); setDocsMode('mine') }}>
                  <Icon name="doc" size={14} /> {!collapsed && '我的文档'}
                </button>
                <button title="文档模板" className={'nav-item' + (page === 'docs' && docsMode === 'templates' ? ' on' : '')}
                  onClick={() => { setPage('docs'); setDocsMode('templates') }}>
                  <Icon name="book" size={14} /> {!collapsed && '文档模板'}
                </button>
              </>
            )}
          </div>
        </div>

        <div className="nav-foot">
          <button title="连接 Agent" className={'nav-item nav-foot-item' + (page === 'agents' ? ' on' : '')} onClick={() => setPage('agents')}>
            <Icon name="agent" size={14} /> {!collapsed && '连接 Agent'}
            {!collapsed && <span className={'agent-status-dot' + (connectedAgents > 0 ? ' online' : '')} />}
          </button>
          {entitlement?.isPro ? (
            <button title="Pro 买断版" className="nav-item nav-foot-item" onClick={() => setPage('settings')}>
              <Icon name="crown" size={14} /> {!collapsed && 'Pro 买断版'}
            </button>
          ) : (
            <button title="升级 Pro" className="nav-item nav-foot-item nav-pro-btn" onClick={() => setPaywallTrigger('upgrade')}>
              <Icon name="crown" size={14} /> {!collapsed && '升级 Pro'}
            </button>
          )}
          <button title={theme === 'dark' ? '浅色模式' : '深色模式'} className="nav-item nav-foot-item" onClick={() => setThemeState(theme === 'dark' ? 'light' : 'dark')}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={14} /> {!collapsed && (theme === 'dark' ? '浅色模式' : '深色模式')}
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
            mode={designMode}
            setMode={setDesignMode}
            onPaywall={(tr) => setPaywallTrigger(tr)}
            onUsageChanged={refreshEntitlement}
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
          <AgentsPage onCountChange={setConnectedAgents} />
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
