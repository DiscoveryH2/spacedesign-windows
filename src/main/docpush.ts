// 推送需求文档：飞书文档（本机 lark-cli）、钉钉文档和腾讯文档（交给已接入连接器的 Agent，或自己的命令）、自定义（命令或 Webhook）。
// 规则与 macOS 原生版 DocPush.swift / FeishuPush.swift 一致；系统差异（找命令、跑命令）走 platform.ts。
// Webhook 地址可能带令牌，用 safeStorage 加密后存放，不写明文。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { app, net, safeStorage } from 'electron'
import { envForCommand, isMac, locateCommand, runFile, runShell } from './platform'
import type { DocPushSettings, DocPushTarget, DocPushResult } from '../shared/types'

const DEFAULTS: DocPushSettings = {
  feishu: true,
  dingdoc: { enabled: true, mode: 'agent', command: '' },
  tencentdoc: { enabled: true, mode: 'agent', command: '' },
  custom: { enabled: false, name: '自定义', mode: 'command', command: '', hasURL: false }
}

const TITLES: Record<Exclude<DocPushTarget, 'custom'>, string> = {
  feishu: '飞书文档',
  dingdoc: '钉钉文档',
  tencentdoc: '腾讯文档'
}

function settingsFile(): string { return path.join(app.getPath('userData'), 'push-settings.json') }
function urlFile(): string { return path.join(app.getPath('userData'), 'push-custom-url.bin') }

export function loadPushSettings(): DocPushSettings {
  try {
    const raw = JSON.parse(fs.readFileSync(settingsFile(), 'utf8'))
    return {
      feishu: raw.feishu !== false,
      dingdoc: { ...DEFAULTS.dingdoc, ...(raw.dingdoc ?? {}) },
      tencentdoc: { ...DEFAULTS.tencentdoc, ...(raw.tencentdoc ?? {}) },
      custom: { ...DEFAULTS.custom, ...(raw.custom ?? {}), hasURL: fs.existsSync(urlFile()) }
    }
  } catch {
    return { ...DEFAULTS, custom: { ...DEFAULTS.custom, hasURL: fs.existsSync(urlFile()) } }
  }
}

/** url 为 undefined 时不动已保存的 Webhook 地址，为空字符串时清掉 */
export function savePushSettings(next: DocPushSettings, url?: string): DocPushSettings {
  const { hasURL: _ignored, ...custom } = next.custom
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true })
  fs.writeFileSync(settingsFile(), JSON.stringify({ ...next, custom }, null, 2))
  if (url !== undefined) {
    if (!url.trim()) fs.rmSync(urlFile(), { force: true })
    else if (safeStorage.isEncryptionAvailable()) fs.writeFileSync(urlFile(), safeStorage.encryptString(url.trim()))
    else throw new Error('这台电脑不支持加密保存，Webhook 地址没有保存')
  }
  return loadPushSettings()
}

function customURL(): string {
  try { return safeStorage.decryptString(fs.readFileSync(urlFile())) } catch { return '' }
}

export function targetTitle(target: DocPushTarget, s = loadPushSettings()): string {
  return target === 'custom' ? (s.custom.name || '自定义') : TITLES[target]
}

export function enabledTargets(s = loadPushSettings()): DocPushTarget[] {
  const out: DocPushTarget[] = []
  if (s.feishu) out.push('feishu')
  for (const t of ['dingdoc', 'tencentdoc'] as const) {
    const c = s[t]
    if (c.enabled && (c.mode === 'agent' || c.command.trim())) out.push(t)
  }
  if (s.custom.enabled && (s.custom.mode === 'webhook' ? s.custom.hasURL : s.custom.command.trim())) out.push('custom')
  return out
}

export function viaAgent(target: DocPushTarget, s = loadPushSettings()): boolean {
  return (target === 'dingdoc' || target === 'tencentdoc') && s[target].mode === 'agent'
}

/** 标题单独传给飞书，正文去掉开头重复的一级标题 */
export function splitTitle(md: string, fallback: string): { title: string; body: string } {
  const lines = md.split('\n')
  while (lines.length && !lines[0].trim()) lines.shift()
  if (lines[0]?.startsWith('# ')) {
    const title = lines.shift()!.slice(2).trim()
    return { title, body: lines.join('\n').trim() }
  }
  return { title: fallback, body: md }
}

