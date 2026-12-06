import React, { useEffect, useMemo, useRef, useState } from 'react'
import type { CaseInsight, ElementItem, FeedItem, ProtoItem, StyleCard } from '@shared/types'
import { skills, skillCategories, tools, toolCategories, hostOf, skillOwner, type SkillItem, type ToolItem } from '@shared/catalogs'
import { api } from '../api'
import { formatStars } from '../hooks'
import { stylePrompt } from '../lib/designMd'
import { Drawer } from '../components/Drawer'
import { StyleGallery } from '../components/StyleGallery'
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

export function Featured({ section, stylePlatform, setStylePlatform, styles, favorites, onToggleFavorite, onOpenDesign, onPaywall, onUsageChanged, onOpenSettings }: {
  section: Section
  stylePlatform: string
  setStylePlatform: (p: string) => void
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
  if (section === 'styles') return <StyleSection title={title} platform={stylePlatform} setPlatform={setStylePlatform} styles={styles} favorites={favorites} onToggle={onToggleFavorite} />
  if (section === 'inspirations') return <InspirationSection title={title} onPaywall={onPaywall} onUsageChanged={onUsageChanged} onOpenSettings={onOpenSettings} />
  if (section === 'elements') return <ElementSection title={title} />
  if (section === 'skills') return <SkillSection title={title} />
  return <ToolSection title={title} />
}

const INSPIRATION_CATEGORIES = ['Motion', 'Web', 'Product', 'Branding', '3D', 'Illustration', 'Print']
const CATEGORY_TITLES: Record<string, string> = {
  Motion: '动效', Web: '网页', Product: '产品', Branding: '品牌', '3D': '3D', Illustration: '插画', Print: '平面'
}
const categoryTitle = (raw: string) => CATEGORY_TITLES[raw] ?? raw

function TopBar({ title, children, trailing }: { title: string; children?: React.ReactNode; trailing?: React.ReactNode }) {
  return (
    <header className="topbar" aria-label={title}>
      {children}
      <div className="trailing">{trailing}</div>
    </header>
  )
}

/* ---------------- 风格库 ---------------- */

export function StyleSection({ title, platform, setPlatform, styles, favorites, onToggle }: {
  title: string
  platform: string
  setPlatform: (p: string) => void
  styles: StyleCard[] | null
  favorites: string[]
  onToggle: (slug: string) => void
}) {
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

  // 和原生版一样：APP 排第一个并默认选中，「全部」放最后
  const platformTabs = [
    { value: 'app', title: 'APP' },
    { value: 'web', title: '网页/PPT' },
    { value: 'miniapp', title: '小程序' },
    { value: 'all', title: '全部' }
  ]

  return (
    <>
      <TopBar title={title} trailing={<Search value={search} onChange={setSearch} placeholder="搜索风格…" />}>
        <Tabs items={platformTabs} value={platform} onChange={setPlatform} />
      </TopBar>
      <div className="content">
        {filtered.length === 0 ? <Empty title="没有匹配的风格卡" /> : (
          <StyleGallery cards={filtered} favorites={favorites} onOpen={(card) => { setSelected(card); setMode('preview') }} />
        )}
      </div>

      <Drawer
        full
        backLabel="全部风格"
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
          selected.displayUrl
            ? <iframe className="iframe-frame" src={selected.displayUrl} title={selected.meta.name} />
            : <div className="empty"><div className="empty-title">这张卡没有示例页面</div></div>
        ) : (
          <pre className="code-view">{selected.designMD}</pre>
        ))}
      </Drawer>
    </>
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

/** 容器宽度，决定瀑布流列数 */
function useWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver((entries) => setWidth(entries[0]?.contentRect.width ?? 0))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width]
}

/** 卡片比例限制在 0.72 到 1.65 之间，太高太扁的图不至于撑坏一列 */
function cardAspect(item: FeedItem): number {
  const r = item.aspectW > 0 && item.aspectH > 0 ? item.aspectW / item.aspectH : 1.6
  return Math.min(Math.max(r, 0.72), 1.65)
}

/** 贪心分列：每张卡放进当前最矮的一列，和原生版一样 */
function distributeColumns(items: FeedItem[], count: number): FeedItem[][] {
  const cols = Math.max(1, count)
  const buckets: FeedItem[][] = Array.from({ length: cols }, () => [])
  const heights = new Array(cols).fill(0)
  for (const item of items) {
    let idx = 0
    for (let i = 1; i < cols; i++) if (heights[i] < heights[idx]) idx = i
    buckets[idx].push(item)
    heights[idx] += 1 / cardAspect(item) + 0.28
  }
  return buckets
}

function columnCount(width: number): number {
  if (width >= 1040) return 4
  if (width >= 740) return 3
  if (width >= 480) return 2
  return 1
}

