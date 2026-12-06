import React, { useEffect, useState } from 'react'
import type { AgentItem } from '@shared/types'
import { api } from '../api'
import { Button, CopyButton, Icon, SectionTitle, toast } from '../components/ui'

export function AgentsPage({ onCountChange }: { onCountChange?: (connectedCount: number) => void }) {
  const [agents, setAgents] = useState<AgentItem[]>([])
  const [busyId, setBusyId] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  async function refresh() {
    try {
      const list = await api.agents()
      setAgents(list)
      onCountChange?.(list.filter((a) => a.state === 'ok').length)
    } catch {}
  }

  useEffect(() => { void refresh() }, [])

  async function handleConnect(agent: AgentItem) {
    setBusyId(agent.id)
    try {
      const next = await api.connectAgent(agent.id)
      setAgents(next)
      onCountChange?.(next.filter((a) => a.state === 'ok').length)
      toast(agent.needsRestart ? `已写入 ${agent.name} 配置，重启后生效` : `已接入 ${agent.name}`)
    } catch (err) {
      toast(`接入失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusyId(null)
    }
  }

  async function handleDisconnect(agent: AgentItem) {
    setBusyId(agent.id)
    try {
      const next = await api.disconnectAgent(agent.id)
      setAgents(next)
      onCountChange?.(next.filter((a) => a.state === 'ok').length)
      toast(`已断开 ${agent.name}`)
    } catch (err) {
      toast(`断开失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusyId(null)
    }
  }

  const connected = agents.filter((a) => a.state === 'ok')
  const others = agents.filter((a) => a.state !== 'ok')

  return (
    <>
      <header className="topbar">
        <div className="page-title">连接 Agent</div>
        <div className="trailing">
          <Button tone="ghost" onClick={refresh}><Icon name="refresh" size={13} /> 重新检测</Button>
        </div>
      </header>
      <div className="content">
        <div className="agents-intro card">
          <div className="agents-intro-title">通过本地 MCP 直连你的 Coding Agent</div>
          <div className="hint-line">
            一键写入对应 Agent 的本地 MCP 配置后，Claude Code、Codex、Cursor、VS Code 等都能直接读取你的风格卡、设计原型、需求文档、元素与工具目录，数据全程留在本机。
          </div>
        </div>

        {connected.length > 0 && (
          <div style={{ marginTop: 18 }}>
            <SectionTitle title="已接入" count={connected.length} />
            <div className="grid cards">
              {connected.map((a) => (
                <AgentCard
                  key={a.id}
                  agent={a}
                  busy={busyId === a.id}
                  expanded={expandedId === a.id}
                  onToggleSnippet={() => setExpandedId((cur) => cur === a.id ? null : a.id)}
                  onConnect={() => handleConnect(a)}
                  onDisconnect={() => handleDisconnect(a)}
                />
              ))}
            </div>
          </div>
        )}

        <div style={{ marginTop: 22 }}>
          <SectionTitle title={connected.length > 0 ? '更多支持接入的 Agent' : '支持的 Agent'} count={others.length} />
          <div className="grid cards">
            {others.map((a) => (
              <AgentCard
                key={a.id}
                agent={a}
                busy={busyId === a.id}
                expanded={expandedId === a.id}
                onToggleSnippet={() => setExpandedId((cur) => cur === a.id ? null : a.id)}
                onConnect={() => handleConnect(a)}
                onDisconnect={() => handleDisconnect(a)}
              />
            ))}
          </div>
        </div>
      </div>
    </>
  )
}

function AgentCard({ agent, busy, expanded, onToggleSnippet, onConnect, onDisconnect }: {
  agent: AgentItem
  busy: boolean
  expanded: boolean
  onToggleSnippet: () => void
  onConnect: () => void
  onDisconnect: () => void
}) {
  const statusText =
    agent.state === 'ok' ? '已接入' :
    agent.state === 'broken' ? '路径失效，需重连' :
    agent.state === 'unreadable' ? '配置文件无法解析' :
    agent.state === 'manual' ? '手动配置' :
    agent.installed ? '已检测到安装' : '未检测到'

  return (
    <div className={'agent-card card' + (agent.state === 'ok' ? ' is-connected' : '')}>
      <div className="agent-card-head">
        <span className={'dot' + (agent.state === 'ok' ? '' : ' pending')} />
        <div style={{ minWidth: 0 }}>
          <div className="agent-card-name">{agent.name}</div>
          <div className="agent-card-sub">{statusText}</div>
        </div>
        <div className="agent-card-actions">
          {agent.state === 'manual' ? (
            <CopyButton text={agent.snippet} label="复制配置" className="sm" />
          ) : agent.state === 'ok' ? (
            <Button tone="ghost" className="sm" disabled={busy} onClick={onDisconnect}>断开</Button>
          ) : (
            <Button tone="primary" className="sm" disabled={busy} onClick={onConnect}>
              {busy ? '写入中' : agent.state === 'broken' ? '修复接入' : '一键接入'}
            </Button>
          )}
        </div>
      </div>

      {agent.hint && <div className="hint-line">{agent.hint}</div>}
      {agent.configPath && <div className="agent-path" title={agent.configPath}>{agent.configPath}</div>}

      <div className="agent-card-foot">
        <button type="button" className="text-link" onClick={onToggleSnippet}>
          {expanded ? '收起配置' : '查看配置代码'}
        </button>
        {agent.state !== 'manual' && <CopyButton text={agent.snippet} label="复制配置" tone="secondary" className="sm" />}
      </div>

      {expanded && <pre className="agent-snippet">{agent.snippet}</pre>}
    </div>
  )
}
