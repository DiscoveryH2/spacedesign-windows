import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { app, net } from 'electron'
import { API_BASES } from './license'

// 匿名使用统计：只统计「哪个页面、哪个按钮、哪个功能，今天被多少台电脑用过几次」。
// 隐私边界（改这个文件前先读）：
// 1. 只记事件名，事件名必须在下面的 ANALYTICS_EVENTS 白名单里，不在白名单的直接丢弃。
//    永远不记文件名、网址、需求文字、风格名、文档内容、API Key、激活码。
// 2. 标识是本机随机生成的 UUID，和硬件编号、激活码都没有关系；关掉统计时一并删除，再打开会换一个新的。
// 3. 本地按「日期 + 事件」只累计次数，启动 20 秒后和每 2 小时打包发一次，次数在本地合并，发送失败留着下次再发。
//    附带的只有 App 版本、系统大版本、是否 Pro。
// 4. 设置里的「匿名使用统计」可以随时退出，关闭后立即清空本地还没发出去的数据。
// 5. 后端不存 IP。
//
// 事件命名：page.* 页面和窗口，btn.* 按钮，feat.* 功能真正完成，mcp.* Agent 通过 MCP 调用，app.* 启动等。

export interface AnalyticsEvent {
  name: string
  label: string
}

/** 事件白名单（后台显示的中文名也从这里导出：SpaceDesign --analytics-events） */
export const ANALYTICS_EVENTS: ReadonlyArray<AnalyticsEvent> = [
  { name: 'app.launch', label: '打开 App' },
  { name: 'app.active', label: '切回 App' },

  { name: 'page.featured.inspirations', label: '页面 · 灵感库' },
  { name: 'page.featured.styles', label: '页面 · 风格库' },
  { name: 'page.featured.elements', label: '页面 · 元素库' },
  { name: 'page.featured.skills', label: '页面 · Skill 库' },
  { name: 'page.featured.tools', label: '页面 · 工具库' },
  { name: 'page.myStyles.extract', label: '页面 · 提取风格' },
  { name: 'page.myStyles.mine', label: '页面 · 我的风格' },
  { name: 'page.create.new', label: '页面 · 新建设计' },
  { name: 'page.create.fork', label: '页面 · 复刻页面' },
  { name: 'page.create.mine', label: '页面 · 我的设计' },
  { name: 'page.docs.docs', label: '页面 · 新建文档' },
  { name: 'page.docs.templates', label: '页面 · 模板管理' },
  { name: 'page.docs.newTemplate', label: '页面 · 新建模板' },
  { name: 'page.docs.mine', label: '页面 · 我的文档' },
  { name: 'page.settings.general', label: '窗口 · 设置 · 通用' },
  { name: 'page.feedback', label: '窗口 · 意见反馈' },
  { name: 'page.settings.pro', label: '窗口 · 设置 · Pro' },
  { name: 'page.settings.ai', label: '窗口 · 设置 · AI 模型' },
  { name: 'page.settings.push', label: '窗口 · 设置 · 推送文档' },
  { name: 'page.settings.browser', label: '窗口 · 设置 · 浏览器插件' },
  { name: 'page.agents', label: '窗口 · 连接 Agent' },
  { name: 'page.paywall', label: '弹窗 · 升级 Pro' },
  { name: 'page.styleZoom', label: '弹窗 · 风格放大对比' },
  { name: 'page.insight', label: '弹窗 · 解读设计' },
  { name: 'page.webCapture', label: '弹窗 · 网页提取风格' },

  { name: 'btn.sidebar.agents', label: '按钮 · 侧栏 · 连接 Agent' },
  { name: 'btn.sidebar.settings', label: '按钮 · 侧栏 · 设置' },
  { name: 'btn.sidebar.collapse', label: '按钮 · 侧栏 · 收起/展开' },
  { name: 'btn.update.open', label: '按钮 · 顶部 · 有新版本' },
  { name: 'btn.update.install', label: '按钮 · 下载并安装更新' },
  { name: 'btn.update.relaunch', label: '按钮 · 重启完成更新' },
  { name: 'btn.inspiration.copyAgent', label: '按钮 · 灵感库 · 复制给 Agent' },
  { name: 'btn.inspiration.extract', label: '按钮 · 灵感库 · 提取风格' },
  { name: 'btn.inspiration.insight', label: '按钮 · 灵感库 · 解读设计' },
  { name: 'btn.inspiration.openBrowser', label: '按钮 · 灵感库 · 在浏览器打开' },
  { name: 'btn.styles.favorite', label: '按钮 · 风格库 · 收藏' },
  { name: 'btn.styles.create', label: '按钮 · 风格库 · 用这套风格创建设计' },
  { name: 'btn.styles.copyAgent', label: '按钮 · 风格库 · 复制给 Agent' },
  { name: 'btn.elements.copyAgent', label: '按钮 · 元素库 · 复制给 Agent' },
  { name: 'btn.elements.apply', label: '按钮 · 元素库 · 套用到风格 Skill' },
  { name: 'btn.skills.copyAgent', label: '按钮 · Skill 库 · 复制给 Agent' },
  { name: 'btn.tools.open', label: '按钮 · 工具库 · 打开工具' },
  { name: 'btn.extract.web', label: '按钮 · 提取风格 · 网页提取' },
  { name: 'btn.extract.image', label: '按钮 · 提取风格 · 导入截图' },
  { name: 'btn.extract.html', label: '按钮 · 提取风格 · 导入 HTML' },
  { name: 'btn.extract.save', label: '按钮 · 提取风格 · 生成风格 Skill' },
  { name: 'btn.myStyle.create', label: '按钮 · 我的风格 · 创建设计' },
  { name: 'btn.myStyle.copyAgent', label: '按钮 · 我的风格 · 复制给 Agent' },
  { name: 'btn.myStyle.refineAgent', label: '按钮 · 我的风格 · 复制精修提示词' },
  { name: 'btn.myStyle.refineKey', label: '按钮 · 我的风格 · 用 Key 精修' },
  { name: 'btn.myStyle.duplicate', label: '按钮 · 我的风格 · 复制一份来修改' },
  { name: 'btn.myStyle.delete', label: '按钮 · 我的风格 · 移到废纸篓' },
  { name: 'btn.create.copyAgent', label: '按钮 · 新建设计 · 创建并复制提示词给 Agent' },
  { name: 'btn.create.useKey', label: '按钮 · 新建设计 · 用我的 Key 生成' },
  { name: 'btn.create.addRef', label: '按钮 · 新建设计 · 添加参考' },
  { name: 'btn.create.pasteRef', label: '按钮 · 新建设计 · 粘贴参考图' },
  { name: 'btn.create.styleZoom', label: '按钮 · 新建设计 · 放大查看风格' },
  { name: 'btn.create.pickStyle', label: '按钮 · 新建设计 · 选择风格卡片' },
  { name: 'btn.create.mix', label: '按钮 · 新建设计 · 展开混搭' },
  { name: 'btn.create.saveMix', label: '按钮 · 新建设计 · 混搭另存为我的风格' },
  { name: 'btn.fork.addImage', label: '按钮 · 复刻页面 · 添加截图' },
  { name: 'btn.fork.addHTML', label: '按钮 · 复刻页面 · 添加 HTML' },
  { name: 'btn.fork.start', label: '按钮 · 复刻页面 · 开始复刻 / 加入我的设计' },
  { name: 'btn.design.revise', label: '按钮 · 我的设计 · 继续修改' },
  { name: 'btn.design.reviseAgent', label: '按钮 · 我的设计 · 修改复制给 Agent' },
  { name: 'btn.design.reviseKey', label: '按钮 · 我的设计 · 用 Key 修改' },
  { name: 'btn.design.handoff', label: '按钮 · 我的设计 · 交给 Agent' },
  { name: 'btn.design.importHTML', label: '按钮 · 我的设计 · 导入 HTML' },
  { name: 'btn.create.import', label: '按钮 · 新建设计 · 导入本地文件' },
  { name: 'btn.settings.feedback', label: '按钮 · 设置 · 写反馈' },
  { name: 'btn.settings.feedbackSubmit', label: '按钮 · 意见反馈 · 提交' },
  { name: 'btn.doc.import', label: '按钮 · 新建文档 · 导入本地文件' },
  { name: 'btn.wait.agent', label: '按钮 · 等待写入 · 点推荐的 Agent' },
  { name: 'btn.design.addPage', label: '按钮 · 我的设计 · 新增页面' },
  { name: 'btn.design.comment', label: '按钮 · 我的设计 · 写评论' },
  { name: 'btn.design.commentsAgent', label: '按钮 · 我的设计 · 复制评论给 Agent' },
  { name: 'btn.design.openBrowser', label: '按钮 · 我的设计 · 在浏览器打开' },
  { name: 'btn.design.delete', label: '按钮 · 我的设计 · 移到废纸篓' },
  { name: 'btn.design.cancelWait', label: '按钮 · 我的设计 · 取消等待并移除' },
  { name: 'btn.doc.cancelWait', label: '按钮 · 文档 · 取消等待并移除' },
  { name: 'btn.doc.treeMove', label: '按钮 · 我的文档 · 拖拽调整目录' },
  { name: 'btn.doc.create', label: '按钮 · 新建文档 · 复制给 Agent' },
  { name: 'btn.doc.createKey', label: '按钮 · 新建文档 · 用 Key 生成' },
  { name: 'btn.doc.push', label: '按钮 · 文档 · 推送' },
  { name: 'btn.doc.bind', label: '按钮 · 文档 · 绑定设计' },
  { name: 'btn.template.create', label: '按钮 · 模板 · 新建模板' },
  { name: 'btn.paywall.buy', label: '按钮 · 升级 · 扫码购买' },
  { name: 'btn.paywall.web', label: '按钮 · 升级 · 在官网购买' },
  { name: 'btn.paywall.code', label: '按钮 · 升级 · 输入激活码' },
  { name: 'btn.settings.activate', label: '按钮 · 设置 · 激活 Pro' },
  { name: 'btn.settings.analyticsOff', label: '按钮 · 设置 · 退出用户体验改进计划' },
  { name: 'btn.agents.connect', label: '按钮 · 连接 Agent · 一键接入' },
  { name: 'btn.agents.copyConfig', label: '按钮 · 连接 Agent · 复制接入配置' },
  { name: 'btn.ext.install', label: '按钮 · 浏览器插件 · 安装' },

  { name: 'feat.design.agent', label: '功能 · 新建设计（交给 Agent）' },
  { name: 'feat.design.key', label: '功能 · 新建设计（用 Key 生成）' },
  { name: 'feat.design.revise', label: '功能 · 修改设计' },
  { name: 'feat.design.fork', label: '功能 · 复刻页面进我的设计' },
  { name: 'feat.design.textEdit', label: '功能 · 直接改设计里的文字' },
  { name: 'feat.design.importHTML', label: '功能 · 导入 Agent 写好的 HTML' },
  { name: 'feat.style.extract', label: '功能 · 提取风格 Skill' },
  { name: 'feat.style.fromInspiration', label: '功能 · 从灵感库提取风格' },
  { name: 'feat.style.favorite', label: '功能 · 收藏风格' },
  { name: 'feat.style.duplicate', label: '功能 · 复制风格来修改' },
  { name: 'feat.style.applyElement', label: '功能 · 元素套用到风格' },
  { name: 'feat.style.saveMix', label: '功能 · 混搭另存为风格' },
  { name: 'feat.doc.create', label: '功能 · 新建文档' },
  { name: 'feat.doc.push', label: '功能 · 推送文档' },
  { name: 'feat.template.create', label: '功能 · 新建模板' },
  { name: 'feat.insight', label: '功能 · 解读设计' },
  { name: 'feat.copyAgent', label: '功能 · 复制给 Agent（全部入口）' },
  { name: 'feat.browser.extract', label: '功能 · 浏览器插件提取风格' },
  { name: 'feat.browser.fork', label: '功能 · 浏览器插件 复刻页面' },
  { name: 'feat.import.html', label: '功能 · 导入本地 HTML 存成设计' },
  { name: 'feat.import.md', label: '功能 · 导入本地 Markdown 存成文档' },
  { name: 'feat.feedback', label: '功能 · 提交意见反馈成功' },
  { name: 'feat.gate.blocked', label: '功能 · 免费次数用完被拦' },
  { name: 'feat.license.activated', label: '功能 · 激活 Pro 成功' },

  { name: 'mcp.create_prototype', label: 'MCP · 新建设计' },
  { name: 'mcp.revise_prototype', label: 'MCP · 修改设计' },
  { name: 'mcp.add_page', label: 'MCP · 新增页面' },
  { name: 'mcp.get_prototype', label: 'MCP · 读取设计' },
  { name: 'mcp.list_prototypes', label: 'MCP · 列出设计' },
  { name: 'mcp.create_doc', label: 'MCP · 写文档' },
  { name: 'mcp.get_doc', label: 'MCP · 读取文档' },
  { name: 'mcp.list_docs', label: 'MCP · 列出文档' },
  { name: 'mcp.get_style', label: 'MCP · 读取风格' },
  { name: 'mcp.list_styles', label: 'MCP · 列出风格' },
  { name: 'mcp.get_element', label: 'MCP · 读取元素' },
  { name: 'mcp.list_elements', label: 'MCP · 列出元素' },
  { name: 'mcp.get_inspiration', label: 'MCP · 读取灵感' },
  { name: 'mcp.session', label: 'MCP · Agent 会话连接' }
]

