// 设置里的三块：检查更新、推送文档、意见反馈。macOS 与 Windows 共用，平台差异在主进程 platform.ts。
import React, { useEffect, useRef, useState } from 'react'
import type { DocPushSettings, DocPushTarget, UpdateState } from '@shared/types'
import { api } from '../api'
import { Button, CopyButton, SectionTitle, toast } from './ui'

const RELEASE_PAGE = 'https://github.com/SpaceZephyr/space-design-releases/releases/latest'

export function UpdateSection({ update }: { update: UpdateState | null }) {
  const st = update ?? { phase: 'idle', current: '' } as UpdateState
  const r = st.release
  const busy = st.phase === 'checking' || st.phase === 'downloading' || st.phase === 'verifying' || st.phase === 'installing'
  return (
    <>
      <SectionTitle title="检查更新" note={st.current ? `当前版本 ${st.current}` : undefined} />
      <div className="update-card">
        {st.phase === 'available' && r && (
          <>
            <div className="license-title">发现新版本 {r.version}</div>
            {r.notes && <div className="update-notes">{r.notes}</div>}
            <div className="form-actions">
              {r.inApp
                ? <Button tone="primary" onClick={() => void api.downloadUpdate()}>下载并安装</Button>
                : <Button tone="primary" onClick={() => void api.openExternal(r.page || RELEASE_PAGE)}>用浏览器下载</Button>}
            </div>
          </>
        )}
        {(st.phase === 'downloading' || st.phase === 'verifying') && (
          <>
            <div className="hint-line">{st.phase === 'downloading' ? `正在下载 ${r?.version ?? ''}…` : '正在核对安装包签名…'}</div>
            <div className="progress"><span style={{ width: `${Math.round((st.progress ?? 0) * 100)}%` }} /></div>
            {st.phase === 'downloading' && <div className="form-actions"><Button tone="ghost" onClick={() => void api.cancelUpdate()}>取消</Button></div>}
          </>
        )}
        {st.phase === 'ready' && (
          <>
            <div className="license-title">{r?.version} 已准备好</div>
            <div className="hint-line">重启后完成更新，你的数据不受影响。</div>
            <div className="form-actions"><Button tone="primary" onClick={() => void api.installUpdate()}>重启并完成更新</Button></div>
          </>
        )}
        {st.phase === 'installing' && <div className="hint-line">正在重启并更新…</div>}
        {st.phase === 'failed' && (
          <>
            <div className="hint-line" style={{ color: 'var(--danger)' }}>{st.error}</div>
            <div className="form-actions">
              <Button onClick={() => void api.checkUpdate(true)}>重试</Button>
              <Button tone="ghost" onClick={() => void api.openExternal(r?.page || RELEASE_PAGE)}>用浏览器下载</Button>
            </div>
          </>
        )}
        {(st.phase === 'idle' || st.phase === 'latest' || st.phase === 'checking') && (
          <div className="license-row">
            <div className="hint-line">{st.phase === 'latest' ? '已经是最新版本' : st.phase === 'checking' ? '正在检查…' : '有新版本时侧栏会出现「更新」'}</div>
            <Button disabled={busy} onClick={() => void api.checkUpdate(true)}>检查更新</Button>
          </div>
        )}
      </div>
    </>
  )
}

const PUSH_ROWS: Array<{ id: Exclude<DocPushTarget, 'feishu' | 'custom'>; title: string }> = [
  { id: 'dingdoc', title: '钉钉文档' },
  { id: 'tencentdoc', title: '腾讯文档' }
]

