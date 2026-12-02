import React, { useEffect } from 'react'
import { Icon } from './ui'

export function Drawer({ open, onClose, title, actions, children }: {
  open: boolean
  onClose: () => void
  title: React.ReactNode
  actions?: React.ReactNode
  children: React.ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="drawer" onClick={onClose}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <button className="btn ghost icon" onClick={onClose} aria-label="关闭"><Icon name="back" size={15} /></button>
          <div className="drawer-title">{title}</div>
          <div className="trailing" style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>{actions}</div>
        </div>
        <div className="drawer-body">{children}</div>
      </div>
    </div>
  )
}