const ALLOWED = new Set(ANALYTICS_EVENTS.map((event) => event.name))
const KEEP_DAYS = 14
const MAX_EVENT_ROWS = 300
const SEND_TIMEOUT_MS = 8000

export function isAnalyticsEvent(name: string): boolean {
  return ALLOWED.has(name)
}

/** 给 --analytics-events 用：一行一个「事件名<TAB>中文名」 */
export function analyticsEventTable(): string {
  return ANALYTICS_EVENTS.map((event) => `${event.name}\t${event.label}`).join('\n')
}

export interface AnalyticsState {
  /** 用户开关，默认开 */
  enabled: boolean
  /** 当前环境允许并且开关打开，才会真的记录和上报 */
  active: boolean
  /** 当前环境是否允许统计（测试数据目录、SPACEDESIGN_ANALYTICS=0 时为 false） */
  available: boolean
}

interface AnalyticsFile {
  aid?: string
  enabled?: boolean
  days?: Record<string, Record<string, number>>
}

/** 统计用的日期：统一按北京时间切日，和后台对得上 */
function bjToday(offsetDays = 0): string {
  return new Date(Date.now() + 8 * 3600_000 + offsetDays * 86_400_000).toISOString().slice(0, 10)
}

/** 系统大版本：macOS 14/15、Windows 10/11。Windows 11 仍报 10.0，build 22000 起算 11。 */
function systemMajorVersion(): string {
  let raw = ''
  try { raw = String(process.getSystemVersion()) } catch {}
  if (!raw) {
    try { raw = os.release() } catch {}
  }
  const parts = raw.split('.').map((part) => parseInt(part, 10) || 0)
  let major = parts[0] ?? 0
  if (process.platform === 'win32') {
    if (major === 10 && (parts[2] ?? 0) >= 22000) return '11'
    return String(major || 10)
  }
  if (process.platform === 'darwin' && major >= 20) {
    // 正常情况 process.getSystemVersion() 已经是 14.6.1 这样的系统版本；
    // 极少数环境给的是 Darwin 内核版本，按对照表换回 macOS 大版本。
    const fromDarwin: Record<number, number> = { 20: 11, 21: 12, 22: 13, 23: 14, 24: 15, 25: 26 }
    major = fromDarwin[major] ?? Math.max(11, major - 9)
  }
  return String(major)
}

