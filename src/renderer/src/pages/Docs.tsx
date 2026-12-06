import React, { useEffect, useMemo, useRef, useState } from 'react'
import { marked } from 'marked'
import type { DocItem, DocPushTargetInfo, ProtoItem, TemplateItem } from '@shared/types'
import { api } from '../api'
import { useAsync, relativeTime } from '../hooks'
import { Drawer } from '../components/Drawer'
import { Button, CopyButton, Empty, Icon, PlatformBadge, Search, SectionTitle, Tabs, toast, toastUndoDelete } from '../components/ui'

const isMac = navigator.platform.includes('Mac')
const MOD = isMac ? '⌘' : 'Ctrl+'

function errText(err: unknown): string {
  return (err instanceof Error ? err.message : String(err)).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}

function sanitizeHtml(raw: string): string {
  const doc = new DOMParser().parseFromString(raw, 'text/html')
  doc.querySelectorAll('script, iframe, object, embed, style, link, meta, base, form').forEach((el) => el.remove())
  for (const el of doc.body.querySelectorAll('*')) {
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase()
      const val = attr.value.trim()
      if (name.startsWith('on') || name === 'srcdoc') {
        el.removeAttribute(attr.name)
      } else if ((name === 'href' || name === 'src') && !/^(https?:|sd:|mailto:|#|\/|\.)/i.test(val)) {
        el.removeAttribute(attr.name)
      }
    }
  }
  return doc.body.innerHTML
}

