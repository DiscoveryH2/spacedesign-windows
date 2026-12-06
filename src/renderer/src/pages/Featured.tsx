import React, { useEffect, useMemo, useRef, useState } from 'react'
import type { CaseInsight, ElementItem, FeedItem, ProtoItem, StyleCard } from '@shared/types'
import { skills, skillCategories, tools, toolCategories, hostOf, skillOwner, type SkillItem, type ToolItem } from '@shared/catalogs'
import { api } from '../api'
import { formatStars, relativeTime } from '../hooks'
import { parseStyle, stylePrompt } from '../lib/designMd'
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

export function Featured({ section, styles, favorites, onToggleFavorite, onOpenDesign, onPaywall, onUsageChanged, onOpenSettings }: {
  section: Section
  styles: StyleCard[] | null
  favorites: string[]
  onToggleFavorite: (slug: string) => void
  onOpenDesign: (item: ProtoItem) => void
  onPaywall?: (trigger: 'insight') => void
  onUsageChanged?: () => void
  onOpenSettings?: () => void
}) {
  void onOpenDesign
  const title = SECTION_TITLES[section]
  if (section === 'styles') return <StyleSection title={title} styles={styles} favorites={favorites} onToggle={onToggleFavorite} />
  if (section === 'inspirations') return <InspirationSection title={title} onPaywall={onPaywall} onUsageChanged={onUsageChanged} onOpenSettings={onOpenSettings} />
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
            <CopyButton text={stylePrompt(selected)} label="复制给 Agent" />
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
  const tokens = useMemo(() => parseStyle(card.designMD, card.meta.name), [card.designMD, card.meta.name])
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

const FEED_PAGE_SIZE = 48

function feedPrompt(item: FeedItem): string {
  return `# 设计参考：${item.title}\n\n分类：${item.category}\n创作者：${item.creatorName}\n原始链接：${item.sourceUrl}\n\n请参考这个案例的视觉层次、动效节奏与交互细节，把结构与气质融入当前项目，不要照搬品牌名与原稿文案。`
}

function feedAnalyzePrompt(item: FeedItem): string {
  return `# 设计解读：${item.title}\n\n分类：${item.category}\n创作者：${item.creatorName}\n原始链接：${item.sourceUrl}\n\n请从以下四个方面帮我拆解这个设计案例：\n1. 一句话总结：核心视觉气质与信息层级。\n2. 好看在哪：配色、字体、留白、对齐、质感与动效亮点。\n3. 用了什么技术：大致实现路径与关键参数。\n4. 怎么复用到我的项目：给出可直接发给 Coding Agent 的提示词与设计关键词。`
}

function insightToMarkdown(item: FeedItem, ins: CaseInsight): string {
  const parts = [
    `# 解读：${item.title}`,
    `来自 SpaceDesign 灵感库 · ${item.creatorName}`,
    ins.summary,
    '## 好看在哪\n' + ins.highlights.map((p) => `- **${p.title}**：${p.detail}`).join('\n'),
    '## 用了什么技术\n' + ins.techniques.map((p) => `- **${p.title}**：${p.detail}`).join('\n'),
    `## 怎么描述给 AI\n\n${ins.prompt}\n\n${ins.promptEn}`,
    '## 设计关键词\n' + ins.keywords.map((k) => `- ${k.zh} ${k.en}：${k.meaning}`).join('\n'),
    '## 适合用在\n' + ins.scenarios.map((s) => `- ${s}`).join('\n'),
    '## 避坑\n' + ins.avoid.map((s) => `- ${s}`).join('\n'),
    `## 小练习\n${ins.practice}`
  ]
  return parts.join('\n\n')
}

function FeedCardMedia({ item }: { item: FeedItem }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [inView, setInView] = useState(false)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (!item.isVideo || !item.videoUrl) return
    const el = wrapRef.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting)
        setInView(visible)
        if (!visible) setPlaying(false)
      },
      { rootMargin: '120px' }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [item.isVideo, item.videoUrl])

  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    if (inView) {
      void v.play().catch(() => {})
    } else {
      v.pause()
    }
  }, [inView])

  return (
    <div
      ref={wrapRef}
      className="feed-media"
      style={{ aspectRatio: `${item.aspectW} / ${item.aspectH}` }}
    >
      {item.posterUrl && <img src={item.posterUrl} loading="lazy" alt={item.title} />}
      {inView && item.isVideo && item.videoUrl && (
        <video
          ref={videoRef}
          className={'feed-auto-video' + (playing ? ' is-ready' : '')}
          src={item.videoUrl}
          muted
          loop
          playsInline
          autoPlay
          preload="metadata"
          onPlaying={() => setPlaying(true)}
        />
      )}
    </div>
  )
}