export function PushSettingsSection() {
  const [s, setS] = useState<DocPushSettings | null>(null)
  const [url, setUrl] = useState('')
  const [prompts, setPrompts] = useState<Record<string, string>>({})
  const [feishuFound, setFeishuFound] = useState<boolean | null>(null)

  useEffect(() => {
    api.pushSettings().then(setS).catch(() => {})
    api.feishuCli().then(setFeishuFound).catch(() => setFeishuFound(false))
    for (const t of ['feishu', 'dingdoc', 'tencentdoc', 'custom'] as DocPushTarget[]) {
      api.pushSetupPrompt(t).then((p) => setPrompts((prev) => ({ ...prev, [t]: p }))).catch(() => {})
    }
  }, [])

  async function save(next: DocPushSettings, nextUrl?: string) {
    setS(next)
    try {
      setS(await api.savePushSettings(next, nextUrl))
      if (nextUrl !== undefined) { setUrl(''); toast(nextUrl ? 'Webhook 地址已加密保存' : '已清除 Webhook 地址') }
    } catch (err) {
      toast('保存失败：' + (err instanceof Error ? err.message : String(err)))
    }
  }

  if (!s) return null
  return (
    <>
      <SectionTitle title="推送文档" note="文档页右上角「推送」里出现的目标" />
      <div className="update-card">
        <div className="license-row">
          <label className="check-row"><input type="checkbox" checked={s.feishu} onChange={(e) => void save({ ...s, feishu: e.target.checked })} /> 飞书文档（本机 lark-cli）</label>
          <span className="hint-line" style={{ marginLeft: 'auto' }}>
            {feishuFound === null ? '正在检查 lark-cli…' : feishuFound ? '已找到 lark-cli' : '没找到 lark-cli'}
          </span>
          {prompts.feishu && <CopyButton tone="ghost" text={prompts.feishu} label="复制给 Agent 配置" />}
        </div>
        <div className="hint-line">第一次推送新建飞书云文档，之后推送覆盖同一份；文档地址记在 meta.json 的 feishuURL 里。</div>
        {PUSH_ROWS.map(({ id, title }) => {
          const c = s[id]
          return (
            <div key={id} className="field">
              <div className="license-row">
                <label className="check-row"><input type="checkbox" checked={c.enabled} onChange={(e) => void save({ ...s, [id]: { ...c, enabled: e.target.checked } })} /> {title}</label>
                {c.enabled && (
                  <select className="select" style={{ width: 150 }} value={c.mode} onChange={(e) => void save({ ...s, [id]: { ...c, mode: e.target.value as 'agent' | 'command' } })}>
                    <option value="agent">交给 Agent</option>
                    <option value="command">运行命令</option>
                  </select>
                )}
                {prompts[id] && <CopyButton tone="ghost" text={prompts[id]} label="复制给 Agent 配置" />}
              </div>
              {c.enabled && c.mode === 'command' && (
                <input className="input" style={{ fontFamily: 'var(--mono)' }} placeholder='命令，可用 {file} {title} {dir}' defaultValue={c.command}
                  onBlur={(e) => { if (e.target.value !== c.command) void save({ ...s, [id]: { ...c, command: e.target.value } }) }} />
              )}
            </div>
          )
        })}
        <div className="field">
          <div className="license-row">
            <label className="check-row"><input type="checkbox" checked={s.custom.enabled} onChange={(e) => void save({ ...s, custom: { ...s.custom, enabled: e.target.checked } })} /> 自定义</label>
            {s.custom.enabled && (
              <>
                <input className="input" style={{ width: 120 }} defaultValue={s.custom.name} placeholder="名称"
                  onBlur={(e) => { if (e.target.value !== s.custom.name) void save({ ...s, custom: { ...s.custom, name: e.target.value } }) }} />
                <select className="select" style={{ width: 130 }} value={s.custom.mode} onChange={(e) => void save({ ...s, custom: { ...s.custom, mode: e.target.value as 'webhook' | 'command' } })}>
                  <option value="command">运行命令</option>
                  <option value="webhook">Webhook</option>
                </select>
              </>
            )}
            {prompts.custom && <CopyButton tone="ghost" text={prompts.custom} label="复制给 Agent 配置" />}
          </div>
          {!s.custom.enabled ? null : s.custom.mode === 'command' ? (
            <input className="input" style={{ fontFamily: 'var(--mono)' }} placeholder='命令，可用 {file} {title} {dir}' defaultValue={s.custom.command}
              onBlur={(e) => { if (e.target.value !== s.custom.command) void save({ ...s, custom: { ...s.custom, command: e.target.value } }) }} />
          ) : (
            <div className="license-row">
              <input className="input" type="password" style={{ fontFamily: 'var(--mono)' }} value={url} onChange={(e) => setUrl(e.target.value)}
                placeholder={s.custom.hasURL ? '已加密保存，输入新地址覆盖' : 'https://…'} />
              <Button disabled={!url.trim()} onClick={() => void save(s, url)}>保存地址</Button>
              {s.custom.hasURL && <Button tone="ghost" onClick={() => void save(s, '')}>清除</Button>}
            </div>
          )}
        </div>
      </div>
    </>
  )
}

