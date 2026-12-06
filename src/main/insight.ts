import fs from 'node:fs'
import path from 'node:path'
import { app, net, safeStorage } from 'electron'
import type { AIConfigInput, AIConfigPublic, AIProvider, CaseInsight, FeedItem } from '../shared/types'

interface StoredAIConfig {
  baseUrl: string
  model: string
  encryptedKey?: string
}

interface StoredAI {
  provider: AIProvider
  configs: Partial<Record<AIProvider, StoredAIConfig>>
}

/** 磁盘上的旧文件可能还留着明文 Key：只用于启动时迁移，迁移完就删掉 */
interface RawAIConfig {
  baseUrl?: unknown
  model?: unknown
  encryptedKey?: unknown
  plainKey?: unknown
}

const AI_PROVIDERS: AIProvider[] = ['anthropic', 'openai']

const DEFAULTS: Record<AIProvider, { baseUrl: string; model: string }> = {
  anthropic: { baseUrl: 'https://api.anthropic.com', model: 'claude-sonnet-4-5' },
  openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' }
}

const SYSTEM_PROMPT = `你是一位资深设计导师，学生是产品经理、开发者和刚入行的设计师。你的任务是借一个优秀的设计案例，教他们看懂设计、说清设计：
这个设计好看在哪里，用了什么技术，以及怎样用准确的语言把它描述给 AI，让 AI 做出同样水准的东西。

要求：
- 用大白话，具体到能照着做。说「卡片四角 24px 圆角、背景 20% 透明白加 30px 背景模糊」，不说「很有质感」。
- 看不清的地方写「大致」「推测」，不要编造具体数值和工具。
- 不使用 Emoji，不使用破折号。
- 只输出一个 JSON 对象，不要任何多余文字。`

function userPrompt(item: FeedItem, hasImage: boolean): string {
  return `设计案例：${item.title}
分类：${item.category}
创作者：${item.creatorName}
附图：${hasImage ? '1 张封面参考图' : '无图，请结合标题、分类与常见前端设计实践给出分析'}

请按这个 JSON 结构输出解读：
{
  "summary": "一句话说清这是什么、最打动人的点（40 字内）",
  "highlights": [{"title": "亮点名（如 光影层次）", "detail": "为什么好看，具体到构图、色彩、字体、间距、动效节奏、质感（60 字内）"}],
  "techniques": [{"title": "技术名（如 CSS backdrop-filter、Three.js、Lottie、弹簧动画）", "detail": "大致怎么实现，关键参数（时长、缓动、模糊半径、配色值等）（80 字内）"}],
  "prompt": "一段可以直接复制给 AI 的中文提示词，描述画面、布局、配色、字体、动效和交互，让 AI 能做出同样效果（150 字内）",
  "promptEn": "同一段提示词的英文版",
  "keywords": [{"zh": "中文术语", "en": "English term", "meaning": "白话解释这个词是什么意思（30 字内）"}],
  "scenarios": ["适合用在产品的哪个场景（20 字内）"],
  "avoid": ["使用时容易踩的坑（30 字内）"],
  "practice": "一个 10 分钟能完成的小练习，帮用户把这次学到的用到自己的产品里（60 字内）"
}
highlights 3 到 4 条，techniques 2 到 4 条，keywords 6 到 10 个，scenarios 3 条，avoid 2 条。`
}

function extractJSON(raw: string): string {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim()
  const a = cleaned.indexOf('{')
  const b = cleaned.lastIndexOf('}')
  if (a >= 0 && b > a) return cleaned.slice(a, b + 1)
  return cleaned
}

function normalizeInsight(parsed: any): CaseInsight {
  const arr = <T,>(v: unknown, map: (x: any) => T): T[] => (Array.isArray(v) ? v.map(map) : [])
  return {
    summary: String(parsed?.summary || ''),
    highlights: arr(parsed?.highlights, (p) => ({ title: String(p?.title || ''), detail: String(p?.detail || '') })).filter((p) => p.title || p.detail),
    techniques: arr(parsed?.techniques, (p) => ({ title: String(p?.title || ''), detail: String(p?.detail || '') })).filter((p) => p.title || p.detail),
    prompt: String(parsed?.prompt || ''),
    promptEn: String(parsed?.promptEn || ''),
    keywords: arr(parsed?.keywords, (k) => ({ zh: String(k?.zh || ''), en: String(k?.en || ''), meaning: String(k?.meaning || '') })).filter((k) => k.zh || k.en),
    scenarios: arr(parsed?.scenarios, (s) => String(s || '')).filter(Boolean),
    avoid: arr(parsed?.avoid, (s) => String(s || '')).filter(Boolean),
    practice: String(parsed?.practice || '')
  }
}

export class InsightService {
  private configPath: string
  private insightsDir: string