type DayCounts = Record<string, Record<string, number>>

function emptyDays(): DayCounts {
  return {}
}

function mergeDays(target: DayCounts, source: DayCounts): void {
  for (const [day, events] of Object.entries(source)) {
    const targetDay = target[day] ?? (target[day] = {})
    for (const [name, count] of Object.entries(events)) {
      targetDay[name] = (targetDay[name] ?? 0) + count
    }
  }
}

/** 只保留白名单事件和最近 14 天，防止文件被旧数据或异常数据撑大 */
function sanitizeDays(input: unknown): DayCounts {
  const out: DayCounts = {}
  if (!input || typeof input !== 'object') return out
  const cutoff = bjToday(-KEEP_DAYS)
  for (const [day, events] of Object.entries(input as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < cutoff) continue
    if (!events || typeof events !== 'object') continue
    for (const [name, raw] of Object.entries(events as Record<string, unknown>)) {
      if (!ALLOWED.has(name)) continue
      const count = Math.floor(Number(raw))
      if (count < 1) continue
      const target = out[day] ?? (out[day] = {})
      target[name] = Math.min(count, 1_000_000)
    }
  }
  return out
}

export class AnalyticsService {
  private loaded = false
  private started = false
  private sending = false
  private enabled = true
  private aid: string | null = null
  private days: DayCounts = emptyDays()
  private mem: DayCounts = emptyDays()
  private isPro: () => boolean = () => false

