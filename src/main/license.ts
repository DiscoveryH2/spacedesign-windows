import crypto from 'node:crypto'
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { app, BrowserWindow, net } from 'electron'
import type { CheckoutConfig, CheckoutOrder, EntitlementState, GatedAction } from '../shared/types'

// 与 macOS 版 License.swift 逐字节兼容：SD1- + Crockford Base32(12 字节 payload + 64 字节 Ed25519 签名)
export const PUBLIC_KEY_BASE64 = 'zI57FGO+TRHQm8Gyni0xGyo7s3mI97J7woz8VHv7xJg='
const LICENSE_PREFIX = 'SD1-'
const LICENSE_DOMAIN = Buffer.from('SD1', 'utf8')
const EPOCH_MS = 1_767_225_600 * 1000 // 2026-01-01T00:00:00Z
const EARLY_BIRD_END_MS = 1_797_350_400 * 1000 // 2026-12-16T00:00:00+08:00
export const API_BASES = [
  'https://spacedesign.art/',
  'https://design.konge.space/',
  'https://space-design-3lf.pages.dev/'
]

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const FREE_LIMITS: Record<GatedAction, number> = {
  prototype: 1,
  doc: 1,
  insight: 10
}
const GATED_ACTIONS: GatedAction[] = ['prototype', 'doc', 'insight']
/** 未付完的订单最多留 35 分钟，和付款码的有效期一致 */
const ORDER_TTL_MS = 35 * 60 * 1000
/** 切回窗口时的核对最短间隔，和原生版一致：最多 10 分钟一次 */
const VERIFY_MIN_INTERVAL_MS = 10 * 60 * 1000

export interface LicenseInfo {
  edition: 'lifetime' | 'subscription'
  editionTitle: string
  issued: Date
  expiry: Date | null
  serial: string
  isExpired: boolean
}

function decodeBase32(input: string): Buffer | null {
  const map = new Map<string, number>()
  for (let i = 0; i < CROCKFORD.length; i++) map.set(CROCKFORD[i], i)
  map.set('O', 0)
  map.set('I', 1)
  map.set('L', 1)

  const out: number[] = []
  let buffer = 0
  let bits = 0
  for (const ch of input) {
    const v = map.get(ch)
    if (v === undefined) return null
    buffer = (buffer << 5) | v
    bits += 5
    if (bits >= 8) {
      bits -= 8
      out.push((buffer >> bits) & 0xff)
    }
  }
  return Buffer.from(out)
}

export function ed25519PublicKeyFromRaw(rawBase64: string): crypto.KeyObject {
  const raw = Buffer.from(rawBase64, 'base64')
  // SubjectPublicKeyInfo DER header for 32-byte Ed25519 raw public key
  const der = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), raw])
  return crypto.createPublicKey({ key: der, format: 'der', type: 'spki' })
}

export function verifyLicenseCode(raw: string, publicKeyBase64 = PUBLIC_KEY_BASE64): LicenseInfo {
  const cleaned = String(raw || '').toUpperCase().replace(/\s+/g, '')
  if (!cleaned.startsWith(LICENSE_PREFIX)) {
    throw new Error('激活码格式不对，请完整复制 SD1- 开头的整段')
  }
  const body = cleaned.slice(LICENSE_PREFIX.length).replace(/-/g, '')
  const bytes = decodeBase32(body)
  if (!bytes || bytes.length !== 76) {
    throw new Error('激活码格式不对，请完整复制 SD1- 开头的整段')
  }
  const payload = bytes.subarray(0, 12)
  const signature = bytes.subarray(12, 76)
  const pubKey = ed25519PublicKeyFromRaw(publicKeyBase64)
  const valid = crypto.verify(null, Buffer.concat([LICENSE_DOMAIN, payload]), pubKey, signature)
  if (!valid) {
    throw new Error('激活码无效，请检查是否复制完整')
  }
  if (payload[0] !== 1 || (payload[1] !== 1 && payload[1] !== 2)) {
    throw new Error('激活码格式不对，请完整复制 SD1- 开头的整段')
  }
  const edition = payload[1] === 1 ? 'lifetime' : 'subscription'
  const issuedDays = (payload[2] << 8) | payload[3]
  const expiryDays = (payload[4] << 8) | payload[5]
  const serial = payload.subarray(6, 12).toString('hex').toUpperCase()
  const issued = new Date(EPOCH_MS + issuedDays * 86_400_000)
  const expiry = expiryDays === 0 ? null : new Date(EPOCH_MS + expiryDays * 86_400_000)
  const isExpired = expiry ? expiry.getTime() < Date.now() : false
  if (isExpired) {
    throw new Error('激活码已过期')
  }
  return {
    edition,
    editionTitle: edition === 'lifetime' ? '买断版' : '订阅版',
    issued,
    expiry,
    serial,
    isExpired
  }
}