/** 交给 Agent 推送时复制的指令 */
export function agentPushPrompt(target: DocPushTarget, title: string, file: string): string {
  const name = targetTitle(target)
  return `请把这份需求文档推送到${name}，新建一份在线文档：
- 标题：${title}
- 正文（Markdown）：\`${file}\`
- 文档里的图片在同目录的 \`assets/\` 里，能上传就一起上传并放在原来的位置
用你已接入的${name}连接器（MCP、插件或开放平台 API）完成，保留标题层级、列表和表格。做完把文档链接发给我。如果你还没接入${name}，先告诉我怎么接入，不要改写文档内容。`
}

/** 「复制给 Agent 配置」：帮用户把对应平台接进 Agent 或写好推送命令 */
export function agentSetupPrompt(target: DocPushTarget): string {
  const supportDir = app.getPath('userData')
  const machine = isMac ? '这台 Mac' : '这台 Windows 电脑'
  const script = (id: string) => isMac ? path.join(supportDir, `push-${id}.sh`) : path.join(supportDir, `push-${id}.cmd`)
  const secretHint = isMac ? '钥匙串或环境变量' : 'Windows 凭据管理器或环境变量'
  switch (target) {
    case 'feishu':
      return `帮我在${machine}上配好飞书 CLI，让 SpaceDesign 能把需求文档推送成飞书云文档：
1. 检查有没有 lark-cli（${isMac ? 'command -v lark-cli' : 'where lark-cli'}），没有就运行 npm i -g @larksuite/cli 安装
2. 运行 lark-cli auth login，按提示用我的飞书账号登录授权
3. 运行 lark-cli docs +create --help 确认可用，告诉我结果
配好后 SpaceDesign 文档页右上角的「推送」就能用。`
    case 'dingdoc':
    case 'tencentdoc': {
      const name = TITLES[target]
      return `我想让 SpaceDesign 写好的需求文档能推送到${name}。请帮我：
1. 查一下${name}现在有哪些官方接入方式（官方 MCP、开放平台 API、命令行工具），说明各自要我准备什么（账号授权、应用凭证等），推荐最省事的一种
2. 按推荐的方式接入到你这里，需要我操作授权的步骤一步步告诉我；凭证放在${secretHint}里，不要写进普通文件
3. 用一份示例 Markdown 新建一篇${name}测试，确认标题、列表、表格显示正常，把链接发给我
接好以后，我在 SpaceDesign 里点「推送到${name}」，会复制一段推送指令给你，你按指令推送即可。
如果你更适合写成脚本，也可以写一个 ${script(target)}，用法是：push-${target} "{file}" "{title}"，成功时最后一行输出文档链接；写好后提醒我在 SpaceDesign「设置 › 推送文档 › ${name}」里选「命令」并填上这个命令。`
    }
    case 'custom':
      return `帮我写一个推送脚本，让 SpaceDesign 能把需求文档推送到我指定的地方（比如 Notion、语雀、Confluence、自己的接口）：
- 脚本放在 ${script('custom')}${isMac ? '，并加上可执行权限' : ''}
- SpaceDesign 会这样调用它：push-custom "{file}" "{title}"，第一个参数是 doc.md 的完整路径，第二个是标题；文档里的图片在同目录的 assets/ 里
- 推送成功时最后一行输出文档地址（有的话），失败时退出码不为 0 并输出原因
- 需要的令牌请放在${secretHint}里读取，不要写死在脚本里
先问我要推送到哪里，再写脚本并用一份示例文档测试一次。写好后提醒我在 SpaceDesign「设置 › 推送文档 › 自定义」里选「命令」，填：
"${script('custom')}" "{file}" "{title}"`
  }
}

/** 推送一份文档，返回提示语和可打开的地址。existingURL 只对飞书有效：有值时覆盖同一份云文档 */
export async function pushDoc(target: DocPushTarget, title: string, markdown: string, docFile: string, existingURL?: string | null): Promise<DocPushResult> {
  const s = loadPushSettings()
  const split = splitTitle(markdown, title)
  switch (target) {
    case 'feishu': {
      const r = await runFeishu(markdown, title, {
        dryRun: process.env.SPACEDESIGN_FEISHU_DRYRUN === '1',
        existingURL: existingURL ?? undefined
      })
      if (r.dryRunOutput) return { message: r.dryRunOutput }
      return { message: existingURL ? '已更新飞书文档' : '已推送到飞书文档', url: r.url }
    }
    case 'dingdoc':
    case 'tencentdoc': {
      const c = s[target]
      if (!c.enabled || c.mode !== 'command' || !c.command.trim()) throw new Error(`${TITLES[target]}还没配置，去「设置 › 推送文档」填好再试`)
      return runPushCommand(c.command, split.title, docFile, TITLES[target])
    }
    case 'custom': {
      const name = s.custom.name || '自定义'
      if (!s.custom.enabled) throw new Error('自定义推送还没配置，去「设置 › 推送文档」填好再试')
      if (s.custom.mode === 'webhook') {
        const url = customURL()
        if (!url) throw new Error('自定义推送还没配置，去「设置 › 推送文档」填好再试')
        const res = await net.fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json; charset=utf-8' },
          body: JSON.stringify({ title: split.title, markdown, path: docFile })
        })
        if (!res.ok) throw new Error(`推送失败：HTTP ${res.status}`)
        return { message: `已推送到${name}` }
      }
      if (!s.custom.command.trim()) throw new Error('自定义推送还没配置，去「设置 › 推送文档」填好再试')
      return runPushCommand(s.custom.command, split.title, docFile, name)
    }
  }
}

