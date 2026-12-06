import React, { useEffect } from 'react'
import { Icon } from './ui'

/**
 * 详情面板。默认从右侧滑出；full 铺满整个内容区（灵感、风格、元素的详情，和原生版一样），
 * 左上角是「返回 xx」，Esc 也能返回。
 */
export function Drawer({ open, onClose, title, actions, children, full, backLabel }: {
  open: boolean
  onClose: () => void
  title: React.ReactNode
  actions?: React.ReactNode
  children: React.ReactNode
  full?: boolean
  backLabel?: string
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return (
    <div className={'drawer' + (full ? ' full' : '')} onClick={full ? undefined : onClose}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          {full && backLabel ? (
            <button className="back-pill" onClick={onClose} title={`返回${backLabel}（Esc）`}>
              <Icon name="back" size={12} /> {backLabel}
            </button>
          ) : (
            <button className="btn ghost icon" onClick={onClose} aria-label="关闭"><Icon name="back" size={15} /></button>
          )}
          <div className="drawer-title">{title}</div>
          <div className="trailing" style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>{actions}</div>
        </div>
        <div className="drawer-body">{children}</div>
      </div>
    </div>
  )
}
