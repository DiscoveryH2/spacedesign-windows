import React, { useEffect, useMemo, useRef, useState } from 'react'
import type { ElementItem, FeedItem, InspirationItem, ProtoItem, StyleCard } from '@shared/types'
import { skills, skillCategories, tools, toolCategories, hostOf, skillOwner } from '@shared/catalogs'
import { api } from '../api'
import { formatStars, relativeTime, platformTitle } from '../hooks'
import { parseStyle } from '../lib/designMd'
import { Drawer } from '../components/Drawer'
import {
  Button, CopyButton, Empty, Icon, PlatformBadge, Search, SectionTitle, Tabs, toast
} from '../components/ui'

export type Section = 'inspirations' | 'styles' | 'elements' | 'skills' | 'tools'

const SECTION_TITLES: Record<Section, string> = {
  inspirations: '灵感库',
  styles: '风格库',
  elements: '元素库',
  skills: 'Skill 库',
  tools: '工具库'
}

export function Featured({ section, styles, favorites, onToggleFavorite, onOpenDesign }: {
  section: Section
  styles: StyleCard[] | null
  favorites: string[]
  onToggleFavorite: (slug: string) => void
  onOpenDesign: (item: ProtoItem) => void
}) {
  const title = SECTION_TITLES[section]
  if (section === 'styles') return <StyleSection title={title} styles={styles} favorites={favorites} onToggle={onToggleFavorite} />
  if (section === 'inspirations') return <InspirationSection title={title} />
  if (section === 'elements') return <ElementSection title={title} />
  if (section === 'skills') return <SkillSection title={title} />
  return <ToolSection title={title} />
}

function TopBar({ title, children, trailing }: { title: string; children?: React.ReactNode; trailing?: React.ReactNode }) {
  return (
    <header className="topbar">
      <div className="page-title" style={{ marginRight: 6 }}>{title}</div>
      {children}
      <div className="trailing">{trailing}</div>
    </header>
  )
}

/* ---------------- 风格库 ---------------- */

export function StyleSection({ title, styles, favorites, onToggle }: {
  title: string
  styles: StyleCard[] | null
  favorites: string[]
  onToggle: (slug: string) => void
}) {
  const [platform, setPlatform] = useState<string>('all')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<StyleCard | null>(null)
  const [mode, setMode] = useState<'preview' | 'code'>('preview')

  const all = styles ?? []
  const query = search.trim().toLowerCase()
  const filtered = useMemo(() => all.filter((card) => {
    if (platform !== 'all' && card.meta.platform !== platform) return false
    if (!query) return true
    const hay = `${card.meta.name} ${card.meta.subtitle} ${card.meta.sourceName} ${card.meta.tags.join(' ')}`.toLowerCase()
    return hay.includes(query)
  }), [all, platform, query])

  const platformTabs = [
    { value: 'all', title: '全部', count: all.length },
    { value: 'web', title: '网页/PPT' },
    { value: 'app', title: 'APP' },
    { value: 'miniapp', title: '小程序' }
  ]

  return (
    <>
      <TopBar title={title} trailing={<Search value={search} onChange={setSearch} placeholder="搜索风格…" />}>
        <Tabs items={platformTabs} value={platform} onChange={setPlatform} />
      </TopBar>
      <div className="content">
        {filtered.length === 0 ? <Empty title="没有匹配的风格卡" /> : (
          <div className="grid styles">
            {filtered.map((card) => (
              <StyleCardView
                key={card.meta.slug}
                card={card}
                favorite={favorites.includes(card.meta.slug)}
                onOpen={() => { setSelected(card); setMode('preview') }}
              />
            ))}
          </div>
        )}
      </div>

      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="dot" style={{ background: selected.meta.palette[0] ?? '#888', width: 10, height: 10, borderRadius: 10 }} />
            {selected.meta.name}
            <PlatformBadge platform={selected.meta.platform} />
          </div>
        ) : ''}
        actions={selected && (
          <>
            <Tabs items={[{ value: 'preview', title: '示例页面' }, { value: 'code', title: 'DESIGN.md' }]} value={mode} onChange={(v) => setMode(v as 'preview' | 'code')} />
            <Button tone="ghost" onClick={() => onToggle(selected.meta.slug)}>{favorites.includes(selected.meta.slug) ? '取消收藏' : '收藏'}</Button>
            {selected.meta.sourceURL && <Button tone="ghost" onClick={() => api.openExternal(selected.meta.sourceURL!)}>原站 <Icon name="external" size={12} /></Button>}
            <CopyButton text={`# 风格卡：${selected.meta.name}（${selected.meta.slug}）\n\n${selected.designMD}`} label="复制 DESIGN.md" />
          </>
        )}
      >
        {selected && (mode === 'preview' ? (
          selected.previewUrl
            ? <iframe className="iframe-frame" src={selected.previewUrl} title={selected.meta.name} />
            : <div className="empty"><div className="empty-title">这张卡没有示例页面</div></div>
        ) : (
          <pre className="code-view">{selected.designMD}</pre>
        ))}
      </Drawer>
    </>
  )
}