let cachedDeviceId: string | null = null
export function getDeviceId(): string {
  if (cachedDeviceId) return cachedDeviceId
  const fake = process.env.SPACEDESIGN_DEVICE_ID
  if (fake) {
    cachedDeviceId = fake
    return fake
  }
  let raw = ''
  try {
    if (process.platform === 'win32') {
      const out = execSync('reg query "HKLM\\SOFTWARE\\Microsoft\\Cryptography" /v MachineGuid', {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore']
      })
      const match = out.match(/MachineGuid\s+REG_SZ\s+(\S+)/i)
      if (match) raw = match[1]
    } else if (process.platform === 'darwin') {
      const out = execSync('ioreg -rd1 -c IOPlatformExpertDevice', {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore']
      })
      const match = out.match(/"IOPlatformUUID"\s*=\s*"([^"]+)"/)
      if (match) raw = match[1]
    }
  } catch {}
  if (!raw) raw = `${os.hostname()}-${os.userInfo().username}-${os.platform()}`
  cachedDeviceId = crypto.createHash('sha256').update(`spacedesign-device:${raw}`).digest('hex').slice(0, 32)
  return cachedDeviceId
}

function apiBases(): string[] {
  const custom = process.env.SPACEDESIGN_API_BASE
  return custom ? [custom.endsWith('/') ? custom : custom + '/'] : API_BASES
}