function CreatorAvatar({ item, size = 18 }: { item: FeedItem; size?: number }) {
  const [failed, setFailed] = useState(false)
  const initial = item.creatorName.replace(/^@/, '').slice(0, 1).toUpperCase() || '?'
  if (item.creatorAvatar && !failed) {
    return <img className="feed-avatar" style={{ width: size, height: size }} src={item.creatorAvatar} alt="" loading="lazy" onError={() => setFailed(true)} />
  }
  return <span className="feed-avatar" style={{ width: size, height: size }}>{initial}</span>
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
    if (inView) void v.play().catch(() => {})
    else v.pause()
  }, [inView])

  const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  return (
    <div ref={wrapRef} className="feed-media" style={{ aspectRatio: String(cardAspect(item)) }}>
      {item.posterUrl && <img src={item.posterUrl} loading="lazy" alt={item.title} />}
      {inView && !reduceMotion && item.isVideo && item.videoUrl && (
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

function FeedStage({ item, playing, muted }: { item: FeedItem; playing: boolean; muted: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    if (playing) void v.play().catch(() => {})
    else v.pause()
  }, [playing])
  return (
    <div className="feed-stage-wrap">
      <div className="feed-stage">
        {item.isVideo && item.videoUrl
          ? <video ref={videoRef} autoPlay loop muted={muted} playsInline poster={item.posterUrl} src={item.videoUrl} />
          : item.posterUrl && <img src={item.posterUrl} alt={item.title} />}
      </div>
      <div className="feed-stage-meta">
        <CreatorAvatar item={item} size={22} />
        <span>{item.creatorName}</span>
        {item.sourceUrl && <><span style={{ color: 'var(--tertiary)' }}>·</span><span className="src">{item.sourceUrl}</span></>}
      </div>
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
  const [playing, setPlaying] = useState(true)
  const [muted, setMuted] = useState(true)
  const [gridRef, gridWidth] = useWidth<HTMLDivElement>()
  const sentinelRef = useRef<HTMLDivElement>(null)

  useEffect(() => { setLimit(FEED_PAGE_SIZE) }, [tab, search])

  useEffect(() => {
    setPlaying(true)
    setMuted(true)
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
        setInsightError(msg.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
      }
    } finally {
      setInsightLoading(false)
    }
  }

  function tapInsight(item: FeedItem) {
    if (insightOpen) { setInsightOpen(false); return }
    if (insightData || insightLoading) { setInsightOpen(true); return }
    void runInsight(item, false)
  }

  const categories = useMemo(() => {
    const extra = [...new Set(feed.map((item) => item.category))].filter((c) => !INSPIRATION_CATEGORIES.includes(c)).sort()
    return [...INSPIRATION_CATEGORIES, ...extra]
  }, [feed])

  const query = search.trim().toLowerCase()
  const cases = useMemo(() => feed.filter((item) => {
    if (tab !== 'all' && item.category !== tab) return false
    if (!query) return true
    return `${item.title} ${item.creatorName} ${item.category}`.toLowerCase().includes(query)
  }), [feed, tab, query])

  const visibleCases = useMemo(() => cases.slice(0, limit), [cases, limit])
  const columns = useMemo(() => distributeColumns(visibleCases, columnCount(gridWidth || 1040)), [visibleCases, gridWidth])

  // 滚到底自动加载下一批
  useEffect(() => {
    const el = sentinelRef.current
    if (!el || cases.length <= limit) return
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setLimit((n) => n + FEED_PAGE_SIZE)
    }, { rootMargin: '600px' })
    io.observe(el)
    return () => io.disconnect()
  }, [cases.length, limit])

  return (
    <>
      <TopBar title={title} trailing={<>
        {cases.length > 0 && <span className="badge" style={{ fontSize: 11.5, padding: '5px 9px' }}>共 {cases.length} 条</span>}
        <Search value={search} onChange={setSearch} placeholder="搜索灵感…" />
      </>}>
        <Tabs items={[{ value: 'all', title: '全部' }, ...categories.map((c) => ({ value: c, title: categoryTitle(c) }))]} value={tab} onChange={setTab} />
      </TopBar>
      <div className="content">
        <div ref={gridRef}>
          {visibleCases.length > 0 ? (
            <>
              <div className="masonry">
                {columns.map((col, i) => (
                  <div key={i} className="masonry-col">
                    {col.map((item) => (
                      <div key={item.id} className="feed-card" onClick={() => setSelectedFeed(item)}>
                        <FeedCardMedia item={item} />
                        <div className="feed-title">{item.title}</div>
                        <div className="feed-byline">
                          <CreatorAvatar item={item} />
                          <span>{item.creatorName}</span>
                          <span>·</span>
                          <span>{categoryTitle(item.category)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
              {cases.length > visibleCases.length && <div ref={sentinelRef} className="feed-sentinel" />}
            </>
          ) : (
            <Empty title={feed.length === 0 ? '正在加载灵感库…' : '没有匹配的灵感'} />
          )}
        </div>
      </div>

      <Drawer
        full
        backLabel="设计案例"
        open={!!selectedFeed}
        onClose={() => setSelectedFeed(null)}
        title={selectedFeed ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{selectedFeed.title}</span>
            <span className="badge">{categoryTitle(selectedFeed.category)}</span>
          </div>
        ) : ''}
        actions={selectedFeed && (
          <>
            {selectedFeed.isVideo && selectedFeed.videoUrl && (
              <>
                <Button tone="ghost" className="icon" title={playing ? '暂停播放' : '继续播放'} onClick={() => setPlaying((p) => !p)}>
                  <Icon name={playing ? 'pause' : 'play'} size={13} />
                </Button>
                <Button tone="ghost" className="icon" title={muted ? '取消静音' : '静音'} onClick={() => setMuted((m) => !m)}>
                  <Icon name={muted ? 'mute' : 'sound'} size={14} />
                </Button>
              </>
            )}
            {selectedFeed.sourceUrl && (
              <Button tone="ghost" onClick={() => api.openExternal(selectedFeed.sourceUrl)}>
                打开 X 原帖 <Icon name="external" size={12} />
              </Button>
            )}
            <Button tone="secondary" disabled={insightLoading && !insightOpen} onClick={() => tapInsight(selectedFeed)}>
              <Icon name="sparkles" size={13} /> {insightOpen ? '收起解读' : insightLoading ? '解读中…' : '解读设计'}
            </Button>
            <CopyButton text={feedPrompt(selectedFeed)} label="复制给 Agent" />
          </>
        )}
      >
        {selectedFeed && (
          <div className={'feed-detail-split' + (insightOpen ? ' has-insight' : '')}>
            <FeedStage item={selectedFeed} playing={playing} muted={muted} />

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

/** 动效、组件：把示例页（元素在 560×420 舞台中间）放大 1.55 倍裁进卡片，进入可视区才加载，动效直接播起来 */
function ElementLive({ el }: { el: ElementItem }) {
  const ref = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(false)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    const io = new IntersectionObserver((entries) => setInView(entries.some((e) => e.isIntersecting)), { rootMargin: '200px' })
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect
      if (r && r.width > 0) setScale(Math.max(r.width / 560, r.height / 420) * 1.55)
    })
    io.observe(node)
    ro.observe(node)
    return () => { io.disconnect(); ro.disconnect() }
  }, [])
  return (
    <div ref={ref} className="el-stage">
      {inView && (
        <iframe
          src={el.previewUrl}
          title={el.name}
          tabIndex={-1}
          scrolling="no"
          style={{ transform: `translate(-50%, -50%) scale(${scale})` }}
        />
      )}
    </div>
  )
}

function ElementCover({ el }: { el: ElementItem }) {
  if (el.kind === 'motion' || el.kind === 'comp') return <ElementLive el={el} />
  return (
    <div className="el-stage">
      {el.kind === 'palette' && el.colors.length > 0 ? (
        <div className="el-swatches">{el.colors.slice(0, 5).map((c, i) => <i key={i} style={{ background: c }} />)}</div>
      ) : el.kind === 'font' ? (
        <div className="el-font">Aa<small>永字</small></div>
      ) : el.kind === 'icon' ? (
        <ElementLive el={el} />
      ) : (
        <div className="el-icon"><Icon name="palette" size={28} /></div>
      )}
    </div>
  )
}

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
  const groups = ELEMENT_KINDS.slice(1)
    .map(([value, name]) => ({ value, name, list: filtered.filter((el) => el.kind === value) }))
    .filter((g) => g.list.length > 0)

  return (
    <>
      <TopBar title={title} trailing={<Search value={search} onChange={setSearch} placeholder="搜索元素…" />}>
        <Tabs items={ELEMENT_KINDS.map(([value, name]) => ({ value, title: name }))} value={kind} onChange={setKind} />
      </TopBar>
      <div className="content">
        {filtered.length === 0 ? <Empty title="没有匹配的元素" /> : (
          <div className="el-groups">
            {groups.map((g) => (
              <section key={g.value}>
                {groups.length > 1 && <div className="style-group-title">{g.name}</div>}
                <div className="el-grid">
                  {g.list.map((el) => (
                    <div key={el.slug} className="el-card" title={el.summary} onClick={() => { setSelected(el); setDrawerTab('preview') }}>
                      <ElementCover el={el} />
                      <div className="el-name">{el.name}</div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
      <Drawer
        full
        backLabel="全部元素"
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

  // 星标数过期就在后台安静更新，没有手动按钮
  useEffect(() => {
    let alive = true
    api.stars().then((cache) => {
      if (!alive) return
      setCounts(cache.counts)
      const stale = !cache.updatedAt || Date.now() - new Date(cache.updatedAt).getTime() > 6 * 3600 * 1000
      if (stale) api.refreshStars().then((next) => { if (alive) setCounts(next.counts) }).catch(() => {})
    }).catch(() => {})
    return () => { alive = false }
  }, [])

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
        trailing={<Search value={search} onChange={setSearch} placeholder="搜索 Skill 或作者…" />}>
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