function InspirationSection({ title, onPaywall, onUsageChanged, onOpenSettings }: {
  title: string
  onPaywall?: (trigger: 'insight') => void
  onUsageChanged?: () => void
  onOpenSettings?: () => void
}) {
  const [search, setSearch] = useState('')
  const feed = useFeed()
  const [tab, setTab] = useState('all')
  const [limit, setLimit] = useState(FEED_PAGE_SIZE)
  const [selectedFeed, setSelectedFeed] = useState<FeedItem | null>(null)
  const [insightOpen, setInsightOpen] = useState(false)
  const [insightLoading, setInsightLoading] = useState(false)
  const [insightData, setInsightData] = useState<CaseInsight | null>(null)
  const [insightError, setInsightError] = useState<string | null>(null)
  const [insightEn, setInsightEn] = useState(false)

  useEffect(() => { setLimit(FEED_PAGE_SIZE) }, [tab, search])

  useEffect(() => {
    if (!selectedFeed) {
      setInsightOpen(false)
      setInsightData(null)
      setInsightError(null)
      setInsightLoading(false)
      return
    }
    let alive = true
    setInsightError(null)
    setInsightLoading(false)
    setInsightEn(false)
    api.insightGet(selectedFeed.id).then((cached) => {
      if (!alive) return
      setInsightData(cached)
      setInsightOpen(Boolean(cached))
    }).catch(() => {
      if (!alive) return
      setInsightData(null)
      setInsightOpen(false)
    })
    return () => { alive = false }
  }, [selectedFeed])

  async function runInsight(item: FeedItem, force = false) {
    setInsightOpen(true)
    setInsightLoading(true)
    setInsightError(null)
    try {
      const res = await api.insightAnalyze(item, force)
      setInsightData(res)
      onUsageChanged?.()
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (msg.includes('PAYWALL_REQUIRED')) {
        onPaywall?.('insight')
        setInsightError('免费解读次数已用完，升级 Pro 买断版可不限次数解读。')
      } else if (msg.includes('NO_API_KEY')) {
        setInsightError('NO_API_KEY')
      } else {
        setInsightError(msg)
      }
    } finally {
      setInsightLoading(false)
    }
  }

  const categories = useMemo(() => {
    const set = new Set<string>()
    for (const item of feed) set.add(item.category)
    return [...set]
  }, [feed])

  const query = search.trim().toLowerCase()
  const cases = useMemo(() => feed.filter((item) => {
    if (tab !== 'all' && item.category !== tab) return false
    if (!query) return true
    return `${item.title} ${item.creatorName}`.toLowerCase().includes(query)
  }), [feed, tab, query])

  const visibleCases = useMemo(() => cases.slice(0, limit), [cases, limit])

  return (
    <>
      <TopBar title={title} trailing={<Search value={search} onChange={setSearch} placeholder="搜索灵感…" />}>
        <Tabs items={[{ value: 'all', title: '全部' }, ...categories.map((c) => ({ value: c, title: c }))]} value={tab} onChange={setTab} />
      </TopBar>
      <div className="content">
        {visibleCases.length > 0 ? (
          <>
            <div className="feed-grid">
              {visibleCases.map((item) => (
                <div key={item.id} className="feed-card" onClick={() => setSelectedFeed(item)}>
                  <FeedCardMedia item={item} />
                  <div className="feed-title">{item.title}</div>
                  <div className="feed-meta">{item.creatorName} · {item.category}</div>
                </div>
              ))}
            </div>
            {cases.length > visibleCases.length && (
              <div className="load-more-row">
                <Button onClick={() => setLimit((n) => n + FEED_PAGE_SIZE)}>
                  加载更多（已显示 {visibleCases.length} / {cases.length}）
                </Button>
              </div>
            )}
          </>
        ) : (
          <Empty title="没有匹配的灵感" />
        )}
      </div>

      <Drawer
        open={!!selectedFeed}
        onClose={() => setSelectedFeed(null)}
        title={selectedFeed?.title ?? ''}
        actions={selectedFeed && (
          <>
            <Button
              tone={insightOpen ? 'primary' : 'secondary'}
              disabled={insightLoading}
              onClick={() => {
                if (insightOpen && insightData) setInsightOpen(false)
                else if (insightData) setInsightOpen(true)
                else void runInsight(selectedFeed, false)
              }}
            >
              <Icon name="sparkles" size={13} /> {insightLoading ? '解读中…' : '设计解读'}
            </Button>
            {selectedFeed.sourceUrl && (
              <Button tone="ghost" onClick={() => api.openExternal(selectedFeed.sourceUrl)}>
                查看原帖 <Icon name="external" size={12} />
              </Button>
            )}
            <CopyButton text={feedPrompt(selectedFeed)} label="复制给 Agent" />
          </>
        )}
      >
        {selectedFeed && (
          <div className={'feed-detail-split' + (insightOpen ? ' has-insight' : '')}>
            <div className="feed-detail">
              <div className="feed-detail-stage">
                {selectedFeed.isVideo && selectedFeed.videoUrl
                  ? <video controls autoPlay loop muted playsInline poster={selectedFeed.posterUrl} src={selectedFeed.videoUrl} />
                  : selectedFeed.posterUrl && <img src={selectedFeed.posterUrl} alt={selectedFeed.title} />}
              </div>
              <div className="feed-detail-meta">
                <span>{selectedFeed.creatorName}</span>
                <span className="badge">{selectedFeed.category}</span>
              </div>
            </div>

            {insightOpen && (
              <aside className="insight-pane">
                {insightLoading ? (
                  <div className="insight-state">
                    <div className="insight-state-title">正在看封面与拆解设计亮点…</div>
                    <div className="insight-skeleton" />
                    <div className="insight-skeleton short" />
                    <div className="insight-skeleton tall" />
                  </div>
                ) : insightError === 'NO_API_KEY' ? (
                  <div className="insight-state">
                    <div className="insight-state-title">先配置模型 API Key，或直接交给 Agent</div>
                    <div className="hint-line">
                      在「设置」里填入你自己的 OpenAI 兼容或 Claude API Key，即可在客户端内直接生成「好看在哪 / 用了什么技术 / 中英 AI 提示词 / 设计关键词」；也可以直接把解读提示词复制给外部 Agent。
                    </div>
                    <div className="form-actions" style={{ marginTop: 8, flexWrap: 'wrap' }}>
                      <Button tone="primary" onClick={() => { setSelectedFeed(null); onOpenSettings?.() }}>去设置填写 Key</Button>
                      <CopyButton text={feedAnalyzePrompt(selectedFeed)} label="复制解读提示词给 Agent" tone="secondary" />
                    </div>
                  </div>
                ) : insightError ? (
                  <div className="insight-state">
                    <div className="insight-state-title">解读没成功</div>
                    <div className="hint-line">{insightError}</div>
                    <div className="form-actions" style={{ marginTop: 8, flexWrap: 'wrap' }}>
                      <Button tone="primary" onClick={() => void runInsight(selectedFeed, true)}>再试一次</Button>
                      <Button tone="ghost" onClick={() => { setSelectedFeed(null); onOpenSettings?.() }}>检查模型设置</Button>
                    </div>
                  </div>
                ) : insightData ? (
                  <div className="insight-content">
                    <div className="insight-summary">{insightData.summary}</div>

                    {insightData.highlights.length > 0 && (
                      <div className="insight-sec">
                        <div className="insight-sec-title">好看在哪</div>
                        {insightData.highlights.map((p, i) => (
                          <div key={i} className="insight-point">
                            <strong>{p.title}</strong>
                            <p>{p.detail}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {insightData.techniques.length > 0 && (
                      <div className="insight-sec">
                        <div className="insight-sec-title">用了什么技术</div>
                        {insightData.techniques.map((p, i) => (
                          <div key={i} className="insight-point">
                            <strong>{p.title}</strong>
                            <p>{p.detail}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {(insightData.prompt || insightData.promptEn) && (
                      <div className="insight-sec">
                        <div className="insight-sec-head">
                          <div className="insight-sec-title">怎么描述给 AI</div>
                          <div className="seg-pills insight-lang-seg">
                            <button type="button" className={'seg-pill' + (!insightEn ? ' on' : '')} onClick={() => setInsightEn(false)}>中文</button>
                            <button type="button" className={'seg-pill' + (insightEn ? ' on' : '')} onClick={() => setInsightEn(true)}>EN</button>
                          </div>
                        </div>
                        <div className="insight-prompt-box">
                          <p>{insightEn ? (insightData.promptEn || insightData.prompt) : insightData.prompt}</p>
                          <CopyButton text={insightEn ? (insightData.promptEn || insightData.prompt) : insightData.prompt} label="复制提示词" tone="secondary" className="sm" />
                        </div>
                      </div>
                    )}

                    {insightData.keywords.length > 0 && (
                      <div className="insight-sec">
                        <div className="insight-sec-title">设计关键词（点击复制）</div>
                        <div className="insight-keywords">
                          {insightData.keywords.map((k, i) => (
                            <button
                              key={i}
                              type="button"
                              className="insight-kw"
                              title={k.meaning}
                              onClick={() => { void api.copy(`${k.zh} ${k.en}`); toast(`已复制「${k.zh}」`) }}
                            >
                              <span>{k.zh}</span>
                              <small>{k.en}</small>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {insightData.scenarios.length > 0 && (
                      <div className="insight-sec">
                        <div className="insight-sec-title">适合用在</div>
                        <ul className="insight-list">{insightData.scenarios.map((s, i) => <li key={i}>{s}</li>)}</ul>
                      </div>
                    )}

                    {insightData.avoid.length > 0 && (
                      <div className="insight-sec">
                        <div className="insight-sec-title">避坑</div>
                        <ul className="insight-list">{insightData.avoid.map((s, i) => <li key={i}>{s}</li>)}</ul>
                      </div>
                    )}

                    {insightData.practice && (
                      <div className="insight-sec">
                        <div className="insight-sec-title">小练习</div>
                        <p className="insight-practice">{insightData.practice}</p>
                      </div>
                    )}

                    <div className="form-actions" style={{ paddingTop: 4 }}>
                      <CopyButton text={insightToMarkdown(selectedFeed, insightData)} label="复制整份解读" tone="secondary" className="sm" />
                      <Button tone="ghost" className="sm" onClick={() => void runInsight(selectedFeed, true)}>重新解读</Button>
                    </div>
                  </div>
                ) : null}
              </aside>
            )}
          </div>
        )}
      </Drawer>
    </>
  )
}

function useFeed(): FeedItem[] {
  const [items, setItems] = useState<FeedItem[]>([])
  useEffect(() => { api.feed().then((res) => setItems(res.items)).catch(() => setItems([])) }, [])
  return items
}

/* ---------------- 元素库 ---------------- */

const ELEMENT_KINDS: Array<[string, string]> = [['all', '全部'], ['motion', '动效'], ['comp', '组件'], ['icon', '图标'], ['palette', '配色'], ['font', '字体']]

function ElementSection({ title }: { title: string }) {
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState('all')
  const [items, setItems] = useState<ElementItem[]>([])
  const [selected, setSelected] = useState<ElementItem | null>(null)
  const [drawerTab, setDrawerTab] = useState<'preview' | 'spec'>('preview')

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
              <div key={el.slug} className="element-card card hoverable" onClick={() => { setSelected(el); setDrawerTab('preview') }}>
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
      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {selected.name}
            <span className="badge">{selected.kindTitle}</span>
          </div>
        ) : ''}
        actions={selected && (
          <>
            <Tabs
              items={[{ value: 'preview', title: '实时预览' }, { value: 'spec', title: '规范与源码' }]}
              value={drawerTab}
              onChange={(v) => setDrawerTab(v as 'preview' | 'spec')}
            />
            {selected.elementMD && <CopyButton text={selected.elementMD} label="复制给 Agent" />}
          </>
        )}
      >
        {selected && (drawerTab === 'preview'
          ? <iframe className="iframe-frame" src={selected.previewUrl} title={selected.name} />
          : <pre className="code-view">{selected.elementMD || '暂无规范内容'}</pre>)}
      </Drawer>
    </>
  )
}

/* ---------------- Skill 库 ---------------- */

function skillPrompt(skill: SkillItem): string {
  return `# 设计 Skill：${skill.name}\n\n作者：${skill.author}\n仓库：${skill.repo}\n地址：${skill.url}\n\n${skill.summary}\n\n如果你本地已安装这个 Skill，请按其中的规则执行；若未安装，请遵循以上设计原则完成当前界面的设计与实现。`
}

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
      if (stale) void refresh()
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
        <Tabs items={[{ value: 'all', title: '全部', count: skills.length }, ...(Object.keys(skillCategories) as Array<keyof typeof skillCategories>).map((key) => ({ value: key, title: skillCategories[key].title }))]} value={category} onChange={setCategory} />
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
                      <button
                        type="button"
                        className="card-mini-action"
                        onClick={(e) => {
                          e.stopPropagation()
                          void api.copy(skillPrompt(skill))
                          toast(`已复制 ${skill.name} 给 Agent`)
                        }}
                      >
                        <Icon name="copy" size={11} /> 复制
                      </button>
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

function toolPrompt(tool: ToolItem): string {
  const catTitle = toolCategories[tool.category]?.title ?? tool.category
  return `# 设计工具：${tool.name}\n\n网址：${tool.url}\n分类：${catTitle}\n\n${tool.summary}`
}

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
        <Tabs items={[{ value: 'all', title: '全部', count: tools.length }, ...(Object.keys(toolCategories) as Array<keyof typeof toolCategories>).map((key) => ({ value: key, title: toolCategories[key].title }))]} value={category} onChange={setCategory} />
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
                    <button
                      type="button"
                      className="card-mini-action"
                      onClick={(e) => {
                        e.stopPropagation()
                        void api.copy(toolPrompt(tool))
                        toast(`已复制 ${tool.name}`)
                      }}
                    >
                      <Icon name="copy" size={11} /> 复制
                    </button>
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
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  return (
    <div className="tool-icon">
      {!loaded && <span className="tool-icon-fallback">{name.slice(0, 1).toUpperCase()}</span>}
      {!failed && (
        <img
          src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`}
          alt=""
          loading="lazy"
          style={{ opacity: loaded ? 1 : 0 }}
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth > 0) setLoaded(true)
            else setFailed(true)
          }}
          onError={() => setFailed(true)}
        />
      )}
    </div>
  )
}
