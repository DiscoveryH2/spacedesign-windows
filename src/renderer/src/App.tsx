import React, { useEffect, useMemo, useState } from 'react'
import type { BootInfo, StyleCard } from '@shared/types'
import { api } from './api'
import { Featured, StyleSection, type Section } from './pages/Featured'
import { DesignPage } from './pages/Design'
import { DocsPage } from './pages/Docs'
import { SettingsPage } from './pages/Settings'
import { Icon, ToastView } from './components/ui'

type Page = 'featured' | 'mine' | 'design' | 'docs' | 'settings'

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
  const [page, setPage] = useState<Page>('featured')
  const [section, setSection] = useState<Section>('inspirations')
  const [designMode, setDesignMode] = useState<'mine' | 'new'>('mine')
  const [docsMode, setDocsMode] = useState<'mine' | 'new' | 'templates'>('mine')
  const [theme, setThemeState] = useState(() => localStorage.getItem('sd-theme') || 'light')

  useEffect(() => { applyTheme(theme); localStorage.setItem('sd-theme', theme) }, [theme])
  useEffect(() => {
    api.boot().then((info) => {
      setBoot(info)
      if (info.theme) setThemeState(info.theme)
      const route = info.route
      if (!route) return
      if (route === 'mine') setPage('mine')
      else if (route === 'design') setPage('design')
      else if (route === 'design-new') { setPage('design'); setDesignMode('new') }
      else if (route === 'docs') setPage('docs')
      else if (route === 'docs-new') { setPage('docs'); setDocsMode('new') }
      else if (route === 'docs-templates') { setPage('docs'); setDocsMode('templates') }
      else if (route === 'settings') setPage('settings')
      else if (SECTIONS.some((s) => s.key === route)) { setPage('featured'); setSection(route as Section) }
    })
    api.styles().then(setStyles).catch(() => setStyles([]))
    api.favorites().then(setFavorites).catch(() => setFavorites([]))
  }, [])

  const toggleFavorite = useMemo(() => async (slug: string) => {
    const next = await api.toggleFavorite(slug)
    setFavorites(next)
  }, [])

  const favoriteStyles = (styles ?? []).filter((card) => favorites.includes(card.meta.slug))

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-ring" />
          <div className="brand-name"><b>o</b><span>_</span>SpaceDesign</div>
        </div>

        <div className="nav-group">
          <div className="nav-label"><Icon name="grid" size={14} /> 素材</div>
          {SECTIONS.map((item) => (
            <button key={item.key} className={'nav-item' + (page === 'featured' && section === item.key ? ' on' : '')}
              onClick={() => { setPage('featured'); setSection(item.key) }}>
              <Icon name={item.icon} size={14} /> {item.title}
            </button>
          ))}
        </div>

        <div className="nav-group">
          <div className="nav-label"><Icon name="palette" size={14} /> 风格</div>
          <button className={'nav-item' + (page === 'mine' ? ' on' : '')} onClick={() => setPage('mine')}>
            <Icon name="book" size={14} /> 我的风格
            {favorites.length > 0 && <span style={{ marginLeft: 'auto', color: 'var(--tertiary)' }}>{favorites.length}</span>}
          </button>
        </div>

        <div className="nav-group">
          <div className="nav-label"><Icon name="window" size={14} /> 设计</div>
          <button className={'nav-item' + (page === 'design' && designMode === 'mine' ? ' on' : '')}
            onClick={() => { setPage('design'); setDesignMode('mine') }}>
            <Icon name="window" size={14} /> 我的设计

          </button>
          <button className={'nav-item' + (page === 'design' && designMode === 'new' ? ' on' : '')}
            onClick={() => { setPage('design'); setDesignMode('new') }}>
            <Icon name="plus" size={14} /> 新建设计
          </button>
        </div>

        <div className="nav-group">
          <div className="nav-label"><Icon name="doc" size={14} /> 文档</div>
          <button className={'nav-item' + (page === 'docs' && docsMode === 'mine' ? ' on' : '')}
            onClick={() => { setPage('docs'); setDocsMode('mine') }}>
            <Icon name="doc" size={14} /> 我的文档
          </button>
          <button className={'nav-item' + (page === 'docs' && docsMode !== 'mine' ? ' on' : '')}
            onClick={() => { setPage('docs'); setDocsMode('new') }}>
            <Icon name="plus" size={14} /> 新建文档
          </button>
        </div>

        <div className="nav-spacer" />
        <div className="nav-foot">
          <button className="nav-item" onClick={() => setThemeState(theme === 'dark' ? 'light' : 'dark')}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={14} /> {theme === 'dark' ? '浅色模式' : '深色模式'}
          </button>
          <button className={'nav-item' + (page === 'settings' ? ' on' : '')} onClick={() => setPage('settings')}>
            <Icon name="settings" size={14} /> 设置
          </button>
        </div>
      </aside>

      <main className="main">
        {page === 'featured' && (
          <Featured section={section} styles={styles} favorites={favorites} onToggleFavorite={toggleFavorite} onOpenDesign={() => { setPage('design'); setDesignMode('mine') }} />
        )}
        {page === 'mine' && (
          <StyleSection title="我的风格" styles={favoriteStyles} favorites={favorites} onToggle={toggleFavorite} />
        )}
        {page === 'design' && (
          <DesignPage styles={styles ?? []} mode={designMode} setMode={setDesignMode} />
        )}
        {page === 'docs' && (
          <DocsPage mode={docsMode} setMode={setDocsMode} />
        )}
        {page === 'settings' && (
          <SettingsPage boot={boot} theme={theme} setTheme={setThemeState} />
        )}
        <ToastView />
      </main>
    </div>
  )
}
