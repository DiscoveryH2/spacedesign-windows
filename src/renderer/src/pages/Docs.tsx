import React, { useEffect, useState } from 'react'
import { marked } from 'marked'
import type { ProtoItem, StyleCard } from '@shared/types'
import { api } from '../api'
import { useAsync, relativeTime } from '../hooks'
import { Drawer } from '../components/Drawer'
import { Button, CopyButton, Empty, Icon, Search, SectionTitle, Tabs, toast } from '../components/ui'

export function DocsPage({ mode, setMode }: {
  mode: 'mine' | 'new' | 'templates'
  setMode: (mode: 'mine' | 'new' | 'templates') => void
}) {
  const docs = useAsync(api.docs)
  const templates = useAsync(api.templates)
  const prototypes = useAsync(api.prototypes)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<{ title: string; body: string; prompt?: string; folder?: string } | null>(null)

  const list = (docs.data ?? []).filter((doc) => {
    const q = search.trim().toLowerCase()
    return !q || `${doc.meta.title} ${doc.meta.id}`.toLowerCase().includes(q)
  })

  return (
    <>
      <header className="topbar">
        <div className="page-title" style={{ marginRight: 6 }}>文档</div>
        <Tabs
          items={[
            { value: 'mine', title: '我的文档', count: (docs.data ?? []).length },
            { value: 'new', title: '新建文档' },
            { value: 'templates', title: '模板', count: (templates.data ?? []).length }
          ]}
          value={mode}
          onChange={(v) => setMode(v as 'mine' | 'new' | 'templates')}
        />
        <div className="trailing">
          {mode === 'mine' && <Search value={search} onChange={setSearch} placeholder="搜索文档…" />}
        </div>
      </header>

      <div className="content">
        {mode === 'mine' && (list.length === 0 ? <Empty title="还没有文档" hint="选模板和原型，让 Agent 写第一版" /> : (
          <div className="grid wide">
            {list.map((doc) => (
              <div key={doc.meta.id} className="row-card card hoverable" onClick={() => setSelected({
                title: doc.meta.title,
                body: doc.docText,
                prompt: doc.promptText,
                folder: `docs/${doc.meta.id}`
              })}>
                <span className={'dot' + (doc.docText.trim() ? '' : ' pending')} />
                <div style={{ minWidth: 0 }}>
                  <div className="row-title">{doc.meta.title}</div>
                  <div className="row-meta">{doc.meta.template || '未选模板'} · {relativeTime(doc.meta.updated)}</div>
                </div>
                <span className="row-arrow"><Icon name="chevronLeft" size={14} /></span>
              </div>
            ))}
          </div>
        ))}

        {mode === 'new' && (
          <NewDoc
            templates={templates.data ?? []}
            prototypes={prototypes.data ?? []}
            onCreated={(title, prompt) => {
              docs.reload()
              setSelected({ title, body: '', prompt })
              setMode('mine')
              toast('已创建文档，提示词已复制')
            }}
          />
        )}

        {mode === 'templates' && (
          <div className="grid cards">
            {(templates.data ?? []).map((tpl) => (
              <div key={tpl.slug} className="tool-card card hoverable" onClick={() => setSelected({ title: tpl.name, body: tpl.body })}>
                <div className="tool-head">
                  <div className="tool-icon"><Icon name="doc" size={16} /></div>
                  <div style={{ minWidth: 0 }}>
                    <div className="tool-name">{tpl.name}</div>
                    <div className="tool-host">{tpl.slug}</div>
                  </div>
                </div>
                <div className="tool-sum">{tpl.description || '需求文档模板'}</div>
                <div className="skill-foot"><span className="tag">模板</span></div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.title ?? ''}
        actions={selected && (
          <>
            {selected.folder && <Button tone="ghost" onClick={() => api.openPath(selected.folder!)}>打开文件夹</Button>}
            {selected.body.trim() && <CopyButton text={selected.body} label="复制正文" />}
            {selected.prompt && <CopyButton text={selected.prompt} label="复制提示词" />}
          </>
        )}
      >
        {selected && (selected.body.trim()
          ? <div className="markdown" dangerouslySetInnerHTML={{ __html: marked.parse(selected.body) as string }} />
          : <div className="empty">
              <div className="empty-title">等 Agent 写入文档</div>
              <div className="empty-hint">{selected.prompt ? '提示词已经生成，复制给 Agent，写好后保存为 doc.md' : '这个模板暂时没有内容'}</div>
              {selected.prompt && <pre className="code-view" style={{ textAlign: 'left', marginTop: 16 }}>{selected.prompt}</pre>}
            </div>)}
      </Drawer>
    </>
  )
}

function NewDoc({ templates, prototypes, onCreated }: {
  templates: Array<{ slug: string; name: string; body: string }>
  prototypes: ProtoItem[]
  onCreated: (title: string, prompt: string) => void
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
      onCreated(doc.meta.title, doc.promptText)
      setTitle(''); setScope('')
    } catch (err) {
      toast('创建文档失败：' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="form">
      <div className="field">
        <label className="label">文档名称</label>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="比如：中台权限配置 需求文档" />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div className="field">
          <label className="label">模板</label>
          <select className="select" value={templateSlug} onChange={(e) => setTemplateSlug(e.target.value)}>
            {templates.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
          </select>
        </div>
        <div className="field">
          <label className="label">关联原型（可不选）</label>
          <select className="select" value={prototypeId} onChange={(e) => setPrototypeId(e.target.value)}>
            <option value="">不关联</option>
            {prototypes.map((p) => <option key={p.meta.id} value={p.meta.id}>{p.meta.title}</option>)}
          </select>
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
