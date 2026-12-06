import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { app } from 'electron'
import type { AgentConfigState, AgentItem } from '../shared/types'

interface AgentDef {
  id: string
  name: string
  detect: () => string[]
  store:
    | { kind: 'json'; configPath: () => string; key: string; style: 'standard' | 'vscode' | 'opencode' }
    | { kind: 'codex-toml'; configPath: () => string }
    | { kind: 'manual'; hint: string }
  needsRestart?: boolean
}

const home = () => process.env.SPACEDESIGN_AGENT_HOME || os.homedir()
const appData = () => process.env.APPDATA || path.join(home(), 'AppData', 'Roaming')
const localAppData = () => process.env.LOCALAPPDATA || path.join(home(), 'AppData', 'Local')
const isWin = () => process.platform === 'win32'

function claudeDesktopConfig(): string {
  return isWin()
    ? path.join(appData(), 'Claude', 'claude_desktop_config.json')
    : path.join(home(), 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json')
}

function vscodeMcpConfig(): string {
  return isWin()
    ? path.join(appData(), 'Code', 'User', 'mcp.json')
    : path.join(home(), 'Library', 'Application Support', 'Code', 'User', 'mcp.json')
}

const SERVER_KEY = 'spacedesign'

const AGENTS: AgentDef[] = [
  {
    id: 'claude-code',
    name: 'Claude Code',
    detect: () => [
      path.join(home(), '.claude.json'),
      path.join(home(), '.claude'),
      path.join(home(), '.local', 'bin', isWin() ? 'claude.exe' : 'claude')
    ],
    store: { kind: 'json', configPath: () => path.join(home(), '.claude.json'), key: 'mcpServers', style: 'standard' }
  },
  {
    id: 'codex',
    name: 'Codex',
    detect: () => [path.join(home(), '.codex'), '/Applications/Codex.app'],
    store: { kind: 'codex-toml', configPath: () => path.join(home(), '.codex', 'config.toml') }
  },
  {
    id: 'cursor',
    name: 'Cursor',
    detect: () => [
      path.join(home(), '.cursor'),
      path.join(localAppData(), 'Programs', 'cursor', 'Cursor.exe'),
      '/Applications/Cursor.app'
    ],
    store: { kind: 'json', configPath: () => path.join(home(), '.cursor', 'mcp.json'), key: 'mcpServers', style: 'standard' }
  },
  {
    id: 'claude-desktop',
    name: 'Claude 桌面版',
    detect: () => [
      path.dirname(claudeDesktopConfig()),
      path.join(localAppData(), 'AnthropicClaude'),
      '/Applications/Claude.app'
    ],
    store: { kind: 'json', configPath: claudeDesktopConfig, key: 'mcpServers', style: 'standard' },
    needsRestart: true
  },
  {
    id: 'vscode',
    name: 'VS Code',
    detect: () => [
      path.dirname(vscodeMcpConfig()),
      path.join(localAppData(), 'Programs', 'Microsoft VS Code', 'Code.exe'),
      '/Applications/Visual Studio Code.app'
    ],
    store: { kind: 'json', configPath: vscodeMcpConfig, key: 'servers', style: 'vscode' }
  },
  {
    id: 'antigravity',
    name: 'Antigravity',
    detect: () => [
      path.join(home(), '.gemini', 'antigravity'),
      '/Applications/Antigravity.app'
    ],
    store: { kind: 'json', configPath: () => path.join(home(), '.gemini', 'antigravity', 'mcp_config.json'), key: 'mcpServers', style: 'standard' }
  },
  {
    id: 'workbuddy',
    name: 'WorkBuddy',
    detect: () => [path.join(home(), '.workbuddy'), '/Applications/WorkBuddy.app'],
    store: { kind: 'json', configPath: () => path.join(home(), '.workbuddy', 'mcp.json'), key: 'mcpServers', style: 'standard' },
    needsRestart: true
  },
  {
    id: 'gemini-cli',
    name: 'Gemini CLI',
    detect: () => [path.join(home(), '.gemini', 'settings.json')],
    store: { kind: 'json', configPath: () => path.join(home(), '.gemini', 'settings.json'), key: 'mcpServers', style: 'standard' }
  },
  {
    id: 'qwen',
    name: 'Qwen Code',
    detect: () => [path.join(home(), '.qwen')],
    store: { kind: 'json', configPath: () => path.join(home(), '.qwen', 'settings.json'), key: 'mcpServers', style: 'standard' }
  },
  {
    id: 'opencode',
    name: 'opencode',
    detect: () => [path.join(home(), '.config', 'opencode')],
    store: { kind: 'json', configPath: () => path.join(home(), '.config', 'opencode', 'opencode.json'), key: 'mcp', style: 'opencode' }
  },
  {
    id: 'doubao-work',
    name: '豆包工作',
    detect: () => [path.join(localAppData(), 'DoubaoWork'), '/Applications/DoubaoWork.app'],
    store: { kind: 'manual', hint: '在豆包工作的 MCP 设置里粘贴下方 JSON 配置即可接入' }
  }
]

function mcpCommand(): { command: string; args: string[] } {
  if (app.isPackaged) {
    return { command: process.execPath, args: ['--mcp'] }
  }
  const appPath = app.getAppPath()
  return { command: process.execPath, args: [appPath, '--mcp'] }
}

function makeJsonEntry(style: 'standard' | 'vscode' | 'opencode') {
  const { command, args } = mcpCommand()
  if (style === 'vscode') return { type: 'stdio', command, args }
  if (style === 'opencode') return { type: 'local', command: [command, ...args], enabled: true }
  return { command, args }
}

function makeSnippet(def: AgentDef): string {
  const { command, args } = mcpCommand()
  if (def.store.kind === 'codex-toml') {
    const cmdEsc = command.replace(/\\/g, '\\\\')
    const argsList = args.map((a) => `"${a.replace(/\\/g, '\\\\')}"`).join(', ')
    return `[mcp_servers.${SERVER_KEY}]\ncommand = "${cmdEsc}"\nargs = [${argsList}]`
  }
  if (def.store.kind === 'manual') {
    return JSON.stringify({ mcpServers: { [SERVER_KEY]: { command, args } } }, null, 2)
  }
  if (def.id === 'claude-code') {
    return `claude mcp add ${SERVER_KEY} -- "${command}" ${args.map((a) => `"${a}"`).join(' ')}`
  }
  return JSON.stringify({ [def.store.key]: { [SERVER_KEY]: makeJsonEntry(def.store.style) } }, null, 2)
}

function extractTomlCommand(text: string): string | null {
  const section = text.match(/\[mcp_servers\.spacedesign\][\s\S]*?(?=\n\[|$)/i)
  if (!section) return null
  const m = section[0].match(/^\s*command\s*=\s*"([^"]+)"/m)
  return m ? m[1].replace(/\\\\/g, '\\') : null
}

function readAgentState(def: AgentDef): { state: AgentConfigState; command?: string } {
  if (def.store.kind === 'manual') return { state: 'manual' }
  const cfgPath = def.store.configPath()
  if (!fs.existsSync(cfgPath)) return { state: 'none' }

  let text = ''
  try {
    text = fs.readFileSync(cfgPath, 'utf8')
  } catch {
    return { state: 'unreadable' }
  }

  let command: string | null = null
  if (def.store.kind === 'codex-toml') {
    command = extractTomlCommand(text)
  } else {
    try {
      const obj = JSON.parse(text || '{}')
      const servers = obj?.[def.store.key]
      const entry = servers && typeof servers === 'object' ? servers[SERVER_KEY] : null
      if (entry && typeof entry === 'object') {
        if (typeof entry.command === 'string') command = entry.command
        else if (Array.isArray(entry.command) && typeof entry.command[0] === 'string') command = entry.command[0]
      }
    } catch {
      return { state: 'unreadable' }
    }
  }

  if (!command) return { state: 'none' }
  return fs.existsSync(command) ? { state: 'ok', command } : { state: 'broken', command }
}

function writeWithBackup(filePath: string, content: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  if (fs.existsSync(filePath)) {
    try { fs.copyFileSync(filePath, `${filePath}.bak`) } catch {}
  }
  fs.writeFileSync(filePath, content, 'utf8')
}

export function listAgents(): AgentItem[] {
  return AGENTS.map((def) => {
    const installed = def.detect().some((p) => fs.existsSync(p))
    const { state, command } = readAgentState(def)
    return {
      id: def.id,
      name: def.name,
      installed,
      state,
      configPath: def.store.kind === 'manual' ? '' : def.store.configPath(),
      snippet: makeSnippet(def),
      needsRestart: Boolean(def.needsRestart),
      hint: def.store.kind === 'manual' ? def.store.hint : undefined,
      command
    }
  }).sort((a, b) => Number(b.state === 'ok') - Number(a.state === 'ok') || Number(b.installed) - Number(a.installed))
}

export function connectAgent(id: string): AgentItem[] {
  const def = AGENTS.find((a) => a.id === id)
  if (!def) throw new Error(`未找到 Agent：${id}`)
  if (def.store.kind === 'manual') throw new Error(def.store.hint)

  const cfgPath = def.store.configPath()
  if (def.store.kind === 'codex-toml') {
    const existing = fs.existsSync(cfgPath) ? fs.readFileSync(cfgPath, 'utf8') : ''
    const cleaned = existing.replace(/\n?\[mcp_servers\.spacedesign\][\s\S]*?(?=\n\[|$)/gi, '').trimEnd()
    const block = makeSnippet(def)
    const next = cleaned ? `${cleaned}\n\n${block}\n` : `${block}\n`
    writeWithBackup(cfgPath, next)
    return listAgents()
  }

  let obj: Record<string, any> = {}
  if (fs.existsSync(cfgPath)) {
    const raw = fs.readFileSync(cfgPath, 'utf8').trim()
    if (raw) {
      try {
        obj = JSON.parse(raw)
      } catch {
        throw new Error(`配置文件不是合法 JSON：${cfgPath}`)
      }
    }
  }
  if (!obj[def.store.key] || typeof obj[def.store.key] !== 'object') {
    obj[def.store.key] = {}
  }
  obj[def.store.key][SERVER_KEY] = makeJsonEntry(def.store.style)
  writeWithBackup(cfgPath, JSON.stringify(obj, null, 2) + '\n')
  return listAgents()
}

export function disconnectAgent(id: string): AgentItem[] {
  const def = AGENTS.find((a) => a.id === id)
  if (!def || def.store.kind === 'manual') return listAgents()

  const cfgPath = def.store.configPath()
  if (!fs.existsSync(cfgPath)) return listAgents()

  if (def.store.kind === 'codex-toml') {
    const existing = fs.readFileSync(cfgPath, 'utf8')
    const cleaned = existing.replace(/\n?\[mcp_servers\.spacedesign\][\s\S]*?(?=\n\[|$)/gi, '').trimEnd()
    writeWithBackup(cfgPath, cleaned ? `${cleaned}\n` : '')
    return listAgents()
  }

  try {
    const obj = JSON.parse(fs.readFileSync(cfgPath, 'utf8') || '{}')
    if (obj?.[def.store.key] && typeof obj[def.store.key] === 'object') {
      delete obj[def.store.key][SERVER_KEY]
      writeWithBackup(cfgPath, JSON.stringify(obj, null, 2) + '\n')
    }
  } catch {}
  return listAgents()
}
