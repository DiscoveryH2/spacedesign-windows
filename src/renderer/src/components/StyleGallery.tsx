// 风格卡平铺：风格库和我的风格共用。截图本身就是卡片（网页横版、手机竖版各按自己的比例），下面只写名称。
// 截图由主进程渲染展示页得到：每张风格卡截首屏、三分之一、三分之二三屏，悬停出现左右箭头和指示点；
// 悬停 300ms 后把示例页面真的跑起来，看到动效，移开就销毁。
import React, { useEffect, useMemo, useRef, useState } from 'react'
import type { StyleCard } from '@shared/types'
import { api } from '../api'
import { parseStyle } from '../lib/designMd'
import { Icon } from './ui'

const PLATFORM_ORDER: Array<{ value: string; title: string }> = [
  { value: 'app', title: 'APP' },
  { value: 'web', title: '网页/PPT' },
  { value: 'miniapp', title: '小程序' }
]

/** 和主进程 shots.ts 一致：一张卡最多三屏 */
const MAX_FRAMES = 3
const LIVE_DELAY_MS = 300
const LIVE_TIMEOUT_MS = 4000
/** 示例页面的视口，和截图时一致：网页 1440x900，手机 390x844 */
const LIVE_VIEWPORT: Record<'web' | 'app', { width: number; height: number }> = {
  web: { width: 1440, height: 900 },
  app: { width: 390, height: 844 }
}

