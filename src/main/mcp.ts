import fs from 'node:fs'
import path from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import { app } from 'electron'
import { LicenseService } from './license'
import { Store, isoNow } from './store'
import {
  MCP_INSTRUCTIONS, MCP_PROMPTS, MCP_TOOL_SPECS, callMcpTool
} from './mcp-tools'

interface RpcRequest {
  jsonrpc: '2.0'
  id?: string | number | null
  method: string
  params?: any
}

interface McpSession {
  pid: number
  client: string
  clientVersion: string
  startedAt: string
  lastCallAt: string | null
  lastTool: string | null
  calls: number
}

interface McpHistoryEntry {
  tool: string
  at: string
  ok: boolean
}

const SUPPORTED_PROTOCOLS = ['2024-11-05', '2025-03-26', '2025-06-18']

// 内置 MCP stdio 服务：一行一个 JSON-RPC。写工具按原生版开放，读工具只读本地文件。
// 会话写到 <数据目录>/.mcp/sessions/<pid>.json，调用记录追加到 .mcp/history.json。
// stdout 只输出协议 JSON，日志一律走 stderr。
export function startMcpServer(store: Store): void {
  const license = new LicenseService(store.root)
  const session = startMcpSession(store.root)
  let finished = false

  const cleanup = () => {
    if (finished) return
    finished = true
    session.end()
  }

  // Windows 上 Electron 的 process.stdin 启动时就会 EOF（GUI 进程不保留 stdio 流），
  // 但 fd 0 本身能正常阻塞读取；stdout 也直接写 fd 1，避免事件循环被阻塞时响应发不出去
  const write = (message: unknown) => {
    try {
      fs.writeSync(1, JSON.stringify(message) + '\n')
    } catch (error) {
      process.stderr.write(`mcp write failed: ${String(error)}\n`)
      cleanup()
      app.exit(0)
    }
  }
  const reply = (id: RpcRequest['id'], result: unknown) => write({ jsonrpc: '2.0', id, result })
  const fail = (id: RpcRequest['id'], code: number, message: string) =>
    write({ jsonrpc: '2.0', id, error: { code, message } })

  function promptsList(): unknown {
    return {
      prompts: MCP_PROMPTS.map((prompt) => ({
        name: prompt.name,
        title: prompt.title,
        description: prompt.description,
        arguments: prompt.arguments
      }))
    }
  }

  function promptsGet(id: RpcRequest['id'], params: any): void {
    const name = typeof params?.name === 'string' ? params.name : ''
    const args: Record<string, string> = {}
    if (params?.arguments && typeof params.arguments === 'object') {
      for (const [key, value] of Object.entries(params.arguments)) {
        if (typeof value === 'string') args[key] = value
      }
    }
    const need = (key: string, label: string): string => {
      const value = (args[key] ?? '').trim()
      if (!value) throw new Error(`缺少参数：${label}`)
      return value
    }
    let text: string
    try {
      switch (name) {
        case 'draw_prototype': {
          const style = need('style', 'style（风格名称）')
          const requirement = need('requirement', 'requirement（页面需求）')
          text = `用 SpaceDesign 的「${style}」风格画一个原型：${requirement}。请调用 create_prototype，按返回的规则完成。`
          break
        }
        case 'revise_prototype': {
          const prototype = need('prototype', 'prototype（原型名称）')
          const instruction = need('instruction', 'instruction（要怎么改）')
          text = `修改 SpaceDesign 里的原型「${prototype}」：${instruction}。请调用 revise_prototype，按返回的规则原地修改。`
          break
        }
        case 'write_doc': {
          const prototype = need('prototype', 'prototype（原型名称）')
          const template = (args.template ?? '').trim()
          text = `根据 SpaceDesign 里的原型「${prototype}」${template ? `，用「${template}」模板，` : ''}写需求文档。请调用 create_doc，按返回的要求写完。`
          break
        }
        default:
          fail(id, -32602, `未知命令：${name}`)
          return
      }
    } catch (error) {
      fail(id, -32602, error instanceof Error ? error.message : String(error))
      return
    }
    reply(id, { messages: [{ role: 'user', content: { type: 'text', text } }] })
  }

  function handle(request: RpcRequest): void {
    const isNotification = request.id === undefined
    if (request.method === 'initialize') {
      session.initialized(request.params)
      if (isNotification) return
      const asked = typeof request.params?.protocolVersion === 'string' ? request.params.protocolVersion : ''
      const protocolVersion = SUPPORTED_PROTOCOLS.includes(asked) ? asked : '2025-03-26'
      reply(request.id, {
        protocolVersion,
        capabilities: { tools: { listChanged: false }, prompts: { listChanged: false } },
        serverInfo: { name: 'spacedesign', title: 'SpaceDesign', version: app.getVersion() },
        instructions: MCP_INSTRUCTIONS
      })
      return
    }
    if (isNotification) return
    if (request.method === 'ping') { reply(request.id, {}); return }
    if (request.method === 'tools/list') { reply(request.id, { tools: MCP_TOOL_SPECS }); return }
    if (request.method === 'tools/call') {
      const name = typeof request.params?.name === 'string' ? request.params.name : ''
      let text: string
      let ok = true
      try {
        text = callMcpTool(store, license, name, request.params?.arguments ?? {})
      } catch (error) {
        ok = false
        text = error instanceof Error ? error.message : String(error)
      }
      session.called(name, ok)
      reply(request.id, { content: [{ type: 'text', text }], isError: !ok })
      return
    }
    if (request.method === 'prompts/list') { reply(request.id, promptsList()); return }
    if (request.method === 'prompts/get') { promptsGet(request.id, request.params); return }
    if (request.method === 'resources/list') { reply(request.id, { resources: [] }); return }
    fail(request.id, -32601, `不支持的方法：${request.method}`)
  }

  function processLine(line: string): void {
    const trimmed = line.replace(/^\uFEFF/, '').trim()
    if (!trimmed) return
    let request: RpcRequest
    try {
      request = JSON.parse(trimmed)
    } catch (error) {
      process.stderr.write(`bad request: ${String(error)}\n`)
      write({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })
      return
    }
    try {
      handle(request)
    } catch (error) {
      process.stderr.write(`handle failed: ${String(error)}\n`)
      fail(request?.id ?? null, -32603, error instanceof Error ? error.message : String(error))
    }
  }

  /** 同步读 fd 0：Electron 的 process.stdin 在 Windows 上不可用，fd 0 可以正常阻塞读 */
  function serveStdin(): void {
    const decoder = new StringDecoder('utf8')
    const chunk = Buffer.alloc(64 * 1024)
    let pending = ''
    for (;;) {
      let bytes = 0
      try {
        bytes = fs.readSync(0, chunk, 0, chunk.length, null)
      } catch (error) {
        const code = (error as NodeJS.ErrnoException)?.code
        if (code === 'EAGAIN' || code === 'EWOULDBLOCK') {
          sleepSync(10)
          continue
        }
        if (code === 'EOF' || code === 'EINTR' || code === 'EBADF' || code === 'EPIPE' || code === 'EINVAL') break
        process.stderr.write(`mcp read failed: ${String(error)}\n`)
        break
      }
      if (bytes === 0) break
      pending += decoder.write(chunk.subarray(0, bytes))
      for (;;) {
        const index = pending.indexOf('\n')
        if (index < 0) break
        const line = pending.slice(0, index)
        pending = pending.slice(index + 1)
        processLine(line)
      }
    }
    pending += decoder.end()
    if (pending.trim()) processLine(pending)
    cleanup()
    app.exit(0)
  }

  process.stdout.on('error', () => {
    cleanup()
    app.exit(0)
  })
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
    try {
      process.on(signal, () => {
        cleanup()
        process.exit(0)
      })
    } catch {}
  }
  process.on('exit', cleanup)
  app.on('quit', cleanup)
  serveStdin()
}

