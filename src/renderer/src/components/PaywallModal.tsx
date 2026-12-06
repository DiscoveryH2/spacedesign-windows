import React, { useEffect, useState } from 'react'
import type { CheckoutConfig, CheckoutOrder, EntitlementState } from '@shared/types'
import { api } from '../api'
import { Button, CopyButton, Icon, toast } from './ui'

export type PaywallTrigger = 'prototype' | 'doc' | 'insight' | 'copyStyle' | 'copyElement' | 'upgrade'

const COPY: Record<PaywallTrigger, { headline: string; subline: string }> = {
  prototype: { headline: '还想继续做设计？', subline: '免费体验已用完，升级 Pro 买断版不限次数。' },
  doc: { headline: '还想继续写文档？', subline: '免费体验已用完，升级 Pro 买断版不限次数。' },
  insight: { headline: '解读次数已用完', subline: '免费可解读 10 次，升级 Pro 买断版永久不限次数。' },
  copyStyle: { headline: '解锁风格库复制给 Agent', subline: '升级 Pro 后，可不限次数把全部精选风格与规范复制给 Agent，自建风格不受限制。' },
  copyElement: { headline: '解锁元素库复制给 Agent', subline: '升级 Pro 后，可不限次数将全部动效、组件、配色与字体复制给 Agent。' },
  upgrade: { headline: '解锁 SpaceDesign Pro', subline: '买断一次，设计、解读与需求文档不限次数。' }
}

// 我的风格页没有单独的付费墙实例：它调用这里，让 App 里常驻的这个弹窗打开。
// 只共享界面状态，不涉及 IPC 或授权数据。
let forcedTrigger: PaywallTrigger | null = null
const forcedListeners = new Set<(trigger: PaywallTrigger | null) => void>()

export function showPaywall(trigger: PaywallTrigger): void {
  forcedTrigger = trigger
  for (const listener of forcedListeners) listener(trigger)
}

/** 付款码和未付完的订单都保留 35 分钟，和主进程的待付订单有效期一致 */
export const ORDER_TTL_MINUTES = 35
const ORDER_TTL_MS = ORDER_TTL_MINUTES * 60 * 1000
const POLL_INTERVAL_MS = 2500

type CheckoutPhase = 'idle' | 'creating' | 'paying' | 'activated' | 'expired'

interface CheckoutSnapshot {
  phase: CheckoutPhase
  order: CheckoutOrder | null
  /** 付款成功但自动激活没完成时留着的激活码 */
  code: string
  error: string
}

// 订单状态放在模块级：弹窗关掉后定时器照样在跑，重开弹窗直接恢复显示。
const checkoutListeners = new Set<(snapshot: CheckoutSnapshot) => void>()
const activatedListeners = new Set<(next: EntitlementState) => void>()
let checkout: CheckoutSnapshot = { phase: 'idle', order: null, code: '', error: '' }
let pollTimer: number | null = null
let pollGeneration = 0
let pollInFlight = false
let bootstrapPromise: Promise<CheckoutSnapshot> | null = null

function publish(patch: Partial<CheckoutSnapshot>): void {
  checkout = { ...checkout, ...patch }
  for (const listener of checkoutListeners) listener(checkout)
}

function subscribeCheckout(listener: (snapshot: CheckoutSnapshot) => void): () => void {
  checkoutListeners.add(listener)
  listener(checkout)
  return () => { checkoutListeners.delete(listener) }
}

function subscribeActivated(listener: (next: EntitlementState) => void): () => void {
  activatedListeners.add(listener)
  return () => { activatedListeners.delete(listener) }
}

function stopPolling(): void {
  pollGeneration++
  if (pollTimer !== null) {
    window.clearInterval(pollTimer)
    pollTimer = null
  }
}

/** 去掉 Electron IPC 带出来的 "Error invoking remote method ..." 前缀，界面只显示人话 */
function errorText(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err)
  return raw.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/, '')
}

async function activateWithCode(raw: string): Promise<EntitlementState> {
  const next = await api.activateLicense(raw)
  publish({ phase: 'activated', order: null, code: '', error: '' })
  for (const listener of activatedListeners) listener(next)
  toast('已激活 SpaceDesign Pro')
  return next
}