  /** 测试数据目录、开发构建默认不统计；SPACEDESIGN_ANALYTICS=1 强制开启（配合 SPACEDESIGN_API_BASE 指向本地） */
  private get environmentAllows(): boolean {
    const env = process.env
    if (env.SPACEDESIGN_ANALYTICS === '1') return true
    if (env.SPACEDESIGN_ANALYTICS === '0' || env.SPACEDESIGN_ROOT) return false
    return app.isPackaged
  }

  /** 正常安装放 userData/analytics.json；测试数据目录放目录里的 analytics.json，不碰真实状态 */
  private get filePath(): string {
    const root = process.env.SPACEDESIGN_ROOT
    if (root) return path.join(root, 'analytics.json')
    return path.join(app.getPath('userData'), 'analytics.json')
  }

  private ensureLoaded(): void {
    if (this.loaded) return
    this.loaded = true
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8')
      const parsed = JSON.parse(raw) as AnalyticsFile
      if (parsed && typeof parsed === 'object') {
        this.enabled = parsed.enabled !== false
        const aid = typeof parsed.aid === 'string' ? parsed.aid.toLowerCase() : ''
        this.aid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(aid) ? aid : null
        this.days = sanitizeDays(parsed.days)
      }
    } catch {}
    this.prune()
    // 首次安装或文件里没有匿名标识时生成一个；关闭统计时不会被生成
    if (this.enabled && !this.aid) this.aid = randomUUID().toLowerCase()
  }

  private prune(): void {
    const cutoff = bjToday(-KEEP_DAYS)
    for (const day of Object.keys(this.days)) {
      if (day < cutoff) delete this.days[day]
    }
  }

  private write(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true })
      const payload: AnalyticsFile = {}
      // 文件里只允许这三个字段，方便随时人工核对没有夹带内容
      if (this.aid) payload.aid = this.aid
      payload.enabled = this.enabled
      payload.days = this.days
      const tmp = this.filePath + '.tmp'
      fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8')
      fs.renameSync(tmp, this.filePath)
    } catch {}
  }

  private anonymousID(): string {
    this.ensureLoaded()
    if (!this.aid) {
      this.aid = randomUUID().toLowerCase()
      this.write()
    }
    return this.aid
  }

  /** 内存里的次数合并进文件并落盘 */
  persist(): void {
    if (!this.loaded && !this.environmentAllows) return
    this.ensureLoaded()
    const pending = this.mem
    this.mem = emptyDays()
    mergeDays(this.days, pending)
    this.prune()
    this.write()
  }

  state(): AnalyticsState {
    this.ensureLoaded()
    return {
      enabled: this.enabled,
      active: this.environmentAllows && this.enabled,
      available: this.environmentAllows
    }
  }

  /** 记一次事件。名字不在白名单里就丢弃（主进程校验，渲染层传什么都进不了文件） */
  track(name: string): void {
    const event = String(name ?? '')
    if (!ALLOWED.has(event)) return
    if (!this.environmentAllows) return
    this.ensureLoaded()
    if (!this.enabled) return
    const day = bjToday()
    const today = this.mem[day] ?? (this.mem[day] = {})
    today[event] = (today[event] ?? 0) + 1
  }

  setEnabled(on: boolean): AnalyticsState {
    this.ensureLoaded()
    const next = Boolean(on)
    if (next === this.enabled) {
      if (next && !this.aid) this.anonymousID()
      return this.state()
    }
    this.enabled = next
    if (!next) {
      // 关闭：清空没发出去的数据，删掉匿名标识，下次打开换一个新的
      this.mem = emptyDays()
      this.days = emptyDays()
      this.aid = null
    } else {
      this.aid = randomUUID().toLowerCase()
    }
    this.write()
    return this.state()
  }

  /** 准备发送：先落盘，再读出最近 14 天；一次最多 300 条事件，和后端上限对齐 */
  private takeSnapshot(): DayCounts {
    this.persist()
    const out: DayCounts = {}
    let rows = 0
    const cutoff = bjToday(-KEEP_DAYS)
    for (const day of Object.keys(this.days).sort()) {
      if (day < cutoff) continue
      for (const name of Object.keys(this.days[day]).sort()) {
        if (rows >= MAX_EVENT_ROWS) return out
        out[day] = out[day] ?? {}
        out[day][name] = this.days[day][name]
        rows++
      }
    }
    return out
  }

  /** 发送成功：从本地减掉已发出的次数（发送期间新记的保留） */
  private confirmSent(sent: DayCounts): void {
    for (const [day, events] of Object.entries(sent)) {
      for (const [name, count] of Object.entries(events)) {
        const left = (this.days[day]?.[name] ?? 0) - count
        if (left > 0) this.days[day][name] = left
        else if (this.days[day]) delete this.days[day][name]
      }
      if (this.days[day] && Object.keys(this.days[day]).length === 0) delete this.days[day]
    }
    this.prune()
    this.write()
  }

  /** 一次只试一轮地址，失败就等下一个周期，不做退避重试轰炸 */
  private apiBases(): string[] {
    const custom = process.env.SPACEDESIGN_API_BASE
    if (custom) return [custom.endsWith('/') ? custom : custom + '/']
    return API_BASES
  }

  private async post(body: Record<string, unknown>): Promise<boolean> {
    for (const base of this.apiBases()) {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS)
      try {
        const response = await net.fetch(new URL('api/t', base).toString(), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
          signal: controller.signal
        })
        if (!response.ok) continue
        const result = await response.json().catch(() => null) as { ok?: boolean } | null
        if (result?.ok === true) return true
      } catch {
        // 连接失败、超时都静默，数据留在本地
      } finally {
        clearTimeout(timer)
      }
    }
    return false
  }

  /** 把本地累计的次数发到后台；成功才清掉，失败留着下次再发 */
  async flush(): Promise<boolean> {
    if (!this.environmentAllows || !this.enabled || this.sending) return false
    const batch = this.takeSnapshot()
    if (Object.keys(batch).length === 0) return false
    this.sending = true
    try {
      const body: Record<string, unknown> = {
        aid: this.anonymousID(),
        v: app.getVersion(),
        os: systemMajorVersion(),
        pro: Boolean(this.isPro()),
        days: Object.keys(batch).sort().map((day) => ({ day, events: batch[day] }))
      }
      const ok = await this.post(body)
      if (ok) this.confirmSent(batch)
      return ok
    } finally {
      this.sending = false
    }
  }

  /** App 启动时调用：记一次打开，启动 20 秒后发一次，之后每 2 小时发一次；失焦和退出时落盘并尽量发一次 */
  start(options: { isPro?: () => boolean } = {}): void {
    if (this.started) return
    this.started = true
    if (options.isPro) this.isPro = options.isPro
    if (!this.environmentAllows) return
    this.ensureLoaded()
    this.track('app.launch')
    this.persist()
    setTimeout(() => void this.flush(), 20_000)
    setInterval(() => void this.flush(), 2 * 3600_000)
    app.on('browser-window-blur', () => {
      this.persist()
      void this.flush()
    })
    app.on('browser-window-focus', () => {
      this.track('app.active')
    })
    app.on('before-quit', () => {
      this.persist()
      void this.flush()
    })
  }
}

export const analytics = new AnalyticsService()

export function startAnalytics(options: { isPro?: () => boolean } = {}): void {
  analytics.start(options)
}