const MAX_TEXT = 200
const MAX_SHOTS = 3
export const FEEDBACK_EMAIL = '77213305@qq.com'

function readAsDataURL(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(String(fr.result))
    fr.onerror = () => reject(fr.error)
    fr.readAsDataURL(file)
  })
}

export function FeedbackModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [text, setText] = useState('')
  const [contact, setContact] = useState('')
  const [shots, setShots] = useState<string[]>([])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [hover, setHover] = useState(false)
  const textRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!open) return
    setSent(false); setError('')
    setTimeout(() => textRef.current?.focus(), 30)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  async function addFiles(files: Iterable<Blob>) {
    const imgs = [...files].filter((f) => f.type.startsWith('image/'))
    const urls = await Promise.all(imgs.map(readAsDataURL))
    setShots((prev) => [...prev, ...urls].slice(0, MAX_SHOTS))
  }

  async function submit() {
    if (!text.trim() || sending) return
    setSending(true); setError('')
    try {
      await api.submitFeedback({ text: text.trim(), contact: contact.trim(), shots })
      setSent(true); setText(''); setShots([])
    } catch (err) {
      setError(err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(err))
    } finally {
      setSending(false)
    }
  }

  if (!open) return null
  return (
    <div className="modal-mask" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="modal" role="dialog" aria-label="意见反馈">
        {sent ? (
          <>
            <div className="modal-title">谢谢你的反馈</div>
            <div className="hint-line">{contact.trim() ? `我们会通过 ${contact.trim()} 联系你。` : '我们会认真看每一条。'}</div>
            <div className="modal-actions"><Button tone="primary" onClick={onClose}>好的</Button></div>
          </>
        ) : (
          <>
            <div className="modal-title">意见反馈</div>
            <textarea ref={textRef} className="textarea" maxLength={MAX_TEXT} value={text} onChange={(e) => setText(e.target.value)}
              placeholder="遇到的问题或想要的功能，可以粘贴截图"
              onPaste={(e) => {
                const files = [...e.clipboardData.files]
                if (files.some((f) => f.type.startsWith('image/'))) { e.preventDefault(); void addFiles(files) }
              }} />
            <div className="hint-line" style={{ textAlign: 'right' }}>{text.length}/{MAX_TEXT}</div>
            <div className={'drop-zone' + (hover ? ' hover' : '')}
              onDragOver={(e) => { e.preventDefault(); setHover(true) }}
              onDragLeave={() => setHover(false)}
              onDrop={(e) => { e.preventDefault(); setHover(false); void addFiles(e.dataTransfer.files) }}>
              {shots.length ? (
                <div className="shot-row">
                  {shots.map((src, i) => (
                    <div className="shot-thumb" key={i}>
                      <img src={src} alt="" />
                      <button aria-label="移除" onClick={() => setShots((prev) => prev.filter((_, j) => j !== i))}>×</button>
                    </div>
                  ))}
                </div>
              ) : `拖入或粘贴截图，最多 ${MAX_SHOTS} 张`}
            </div>
            <input className="input" value={contact} onChange={(e) => setContact(e.target.value)} placeholder="联系方式（选填）：邮箱或微信" />
            {error && <div className="hint-line" style={{ color: 'var(--danger)' }}>{error}</div>}
            <div className="hint-line">售前咨询与售后联系：{FEEDBACK_EMAIL}</div>
            <div className="modal-actions">
              <Button tone="ghost" onClick={onClose}>取消</Button>
              <Button tone="primary" disabled={!text.trim() || sending} onClick={() => void submit()}>{sending ? '提交中…' : '提交'}</Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
