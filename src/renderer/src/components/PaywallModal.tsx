import React, { useEffect, useRef, useState } from 'react'
import type { CheckoutConfig, CheckoutOrder, EntitlementState } from '@shared/types'
import { api } from '../api'
import { Button, CopyButton, Icon, toast } from './ui'

export type PaywallTrigger = 'prototype' | 'doc' | 'insight' | 'upgrade'

const COPY: Record<PaywallTrigger, { headline: string; subline: string }> = {
  prototype: { headline: '还想继续做设计？', subline: '免费体验已用完，升级 Pro 买断版不限次数。' },
  doc: { headline: '还想继续写文档？', subline: '免费体验已用完，升级 Pro 买断版不限次数。' },
  insight: { headline: '解读次数已用完', subline: '免费可解读 10 次，升级 Pro 买断版永久不限次数。' },
  upgrade: { headline: '解锁 SpaceDesign Pro', subline: '买断一次，设计、解读与需求文档不限次数。' }
}

export function PaywallModal({ open, trigger, onClose, onActivated }: {
  open: boolean
  trigger: PaywallTrigger
  onClose: () => void
  onActivated: (next: EntitlementState) => void
}) {
  const [cfg, setCfg] = useState<CheckoutConfig>({ price: '99', originalPrice: '199', earlyBird: true, channels: ['wxpay'] })
  const [order, setOrder] = useState<CheckoutOrder | null>(null)
  const [phase, setPhase] = useState<'offer' | 'creating' | 'paying' | 'activated' | 'expired'>('offer')
  const [error, setError] = useState('')
  const [showCode, setShowCode] = useState(false)
  const [code, setCode] = useState('')
  const [activating, setActivating] = useState(false)
  const [showRecover, setShowRecover] = useState(false)
  const [orderIdInput, setOrderIdInput] = useState('')
  const [recoverBusy, setRecoverBusy] = useState(false)
  const pollRef = useRef<number | null>(null)

  useEffect(() => {
    if (!open) {
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
      return
    }
    setError('')
    setShowRecover(false)
    api.checkoutConfig().then(setCfg).catch(() => {})
    api.pendingOrder().then((pending) => {
      if (pending) {
        setOrder(pending)
        setPhase('paying')
      } else {
        setOrder(null)
        setPhase('offer')
      }
    }).catch(() => {})
    api.readClipboard().then((clip) => {
      const s = String(clip || '').trim()
      if (s.toUpperCase().startsWith('SD1-')) {
        setCode(s)
        setShowCode(true)
      }
    }).catch(() => {})
  }, [open])

  useEffect(() => {
    if (!open || phase !== 'paying' || !order) return
    const tick = async () => {
      try {
        const res = await api.pollOrder(order.id, order.token)
        if (res.status === 'paid' && res.code) {
          if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
          try {
            const next = await api.activateLicense(res.code)
            setPhase('activated')
            onActivated(next)
            toast('已激活 SpaceDesign Pro')
          } catch (err) {
            setCode(res.code)
            setShowCode(true)
            setPhase('offer')
            setError(`付款成功，自动激活未完成：${err instanceof Error ? err.message : String(err)}`)
          }
        } else if (res.status === 'expired' || res.status === 'refunded') {
          if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
          setPhase('expired')
        }
      } catch {}
    }
    void tick()
    pollRef.current = window.setInterval(tick, 2500)
    return () => {
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
    }
  }, [open, phase, order, onActivated])

  if (!open) return null

  const meta = COPY[trigger]

  async function startOrder(channel: string) {
    setError('')
    setPhase('creating')
    try {
      const next = await api.createOrder(channel)
      setOrder(next)
      setPhase('paying')
    } catch (err) {
      setPhase('offer')
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  async function handleActivate() {
    if (!code.trim()) { setError('请粘贴 SD1- 开头的激活码'); return }
    setError('')
    setActivating(true)
    try {
      const next = await api.activateLicense(code.trim())
      setPhase('activated')
      onActivated(next)
      toast('已激活 SpaceDesign Pro')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setActivating(false)
    }
  }

  async function handleRecover() {
    if (!orderIdInput.trim()) { setError('请输入付款记录中的商户单号（SD 开头 24 位）'); return }
    setError('')
    setRecoverBusy(true)
    try {
      const found = await api.recoverOrder(orderIdInput.trim())
      setCode(found)
      setShowCode(true)
      setShowRecover(false)
      toast('已找回激活码，点击激活即可')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setRecoverBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="paywall-head">
          <div className="paywall-brand">
            <span className="paywall-tag">SpaceDesign Pro</span>
            <button className="btn ghost icon" onClick={onClose} aria-label="关闭"><Icon name="close" size={14} /></button>
          </div>
          <h3>{meta.headline}</h3>
          <p>{meta.subline}</p>
        </div>

        <div className="paywall-body">
          {phase === 'activated' ? (
            <div className="paywall-done">
              <Icon name="checkCircle" size={32} />
              <div className="paywall-done-title">SpaceDesign Pro 已激活</div>
              <div className="hint-line">现在可以不限次数创建设计、复刻页面与需求文档。</div>
              <Button tone="primary" onClick={onClose}>开始使用</Button>
            </div>
          ) : phase === 'paying' && order ? (
            <div className="paywall-qr">
              <div className="paywall-qr-title">{order.channel === 'alipay' ? '支付宝扫码付款' : '微信扫码付款'}</div>
              <div className="hint-line">¥{order.amount} · 二维码 30 分钟内有效</div>
              <div className="qr-box"><img src={order.qrcodeUrl} alt="付款二维码" /></div>
              <div className="hint-line">付款完成后会自动激活，不需要手动复制激活码</div>
              <div className="hint-line" style={{ fontFamily: 'var(--mono)' }}>订单号：{order.id}</div>
              <div className="form-actions" style={{ justifyContent: 'center', marginTop: 8 }}>
                <Button tone="ghost" onClick={async () => { await api.clearPendingOrder(); setOrder(null); setPhase('offer') }}>换个支付方式</Button>
                <CopyButton text={order.id} label="复制订单号" />
              </div>
            </div>
          ) : phase === 'expired' ? (
            <div className="paywall-done">
              <div className="paywall-done-title">二维码已过期</div>
              <div className="hint-line">如已付款，激活码不会丢失，可用订单号找回。</div>
              <Button tone="primary" onClick={async () => { await api.clearPendingOrder(); setOrder(null); setPhase('offer') }}>重新下单</Button>
            </div>
          ) : (
            <>
              <ul className="paywall-perks">
                <li><Icon name="check" size={14} /> 新建设计与复刻页面不限次数</li>
                <li><Icon name="check" size={14} /> 新建需求文档不限次数</li>
                <li><Icon name="check" size={14} /> 全部素材库、规范与 MCP 服务直连 Agent</li>
                <li><Icon name="check" size={14} /> 买断制，后续版本免费更新</li>
              </ul>

              <div className="paywall-price">
                <b>¥{cfg.price}</b>
                {cfg.earlyBird && <s>¥{cfg.originalPrice}</s>}
                {cfg.earlyBird && <span className="badge">早鸟买断</span>}
              </div>

              <div className="paywall-channels">
                {cfg.channels.map((ch) => (
                  <Button key={ch} tone="primary" disabled={phase === 'creating'} onClick={() => startOrder(ch)}>
                    {phase === 'creating' ? '正在下单…' : ch === 'alipay' ? `支付宝买断 ¥${cfg.price}` : `微信扫码买断 ¥${cfg.price}`}
                  </Button>
                ))}
              </div>

              <div className="paywall-links">
                <button type="button" className="text-link" onClick={() => { setShowCode((v) => !v); setShowRecover(false) }}>
                  已有激活码？直接输入
                </button>
                <button type="button" className="text-link" onClick={() => { setShowRecover((v) => !v); setShowCode(false) }}>
                  用订单号找回激活码
                </button>
              </div>

              {showCode && (
                <div className="paywall-box">
                  <input
                    className="input"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="粘贴 SD1- 开头的激活码"
                    style={{ fontFamily: 'var(--mono)' }}
                  />
                  <Button tone="primary" disabled={activating} onClick={handleActivate}>
                    {activating ? '正在激活…' : '激活'}
                  </Button>
                </div>
              )}

              {showRecover && (
                <div className="paywall-box">
                  <input
                    className="input"
                    value={orderIdInput}
                    onChange={(e) => setOrderIdInput(e.target.value)}
                    placeholder="输入付款记录中的 24 位商户单号（SD 开头）"
                    style={{ fontFamily: 'var(--mono)' }}
                  />
                  <Button tone="primary" disabled={recoverBusy} onClick={handleRecover}>
                    {recoverBusy ? '查询中…' : '找回'}
                  </Button>
                </div>
              )}

              {error && <div className="paywall-error">{error}</div>}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