// MARK: 会话与调用记录（<数据目录>/.mcp）

/** 同步等待：stdin 是非阻塞句柄时不要忙等，也不要让异常冒出去 */
function sleepSync(ms: number): void {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
  } catch {
    const end = Date.now() + ms
    while (Date.now() < end) { /* 退化为短忙等 */ }
  }
}

function startMcpSession(root: string): {
  initialized: (params: any) => void
  called: (tool: string, ok: boolean) => void
  end: () => void
} {
  const base = path.join(root, '.mcp')
  const sessionsDir = path.join(base, 'sessions')
  const historyPath = path.join(base, 'history.json')
  const sessionPath = path.join(sessionsDir, `${process.pid}.json`)
  const state: McpSession = {
    pid: process.pid,
    client: '',
    clientVersion: '',
    startedAt: isoNow(),
    lastCallAt: null,
    lastTool: null,
    calls: 0
  }

  const writeSession = () => {
    try {
      fs.mkdirSync(sessionsDir, { recursive: true })
      fs.writeFileSync(sessionPath, JSON.stringify(state, null, 2))
    } catch (error) {
      process.stderr.write(`mcp session write failed: ${String(error)}\n`)
    }
  }

  const readHistory = (): McpHistoryEntry[] => {
    try {
      const parsed = JSON.parse(fs.readFileSync(historyPath, 'utf8'))
      if (!Array.isArray(parsed)) return []
      return parsed.filter((entry) => entry && typeof entry.tool === 'string')
    } catch {
      return []
    }
  }

  const writeHistory = (entries: McpHistoryEntry[]) => {
    try {
      fs.mkdirSync(base, { recursive: true })
      fs.writeFileSync(historyPath, JSON.stringify(entries, null, 2))
    } catch (error) {
      process.stderr.write(`mcp history write failed: ${String(error)}\n`)
    }
  }

  // 上次被强杀、没来得及删的会话文件，启动时顺手清掉
  try {
    for (const name of fs.readdirSync(sessionsDir)) {
      if (!name.endsWith('.json')) continue
      const pid = Number(name.slice(0, -5))
      if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) continue
      let alive = false
      try {
        process.kill(pid, 0)
        alive = true
      } catch (error) {
        alive = (error as NodeJS.ErrnoException)?.code === 'EPERM'
      }
      if (!alive) {
        try { fs.unlinkSync(path.join(sessionsDir, name)) } catch {}
      }
    }
  } catch {}

  writeSession()

  return {
    initialized(params: any) {
      const info = params?.clientInfo
      if (info && typeof info === 'object') {
        state.client = typeof info.name === 'string' ? info.name : ''
        state.clientVersion = typeof info.version === 'string' ? info.version : ''
      }
      writeSession()
    },
    called(tool: string, ok: boolean) {
      state.calls += 1
      state.lastTool = tool
      state.lastCallAt = isoNow()
      writeSession()
      const entries = readHistory()
      entries.push({ tool, at: isoNow(), ok })
      writeHistory(entries.slice(-200))
    },
    end() {
      try { fs.unlinkSync(sessionPath) } catch {}
    }
  }
}