/** 付完款：自动激活，成功就刷新授权、toast；失败把激活码留在弹窗里让用户点一下 */
async function finishOrder(code: string): Promise<void> {
  stopPolling()
  try {
    await activateWithCode(code)
  } catch (err) {
    const message = errorText(err)
    publish({
      phase: 'idle',
      order: null,
      code,
      error: `付款成功，自动激活没完成：${message}。激活码已经填好了，点下面的「激活」再试一次。`
    })
    toast('付款成功，自动激活没完成，激活码已帮你填好')
  }
}

function startPolling(order: CheckoutOrder): void {
  stopPolling()
  const generation = pollGeneration
  const tick = async (): Promise<void> => {
    if (generation !== pollGeneration) return
    if (Date.now() - order.createdAt > ORDER_TTL_MS) {
      publish({ phase: 'expired', order: null })
      stopPolling()
      return
    }
    if (pollInFlight) return
    pollInFlight = true
    try {
      const res = await api.pollOrder(order.id, order.token)
      if (generation !== pollGeneration) return
      if (res.status === 'paid' && res.code) {
        await finishOrder(res.code)
      } else if (res.status === 'expired' || res.status === 'refunded') {
        publish({ phase: 'expired', order: null })
        stopPolling()
      }
    } catch {
      // 网络抖动：下一轮接着查
    } finally {
      pollInFlight = false
    }
  }
  void tick()
  pollTimer = window.setInterval(() => { void tick() }, POLL_INTERVAL_MS)
}

/** 启动时把上次没付完的订单接回来继续查；重启 App 后也能自动激活 */
function ensureCheckoutLoaded(): Promise<CheckoutSnapshot> {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      if (checkout.phase === 'idle' && !checkout.order) {
        try {
          const pending = await api.pendingOrder()
          if (pending && checkout.phase === 'idle') {
            publish({ phase: 'paying', order: pending, error: '' })
            startPolling(pending)
          }
        } catch {}
      }
      return checkout
    })()
  }
  return bootstrapPromise
}

async function createCheckoutOrder(channel: string): Promise<void> {
  if (checkout.phase === 'creating' || checkout.phase === 'paying') return
  publish({ phase: 'creating', error: '' })
  try {
    const order = await api.createOrder(channel)
    publish({ phase: 'paying', order, code: '', error: '' })
    startPolling(order)
  } catch (err) {
    publish({ phase: 'idle', order: null, error: errorText(err) })
  }
}

/** 换个支付方式 / 过期后重新下单：清掉待付订单，回到选购 */
async function resetCheckout(): Promise<void> {
  stopPolling()
  try {
    await api.clearPendingOrder()
  } catch {}
  publish({ phase: 'idle', order: null, code: '', error: '' })
}

function isOrderId(raw: string): boolean {
  return /^SD[A-Z0-9]{22}$/.test(raw.trim().toUpperCase())
}