function StyleMock({ tokens }: { tokens: import('../lib/designMd').StyleTokens }) {
  return (
    <div className="style-mock" style={{ background: tokens.background }}>
      <div className="mock-side" style={{ background: tokens.surface, borderColor: tokens.border }} />
      <div className="mock-main">
        <div className="mock-bar" style={{ background: tokens.surface, borderColor: tokens.border }}>
          <i style={{ background: tokens.primary }} />
          <i /><i />
        </div>
        <div className="mock-cards">
          {[0, 1, 2].map((i) => (
            <div key={i} className="mock-tile" style={{ background: tokens.surface, borderColor: tokens.border }}>
              <i className="mock-line" style={{ background: tokens.text, opacity: .75 }} />
              <i className="mock-line short" style={{ background: tokens.textSecondary, opacity: .5 }} />
              <i className="mock-chip" style={{ background: tokens.primary }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function StyleCardView({ card, favorite, onOpen }: { card: StyleCard; favorite: boolean; onOpen: () => void }) {
  const tokens = parseStyle(card.designMD, card.meta.name)
  const [shot, setShot] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || shot) return
    let alive = true
    let requested = false
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || requested) continue
        requested = true
        observer.disconnect()
        api.styleShot(card.meta.slug).then((url) => { if (alive && url) setShot(url) }).catch(() => {})
      }
    }, { rootMargin: '320px' })
    observer.observe(el)
    return () => { alive = false; observer.disconnect() }
  }, [card.meta.slug, shot])

  return (
    <div ref={ref} className="style-card card hoverable" onClick={onOpen}>
      <div className="style-cover" style={{ background: tokens.background }}>
        {shot
          ? <img className="style-shot" src={shot} alt="" loading="lazy" />
          : <StyleMock tokens={tokens} />}
        <div className="style-cover-swatches">
          {[tokens.primary, tokens.accent, tokens.surface, tokens.border, tokens.text].map((color, i) => (
            <i key={i} style={{ background: color }} />
          ))}
        </div>
      </div>
      <div className="style-body">
        <div className="style-name">{card.meta.name}</div>
        <div className="style-sub">{card.meta.subtitle || tokens.layout}</div>
        <div className="style-tags">
          <PlatformBadge platform={card.meta.platform} />
          {card.meta.tags.slice(0, 2).map((tag) => <span key={tag} className="tag">{tag}</span>)}
          {favorite && <span className="tag">已收藏</span>}
        </div>
      </div>
    </div>
  )
}

/* ---------------- 灵感库 ---------------- */