  constructor(root: string) {
    const isolated = Boolean(process.env.SPACEDESIGN_ROOT)
    this.configPath = isolated
      ? path.join(root, '.ai-config.json')
      : path.join(app.getPath('userData'), 'ai-config.json')
    this.insightsDir = path.join(root, 'inspiration-feed', 'insights')
    // 旧版本在系统安全存储不可用时把 Key 明文写进了配置：启动时就地加密或删掉，不再保留明文
    this.migrateLegacyPlainKeys()
  }

  private readRaw(): { provider?: unknown; configs?: Partial<Record<AIProvider, RawAIConfig>> } | null {
    try {
      if (!fs.existsSync(this.configPath)) return null
      const parsed: unknown = JSON.parse(fs.readFileSync(this.configPath, 'utf8'))
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
      const raw = parsed as { provider?: unknown; configs?: unknown }
      const configs = raw.configs && typeof raw.configs === 'object' && !Array.isArray(raw.configs)
        ? (raw.configs as Partial<Record<AIProvider, RawAIConfig>>)
        : {}
      return { provider: raw.provider, configs }
    } catch {
      return null
    }
  }

  private readStored(): StoredAI {
    return this.sanitize(this.readRaw())
  }

  /** 把磁盘内容整理成只带加密 Key 的配置；明文永远不进内存里的 StoredAI */
  private sanitize(raw: { provider?: unknown; configs?: Partial<Record<AIProvider, RawAIConfig>> } | null): StoredAI {
    const configs: Partial<Record<AIProvider, StoredAIConfig>> = {}
    for (const p of AI_PROVIDERS) {
      const entry = raw?.configs?.[p]
      if (!entry || typeof entry !== 'object') continue
      const config: StoredAIConfig = {
        baseUrl: typeof entry.baseUrl === 'string' ? entry.baseUrl : '',
        model: typeof entry.model === 'string' ? entry.model : ''
      }
      if (typeof entry.encryptedKey === 'string' && entry.encryptedKey) {
        config.encryptedKey = entry.encryptedKey
      }
      configs[p] = config
    }
    return {
      provider: raw?.provider === 'anthropic' || raw?.provider === 'openai' ? raw.provider : 'openai',
      configs
    }
  }

  private writeStored(data: StoredAI): void {
    fs.mkdirSync(path.dirname(this.configPath), { recursive: true })
    fs.writeFileSync(this.configPath, JSON.stringify(data, null, 2))
  }

  /**
   * 迁移旧配置里的明文 Key：安全存储可用就加密存回并删掉明文；
   * 不可用就只删明文，让用户重新填（不能在磁盘上留明文）。
   */
  private migrateLegacyPlainKeys(): void {
    const raw = this.readRaw()
    if (!raw?.configs) return
    let changed = false
    for (const p of AI_PROVIDERS) {
      const entry = raw.configs[p]
      if (!entry || typeof entry !== 'object' || !('plainKey' in entry)) continue
      changed = true
      const plain = typeof entry.plainKey === 'string' ? entry.plainKey.trim() : ''
      delete entry.plainKey
      const hasEncrypted = typeof entry.encryptedKey === 'string' && entry.encryptedKey.length > 0
      if (!plain || hasEncrypted) continue
      if (!safeStorage.isEncryptionAvailable()) continue
      try {
        entry.encryptedKey = safeStorage.encryptString(plain).toString('base64')
      } catch {
        // 加密失败也不保留明文
      }
    }
    if (!changed) return
    try {
      // sanitize 会丢掉 plainKey，写回去就是干净的配置
      this.writeStored(this.sanitize(raw))
    } catch {}
  }

  private readKey(entry?: { encryptedKey?: string }): string {
    if (!entry?.encryptedKey) return ''
    if (!safeStorage.isEncryptionAvailable()) return ''
    try {
      return safeStorage.decryptString(Buffer.from(entry.encryptedKey, 'base64'))
    } catch {
      return ''
    }
  }

  getConfig(provider?: AIProvider): AIConfigPublic {
    const stored = this.readStored()
    const p = provider ?? stored.provider
    const entry = stored.configs[p]
    return {
      provider: p,
      baseUrl: entry?.baseUrl || DEFAULTS[p].baseUrl,
      model: entry?.model || DEFAULTS[p].model,
      hasKey: Boolean(entry?.encryptedKey)
    }
  }

  saveConfig(input: AIConfigInput): AIConfigPublic {
    const stored = this.readStored()
    const p: AIProvider = input.provider === 'anthropic' ? 'anthropic' : 'openai'
    const prev = stored.configs[p] || { baseUrl: DEFAULTS[p].baseUrl, model: DEFAULTS[p].model }
    const next: StoredAIConfig = {
      baseUrl: String(input.baseUrl || '').trim() || DEFAULTS[p].baseUrl,
      model: String(input.model || '').trim() || DEFAULTS[p].model,
      encryptedKey: prev.encryptedKey
    }
    if (input.apiKey !== undefined) {
      const k = input.apiKey.trim()
      if (!k) {
        delete next.encryptedKey
      } else {
        // 只存系统安全存储加密后的内容，安全存储不可用时宁可报错也不落明文
        if (!safeStorage.isEncryptionAvailable()) {
          throw new Error('系统安全存储不可用，Key 没法加密保存')
        }
        next.encryptedKey = safeStorage.encryptString(k).toString('base64')
      }
    }
    stored.provider = p
    stored.configs[p] = next
    this.writeStored(stored)
    return this.getConfig(p)
  }