export function PaywallModal({ open, trigger, onClose, onActivated }: {
  open: boolean
  trigger: PaywallTrigger
  onClose: () => void
  onActivated: (next: EntitlementState) => void
}) {
  const [forced, setForced] = useState<PaywallTrigger | null>(forcedTrigger)
  const isOpen = open || forced !== null
  const activeTrigger = open ? trigger : (forced ?? trigger)
  const [cfg, setCfg] = useState<CheckoutConfig>({ price: '99', originalPrice: '199', earlyBird: true, channels: ['wxpay'] })
  const [snapshot, setSnapshot] = useState<CheckoutSnapshot>(checkout)
  const [showCode, setShowCode] = useState(false)
  const [code, setCode] = useState('')
  const [activating, setActivating] = useState(false)
  const [showRecover, setShowRecover] = useState(false)
  const [orderIdInput, setOrderIdInput] = useState('')
  const [recoverBusy, setRecoverBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    forcedListeners.add(setForced)
    return () => { forcedListeners.delete(setForced) }
  }, [])

  useEffect(() => subscribeCheckout(setSnapshot), [])
  useEffect(() => subscribeActivated(onActivated), [onActivated])
  useEffect(() => {
    // 进入 App 就把上次没付完的订单接回来：关过弹窗、重启过都算
    void ensureCheckoutLoaded()
  }, [])

  // 小窗口留着的激活码（自动激活失败时）直接填进输入框
  useEffect(() => {
    if (!snapshot.code) return
    setCode(snapshot.code)
    setShowCode(true)
  }, [snapshot.code])

  useEffect(() => {
    if (!isOpen) return
    setError('')
    setShowRecover(false)
    api.checkoutConfig().then(setCfg).catch(() => {})
    void ensureCheckoutLoaded()
    api.readClipboard().then((clip) => {
      const s = String(clip || '').trim()
      if (s.toUpperCase().startsWith('SD1-')) {
        setCode((prev) => prev || s)
        setShowCode(true)
      }
    }).catch(() => {})
  }, [isOpen])

  if (!isOpen) return null

  const meta = COPY[activeTrigger]
  const phase = snapshot.phase
  const order = snapshot.order

  function close() {
    forcedTrigger = null
    for (const listener of forcedListeners) listener(null)
    // 激活完成后再打开就是一次新的购买流程；待付订单不清理，定时器继续查
    if (checkout.phase === 'activated') {
      publish({ phase: 'idle', order: null, code: '', error: '' })
    }
    onClose()
  }

  async function handleActivate() {
    if (!code.trim()) { setError('请粘贴 SD1- 开头的激活码'); return }
    setError('')
    setActivating(true)
    try {
      await activateWithCode(code.trim())
    } catch (err) {
      setError(errorText(err))
    } finally {
      setActivating(false)
    }
  }

  async function handleRecover() {
    if (!isOrderId(orderIdInput)) {
      setError('订单号应该是 SD 开头的 24 位，请对照付款记录再输一次')
      return
    }
    setError('')
    setRecoverBusy(true)
    try {
      const found = await api.recoverOrder(orderIdInput.trim().toUpperCase())
      setCode(found)
      setShowCode(true)
      setShowRecover(false)
      toast('已找回激活码，点击激活即可')
    } catch (err) {
      setError(errorText(err))
    } finally {
      setRecoverBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="paywall-head">
          <div className="paywall-brand">
            <span className="paywall-tag">SpaceDesign Pro</span>
            <button className="btn ghost icon" onClick={close} aria-label="关闭"><Icon name="close" size={14} /></button>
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
              <Button tone="primary" onClick={close}>开始使用</Button>
            </div>
          ) : phase === 'paying' && order ? (
            <div className="paywall-qr">
              <div className="paywall-qr-title">{order.channel === 'alipay' ? '支付宝扫码付款' : '微信扫码付款'}</div>
              <div className="hint-line">¥{order.amount} · 二维码 {ORDER_TTL_MINUTES} 分钟内有效</div>
              <div className="qr-box"><img src={order.qrcodeUrl} alt="付款二维码" /></div>
              <div className="hint-line">付款完成后会自动激活，不需要手动复制激活码</div>
              <div className="hint-line">关掉这个窗口也没关系，付完款 SpaceDesign 会自动激活</div>
              <div className="hint-line" style={{ fontFamily: 'var(--mono)' }}>订单号：{order.id}</div>
              <div className="form-actions" style={{ justifyContent: 'center', marginTop: 8 }}>
                <Button tone="ghost" onClick={() => void resetCheckout()}>换个支付方式</Button>
                <CopyButton text={order.id} label="复制订单号" />
              </div>
            </div>
          ) : phase === 'expired' ? (
            <div className="paywall-done">
              <div className="paywall-done-title">二维码已过期</div>
              <div className="hint-line">如已付款，激活码不会丢失，可用订单号找回。</div>
              <Button tone="primary" onClick={() => void resetCheckout()}>重新下单</Button>
            </div>
          ) : (
            <>
              <ul className="paywall-perks">
                <li><Icon name="check" size={14} /> 新建设计与复刻页面不限次数</li>
                <li><Icon name="check" size={14} /> 新建需求文档不限次数</li>
                <li><Icon name="check" size={14} /> 精选风格与元素库复制给 Agent</li>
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
                  <Button key={ch} tone="primary" disabled={phase === 'creating'} onClick={() => void createCheckoutOrder(ch)}>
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

              {(error || snapshot.error) && <div className="paywall-error">{error || snapshot.error}</div>}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