export function DocsPage({ mode, setMode, onPaywall, onUsageChanged }: {
  mode: 'mine' | 'new' | 'templates'
  setMode: (mode: 'mine' | 'new' | 'templates') => void
  onPaywall: (trigger: 'doc') => void
  onUsageChanged: () => void
}) {
  const docs = useAsync(api.docs)
  const templates = useAsync(api.templates)
  const prototypes = useAsync(api.prototypes)
  const [search, setSearch] = useState('')
  const [docFilter, setDocFilter] = useState('all')
  const [templateFilter, setTemplateFilter] = useState('all')
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null)
  const [fallbackDoc, setFallbackDoc] = useState<DocItem | null>(null)
  const [selectedTemplate, setSelectedTemplate] = useState<TemplateItem | null>(null)
  const [editing, setEditing] = useState(false)
  const [draftBody, setDraftBody] = useState('')
  const [saving, setSaving] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [renameText, setRenameText] = useState('')
  const [showCreateTpl, setShowCreateTpl] = useState(false)
  const [tplName, setTplName] = useState('')
  const [tplDesc, setTplDesc] = useState('')
  const [tplBody, setTplBody] = useState('# 模板标题\n\n## 背景与目标\n\n## 核心需求\n\n## 验收标准\n')
  const [tplBusy, setTplBusy] = useState(false)

  useEffect(() => {
    return api.onStoreChanged((kind) => {
      if (kind === 'docs') {
        void docs.reload()
        void templates.reload()
      }
      if (kind === 'prototypes') void prototypes.reload()
    })
  }, [docs.reload, templates.reload, prototypes.reload])

  const selectedDoc = useMemo(() => {
    if (!selectedDocId) return null
    return (docs.data ?? []).find((d) => d.meta.id === selectedDocId) ?? (fallbackDoc?.meta.id === selectedDocId ? fallbackDoc : null)
  }, [docs.data, selectedDocId, fallbackDoc])

  const selected = useMemo(() => {
    if (selectedDoc) {
      return {
        kind: 'doc' as const,
        id: selectedDoc.meta.id,
        title: selectedDoc.meta.title,
        body: selectedDoc.docText,
        prompt: selectedDoc.promptText,
        folder: `docs/${selectedDoc.meta.id}`,
        isBuiltIn: false
      }
    }
    if (selectedTemplate) {
      return {
        kind: 'template' as const,
        id: selectedTemplate.slug,
        title: selectedTemplate.name,
        body: selectedTemplate.body,
        prompt: undefined,
        folder: `doc-templates/${selectedTemplate.slug}`,
        isBuiltIn: selectedTemplate.isBuiltIn
      }
    }
    return null
  }, [selectedDoc, selectedTemplate])

  useEffect(() => {
    if (!selectedDoc) {
      setEditing(false)
      setRenaming(false)
      return
    }
    setDraftBody(selectedDoc.docText)
    setRenameText(selectedDoc.meta.title)
    setRenaming(false)
  }, [selectedDoc?.meta.id])

  const renderedHtml = useMemo(() => {
    if (!selected?.body.trim()) return ''
    return sanitizeHtml(marked.parse(selected.body) as string)
  }, [selected?.body])

  const list = (docs.data ?? []).filter((doc) => {
    if (docFilter === 'ready' && !doc.docText.trim()) return false
    if (docFilter === 'pending' && doc.docText.trim()) return false
    const q = search.trim().toLowerCase()
    return !q || `${doc.meta.title} ${doc.meta.id}`.toLowerCase().includes(q)
  })

  async function saveDocBody() {
    if (!selectedDoc) return
    setSaving(true)
    try {
      const updated = await api.saveDoc(selectedDoc.meta.id, draftBody)
      setFallbackDoc(updated)
      void docs.reload()
      toast('已保存文档')
    } catch (err) {
      toast('保存失败：' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setSaving(false)
    }
  }

  // 编辑时 ⌘S / Ctrl+S 保存；切回预览或关掉时有改动就自动保存（和 macOS 原生版一致）
  const draftRef = useRef({ id: '', body: '', original: '' })
  draftRef.current = { id: selectedDoc?.meta.id ?? '', body: draftBody, original: selectedDoc?.docText ?? '' }
  async function autosave() {
    const d = draftRef.current
    if (!editing || !d.id || d.body === d.original) return
    try {
      const updated = await api.saveDoc(d.id, d.body)
      setFallbackDoc(updated)
      void docs.reload()
      toast('已自动保存')
    } catch (err) {
      toast('自动保存失败：' + errText(err))
    }
  }
  useEffect(() => {
    if (!editing) return
    const onKey = (e: KeyboardEvent) => {
      if ((isMac ? e.metaKey : e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void saveDocBody()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // 推送：飞书直接推，交给 Agent 的复制指令
  const [pushTargets, setPushTargets] = useState<DocPushTargetInfo[]>([])
  const [pushOpen, setPushOpen] = useState(false)
  const [pushing, setPushing] = useState(false)
  useEffect(() => { if (selectedDoc) api.pushTargets().then(setPushTargets).catch(() => {}) }, [selectedDoc?.meta.id])
  async function pushTo(t: DocPushTargetInfo) {
    if (!selectedDoc) return
    setPushOpen(false)
    await autosave()
    if (t.viaAgent) {
      try {
        await api.copy(await api.pushAgentPrompt(t.id, selectedDoc.meta.id))
        toast(`已复制推送指令，交给已接入${t.title}的 Agent`)
      } catch (err) { toast(errText(err)) }
      return
    }
    setPushing(true)
    try {
      const r = await api.pushDoc(t.id, selectedDoc.meta.id)
      if (r.url) toast(r.message, { label: '打开', run: () => api.openExternal(r.url!) })
      else toast(r.message)
    } catch (err) {
      toast(errText(err))
    } finally {
      setPushing(false)
    }
  }

  async function importMarkdown(paths?: string[]) {
    try {
      const items = paths ? await api.importDocPaths(paths) : await api.importDocPick()
      if (!items.length) { if (paths) toast('只能导入 Markdown 文件'); return }
      void docs.reload()
      const last = items[items.length - 1]
      setSelectedTemplate(null)
      setSelectedDocId(last.meta.id)
      setFallbackDoc(last)
      setEditing(false)
      setMode('mine')
      toast(items.length > 1 ? `已导入 ${items.length} 份文档` : `已把「${last.meta.title}」存进我的文档`)
    } catch (err) {
      toast('导入失败：' + errText(err))
    }
  }

  async function commitRenameDoc() {
    if (!selectedDoc || !renameText.trim()) { setRenaming(false); return }
    try {
      const updated = await api.renameDoc(selectedDoc.meta.id, renameText.trim())
      setFallbackDoc(updated)
      void docs.reload()
      setRenaming(false)
      toast('已重命名')
    } catch (err) {
      toast('重命名失败：' + (err instanceof Error ? err.message : String(err)))
    }
  }

  async function handleDeleteDoc(id: string) {
    try {
      const token = await api.deleteDoc(id)
      setSelectedDocId(null)
      setFallbackDoc(null)
      void docs.reload()
      onUsageChanged()
      toastUndoDelete('已删除文档', token, () => void docs.reload())
    } catch (err) {
      toast('删除失败：' + (err instanceof Error ? err.message : String(err)))
    }
  }

  async function handleCreateTemplate() {
    if (!tplName.trim()) { toast('先填模板名称'); return }
    setTplBusy(true)
    try {
      const created = await api.createTemplate({ name: tplName.trim(), description: tplDesc.trim(), body: tplBody })
      void templates.reload()
      setShowCreateTpl(false)
      setTplName('')
      setTplDesc('')
      setSelectedDocId(null)
      setSelectedTemplate(created)
      toast('已创建自定义模板')
    } catch (err) {
      toast('创建模板失败：' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setTplBusy(false)
    }
  }

  async function handleDeleteTemplate(slug: string) {
    try {
      const token = await api.deleteTemplate(slug)
      setSelectedTemplate(null)
      void templates.reload()
      toastUndoDelete('已删除自定义模板', token, () => void templates.reload())
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err))
    }
  }

  function handleMarkdownClick(e: React.MouseEvent<HTMLDivElement>) {
    const link = (e.target as HTMLElement).closest('a')
    if (!link) return
    const href = link.getAttribute('href') || ''
    if (/^https?:\/\//i.test(href)) {
      e.preventDefault()
      void api.openExternal(href)
    }
  }

  return (
    <>
      {mode === 'mine' ? (
        <header className="topbar">
          <Tabs
            items={[{ value: 'all', title: '全部' }, { value: 'ready', title: '已就绪' }, { value: 'pending', title: '等待写入' }]}
            value={docFilter}
            onChange={setDocFilter}
          />
          <div className="trailing">
            <Search value={search} onChange={setSearch} placeholder="搜索文档…" />
            <Button tone="ghost" onClick={() => api.openPath('docs').then((err) => { if (err) toast('打开失败：' + err) })}>
              <Icon name="folder" size={13} /> 打开文件夹
            </Button>
          </div>
        </header>
      ) : mode === 'templates' ? (
        <header className="topbar">
          <Tabs
            items={[{ value: 'all', title: '全部' }, { value: 'builtin', title: '内置' }, { value: 'mine', title: '我的' }]}
            value={templateFilter}
            onChange={setTemplateFilter}
          />
          <div className="trailing">
            <Button tone={showCreateTpl ? 'ghost' : 'primary'} onClick={() => setShowCreateTpl((v) => !v)}>
              <Icon name={showCreateTpl ? 'chevronDown' : 'plus'} size={13} /> {showCreateTpl ? '收起' : '新建模板'}
            </Button>
          </div>
        </header>
      ) : <header className="topbar is-strip" />}

      <div className="content"
        onDragOver={(e) => { if (mode !== 'templates' && e.dataTransfer.types.includes('Files')) e.preventDefault() }}
        onDrop={(e) => {
          if (mode === 'templates') return
          const paths = [...e.dataTransfer.files].map((f) => api.getFilePath(f)).filter(Boolean)
          if (!paths.length) return
          e.preventDefault()
          void importMarkdown(paths)
        }}>
        {mode === 'mine' && (list.length === 0 ? <Empty title="还没有文档" hint="选模板和原型，让 Agent 写第一版；也可以把 Markdown 文件拖进来" /> : (
          <div className="grid wide">
            {list.map((doc) => (
              <div key={doc.meta.id} className="row-card card hoverable" onClick={() => {
                setSelectedTemplate(null)
                setSelectedDocId(doc.meta.id)
                setFallbackDoc(doc)
                setEditing(false)
              }}>
                <span className={'dot' + (doc.docText.trim() ? '' : ' pending')} />
                <div style={{ minWidth: 0 }}>
                  <div className="row-title">{doc.meta.title}</div>
                  <div className="row-meta">{doc.meta.template || '未选模板'} · {relativeTime(doc.meta.updated)}</div>
                </div>
                <span className="row-arrow"><Icon name="chevronRight" size={14} /></span>
              </div>
            ))}
          </div>
        ))}

        {mode === 'new' && (
          <NewDoc
            onImport={() => void importMarkdown()}
            templates={templates.data ?? []}
            prototypes={prototypes.data ?? []}
            onPaywall={onPaywall}
            onCreated={(doc) => {
              void docs.reload()
              onUsageChanged()
              setSelectedTemplate(null)
              setSelectedDocId(doc.meta.id)
              setFallbackDoc(doc)
              setEditing(false)
              setMode('mine')
              toast('已创建文档，提示词已复制')
            }}
          />
        )}

        {mode === 'templates' && (
          <>
            {showCreateTpl && (
              <div className="tpl-create-card card form form-wide">
                <div className="form-row-2">
                  <div className="field">
                    <label className="label">模板名称</label>
                    <input className="input" value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder="比如：增长实验 PRD" />
                  </div>
                  <div className="field">
                    <label className="label">简要说明</label>
                    <input className="input" value={tplDesc} onChange={(e) => setTplDesc(e.target.value)} placeholder="适用场景或核心章节说明" />
                  </div>
                </div>
                <div className="field">
                  <label className="label">模板正文（Markdown）</label>
                  <textarea className="textarea" style={{ minHeight: 140, fontFamily: 'var(--mono)', fontSize: 12 }} value={tplBody} onChange={(e) => setTplBody(e.target.value)} />
                </div>
                <div className="form-actions">
                  <Button tone="primary" disabled={tplBusy} onClick={() => void handleCreateTemplate()}>
                    {tplBusy ? '创建中…' : '保存为自定义模板'}
                  </Button>
                  <Button tone="ghost" onClick={() => setShowCreateTpl(false)}>取消</Button>
                </div>
              </div>
            )}
            <div className="grid cards">
              {(templates.data ?? []).filter((tpl) => templateFilter === 'all' || (templateFilter === 'builtin') === !!tpl.isBuiltIn).map((tpl) => (
                <div key={tpl.slug} className="tool-card card hoverable" onClick={() => {
                  setSelectedDocId(null)
                  setFallbackDoc(null)
                  setSelectedTemplate(tpl)
                }}>
                  <div className="tool-head">
                    <div className="tool-icon"><Icon name="doc" size={16} /></div>
                    <div style={{ minWidth: 0 }}>
                      <div className="tool-name">{tpl.name}</div>
                      <div className="tool-host">{tpl.slug}</div>
                    </div>
                  </div>
                  <div className="tool-sum">{tpl.description || '需求文档模板'}</div>
                  <div className="skill-foot"><span className="tag">{tpl.isBuiltIn ? '内置模板' : '自定义模板'}</span></div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <Drawer
        open={!!selected}
        onClose={() => { void autosave(); setSelectedDocId(null); setFallbackDoc(null); setSelectedTemplate(null); setEditing(false); setRenaming(false); setPushOpen(false) }}
        title={selected ? (
          selected.kind === 'doc' && renaming ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                className="input"
                style={{ height: 28, padding: '0 8px', width: 220 }}
                value={renameText}
                onChange={(e) => setRenameText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') void commitRenameDoc(); if (e.key === 'Escape') setRenaming(false) }}
                autoFocus
              />
              <Button tone="primary" className="sm" onClick={() => void commitRenameDoc()}>保存</Button>
            </div>
          ) : selected.title
        ) : ''}
        actions={selected && (
          <>
            {selected.kind === 'doc' && (
              <>
                <Tabs
                  items={[{ value: 'preview', title: '预览' }, { value: 'edit', title: '编辑' }]}
                  value={editing ? 'edit' : 'preview'}
                  onChange={(v) => {
                    if (v === 'edit') setDraftBody(selected.body)
                    else void autosave()
                    setEditing(v === 'edit')
                  }}
                />
                {editing && (
                  <Button tone="primary" disabled={saving || draftBody === selected.body} onClick={() => void saveDocBody()}>
                    {saving ? '保存中…' : `保存（${MOD}S）`}
                  </Button>
                )}
                {selected.body.trim() && pushTargets.length > 0 && (
                  <div className="push-menu">
                    <Button disabled={pushing} onClick={() => setPushOpen((v) => !v)}>{pushing ? '推送中…' : '推送'}</Button>
                    {pushOpen && (
                      <div className="push-menu-list" onMouseLeave={() => setPushOpen(false)}>
                        {pushTargets.map((t) => (
                          <button key={t.id} onClick={() => void pushTo(t)}>
                            <span>{t.title}</span>{t.viaAgent && <span className="note">复制给 Agent</span>}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <Button tone="ghost" onClick={() => { setRenameText(selected.title); setRenaming(true) }}>重命名</Button>
                <Button tone="danger" onClick={() => void handleDeleteDoc(selected.id)}>删除</Button>
              </>
            )}
            {selected.kind === 'template' && !selected.isBuiltIn && (
              <Button tone="danger" onClick={() => void handleDeleteTemplate(selected.id)}>删除</Button>
            )}
            {selected.folder && (
              <Button tone="ghost" onClick={() => api.openPath(selected.folder!).then((err) => { if (err) toast('打开失败：' + err) })}>打开文件夹</Button>
            )}
            {selected.body.trim() && <CopyButton text={selected.body} label="复制正文" />}
            {selected.prompt && <CopyButton text={selected.prompt} label="复制提示词" />}
          </>
        )}
      >
        {selected && (selected.kind === 'doc' && editing ? (
          <textarea
            className="md-editor"
            value={draftBody}
            onChange={(e) => setDraftBody(e.target.value)}
            placeholder="在这里直接编写或修改 Markdown 文档…"
            spellCheck={false}
          />
        ) : selected.body.trim() ? (
          <div className="markdown" onClick={handleMarkdownClick} dangerouslySetInnerHTML={{ __html: renderedHtml }} />
        ) : (
          <div className="empty">
            <div className="empty-title">等 Agent 写入文档</div>
            <div className="empty-hint">{selected.prompt ? '提示词已经生成，复制给 Agent，写好 doc.md 后这里会自动显示，或者点右上角「编辑」自己先写。' : '这个模板暂时没有内容'}</div>
            {selected.prompt && <pre className="code-view" style={{ textAlign: 'left', marginTop: 16 }}>{selected.prompt}</pre>}
          </div>
        ))}
      </Drawer>
    </>
  )
}

function NewDoc({ templates, prototypes, onPaywall, onCreated, onImport }: {
  onImport: () => void
  templates: TemplateItem[]
  prototypes: ProtoItem[]
  onPaywall: (trigger: 'doc') => void
  onCreated: (doc: DocItem) => void
}) {
  const [title, setTitle] = useState('')
  const [templateSlug, setTemplateSlug] = useState('')
  const [prototypeId, setPrototypeId] = useState('')
  const [scope, setScope] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!templateSlug && templates[0]) setTemplateSlug(templates[0].slug)
  }, [templates, templateSlug])

  async function create() {
    if (!title.trim()) { toast('先写文档名称'); return }
    if (!templateSlug) { toast('先选一个模板'); return }
    setBusy(true)
    try {
      const doc = await api.createDoc({ title, templateSlug, prototypeId: prototypeId || undefined, scope })
      await api.copy(doc.promptText)
      onCreated(doc)
      setTitle(''); setScope('')
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (msg.includes('PAYWALL_REQUIRED')) {
        onPaywall('doc')
      } else {
        toast('创建文档失败：' + msg)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="form form-wide">
      <div className="import-row">
        <span>已有文档？</span>
        <Button tone="ghost" onClick={onImport} title="Markdown 直接存成一份文档，也可以把文件拖进来">
          <Icon name="arrowDown" size={13} /> 导入本地文件
        </Button>
      </div>
      <div className="field">
        <label className="label">文档名称</label>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="比如：中台权限配置 需求文档" />
      </div>

      <div className="field">
        <label className="label">选择文档模板</label>
        <div className="pick-grid">
          {templates.map((tpl) => {
            const on = tpl.slug === templateSlug
            return (
              <button key={tpl.slug} type="button" className={'pick-card card' + (on ? ' on' : '')} onClick={() => setTemplateSlug(tpl.slug)}>
                <div className="pick-card-head">
                  <span className="pick-card-title">{tpl.name}</span>
                  {on && <span className="pick-check"><Icon name="check" size={11} /></span>}
                </div>
                <div className="pick-card-sub">{tpl.description || '需求文档模板'}</div>
              </button>
            )
          })}
        </div>
      </div>

      <div className="field">
        <label className="label">关联设计原型（可选）</label>
        <div className="pick-grid proto-pick-grid">
          <button type="button" className={'pick-card card' + (prototypeId === '' ? ' on' : '')} onClick={() => setPrototypeId('')}>
            <div className="pick-card-head">
              <span className="pick-card-title">不关联原型</span>
              {prototypeId === '' && <span className="pick-check"><Icon name="check" size={11} /></span>}
            </div>
            <div className="pick-card-sub">按标题和写作范围独立起草需求文档</div>
          </button>
          {prototypes.map((p) => {
            const on = p.meta.id === prototypeId
            return (
              <button key={p.meta.id} type="button" className={'pick-card card' + (on ? ' on' : '')} onClick={() => setPrototypeId(p.meta.id)}>
                <div className="pick-card-head">
                  <span className="pick-card-title">{p.meta.title}</span>
                  {on && <span className="pick-check"><Icon name="check" size={11} /></span>}
                </div>
                <div className="pick-card-foot">
                  <PlatformBadge platform={p.meta.platform} />
                  <span className="tag">{p.hasHTML ? '已有页面' : '待生成'}</span>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      <div className="field">
        <label className="label">写作范围</label>
        <textarea className="textarea" value={scope} onChange={(e) => setScope(e.target.value)} placeholder="留空就按原型需求与修改记录写全篇" />
      </div>

      <SectionTitle title="流程" note="创建后把提示词交给 Agent，文档写入 doc.md 后这里会自动显示" />
      <div className="form-actions">
        <Button tone="primary" onClick={create} disabled={busy}>{busy ? '正在创建' : '创建并复制提示词'}</Button>
      </div>
    </div>
  )
}