export function StyleGallery({ cards, favorites, onOpen }: {
  cards: StyleCard[]
  favorites: string[]
  onOpen: (card: StyleCard) => void
}) {
  const groups = useMemo(() => PLATFORM_ORDER
    .map((p) => ({ ...p, list: cards.filter((c) => (c.meta.platform || 'web') === p.value) }))
    .filter((g) => g.list.length > 0), [cards])

  return (
    <div className="style-groups">
      {groups.map((g) => (
        <section key={g.value}>
          {groups.length > 1 && <div className="style-group-title">{g.title}</div>}
          <div className={g.value === 'web' ? 'gallery-web' : 'gallery-app'}>
            {g.list.map((card) => (
              <GalleryCard key={card.meta.slug} card={card} favorite={favorites.includes(card.meta.slug)} onOpen={() => onOpen(card)} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

/** 主进程返回的链接末尾带 #n=3，表示缓存里连着的三屏；按 shot-0 推出后面两屏 */
function parseShotFrames(url: string | null): string[] {
  if (!url) return []
  const hashAt = url.indexOf('#')
  const base = hashAt >= 0 ? url.slice(0, hashAt) : url
  const raw = hashAt >= 0 ? url.slice(hashAt + 1).replace(/^n=/, '') : '1'
  const count = Math.min(MAX_FRAMES, Math.max(1, Number(raw) || 1))
  if (count <= 1 || !/\/shot-0\.png$/.test(base)) return [base]
  const frames = [base]
  for (let i = 1; i < count; i++) frames.push(base.replace(/shot-0\.png$/, `shot-${i}.png`))
  return frames
}

function useReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)'
  const [reduce, setReduce] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(query).matches === true)
  useEffect(() => {
    const mq = window.matchMedia?.(query)
    if (!mq) return
    const onChange = () => setReduce(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduce
}

/**
 * 进入可视区才请求截图（滚动到附近也算），同时记住卡片现在是不是真的在视口里，
 * 悬停 live 预览只对看得见的卡片开。
 */
export function useStyleShot(card: StyleCard): {
  ref: React.RefObject<HTMLDivElement>
  shot: string | null
  frames: string[]
  failed: boolean
  visible: boolean
} {
  const [shot, setShot] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [visible, setVisible] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let alive = true
    let requested = false
    setShot(null)
    setFailed(false)
    const requestObserver = new IntersectionObserver((entries) => {
      if (requested || !entries.some((e) => e.isIntersecting)) return
      requested = true
      requestObserver.disconnect()
      api.styleShot(card.meta.slug)
        .then((url) => { if (!alive) return; if (url) setShot(url); else setFailed(true) })
        .catch(() => { if (alive) setFailed(true) })
    }, { rootMargin: '320px' })
    const visibilityObserver = new IntersectionObserver((entries) => {
      if (!alive) return
      const entry = entries[entries.length - 1]
      setVisible(Boolean(entry?.isIntersecting && entry.intersectionRatio > 0))
    }, { threshold: 0.01 })
    requestObserver.observe(el)
    visibilityObserver.observe(el)
    return () => {
      alive = false
      requestObserver.disconnect()
      visibilityObserver.disconnect()
    }
  }, [card.meta.slug, card.displayUrl])
  const frames = useMemo(() => parseShotFrames(shot), [shot])
  return { ref, shot, frames, failed, visible }
}

/** 风格封面：截图铺满，按平台比例；新建设计里选风格也用它（不传 interactive 就是静态封面） */
export function StyleCover({ card, children, interactive = false, hovered = false }: {
  card: StyleCard
  children?: React.ReactNode
  interactive?: boolean
  hovered?: boolean
}) {
  const bg = useMemo(() => parseStyle(card.designMD, card.meta.name).background, [card.designMD, card.meta.name])
  const { ref, frames, failed, visible } = useStyleShot(card)
  const [index, setIndex] = useState(0)
  const [live, setLive] = useState(false)
  const [liveReady, setLiveReady] = useState(false)
  const [liveFailed, setLiveFailed] = useState(false)
  /** 手动翻过屏就先看截图，别让 live 页把刚翻到的那一屏盖住；移开鼠标后恢复 */
  const [browsingFrames, setBrowsingFrames] = useState(false)
  const [scale, setScale] = useState(0)
  const reduce = useReducedMotion()
  const web = (card.meta.platform || 'web') === 'web'
  const viewport = web ? LIVE_VIEWPORT.web : LIVE_VIEWPORT.app
  // 只有真的存在示例页面才开 live，没有就老老实实看截图
  const liveUrl = card.previewUrl

  useEffect(() => {
    setIndex(0)
    setLive(false)
    setLiveReady(false)
    setLiveFailed(false)
    setBrowsingFrames(false)
  }, [card.meta.slug])

  useEffect(() => {
    if (index < frames.length) return
    setIndex(0)
  }, [frames.length, index])

  // 悬停 300ms 才加载示例页面；移开鼠标、卡片滚出视口、开启减少动效都直接销毁
  useEffect(() => {
    if (!interactive || !hovered || !visible || reduce || !liveUrl || liveFailed || browsingFrames) {
      setLive(false)
      setLiveReady(false)
      return
    }
    const timer = window.setTimeout(() => setLive(true), LIVE_DELAY_MS)
    return () => {
      window.clearTimeout(timer)
      setLive(false)
    }
  }, [interactive, hovered, visible, reduce, liveUrl, liveFailed, browsingFrames])

  // 加载超时就静默退回截图，不把错误页留在卡片上；真的加载出来了就撤掉看门狗
  useEffect(() => {
    if (!live || liveReady) return
    const timer = window.setTimeout(() => {
      setLiveFailed(true)
      setLive(false)
    }, LIVE_TIMEOUT_MS)
    return () => window.clearTimeout(timer)
  }, [live, liveReady])

  // 移开鼠标后清掉失败与手动翻屏标记，下次悬停还愿意再试一次 live
  useEffect(() => {
    if (hovered) return
    setLiveFailed(false)
    setBrowsingFrames(false)
  }, [hovered])

  // iframe 按卡片宽度等比缩放，视口比例和卡片比例一致，正好铺满
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const width = el.getBoundingClientRect().width
      if (width > 0) setScale(width / viewport.width)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref, viewport.width, hovered, live])

  const multiple = frames.length > 1
  const controls = interactive && multiple
  const showLive = Boolean(live && liveUrl && !reduce)

  function step(delta: number) {
    setBrowsingFrames(true)
    setIndex((current) => (current + delta + frames.length) % frames.length)
  }

  return (
    <div
      ref={ref}
      className={'gallery-cover ' + (web ? 'web' : 'app')
        + (interactive ? ' is-interactive' : '')
        + (hovered && interactive ? ' is-hovered' : '')}
      style={{ background: bg }}
    >
      {frames.length > 0
        ? frames.map((frame, i) => (
          <img
            key={frame}
            src={frame}
            alt=""
            draggable={false}
            className={'cover-frame' + (i === index ? ' on' : '')}
          />
        ))
        : !failed && <div className="shimmer" />}

      {showLive && (
        <div className={'cover-live' + (liveReady ? ' on' : '')} aria-hidden="true">
          <iframe
            src={liveUrl ?? undefined}
            title={`${card.meta.name} 动效预览`}
            scrolling="no"
            tabIndex={-1}
            style={{ width: viewport.width, height: viewport.height, transform: `scale(${scale || 1})` }}
            onLoad={() => setLiveReady(true)}
            onError={() => { setLiveFailed(true); setLive(false) }}
          />
        </div>
      )}

      {controls && (
        <>
          <button
            type="button"
            className="cover-nav prev"
            title="上一屏"
            aria-label="上一屏"
            onClick={(e) => { e.stopPropagation(); step(-1) }}
          >
            <Icon name="chevronLeft" size={12} />
          </button>
          <button
            type="button"
            className="cover-nav next"
            title="下一屏"
            aria-label="下一屏"
            onClick={(e) => { e.stopPropagation(); step(1) }}
          >
            <Icon name="chevronRight" size={12} />
          </button>
          <div className="cover-dots" role="tablist" aria-label="预览屏">
            {frames.map((frame, i) => (
              <button
                key={frame}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`第 ${i + 1} 屏`}
                title={`第 ${i + 1} 屏`}
                className={'cover-dot' + (i === index ? ' on' : '')}
                onClick={(e) => { e.stopPropagation(); setBrowsingFrames(true); setIndex(i) }}
              />
            ))}
          </div>
        </>
      )}

      {children}
    </div>
  )
}

function GalleryCard({ card, favorite, onOpen }: { card: StyleCard; favorite: boolean; onOpen: () => void }) {
  const [hover, setHover] = useState(false)
  return (
    <div
      className="gallery-card"
      onClick={onOpen}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      title={card.meta.name}
    >
      <StyleCover card={card} interactive hovered={hover}>
        {favorite && <span className="fav-mark"><Icon name="bookmark" size={10} /></span>}
      </StyleCover>
      <div className="gallery-name">{card.meta.name}</div>
    </div>
  )
}
