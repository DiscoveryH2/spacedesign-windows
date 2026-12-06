import crypto from 'node:crypto'
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { app, net } from 'electron'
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

interface StoredEntitlement {
  code: string | null
  used: Partial<Record<GatedAction, number>>
  pendingOrder?: CheckoutOrder | null
}

export class LicenseService {
  private filePath: string
  private code: string | null = null
  private info: LicenseInfo | null = null
  private used: Record<GatedAction, number> = { prototype: 0, doc: 0, insight: 0 }
  private pendingOrder: CheckoutOrder | null = null

  constructor(root: string) {
    const isolated = Boolean(process.env.SPACEDESIGN_ROOT)
    this.filePath = isolated
      ? path.join(root, '.entitlement.json')
      : path.join(app.getPath('userData'), 'entitlement.json')
    this.load()
  }

  private load(): void {
    try {
      if (!fs.existsSync(this.filePath)) return
      const stored = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as StoredEntitlement
      this.used = {
        prototype: Math.max(0, Number(stored?.used?.prototype ?? 0)),
        doc: Math.max(0, Number(stored?.used?.doc ?? 0)),
        insight: Math.max(0, Number(stored?.used?.insight ?? 0))
      }
      this.pendingOrder = stored?.pendingOrder ?? null
      if (this.pendingOrder && Date.now() - this.pendingOrder.createdAt > 35 * 60 * 1000) {
        this.pendingOrder = null
      }
      if (stored?.code) {
        try {
          this.info = verifyLicenseCode(stored.code)
          this.code = stored.code
        } catch {
          this.info = null
          this.code = null
        }
      }
    } catch {}
  }

  private save(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true })
      const payload: StoredEntitlement = {
        code: this.code,
        used: this.used,
        pendingOrder: this.pendingOrder
      }
      fs.writeFileSync(this.filePath, JSON.stringify(payload, null, 2))
    } catch {}
  }

  get isPro(): boolean {
    return Boolean(this.info && !this.info.isExpired)
  }

  state(): EntitlementState {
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
      this.used[action] = (this.used[action] ?? 0) + 1
      this.save()
    }
    return this.state()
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
    this.code = null
    this.info = null
    this.save()
    return this.state()
  }

  async verifyOnline(): Promise<string | null> {
    if (!this.code || !this.isPro) return null
    try {
      const res = await apiRequest('api/license/status', 'POST', {
        code: this.code,
        device: getDeviceId()
      })
      const status = res?.status
      if (status === 'revoked') {
        this.code = null
        this.info = null
        this.save()
        return '这个激活码已被停用（可能已退款），已回到免费版'
      }
      if (status === 'other_device') {
        this.code = null
        this.info = null
        this.save()
        return '这个激活码已经在另一台电脑上激活，这台电脑回到免费版'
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
    if (this.pendingOrder && Date.now() - this.pendingOrder.createdAt > 35 * 60 * 1000) {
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