  private cacheFile(id: string): string {
    const safe = String(id || 'unknown').replace(/[/\\:*?"<>|]/g, '_')
    return path.join(this.insightsDir, `${safe}.json`)
  }

  getCached(id: string): CaseInsight | null {
    try {
      const fp = this.cacheFile(id)
      if (!fs.existsSync(fp)) return null
      return normalizeInsight(JSON.parse(fs.readFileSync(fp, 'utf8')))
    } catch {
      return null
    }
  }

  clearCached(id: string): void {
    try {
      const fp = this.cacheFile(id)
      if (fs.existsSync(fp)) fs.unlinkSync(fp)
    } catch {}
  }

  private async fetchPosterBase64(url?: string): Promise<{ mediaType: string; data: string } | null> {
    if (!url || !/^https?:\/\//i.test(url)) return null
    try {
      const res = await net.fetch(url)
      if (!res.ok) return null
      const ct = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim()
      const buf = Buffer.from(await res.arrayBuffer())
      if (buf.length === 0 || buf.length > 6 * 1024 * 1024) return null
      return { mediaType: ct.startsWith('image/') ? ct : 'image/jpeg', data: buf.toString('base64') }
    } catch {
      return null
    }
  }

  /** 用户填了 Key 没有 */
  isConfigured(): boolean {
    const stored = this.readStored()
    return !!this.readKey(stored.configs[stored.provider])
  }

  /** 纯文本对话：设计生成和修改用，返回模型原文 */
  async complete(system: string, user: string, maxTokens = 16000): Promise<string> {
    const stored = this.readStored()
    const p = stored.provider
    const entry = stored.configs[p]
    const apiKey = this.readKey(entry)
    if (!apiKey) throw new Error('NO_API_KEY')
    const baseUrl = (entry?.baseUrl || DEFAULTS[p].baseUrl).replace(/\/+$/, '')
    const model = entry?.model || DEFAULTS[p].model
    if (p === 'anthropic') {
      const res = await net.fetch(`${baseUrl}/v1/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] })
      })
      const json: any = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json?.error?.message || `模型请求失败（HTTP ${res.status}）`)
      return (json?.content || []).map((c: any) => c?.text || '').join('\n')
    }
    const endpoint = baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`
    const res = await net.fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] })
    })
    const json: any = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(json?.error?.message || `模型请求失败（HTTP ${res.status}）`)
    return String(json?.choices?.[0]?.message?.content || '')
  }

  async analyze(item: FeedItem): Promise<CaseInsight> {
    const stored = this.readStored()
    const p = stored.provider
    const entry = stored.configs[p]
    const apiKey = this.readKey(entry)
    if (!apiKey) {
      throw new Error('NO_API_KEY')
    }
    const baseUrl = (entry?.baseUrl || DEFAULTS[p].baseUrl).replace(/\/+$/, '')
    const model = entry?.model || DEFAULTS[p].model
    const img = await this.fetchPosterBase64(item.posterUrl)
    const prompt = userPrompt(item, Boolean(img))

    let rawText = ''
    if (p === 'anthropic') {
      const content: any[] = []
      if (img) {
        content.push({ type: 'image', source: { type: 'base64', media_type: img.mediaType, data: img.data } })
      }
      content.push({ type: 'text', text: prompt })
      const res = await net.fetch(`${baseUrl}/v1/messages`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
          model,
          max_tokens: 3000,
          system: SYSTEM_PROMPT,
          messages: [{ role: 'user', content }]
        })
      })
      const json: any = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json?.error?.message || `模型请求失败（HTTP ${res.status}）`)
      rawText = (json?.content || []).map((c: any) => c?.text || '').join('\n')
    } else {
      const userContent: any = img
        ? [
            { type: 'image_url', image_url: { url: `data:${img.mediaType};base64,${img.data}` } },
            { type: 'text', text: prompt }
          ]
        : prompt
      const endpoint = baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`
      const res = await net.fetch(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          max_tokens: 3000,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userContent }
          ]
        })
      })
      const json: any = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json?.error?.message || `模型请求失败（HTTP ${res.status}）`)
      rawText = String(json?.choices?.[0]?.message?.content || '')
    }

    if (!rawText.trim()) throw new Error('模型返回了空内容，请稍后再试')
    let parsed: any
    try {
      parsed = JSON.parse(extractJSON(rawText))
    } catch {
      throw new Error('模型返回格式无法解析，再试一次通常就好')
    }
    const insight = normalizeInsight(parsed)
    fs.mkdirSync(this.insightsDir, { recursive: true })
    fs.writeFileSync(this.cacheFile(item.id), JSON.stringify(insight, null, 2))
    return insight
  }
}
