import React, { useCallback, useEffect, useState } from 'react'

const ICONS: Record<string, string[]> = {
  sparkles: ['M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8z', 'M18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z'],
  lightbulb: ['M9 18h6', 'M10 21h4', 'M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.8V16h5v-.3c0-.7.4-1.4 1-1.8A6 6 0 0 0 12 3z'],
  palette: ['M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 2.5-2.5c0-.7-.3-1.3-.8-1.7-.5-.4-.8-1-.8-1.7V14h3a3 3 0 0 0 3-3V9'],
  layers: ['M12 3L3 8l9 5 9-5z', 'M3 12l9 5 9-5', 'M3 16l9 5 9-5'],
  book: ['M4 5a2 2 0 0 1 2-2h5v18H6a2 2 0 0 1-2-2z', 'M20 5a2 2 0 0 0-2-2h-5v18h5a2 2 0 0 0 2-2z'],
  wrench: ['M14.5 6.5a3.5 3.5 0 0 0-4.9 4.2L4 16.3V20h3.7l5.6-5.6a3.5 3.5 0 0 0 4.2-4.9l-2.4 2.4-2.8-2.8z'],
  pen: ['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z'],
  window: ['M4 5h16v14H4z', 'M4 9h16'],
  doc: ['M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 3v5h5'],
  settings: ['M4 6h10', 'M18 6h2', 'M4 12h2', 'M10 12h10', 'M4 18h6', 'M14 18h6', 'M14 4v4', 'M8 10v4', 'M12 16v4'],
  search: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'M20 20l-4-4'],
  external: ['M14 3h7v7', 'M21 3l-9 9', 'M10 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5'],
  star: ['M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L4.2 9.4l6.1-.9z'],
  copy: ['M8 8h11a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z', 'M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1'],
  folder: ['M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'],
  check: ['M5 13l4 4L19 7'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  sun: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M12 2v2', 'M12 20v2', 'M2 12h2', 'M20 12h2', 'M5 5l1.4 1.4', 'M17.6 17.6L19 19', 'M19 5l-1.4 1.4', 'M6.4 17.6L5 19'],
  moon: ['M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z'],
  plus: ['M12 5v14', 'M5 12h14'],
  grid: ['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h6v6h-6z'],
  refresh: ['M21 12a9 9 0 1 1-2.6-6.3', 'M21 3v6h-6'],
  chevronLeft: ['M15 6l-6 6 6 6'],
  chevronRight: ['M9 6l6 6-6 6'],
  chevronDown: ['M6 9l6 6 6-6'],
  back: ['M9 6l-6 6 6 6'],
  play: ['M8 5l11 7-11 7z'],
  pause: ['M8 5v14', 'M16 5v14'],
  mute: ['M4 9v6h4l5 4V5l-5 4z', 'M17 9l4 6', 'M21 9l-4 6'],
  bookmark: ['M6 3h12v18l-6-4-6 4z'],
  cube: ['M12 3l8 4.5v9L12 21l-8-4.5v-9z', 'M4 7.5l8 4.5 8-4.5', 'M12 12v9'],
  wave: ['M2 12h3l2-6 3 12 3-9 3 6 2-3h3'],
  code: ['M8 8L3 12l5 4', 'M16 8l5 4-5 4'],
  record: ['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
  text: ['M4 6h16', 'M8 6v14', 'M16 6v14'],
  stack: ['M12 3l8 4-8 4-8-4z', 'M4 11l8 4 8-4', 'M4 15l8 4 8-4'],
  sound: ['M4 9v6h4l5 4V5l-5 4z', 'M16 9a4 4 0 0 1 0 6'],
  checkCircle: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M8 12l3 3 5-6'],
  fork: ['M6 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M18 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M12 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M6 8v2a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V8', 'M12 13v3'],
  agent: ['M12 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M5 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M19 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M10.9 7.8L6.1 17.2', 'M13.1 7.8l4.8 9.4', 'M7 19h10'],
  globe: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M3 12h18', 'M12 3a14 14 0 0 1 0 18', 'M12 3a14 14 0 0 0 0 18'],
  image: ['M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z', 'M8.5 9.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z', 'M21 15l-5-5L5 19'],
  trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13'],
  arrowUp: ['M12 19V5', 'M6 11l6-6 6 6'],
  arrowDown: ['M12 5v14', 'M6 13l6 6 6-6'],
  crown: ['M3 18h18', 'M4 15l2-9 6 5 6-5 2 9z'],
  sidebar: ['M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z', 'M9 5v14'],
  dot: ['M12 12h.01'],
  more: ['M5 12h.01', 'M12 12h.01', 'M19 12h.01']
}

export function Icon({ name, size = 16 }: { name: string; size?: number }) {
  const parts = ICONS[name] ?? ICONS.dot
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {parts.map((d, i) => <path key={i} d={d} />)}
    </svg>
  )
}

