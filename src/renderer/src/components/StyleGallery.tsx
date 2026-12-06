// 风格卡平铺：风格库和我的风格共用。截图本身就是卡片（网页横版、手机竖版各按自己的比例），下面只写名称。
// 截图由主进程渲染展示页得到：提取的风格是原网页快照，内置风格是示例页。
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

/** 进入可视区才请求截图；截不到时 failed 为 true，封面只留底色 */
export function useStyleShot(card: StyleCard): [React.RefObject<HTMLDivElement>, string | null, boolean] {
  const [shot, setShot] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let alive = true
    let requested = false
    setShot(null)
    setFailed(false)
    const observer = new IntersectionObserver((entries) => {
      if (requested || !entries.some((e) => e.isIntersecting)) return
      requested = true
      observer.disconnect()
      api.styleShot(card.meta.slug)
        .then((url) => { if (!alive) return; if (url) setShot(url); else setFailed(true) })
        .catch(() => { if (alive) setFailed(true) })
    }, { rootMargin: '320px' })
    observer.observe(el)
    return () => { alive = false; observer.disconnect() }
  }, [card.meta.slug, card.displayUrl])
  return [ref, shot, failed]
}

/** 风格封面：截图铺满，按平台比例；新建设计里选风格也用它 */
export function StyleCover({ card, children }: { card: StyleCard; children?: React.ReactNode }) {
  const bg = useMemo(() => parseStyle(card.designMD, card.meta.name).background, [card.designMD, card.meta.name])
  const [ref, shot, failed] = useStyleShot(card)
  const web = (card.meta.platform || 'web') === 'web'
  return (
    <div ref={ref} className={'gallery-cover ' + (web ? 'web' : 'app')} style={{ background: bg }}>
      {shot ? <img src={shot} alt="" loading="lazy" /> : !failed && <div className="shimmer" />}
      {children}
    </div>
  )
}

function GalleryCard({ card, favorite, onOpen }: { card: StyleCard; favorite: boolean; onOpen: () => void }) {
  return (
    <div className="gallery-card" onClick={onOpen} title={card.meta.name}>
      <StyleCover card={card}>
        {favorite && <span className="fav-mark"><Icon name="bookmark" size={10} /></span>}
      </StyleCover>
      <div className="gallery-name">{card.meta.name}</div>
    </div>
  )
}