export async function apiRequest(relPath: string, method: 'GET' | 'POST' = 'GET', body?: Record<string, unknown>): Promise<any> {
  let lastError: unknown = new Error('网络不可用，请检查网络连接后再试')
  for (const base of apiBases()) {
    try {
      const url = new URL(relPath, base).toString()
      const res = await net.fetch(url, {
        method,
        headers: body ? { 'content-type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined
      })
      const text = await res.text()
      try {
        return JSON.parse(text)
      } catch {
        throw new Error(`服务返回异常（HTTP ${res.status}）`)
      }
    } catch (err) {
      lastError = err
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError))
}

/** 磁盘上的授权文件可能还带别的字段（pendingOrder 等），写回时原样保留 */
function usedFrom(value: unknown): Record<GatedAction, number> {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const read = (key: GatedAction): number => {
    const n = Number(raw[key])
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
  }
  return { prototype: read('prototype'), doc: read('doc'), insight: read('insight') }
}

function pendingOrderFrom(value: unknown): CheckoutOrder | null {
  if (!value || typeof value !== 'object') return null
  const order = value as Partial<CheckoutOrder>
  if (typeof order.id !== 'string' || typeof order.token !== 'string' || typeof order.qrcodeUrl !== 'string') return null
  return {
    id: order.id,
    token: order.token,
    qrcodeUrl: order.qrcodeUrl,
    amount: String(order.amount ?? ''),
    channel: String(order.channel ?? ''),
    createdAt: Number(order.createdAt) || 0
  }
}

export class LicenseService {
  private filePath: string
  private code: string | null = null
  private info: LicenseInfo | null = null
  private used: Record<GatedAction, number> = { prototype: 0, doc: 0, insight: 0 }
  private pendingOrder: CheckoutOrder | null = null
  /** 降级回免费版的原因：渲染层下一次取状态时拿走，用提示条显示 */
  private notice: string | null = null
  private lastVerifyAttempt = 0

  constructor(root: string) {
    const isolated = Boolean(process.env.SPACEDESIGN_ROOT)
    this.filePath = isolated
      ? path.join(root, '.entitlement.json')
      : path.join(app.getPath('userData'), 'entitlement.json')
    this.load()
    // 切回 App 时核对激活状态：和原生版一样最多 10 分钟一次，跨设备停用能及时反映
    app.on('browser-window-focus', () => { void this.verifyOnline(false) })
  }

  /** 读磁盘上的原始授权文件，保留里面的未知字段 */
  private readDisk(): Record<string, unknown> | null {
    try {
      if (!fs.existsSync(this.filePath)) return null
      const parsed: unknown = JSON.parse(fs.readFileSync(this.filePath, 'utf8'))
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null
    } catch {
      return null
    }
  }

  private load(): void {
    const disk = this.readDisk()
    if (!disk) return
    this.used = usedFrom(disk.used)
    const pending = pendingOrderFrom(disk.pendingOrder)
    this.pendingOrder = pending && Date.now() - pending.createdAt <= ORDER_TTL_MS ? pending : null
    const storedCode = typeof disk.code === 'string' && disk.code ? disk.code : null
    if (storedCode) {
      try {
        this.info = verifyLicenseCode(storedCode)
        this.code = storedCode
      } catch {
        this.info = null
        this.code = null
      }
    }
  }

  /**
   * 写回授权文件。先读磁盘再合并，pendingOrder 等别的字段不能被抹掉。
   * mergeDisk 给记次数用：MCP 进程同时写的时候，不要把别的进程刚写的激活码或订单覆盖掉。
   */
  private save(mergeDisk = false): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true })
      const disk = this.readDisk() ?? {}
      const diskCode = typeof disk.code === 'string' ? disk.code : null
      const diskOrder = pendingOrderFrom(disk.pendingOrder)
      const payload: Record<string, unknown> = {
        ...disk,
        code: mergeDisk ? (this.code ?? diskCode ?? null) : this.code,
        used: this.used,
        pendingOrder: mergeDisk ? (this.pendingOrder ?? diskOrder ?? null) : (this.pendingOrder ?? null)
      }
      const text = JSON.stringify(payload, null, 2)
      // 先写临时文件再改名：MCP 进程随时可能读这份文件，不能让它读到半截 JSON
      const tmp = `${this.filePath}.${process.pid}.tmp`
      try {
        fs.writeFileSync(tmp, text)
        fs.renameSync(tmp, this.filePath)
      } catch {
        fs.writeFileSync(this.filePath, text)
        try { fs.rmSync(tmp, { force: true }) } catch {}
      }
    } catch {}
  }

  get isPro(): boolean {
    return Boolean(this.info && !this.info.isExpired)
  }

  state(): EntitlementState & { notice?: string } {
    const next: EntitlementState & { notice?: string } = this.buildState()
    // 降级原因只交给渲染层显示一次，避免每次刷新都弹提示条
    if (this.notice) {
      next.notice = this.notice
      this.notice = null
    }
    return next
  }

  private buildState(): EntitlementState {
    const pro = this.isPro
    return {
      isPro: pro,
      edition: this.info?.editionTitle,
      serial: this.info?.serial,
      issued: this.info?.issued.toISOString(),
      expiry: this.info?.expiry ? this.info.expiry.toISOString() : null,
      used: { ...this.used },
      remaining: {
        prototype: pro ? 9999 : Math.max(0, FREE_LIMITS.prototype - this.used.prototype),
        doc: pro ? 9999 : Math.max(0, FREE_LIMITS.doc - this.used.doc),
        insight: pro ? 9999 : Math.max(0, FREE_LIMITS.insight - this.used.insight)
      }
    }
  }

  canUse(action: GatedAction): boolean {
    if (this.isPro) return true
    return (this.used[action] ?? 0) < FREE_LIMITS[action]
  }

  recordUse(action: GatedAction): EntitlementState {
    if (!this.isPro) {
      // MCP 进程和 App 共用同一份免费次数：先读磁盘取较大值再加一，避免互相覆盖
      const diskUsed = usedFrom(this.readDisk()?.used)
      for (const key of GATED_ACTIONS) {
        this.used[key] = Math.max(this.used[key] ?? 0, diskUsed[key])
      }
      this.used[action] = (this.used[action] ?? 0) + 1
      // 合并写回：别的字段（含 pendingOrder）和激活码都不能被这个进程抹掉
      this.save(true)
    }
    return this.buildState()
  }

  async activate(raw: string): Promise<EntitlementState> {
    const info = verifyLicenseCode(raw)
    const cleaned = raw.toUpperCase().replace(/\s+/g, '')
    const res = await apiRequest('api/license/activate', 'POST', {
      code: cleaned,
      device: getDeviceId()
    })
    if (!res?.ok) {
      throw new Error(res?.error || '激活失败，请稍后再试')
    }
    this.code = cleaned
    this.info = info
    this.pendingOrder = null
    this.notice = null
    this.save()
    return this.state()
  }

  async deactivate(): Promise<EntitlementState> {
    if (this.code) {
      await apiRequest('api/license/release', 'POST', {
        code: this.code,
        device: getDeviceId()
      }).catch(() => {})
    }
    this.clearLocal()
    this.notice = null
    return this.state()
  }

  private clearLocal(): void {
    this.code = null
    this.info = null
    this.save()
  }

  /** 被停用或在别的电脑激活：回到免费版，把原因留给渲染层显示，不能静默降级 */
  private degrade(message: string): string {
    this.clearLocal()
    this.notice = message
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) win.webContents.send('store:changed', 'license')
    }
    return message
  }

  /**
   * 核对这台电脑的激活状态：被停用或已在别的电脑激活就回到免费版；
   * 服务端返回 unbound（老版本离线激活过、或后台解绑过）时补一次绑定。
   * force 为 false 时受 10 分钟最短间隔限制，切回窗口时用。
   */
  async verifyOnline(force = true): Promise<string | null> {
    if (!this.code || !this.isPro) return null
    if (!force && Date.now() - this.lastVerifyAttempt < VERIFY_MIN_INTERVAL_MS) return null
    this.lastVerifyAttempt = Date.now()
    try {
      const res = await apiRequest('api/license/status', 'POST', {
        code: this.code,
        device: getDeviceId()
      })
      const status = res?.status
      if (status === 'revoked') {
        return this.degrade('这个激活码已被停用（可能已退款），已回到免费版')
      }
      if (status === 'other_device') {
        return this.degrade('这个激活码已经在另一台电脑上激活，这台电脑回到免费版')
      }
      if (status === 'unbound') {
        try {
          const bound = await apiRequest('api/license/activate', 'POST', {
            code: this.code,
            device: getDeviceId()
          })
          if (!bound?.ok) {
            return this.degrade(String(bound?.error || '这个激活码已经在另一台电脑上激活，这台电脑回到免费版'))
          }
        } catch {
          // 网络问题：先保留本机激活，下次切回窗口再核对
        }
      }
    } catch {}
    return null
  }

  async checkoutConfig(): Promise<CheckoutConfig> {
    const early = Date.now() < EARLY_BIRD_END_MS
    const fallback: CheckoutConfig = {
      price: early ? '99' : '199',
      originalPrice: '199',
      earlyBird: early,
      channels: ['wxpay']
    }
    try {
      const c = await apiRequest('api/config', 'GET')
      const normalize = (v: unknown, def: string) => {
        const n = Number(v)
        if (Number.isNaN(n) || n <= 0) return def
        return Number.isInteger(n) ? String(n) : String(n)
      }
      return {
        price: normalize(c?.price, fallback.price),
        originalPrice: normalize(c?.originalPrice, fallback.originalPrice),
        earlyBird: typeof c?.earlyBird === 'boolean' ? c.earlyBird : fallback.earlyBird,
        channels: Array.isArray(c?.channels) && c.channels.length > 0 ? c.channels : fallback.channels
      }
    } catch {
      return fallback
    }
  }

  getPendingOrder(): CheckoutOrder | null {
    if (this.isPro) return null
    if (this.pendingOrder && Date.now() - this.pendingOrder.createdAt > ORDER_TTL_MS) {
      this.pendingOrder = null
      this.save()
    }
    return this.pendingOrder
  }

  clearPendingOrder(): void {
    this.pendingOrder = null
    this.save()
  }

  async createOrder(channel: string): Promise<CheckoutOrder> {
    const r = await apiRequest('api/order', 'POST', { channel })
    if (!r?.ok || !r?.id || !r?.token || !r?.qrcodeUrl) {
      throw new Error(r?.error || '下单失败，请稍后再试')
    }
    const order: CheckoutOrder = {
      id: String(r.id),
      token: String(r.token),
      qrcodeUrl: String(r.qrcodeUrl),
      amount: String(Number(r.amount) || 99),
      channel,
      createdAt: Date.now()
    }
    this.pendingOrder = order
    this.save()
    return order
  }

  async pollOrder(id: string, token: string): Promise<{ status: string; code?: string }> {
    const r = await apiRequest(`api/order/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`, 'GET')
    const status = String(r?.order?.status || 'pending')
    const code = r?.order?.code ? String(r.order.code) : undefined
    if (status === 'expired' || status === 'refunded') {
      this.clearPendingOrder()
    }
    return { status, code }
  }

  async recoverOrder(orderId: string): Promise<string> {
    const r = await apiRequest('api/lookup', 'POST', { orderId: orderId.trim() })
    if (!r?.ok || !r?.code) {
      throw new Error(r?.error || '未找到该订单对应的激活码')
    }
    return String(r.code)
  }
}