export interface TabItem<T extends string> { value: T; title: string; count?: number }

export function Tabs<T extends string>({ items, value, onChange, className = '' }: {
  items: TabItem<T>[]
  value: T
  onChange: (v: T) => void
  className?: string
}) {
  return (
    <div className={'tabs ' + className}>
      {items.map((item) => (
        <button
          key={item.value}
          className={'tab' + (item.value === value ? ' on' : '')}
          onClick={() => onChange(item.value)}
        >
          {item.title}
          {item.count !== undefined && <span className="tab-count">{item.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Search({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="search">
      <Icon name="search" size={14} />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      {value && <button className="search-clear" onClick={() => onChange('')} aria-label="清空"><Icon name="close" size={12} /></button>}
    </label>
  )
}

export function Button({ children, tone = 'secondary', onClick, disabled, className = '', title }: {
  children: React.ReactNode
  tone?: 'primary' | 'secondary' | 'ghost' | 'danger'
  onClick?: () => void
  disabled?: boolean
  className?: string
  title?: string
}) {
  return (
    <button className={`btn ${tone} ${className}`} onClick={onClick} disabled={disabled} title={title} aria-label={title}>{children}</button>
  )
}

export function CopyButton({ text, label = '复制给 Agent', tone = 'primary', className = '' }: {
  text: string
  label?: string
  tone?: 'primary' | 'secondary' | 'ghost'
  className?: string
}) {
  const [copied, setCopied] = useState(false)
  const copy = useCallback(async () => {
    await window.sd.copy(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }, [text])
  return <Button tone={tone} className={className} onClick={copy}>{copied ? '已复制' : label}</Button>
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="empty">
      <div className="empty-title">{title}</div>
      {hint && <div className="empty-hint">{hint}</div>}
    </div>
  )
}

export interface ToastAction { label: string; run: () => void | Promise<void> }
interface ToastMsg { id: number; message: string; action?: ToastAction }

let toastHandler: ((msg: ToastMsg) => void) | null = null
let toastSeq = 0

/** 提示条；带 action 时显示按钮（如「撤销」），停留时间更长 */
export function toast(message: string, action?: ToastAction) {
  toastHandler?.({ id: ++toastSeq, message, action })
}

/** 删除后的提示条：带「撤销」，撤销失败也会提示 */
export function toastUndoDelete(message: string, token: string | null | undefined, onRestored: () => void) {
  if (!token) { toast(message); return }
  toast(message, {
    label: '撤销',
    run: async () => {
      const ok = await window.sd.undoDelete(token)
      if (ok) { onRestored(); toast('已恢复') } else toast('没能恢复，可以去' + (navigator.platform.includes('Mac') ? '废纸篓' : '回收站') + '找回')
    }
  })
}

export function ToastView() {
  const [msg, setMsg] = useState<ToastMsg | null>(null)
  useEffect(() => {
    toastHandler = setMsg
    return () => { toastHandler = null }
  }, [])
  useEffect(() => {
    if (!msg) return
    const timer = setTimeout(() => setMsg((m) => (m?.id === msg.id ? null : m)), msg.action ? 8000 : 2200)
    return () => clearTimeout(timer)
  }, [msg])
  if (!msg) return null
  return (
    <div className="toast" key={msg.id}>
      <span>{msg.message}</span>
      {msg.action && (
        <button className="toast-action" onClick={() => { const a = msg.action!; setMsg(null); void a.run() }}>{msg.action.label}</button>
      )}
    </div>
  )
}

export function SectionTitle({ title, note, count }: { title: string; note?: string; count?: number }) {
  return (
    <div className="section-title">
      <span>{title}</span>
      {count !== undefined && <span className="count">{count}</span>}
      {note && <span className="note">{note}</span>}
    </div>
  )
}

export function PlatformBadge({ platform }: { platform: string }) {
  const text = platform === 'web' ? '网页/PPT' : platform === 'miniapp' ? '小程序' : 'APP'
  return <span className="badge">{text}</span>
}