async function runPushCommand(command: string, title: string, docFile: string, label: string): Promise<DocPushResult> {
  const cmd = command
    .split('{file}').join(docFile)
    .split('{dir}').join(path.dirname(docFile))
    .split('{title}').join(title.replace(/"/g, "'"))
  const r = await runShell(cmd, path.dirname(docFile))
  if (r.code !== 0) throw new Error(`推送到${label}失败：${(r.err || r.out).slice(0, 160)}`)
  const url = r.out.split(/\r?\n/).reverse().find((l) => l.startsWith('http'))?.trim()
  return { message: `已推送到${label}`, url }
}

/** 设置里显示飞书 CLI 有没有装 */
export async function feishuCliFound(): Promise<boolean> {
  return (await locateCommand('lark-cli')) !== null
}

/** 飞书 CLI 参数：记过地址就用 +update --command overwrite 覆盖同一份，否则 +create 新建 */
export function feishuArgs(title: string, existingURL?: string): string[] {
  return existingURL
    ? ['docs', '+update', '--doc', existingURL, '--command', 'overwrite', '--doc-format', 'markdown', '--content', '@content.md']
    : ['docs', '+create', '--doc-format', 'markdown', '--title', title, '--content', '@content.md']
}

/**
 * 飞书：第一次调用 lark-cli docs +create 新建云文档；有 existingURL 时用 docs +update --command overwrite 覆盖同一份。
 * dryRun 时只拼参数并打印，不真建文档（没装 lark-cli 也能看到将要执行的命令，方便测试）。
 */
export async function runFeishu(
  markdown: string,
  fallbackTitle: string,
  opts: { dryRun?: boolean; existingURL?: string } = {}
): Promise<{ url?: string; dryRunOutput?: string }> {
  const { title, body } = splitTitle(markdown, fallbackTitle)
  const args = feishuArgs(title, opts.existingURL)
  if (opts.dryRun) args.push('--dry-run')
  const cli = await locateCommand('lark-cli')
  if (!cli) {
    if (opts.dryRun) {
      return {
        dryRunOutput: `试运行：没找到 lark-cli，正式推送会执行 lark-cli ${args.map((a) => (a.includes(' ') ? `"${a}"` : a)).join(' ')}。先运行 npm i -g @larksuite/cli 安装，再运行 lark-cli auth login 登录。`
      }
    }
    throw new Error('没找到飞书 CLI。在终端运行 npm i -g @larksuite/cli 安装，再运行 lark-cli auth login 登录')
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'spacedesign-feishu-'))
  try {
    fs.writeFileSync(path.join(tmp, 'content.md'), body)
    const r = await runFile(cli, args, { cwd: tmp, env: envForCommand(cli) })
    const combined = r.out + '\n' + r.err
    if (opts.dryRun) {
      const brief = combined.trim().split(/\r?\n/).filter(Boolean).slice(-4).join(' ')
      return { dryRunOutput: `试运行：${brief || 'lark-cli 没有输出'}` }
    }
    const url = combined.match(/https:\/\/[A-Za-z0-9.-]*(feishu|larksuite)[A-Za-z0-9./_-]*/)?.[0]
    if (url) return { url }
    if (r.code === 0 && opts.existingURL) return { url: opts.existingURL }
    if (/auth|login|登录/i.test(combined)) throw new Error('飞书还没登录或授权过期，在终端运行 lark-cli auth login 后再推送')
    const brief = combined.trim().split('\n').slice(-3).join(' ')
    throw new Error(`推送失败：${brief.slice(0, 160)}`)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

/** 兼容旧调用：返回飞书文档地址 */
export async function pushFeishu(markdown: string, fallbackTitle: string, dryRun = false): Promise<string | undefined> {
  const r = await runFeishu(markdown, fallbackTitle, { dryRun })
  return r.url
}