function InspirationSection({ title }: { title: string }) {
  const [search, setSearch] = useState('')
  const feed = useFeed()
  const sites = useSites()
  const [tab, setTab] = useState('all')

  const categories = useMemo(() => {
    const set = new Set<string>()
    for (const item of feed) set.add(item.category)
    return [...set]
  }, [feed])

  const query = search.trim().toLowerCase()
  const cases = useMemo(() => feed.filter((item) => {
    if (tab !== 'all' && tab !== '灵感站点' && item.category !== tab) return false
    if (tab === '灵感站点') return false
    if (!query) return true
    return `${item.title} ${item.creatorName}`.toLowerCase().includes(query)
  }), [feed, tab, query])

  const siteList = useMemo(() => sites.filter((item) => {
    if (!query) return true
    return `${item.name} ${item.summary} ${hostOf(item.url)}`.toLowerCase().includes(query)
  }), [sites, query])

  const showSites = tab === 'all' || tab === '灵感站点'

  return (
    <>
      <TopBar title={title} trailing={<Search value={search} onChange={setSearch} placeholder="搜索灵感…" />}>
        <Tabs items={[{ value: 'all', title: '全部' }, ...categories.map((c) => ({ value: c, title: c })), { value: '灵感站点', title: '灵感站点' }]} value={tab} onChange={setTab} />
      </TopBar>
      <div className="content">
        {cases.length > 0 && (
          <div className="feed-grid">
            {cases.map((item) => (
              <div key={item.id} className="feed-card" onClick={() => item.sourceUrl && api.openExternal(item.sourceUrl)}>
                <div className="feed-media" style={{ aspectRatio: `${item.aspectW} / ${item.aspectH}` }}>
                  {item.posterUrl && <img src={item.posterUrl} loading="lazy" alt={item.title} />}
                  {item.isVideo && <span className="badge" style={{ position: 'absolute', left: 8, top: 8 }}>视频</span>}
                </div>
                <div className="feed-title">{item.title}</div>
                <div className="feed-meta">{item.creatorName} · {item.category}</div>
              </div>
            ))}
          </div>
        )}
        {showSites && (
          <>
            <div style={{ height: 26 }} />
            <SectionTitle title="灵感站点" count={siteList.length} note="收录真实上线的网站，先看结构与节奏" />
            <div className="site-grid">
              {siteList.map((item) => (
                <div key={item.slug} className="site-card card hoverable" onClick={() => item.url && api.openExternal(item.url)}>
                  {item.faviconUrl ? <img src={item.faviconUrl} alt="" /> : <div className="tool-icon"><Icon name="grid" /></div>}
                  <div style={{ minWidth: 0 }}>
                    <div className="site-name">{item.name}</div>
                    <div className="site-sum">{item.summary}</div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
        {cases.length === 0 && (!showSites || siteList.length === 0) && <Empty title="没有匹配的灵感" />}
      </div>
    </>
  )
}

function useFeed(): FeedItem[] {
  const [items, setItems] = useState<FeedItem[]>([])
  useEffect(() => { api.feed().then((res) => setItems(res.items)).catch(() => setItems([])) }, [])
  return items
}

function useSites(): InspirationItem[] {
  const [items, setItems] = useState<InspirationItem[]>([])
  useEffect(() => { api.inspirations().then(setItems).catch(() => setItems([])) }, [])
  return items
}

/* ---------------- 元素库 ---------------- */

const ELEMENT_KINDS: Array<[string, string]> = [['all', '全部'], ['motion', '动效'], ['comp', '组件'], ['icon', '图标'], ['palette', '配色'], ['font', '字体']]

function ElementSection({ title }: { title: string }) {
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState('all')
  const [items, setItems] = useState<ElementItem[]>([])
  const [selected, setSelected] = useState<ElementItem | null>(null)

  useEffect(() => { api.elements().then(setItems).catch(() => setItems([])) }, [])

  const query = search.trim().toLowerCase()
  const filtered = items.filter((el) => {
    if (kind !== 'all' && el.kind !== kind) return false
    if (!query) return true
    return `${el.name} ${el.summary}`.toLowerCase().includes(query)
  })

  return (
    <>
      <TopBar title={title} trailing={<Search value={search} onChange={setSearch} placeholder="搜索元素…" />}>
        <Tabs items={ELEMENT_KINDS.map(([value, name]) => ({ value, title: name }))} value={kind} onChange={setKind} />
      </TopBar>
      <div className="content">
        {filtered.length === 0 ? <Empty title="没有匹配的元素" /> : (
          <div className="grid cards">
            {filtered.map((el) => (
              <div key={el.slug} className="element-card card hoverable" onClick={() => setSelected(el)}>
                <div className="element-preview">
                  {el.kind === 'palette' && el.colors.length > 0 ? (
                    <div className="element-swatches">{el.colors.map((c, i) => <i key={i} style={{ background: c }} />)}</div>
                  ) : el.kind === 'font' ? (
                    <div className="element-font">Aa<small>永字</small></div>
                  ) : (
                    <Icon name={el.kind === 'motion' ? 'play' : el.kind === 'comp' ? 'stack' : el.kind === 'icon' ? 'star' : 'palette'} size={24} />
                  )}
                </div>
                <div className="element-name">{el.name}</div>
                <div className="element-sum">{el.summary}</div>
                <div className="skill-foot"><span className="tag">{el.kindTitle}</span></div>
              </div>
            ))}
          </div>
        )}
      </div>
      <Drawer open={!!selected} onClose={() => setSelected(null)} title={selected?.name ?? ''}
        actions={selected && <span className="hint-line">{selected.kindTitle}</span>}>
        {selected && <iframe className="iframe-frame" src={selected.previewUrl} title={selected.name} />}
      </Drawer>
    </>
  )
}

/* ---------------- Skill 库 ---------------- */

function SkillSection({ title }: { title: string }) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [updatedAt, setUpdatedAt] = useState<string | undefined>()
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    api.stars().then((cache) => {
      setCounts(cache.counts)
      setUpdatedAt(cache.updatedAt)
      const stale = !cache.updatedAt || Date.now() - new Date(cache.updatedAt).getTime() > 6 * 3600 * 1000
      if (stale) refresh()
    }).catch(() => {})
  }, [])

  async function refresh() {
    if (refreshing) return
    setRefreshing(true)
    try {
      const cache = await api.refreshStars()
      setCounts(cache.counts)
      setUpdatedAt(cache.updatedAt)
    } catch {
      toast('星标没能更新，检查网络后再试')
    } finally {
      setRefreshing(false)
    }
  }

  const query = search.trim().toLowerCase()
  const list = skills.filter((s) => {
    if (category !== 'all' && s.category !== category) return false
    if (!query) return true
    return `${s.name} ${s.author} ${s.repo} ${s.summary}`.toLowerCase().includes(query)
  })
  const groups = (Object.keys(skillCategories) as Array<keyof typeof skillCategories>)
    .map((key) => ({ key, ...skillCategories[key], items: list.filter((s) => s.category === key) }))
    .filter((g) => g.items.length > 0)

  return (
    <>
      <TopBar title={title}
        trailing={<>
          <Button tone="ghost" onClick={refresh} disabled={refreshing}>
            <Icon name="refresh" size={13} /> {refreshing ? '更新中' : updatedAt ? `星标 ${relativeTime(updatedAt)}` : '更新星标'}
          </Button>
          <Search value={search} onChange={setSearch} placeholder="搜索 Skill 或作者…" />
        </>}>
        <Tabs items={[{ value: 'all', title: '全部' }, ...(Object.keys(skillCategories) as Array<keyof typeof skillCategories>).map((key) => ({ value: key, title: skillCategories[key].title }))]} value={category} onChange={setCategory} />
      </TopBar>
      <div className="content">
        {groups.map((group) => (
          <div key={group.key} style={{ marginBottom: 26 }}>
            <SectionTitle title={group.title} count={group.items.length} note={group.note} />
            <div className="grid cards">
              {group.items.map((skill) => {
                const stars = counts[skill.repo] ?? skill.seedStars
                return (
                  <div key={skill.id} className="skill-card card hoverable" onClick={() => api.openExternal(skill.url)}>
                    <div className="skill-head">
                      <Avatar owner={skillOwner(skill)} fallback={skill.author} />
                      <div style={{ minWidth: 0 }}>
                        <div className="skill-title">{skill.name}</div>
                        <div className="skill-author">{skill.author}</div>
                      </div>
                      <div className="stars"><Icon name="star" size={11} />{formatStars(stars)}</div>
                    </div>
                    <div className="skill-sum">{skill.summary}</div>
                    <div className="skill-foot">
                      <span className="repo">{skill.repo}</span>
                      <span className="linkish">GitHub <Icon name="external" size={10} /></span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
        {list.length === 0 && <Empty title="没有匹配的 Skill" />}
      </div>
    </>
  )
}

function Avatar({ owner, fallback }: { owner: string; fallback: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <div className="skill-avatar">
      <span>{fallback.slice(0, 1).toUpperCase()}</span>
      {!failed && <img src={`https://github.com/${owner}.png?size=64`} alt="" onError={() => setFailed(true)} />}
    </div>
  )
}

/* ---------------- 工具库 ---------------- */

function ToolSection({ title }: { title: string }) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const query = search.trim().toLowerCase()
  const list = tools.filter((tool) => {
    if (category !== 'all' && tool.category !== category) return false
    if (!query) return true
    return `${tool.name} ${tool.summary} ${hostOf(tool.url)}`.toLowerCase().includes(query)
  })
  const groups = (Object.keys(toolCategories) as Array<keyof typeof toolCategories>)
    .map((key) => ({ key, ...toolCategories[key], items: list.filter((t) => t.category === key) }))
    .filter((g) => g.items.length > 0)

  return (
    <>
      <TopBar title={title} trailing={<Search value={search} onChange={setSearch} placeholder="搜索工具或用途…" />}>
        <Tabs items={[{ value: 'all', title: '全部' }, ...(Object.keys(toolCategories) as Array<keyof typeof toolCategories>).map((key) => ({ value: key, title: toolCategories[key].title }))]} value={category} onChange={setCategory} />
      </TopBar>
      <div className="content">
        {groups.map((group) => (
          <div key={group.key} style={{ marginBottom: 26 }}>
            <SectionTitle title={group.title} count={group.items.length} note={group.note} />
            <div className="grid cards">
              {group.items.map((tool) => (
                <div key={tool.id} className="tool-card card hoverable" onClick={() => api.openExternal(tool.url)}>
                  <div className="tool-head">
                    <ToolIcon host={hostOf(tool.url)} name={tool.name} />
                    <div style={{ minWidth: 0 }}>
                      <div className="tool-name">{tool.name}</div>
                      <div className="tool-host">{hostOf(tool.url)}</div>
                    </div>
                    <span className="tool-open">打开 <Icon name="external" size={10} /></span>
                  </div>
                  <div className="tool-sum">{tool.summary}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
        {list.length === 0 && <Empty title="没有匹配的工具" />}
      </div>
    </>
  )
}

function ToolIcon({ host, name }: { host: string; name: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) return <div className="tool-icon"><span style={{ fontWeight: 700 }}>{name.slice(0, 1)}</span></div>
  return (
    <div className="tool-icon">
      <img src={`https://www.google.com/s2/favicons?domain=${host}&sz=64`} alt="" onError={() => setFailed(true)} />
    </div>
  )
}
