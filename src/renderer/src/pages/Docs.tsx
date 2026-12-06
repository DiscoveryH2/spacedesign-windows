import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DocItem, DocPushTargetInfo, DocTreeMap, ProtoItem, TemplateItem } from '@shared/types'
import { api } from '../api'
import { useAsync, relativeTime } from '../hooks'
import { Button, CopyButton, Icon, PlatformBadge, Search, Tabs, toast, toastUndoDelete } from '../components/ui'
import { autoDocTitle, buildDocEditorHtml, normalizeMarkdown, renderMarkdownHtml } from '../lib/docEditor'

const isMac = navigator.platform.includes('Mac')
const MOD = isMac ? '⌘' : 'Ctrl+'
const WRITE_TIMEOUT = 30 * 60 * 1000

function errText(err: unknown): string {
  return (err instanceof Error ? err.message : String(err)).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}

function isReadyDoc(doc: DocItem): boolean {
  return doc.docText.trim().length > 0
}

function elapsedText(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  if (m >= 60) return `${Math.floor(m / 60)} 小时 ${m % 60} 分`
  return `${m} 分 ${String(s).padStart(2, '0')} 秒`
}

function updatedMs(doc: DocItem): number {
  return Date.parse(doc.meta.updated ?? '') || 0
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
  const docList = docs.data ?? []
  const tplList = templates.data ?? []
  const protoList = prototypes.data ?? []

  const [selectedDocId, setSelectedDocId] = useState<string | null>(null)
  const [selectedTplSlug, setSelectedTplSlug] = useState<string | null>(null)
  const [creatingTpl, setCreatingTpl] = useState(false)
  const [seedTemplate, setSeedTemplate] = useState<string | undefined>(undefined)
  const [tree, setTree] = useState<DocTreeMap>({})
  const [search, setSearch] = useState('')
  const [docFilter, setDocFilter] = useState('all')
  const [templateFilter, setTemplateFilter] = useState('all')
  const [tick, setTick] = useState(() => Date.now())
  const watchDocRef = useRef<string | null>(null)
  const watchTplRef = useRef<string | null>(null)
  const prevReadyRef = useRef<Record<string, boolean>>({})

  const reloadTree = useCallback(async () => {
    try { setTree(await api.docTree()) } catch {}
  }, [])
  const reloadDocs = useCallback(async () => { await docs.reload() }, [docs.reload])
  const reloadTemplates = useCallback(async () => { await templates.reload() }, [templates.reload])

  useEffect(() => { void reloadTree() }, [reloadTree])

  useEffect(() => api.onStoreChanged((kind) => {
    if (kind === 'docs') {
      void reloadDocs()
      void reloadTemplates()
      void reloadTree()
    }
    if (kind === 'prototypes') void prototypes.reload()
  }), [reloadDocs, reloadTemplates, reloadTree, prototypes.reload])

  const anyPending = docList.some((d) => !isReadyDoc(d)) || tplList.some((t) => !t.isReady)
  useEffect(() => {
    if (!anyPending) return
    // 等 Agent 写入：每秒刷新计时，每 2 秒安静读盘；文件一出现就自动显示
    const timer = window.setInterval(() => setTick(Date.now()), 1000)
    const poll = window.setInterval(() => { void reloadDocs(); void reloadTemplates() }, 2000)
    return () => { window.clearInterval(timer); window.clearInterval(poll) }
  }, [anyPending, reloadDocs, reloadTemplates])

  const selectedDoc = useMemo(
    () => docList.find((d) => d.meta.id === selectedDocId) ?? null,
    [docList, selectedDocId]
  )
  const selectedTpl = useMemo(
    () => tplList.find((t) => t.slug === selectedTplSlug) ?? null,
    [tplList, selectedTplSlug]
  )

  // 进来没选中文档时默认选第一份；删掉后自动落到下一份。刚创建还没读到的文档先别抢，等 reload 回来
  useEffect(() => {
    if (mode !== 'mine' || !docList.length) return
    if (selectedDocId && docList.some((d) => d.meta.id === selectedDocId)) return
    if (selectedDocId && selectedDocId === watchDocRef.current && !docList.some((d) => d.meta.id === selectedDocId)) return
    setSelectedDocId(docList[0].meta.id)
  }, [mode, docList.map((d) => d.meta.id).join(','), selectedDocId])

  useEffect(() => {
    if (mode !== 'templates' || creatingTpl || !tplList.length) return
    if (selectedTplSlug && tplList.some((t) => t.slug === selectedTplSlug)) return
    // 刚新建、还没读回来的模板先别抢，等 reload 回来
    if (selectedTplSlug && selectedTplSlug === watchTplRef.current && !tplList.some((t) => t.slug === selectedTplSlug)) return
    setSelectedTplSlug(tplList[0].slug)
  }, [mode, creatingTpl, tplList.map((t) => t.slug).join(','), selectedTplSlug])

  // 文件和模板出现后自动选中并提示一次
  useEffect(() => {
    let changed: string | null = null
    for (const d of docList) {
      const ready = isReadyDoc(d)
      if (prevReadyRef.current[d.meta.id] === false && ready) changed = d.meta.id
      prevReadyRef.current[d.meta.id] = ready
    }
    if (watchDocRef.current && changed === watchDocRef.current) {
      setSelectedDocId(changed)
      setMode('mine')
      watchDocRef.current = null
      toast('文档写好了')
    } else if (changed && changed === selectedDocId) {
      toast('文档写好了')
    }
    const tpl = watchTplRef.current
    if (tpl && tplList.find((t) => t.slug === tpl)?.isReady) {
      watchTplRef.current = null
      setSelectedTplSlug(tpl)
      setCreatingTpl(false)
      setMode('templates')
      toast('模板提取好了')
    }
  }, [docList, tplList, selectedDocId, setMode])

  const docFiltered = docList.filter((doc) => {
    if (docFilter === 'ready' && !isReadyDoc(doc)) return false
    if (docFilter === 'pending' && isReadyDoc(doc)) return false
    const q = search.trim().toLowerCase()
    return !q || `${doc.meta.title} ${doc.meta.id} ${doc.meta.templateName ?? ''}`.toLowerCase().includes(q)
  })
  const tplFiltered = tplList.filter((tpl) => {
    if (templateFilter === 'builtin' && !tpl.isBuiltIn) return false
    if (templateFilter === 'mine' && tpl.isBuiltIn) return false
    const q = search.trim().toLowerCase()
    return !q || `${tpl.name} ${tpl.slug} ${tpl.summary ?? tpl.description}`.toLowerCase().includes(q)
  })

  async function importMarkdown(paths?: string[]) {
    try {
      const items = paths ? await api.importDocPaths(paths) : await api.importDocPick()
      if (!items.length) { if (paths) toast('只能导入 Markdown 文件'); return }
      await reloadDocs()
      const last = items[items.length - 1]
      prevReadyRef.current[last.meta.id] = true
      setMode('mine')
      setSelectedDocId(last.meta.id)
      toast(items.length > 1 ? `已导入 ${items.length} 份文档` : `已把「${last.meta.title}」存进我的文档`)
    } catch (err) {
      toast('导入失败：' + errText(err))
    }
  }

  async function deleteDoc(doc: DocItem) {
    try {
      const token = await api.deleteDoc(doc.meta.id)
      if (selectedDocId === doc.meta.id) setSelectedDocId(null)
      await reloadDocs()
      toastUndoDelete(!isReadyDoc(doc) ? '已取消等待并移除' : '已把文档移到回收站', token, () => void reloadDocs())
    } catch (err) {
      toast('删除失败：' + errText(err))
    }
  }

  async function deleteTemplate(tpl: TemplateItem) {
    try {
      const token = await api.deleteTemplate(tpl.slug)
      if (selectedTplSlug === tpl.slug) setSelectedTplSlug(null)
      await reloadTemplates()
      toastUndoDelete('已把模板移到回收站', token, () => void reloadTemplates())
    } catch (err) {
      toast(errText(err))
    }
  }

  async function duplicateTemplate(tpl: TemplateItem) {
    try {
      const copy = await api.duplicateTemplate(tpl.slug)
      await reloadTemplates()
      setCreatingTpl(false)
      setSelectedTplSlug(copy.slug)
      toast(`已复制为「${copy.name}」，可以直接改`)
    } catch (err) {
      toast('复制失败：' + errText(err))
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
            <Button tone="primary" onClick={() => setMode('new')}><Icon name="plus" size={13} /> 新建文档</Button>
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
            <Search value={search} onChange={setSearch} placeholder="搜索模板…" />
            <Button tone={creatingTpl ? 'ghost' : 'primary'} onClick={() => setCreatingTpl((v) => !v)}>
              <Icon name={creatingTpl ? 'chevronDown' : 'plus'} size={13} /> {creatingTpl ? '收起' : '新建模板'}
            </Button>
          </div>
        </header>
      ) : <header className="topbar is-strip" />}

      {mode === 'new' ? (
        <div
          className="content docs-content is-form"
          onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault() }}
          onDrop={(e) => {
            const paths = [...e.dataTransfer.files].map((f) => api.getFilePath(f)).filter(Boolean)
            if (!paths.length) return
            e.preventDefault()
            void importMarkdown(paths)
          }}>
          <NewDoc
            templates={tplList}
            prototypes={protoList}
            seedTemplateSlug={seedTemplate}
            onImport={() => void importMarkdown()}
            onPaywall={onPaywall}
            onCreated={(doc) => {
              prevReadyRef.current[doc.meta.id] = false
              watchDocRef.current = isReadyDoc(doc) ? null : doc.meta.id
              void reloadDocs()
              void reloadTree()
              onUsageChanged()
              setMode('mine')
              setSelectedDocId(doc.meta.id)
              setSeedTemplate(undefined)
            }}
          />
        </div>
      ) : mode === 'mine' ? (
        <div className="content docs-content">
          <div className="docs-split">
            <aside className="docs-tree-panel">
              <div className="docs-panel-head">
                <span>文档</span>
                <span className="docs-panel-count">{docList.length}</span>
              </div>
              <div className="docs-tree-scroll">
                {docFiltered.length === 0 ? (
                  <div className="docs-tree-empty">{docList.length ? '没有符合条件的文档' : '还没有文档'}</div>
                ) : (
                  <DocTreeView
                    docs={docFiltered}
                    allDocs={docList}
                    tree={tree}
                    selectedId={selectedDocId}
                    now={tick}
                    onSelect={(id) => setSelectedDocId(id)}
                    onTree={(next) => {
                      setTree(next)
                      api.saveDocTree(next).then(setTree).catch((err) => toast('目录顺序保存失败：' + errText(err)))
                    }}
                  />
                )}
              </div>
            </aside>
            <section className="docs-detail">
              {selectedDoc ? (
                <DocDetail
                  key={selectedDoc.meta.id}
                  doc={selectedDoc}
                  now={tick}
                  onReload={() => { void reloadDocs(); void reloadTree() }}
                  onDirtySaved={() => void reloadDocs()}
                  onDelete={() => void deleteDoc(selectedDoc)}
                  onToast={toast}
                />
              ) : (
                <div className="docs-detail-empty">
                  <Icon name="doc" size={26} />
                  <div className="empty-title">{docList.length ? '在左边选一份文档' : '还没有文档'}</div>
                  <div className="empty-hint">选模板和设计，让 Agent 写第一版；写好后会自动显示在这里</div>
                  <Button tone="primary" onClick={() => setMode('new')}><Icon name="plus" size={13} /> 新建文档</Button>
                </div>
              )}
            </section>
          </div>
        </div>
      ) : (
        <div className="content docs-content">
          <div className="docs-split">
            <aside className="docs-tree-panel">
              <div className="docs-panel-head">
                <span>模板</span>
                <span className="docs-panel-count">{tplList.length}</span>
              </div>
              <div className="docs-tree-scroll">
                {tplFiltered.length === 0 ? (
                  <div className="docs-tree-empty">{tplList.length ? '没有符合条件的模板' : '还没有模板'}</div>
                ) : tplFiltered.map((tpl) => (
                  <button
                    key={tpl.slug}
                    className={'docs-list-row' + (tpl.slug === selectedTplSlug && !creatingTpl ? ' on' : '')}
                    onClick={() => { setCreatingTpl(false); setSelectedTplSlug(tpl.slug) }}>
                    <span className={'docs-dot' + (tpl.isReady ? ' ok' : ' pending')} />
                    <span className="docs-list-body">
                      <span className="docs-list-title">{tpl.name}</span>
                      <span className="docs-list-sub">{tpl.isBuiltIn ? '内置模板' : (tpl.summary || tpl.description || tpl.source || '自定义模板')}</span>
                    </span>
                    <span className={'docs-tag' + (tpl.isBuiltIn ? '' : ' soft')}>
                      {tpl.isBuiltIn ? '内置' : tpl.isReady ? '我的' : '等待提取'}
                    </span>
                  </button>
                ))}
              </div>
            </aside>
            <section className="docs-detail">
              {creatingTpl ? (
                <NewTemplate
                  onCancel={() => setCreatingTpl(false)}
                  onCreated={(tpl) => {
                    watchTplRef.current = tpl.isReady ? null : tpl.slug
                    setCreatingTpl(false)
                    setSelectedTplSlug(tpl.slug)
                    void reloadTemplates()
                  }}
                />
              ) : selectedTpl ? (
                <TemplateDetail
                  key={selectedTpl.slug}
                  template={selectedTpl}
                  now={tick}
                  onReload={() => void reloadTemplates()}
                  onUse={() => { setSeedTemplate(selectedTpl.slug); setMode('new') }}
                  onDuplicate={() => void duplicateTemplate(selectedTpl)}
                  onDelete={() => void deleteTemplate(selectedTpl)}
                  onToast={toast}
                />
              ) : (
                <div className="docs-detail-empty">
                  <Icon name="copy" size={26} />
                  <div className="empty-title">还没有模板</div>
                  <div className="empty-hint">从一篇写得好的需求文档里提取，或手写一份</div>
                  <Button tone="primary" onClick={() => setCreatingTpl(true)}><Icon name="plus" size={13} /> 新建模板</Button>
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </>
  )
}

// MARK: 我的文档目录树（一级排序 + 父子层级，写回 docs/.tree.json）

interface DocRow {
  doc: DocItem
  depth: number
  parent: string | null
  hasChildren: boolean
}

function defaultOrder(doc: DocItem): number {
  return -(updatedMs(doc) || 0) / 1000
}

function buildDocRows(docs: DocItem[], tree: DocTreeMap, expanded: Set<string>): DocRow[] {
  const byId = new Map(docs.map((d) => [d.meta.id, d]))
  const parentOf = (id: string): string | null => {
    const p = tree[id]?.parent
    return p && p !== id && byId.has(p) ? p : null
  }
  const orderOf = (doc: DocItem): number => {
    const n = tree[doc.meta.id]?.order
    return typeof n === 'number' && Number.isFinite(n) ? n : defaultOrder(doc)
  }
  const children = (parent: string | null): DocItem[] =>
    docs.filter((d) => parentOf(d.meta.id) === parent).sort((a, b) => orderOf(a) - orderOf(b))
  const rows: DocRow[] = []
  const visited = new Set<string>()
  const walk = (parent: string | null, depth: number) => {
    if (depth > 12) return
    for (const doc of children(parent)) {
      if (visited.has(doc.meta.id)) continue
      visited.add(doc.meta.id)
      const kids = children(doc.meta.id).filter((d) => !visited.has(d.meta.id))
      rows.push({ doc, depth, parent, hasChildren: kids.length > 0 })
      if (kids.length && expanded.has(doc.meta.id)) walk(doc.meta.id, depth + 1)
    }
  }
  walk(null, 0)
  // 上层 id 被删或成环导致没走到的文档，按顶层补上
  for (const doc of docs) {
    if (!visited.has(doc.meta.id)) rows.push({ doc, depth: 0, parent: null, hasChildren: false })
  }
  return rows
}

function DocTreeView({ docs, allDocs, tree, selectedId, now, onSelect, onTree }: {
  docs: DocItem[]
  allDocs: DocItem[]
  tree: DocTreeMap
  selectedId: string | null
  now: number
  onSelect: (id: string) => void
  onTree: (next: DocTreeMap) => void
}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem('sd-docs-expanded') || '[]')) } catch { return new Set() }
  })
  const [dragId, setDragId] = useState<string | null>(null)
  const [over, setOver] = useState<{ id: string; zone: 'before' | 'into' | 'after' } | null>(null)

  const rows = useMemo(() => buildDocRows(docs, tree, expanded), [docs, tree, expanded])
  const byId = useMemo(() => new Map(allDocs.map((d) => [d.meta.id, d])), [allDocs])

  function setOpen(id: string, open: boolean) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (open) next.add(id); else next.delete(id)
      try { localStorage.setItem('sd-docs-expanded', JSON.stringify([...next])) } catch {}
      return next
    })
  }

  const parentOf = useCallback((id: string): string | null => {
    const p = tree[id]?.parent
    return p && p !== id && byId.has(p) ? p : null
  }, [tree, byId])

  function isDescendant(id: string, ancestor: string): boolean {
    let cur: string | null = parentOf(id)
    let guard = 0
    while (cur && guard < 200) {
      if (cur === ancestor) return true
      cur = parentOf(cur)
      guard += 1
    }
    return false
  }

  function materialize(): DocTreeMap {
    const next: DocTreeMap = {}
    for (const doc of allDocs) {
      const node = tree[doc.meta.id]
      next[doc.meta.id] = { order: typeof node?.order === 'number' && Number.isFinite(node.order) ? node.order : defaultOrder(doc) }
      const parent = node?.parent
      if (parent && parent !== doc.meta.id && byId.has(parent)) next[doc.meta.id].parent = parent
    }
    // 清掉成环的上级，避免整棵树都挂不上
    for (const id of Object.keys(next)) {
      let cur: string | undefined = next[id]?.parent ?? undefined
      let guard = 0
      const seen = new Set<string>([id])
      while (cur && guard < 200) {
        if (seen.has(cur)) { delete next[id].parent; break }
        seen.add(cur)
        cur = next[cur]?.parent ?? undefined
        guard += 1
      }
    }
    return next
  }

  function siblings(t: DocTreeMap, parent: string | null, exclude: string): string[] {
    return Object.keys(t)
      .filter((id) => (t[id].parent ?? null) === parent && id !== exclude)
      .sort((a, b) => t[a].order - t[b].order)
  }

  function commit(t: DocTreeMap) {
    setOver(null)
    setDragId(null)
    onTree(t)
  }

  function move(id: string, targetId: string, zone: 'before' | 'into' | 'after') {
    if (id === targetId || isDescendant(targetId, id)) return
    const t = materialize()
    if (zone === 'into') {
      const kids = siblings(t, targetId, id)
      kids.push(id)
      kids.forEach((kid, i) => { t[kid] = { parent: targetId, order: i } })
      setOpen(targetId, true)
    } else {
      const parent = t[targetId]?.parent ?? null
      const sibs = siblings(t, parent, id)
      const idx = sibs.indexOf(targetId)
      const at = zone === 'before' ? (idx < 0 ? sibs.length : idx) : (idx < 0 ? sibs.length : idx + 1)
      sibs.splice(at, 0, id)
      sibs.forEach((sib, i) => { t[sib] = parent ? { parent, order: i } : { order: i } })
    }
    commit(t)
  }

  return (
    <div className="docs-tree">
      {rows.map((row) => {
        const doc = row.doc
        const ready = isReadyDoc(doc)
        const waited = now - updatedMs(doc)
        const timedOut = !ready && waited > WRITE_TIMEOUT
        const isOpen = expanded.has(doc.meta.id)
        const target = over?.id === doc.meta.id ? over.zone : null
        return (
          <div
            key={doc.meta.id}
            className={'docs-tree-row' + (doc.meta.id === selectedId ? ' on' : '') + (target ? ' drop-' + target : '') + (dragId === doc.meta.id ? ' dragging' : '')}
            style={{ paddingLeft: 8 + row.depth * 16 }}
            draggable
            onDragStart={(e) => { setDragId(doc.meta.id); e.dataTransfer.setData('text/plain', doc.meta.id); e.dataTransfer.effectAllowed = 'move' }}
            onDragEnd={() => { setDragId(null); setOver(null) }}
            onDragOver={(e) => {
              if (!dragId || dragId === doc.meta.id) return
              e.preventDefault()
              const r = e.currentTarget.getBoundingClientRect()
              const y = (e.clientY - r.top) / r.height
              const zone = y < 0.28 ? 'before' : y > 0.72 ? 'after' : 'into'
              setOver({ id: doc.meta.id, zone })
            }}
            onDragLeave={() => setOver((cur) => (cur?.id === doc.meta.id ? null : cur))}
            onDrop={(e) => {
              e.preventDefault()
              if (!dragId || dragId === doc.meta.id) return
              const r = e.currentTarget.getBoundingClientRect()
              const y = (e.clientY - r.top) / r.height
              const zone = y < 0.28 ? 'before' : y > 0.72 ? 'after' : 'into'
              move(dragId, doc.meta.id, zone)
            }}
            onClick={() => onSelect(doc.meta.id)}
          >
            <button
              type="button"
              className={'docs-tree-chev' + (row.hasChildren ? '' : ' is-empty')}
              onClick={(e) => { e.stopPropagation(); if (row.hasChildren) setOpen(doc.meta.id, !isOpen) }}
              title={row.hasChildren ? (isOpen ? '收起' : '展开') : ''}>
              <Icon name={isOpen ? 'chevronDown' : 'chevronRight'} size={10} />
            </button>
            <span className={'docs-dot' + (ready ? ' ok' : ' pending')} />
            <span className="docs-list-title">{doc.meta.title}</span>
            {doc.meta.feishuURL && (
              <button
                type="button"
                className="docs-tag soft docs-feishu-tag"
                title="在飞书打开"
                onClick={(e) => { e.stopPropagation(); void api.openExternal(doc.meta.feishuURL!) }}>
                已推送飞书
              </button>
            )}
            {!ready && (
              <span className={'docs-tag' + (timedOut ? ' warn' : '')}>{timedOut ? '写入超时' : '等待写入'}</span>
            )}
          </div>
        )
      })}
    </div>
  )
}

// MARK: 文档详情：块编辑器 / Markdown 源码 / 推送飞书 / 等待写入

function DocDetail({ doc, now, onReload, onDirtySaved, onDelete, onToast }: {
  doc: DocItem
  now: number
  onReload: () => void
  onDirtySaved: () => void
  onDelete: () => void
  onToast: (message: string, action?: { label: string; run: () => void | Promise<void> }) => void
}) {
  const ready = isReadyDoc(doc)
  const [draft, setDraft] = useState(doc.docText)
  const [sourceMode, setSourceMode] = useState(false)
  const [saving, setSaving] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [renameText, setRenameText] = useState(doc.meta.title)
  const [insert, setInsert] = useState<{ id: number; markdown: string } | null>(null)
  const [pushTargets, setPushTargets] = useState<DocPushTargetInfo[]>([])
  const [pushOpen, setPushOpen] = useState(false)
  const [pushing, setPushing] = useState(false)
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  const draftRef = useRef(draft)
  const savedRef = useRef(doc.docText)
  // 手动保存（Ctrl+S）的撤销点：自动保存会一直更新 savedRef，但不会动这里
  const checkpointRef = useRef(doc.docText)
  const idRef = useRef(doc.meta.id)
  const fileRef = useRef<HTMLInputElement>(null)
  draftRef.current = draft

  useEffect(() => {
    const obs = new MutationObserver(() => setDark(document.documentElement.dataset.theme === 'dark'))
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => obs.disconnect()
  }, [])

  // 切到另一份文档前，先把上一份没来得及落盘的改动存掉
  useEffect(() => {
    if (idRef.current !== doc.meta.id) {
      const oldId = idRef.current
      const oldDraft = draftRef.current
      const oldSaved = savedRef.current
      if (oldDraft !== oldSaved) void api.saveDoc(oldId, oldDraft).catch(() => {})
      idRef.current = doc.meta.id
      savedRef.current = doc.docText
      setDraft(doc.docText)
      setSourceMode(false)
      setRenaming(false)
      setRenameText(doc.meta.title)
    }
  }, [doc.meta.id, doc.docText])

  // Agent 在外部改了文件，且这里没有未保存改动时跟着刷新
  useEffect(() => {
    if (doc.docText !== savedRef.current && draftRef.current === savedRef.current) {
      savedRef.current = doc.docText
      checkpointRef.current = doc.docText
      setDraft(doc.docText)
    }
  }, [doc.docText])

  useEffect(() => () => {
    if (draftRef.current !== savedRef.current) void api.saveDoc(idRef.current, draftRef.current).catch(() => {})
  }, [])

  useEffect(() => {
    if (!ready) return
    api.pushTargets().then(setPushTargets).catch(() => {})
  }, [doc.meta.id, ready])

  const dirty = ready && draft !== savedRef.current

  const persist = useCallback(async (body: string, opts: { silent?: boolean; undo?: boolean } = {}) => {
    const id = doc.meta.id
    if (body === savedRef.current && !opts.undo) return
    const old = opts.undo ? checkpointRef.current : savedRef.current
    setSaving(true)
    try {
      const updated = await api.saveDoc(id, body)
      savedRef.current = updated.docText
      if (opts.undo) checkpointRef.current = updated.docText
      if (draftRef.current === body) setDraft(updated.docText)
      if (idRef.current === id) onDirtySaved()
      if (opts.undo) {
        onToast('已保存', {
          label: '撤销',
          run: async () => {
            try {
              const back = await api.saveDoc(id, old)
              savedRef.current = back.docText
              checkpointRef.current = back.docText
              setDraft(back.docText)
              onDirtySaved()
              onToast('已恢复到保存前的内容')
            } catch (err) { onToast('撤销失败：' + errText(err)) }
          }
        })
      } else if (!opts.silent) {
        onToast('已保存')
      }
    } catch (err) {
      onToast('保存失败：' + errText(err))
    } finally {
      setSaving(false)
    }
  }, [doc.meta.id, onDirtySaved, onToast])

  useEffect(() => {
    if (!ready) return
    const onKey = (e: KeyboardEvent) => {
      if ((isMac ? e.metaKey : e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void persist(draftRef.current, { undo: true })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ready, persist])

  async function commitRename() {
    const next = renameText.trim()
    if (!next) { setRenaming(false); return }
    try {
      await api.renameDoc(doc.meta.id, next)
      setRenaming(false)
      onReload()
      onToast('已重命名')
    } catch (err) {
      onToast('重命名失败：' + errText(err))
    }
  }

  async function pickImage() {
    fileRef.current?.click()
  }

  async function addImageFile(file: File) {
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(file)
      })
      const rel = await api.addDocImage(doc.meta.id, dataUrl, file.name)
      const md = `![截图](${rel})`
      if (sourceMode) {
        const next = draft.trimEnd() + '\n\n' + md + '\n'
        setDraft(next)
        void persist(next, { silent: true })
      } else {
        setInsert({ id: Date.now(), markdown: md })
      }
    } catch (err) {
      onToast('插入图片失败：' + errText(err))
    }
  }

  async function pushTo(target: DocPushTargetInfo, asNew = false) {
    setPushOpen(false)
    setPushing(true)
    try {
      if (dirty) await persist(draft, { silent: true })
      const r = await api.pushDoc(target.id, doc.meta.id, asNew)
      void api.track('feat.doc.push')
      if (r.url) onToast(r.message, { label: '打开', run: () => api.openExternal(r.url!) })
      else onToast(r.message)
      onReload()
    } catch (err) {
      onToast(errText(err))
    } finally {
      setPushing(false)
    }
  }

  const waited = Math.max(0, now - updatedMs(doc))
  const timedOut = waited > WRITE_TIMEOUT
  const feishuURL = doc.meta.feishuURL

  const subtitle = [
    doc.meta.templateName || doc.meta.template,
    doc.meta.protoID ? `设计 ${doc.meta.protoID}` : '',
    feishuURL ? '已推送飞书' : '',
    doc.meta.updated ? `${relativeTime(doc.meta.updated)}更新` : ''
  ].filter(Boolean).join(' · ')

  return (
    <div className="doc-detail">
      <div className="doc-detail-head">
        <div className="doc-detail-title-wrap">
          {renaming ? (
            <div className="doc-rename-row">
              <input
                className="input"
                style={{ height: 30 }}
                value={renameText}
                autoFocus
                onChange={(e) => setRenameText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') void commitRename(); if (e.key === 'Escape') setRenaming(false) }}
              />
              <Button tone="primary" onClick={() => void commitRename()}>保存</Button>
              <Button tone="ghost" onClick={() => setRenaming(false)}>取消</Button>
            </div>
          ) : (
            <div className="doc-detail-title" title={doc.meta.title}>{doc.meta.title}</div>
          )}
          <div className={'doc-detail-sub' + (dirty ? ' dirty' : '')}>
            {dirty ? `有未保存的修改，${MOD}S 保存，切走时会自动保存` : subtitle}
          </div>
        </div>
        <div className="doc-detail-actions">
          {ready && (
            <>
              <div className="doc-mode-switch">
                <button type="button" className={sourceMode ? '' : 'on'} onClick={() => setSourceMode(false)}>排版</button>
                <button type="button" className={sourceMode ? 'on' : ''} onClick={() => setSourceMode(true)}>源码</button>
              </div>
              <Button tone="ghost" onClick={() => void pickImage()} title="把图片插到文档里（也可以直接拖进正文）">
                <Icon name="image" size={13} /> 插入图片
              </Button>
              {dirty && (
                <Button tone="primary" disabled={saving} onClick={() => void persist(draft, { undo: true })}>
                  {saving ? '保存中…' : `保存（${MOD}S）`}
                </Button>
              )}
              <div className="doc-push">
                <Button disabled={pushing} onClick={() => setPushOpen((v) => !v)}>
                  {pushing ? '推送中…' : '推送'}
                </Button>
                {pushOpen && (
                  <div className="push-menu-list doc-push-list" onMouseLeave={() => setPushOpen(false)}>
                    {pushTargets.length === 0 && <div className="docs-tree-empty">还没有可用的推送目标</div>}
                    {pushTargets.map((t) => t.id === 'feishu' && feishuURL ? (
                      <React.Fragment key={t.id}>
                        <button onClick={() => void pushTo(t)}>更新到这份飞书文档</button>
                        <button onClick={() => void pushTo(t, true)}>另推一份新文档</button>
                        <button onClick={() => { setPushOpen(false); void api.openExternal(feishuURL) }}>在飞书打开</button>
                      </React.Fragment>
                    ) : (
                      <button key={t.id} onClick={() => void pushTo(t)}>
                        <span>{t.viaAgent ? `推送到${t.title}（复制给 Agent）` : `推送到${t.title}`}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {feishuURL && (
                <Button tone="ghost" onClick={() => void api.openExternal(feishuURL)} title="在飞书打开">
                  <Icon name="external" size={13} /> 飞书
                </Button>
              )}
            </>
          )}
          <Button tone="ghost" onClick={() => { setRenameText(doc.meta.title); setRenaming(true) }}>重命名</Button>
          <Button tone="ghost" onClick={() => api.openPath(`docs/${doc.meta.id}`).then((err) => { if (err) onToast('打开失败：' + err) })} title="打开文档文件夹">
            <Icon name="folder" size={13} />
          </Button>
          <Button tone="danger" onClick={onDelete}>{ready ? '删除' : '取消等待'}</Button>
        </div>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void addImageFile(f); e.target.value = '' }}
      />
      <div className="doc-detail-body">
        {!ready ? (
          <WaitingPane
            what="文档"
            path={`docs/${doc.meta.id}/doc.md`}
            waited={waited}
            timedOut={timedOut}
            promptText={doc.promptText}
            onRemove={onDelete}
          />
        ) : sourceMode ? (
          <textarea
            className="md-editor doc-md-editor"
            value={draft}
            spellCheck={false}
            onChange={(e) => {
              setDraft(e.target.value)
              void persist(e.target.value, { silent: true })
            }}
            onBlur={() => { if (draftRef.current !== savedRef.current) void persist(draftRef.current, { silent: true }) }}
            onPaste={(e) => {
              const files = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'))
              if (!files.length) return
              e.preventDefault()
              void addImageFile(files[0])
            }}
            placeholder="在这里直接写 Markdown，第一行用 # 标题"
          />
        ) : (
          <LiveDocEditor
            docId={doc.meta.id}
            markdown={draft}
            dark={dark}
            insert={insert}
            onChange={(md) => {
              setDraft(md)
              void persist(md, { silent: true })
            }}
            onImageError={(err) => onToast('插入图片失败：' + errText(err))}
          />
        )}
      </div>
    </div>
  )
}

// MARK: 块编辑器 iframe：srcdoc + parent.postMessage

function LiveDocEditor({ docId, markdown, dark, insert, onChange, onImageError }: {
  docId: string
  markdown: string
  dark: boolean
  insert: { id: number; markdown: string } | null
  onChange: (markdown: string) => void
  onImageError: (err: unknown) => void
}) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [html, setHtml] = useState(() => buildDocEditorHtml(markdown, { docId, dark }))
  const loadedRef = useRef(normalizeMarkdown(markdown))
  const emittedRef = useRef<string | null>(null)
  const lastInsertRef = useRef(0)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const onImageErrorRef = useRef(onImageError)
  onImageErrorRef.current = onImageError

  // 只有外部内容真的变了才重载，编辑器自己发出来的内容不重载，光标不会跳
  useEffect(() => {
    const n = normalizeMarkdown(markdown)
    if (n === loadedRef.current || n === emittedRef.current) return
    loadedRef.current = n
    emittedRef.current = null
    setHtml(buildDocEditorHtml(markdown, { docId, dark }))
  }, [markdown, docId, dark])

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const onMessage = (e: MessageEvent) => {
      const data = e.data as { source?: string; type?: string; markdown?: string; token?: string; dataUrl?: string; name?: string }
      // 编辑器是 sandbox="allow-scripts" 的 srcdoc，OOPIF 下 e.source 是代理窗口，不能靠它比对，只认消息里的 source
      if (data?.source !== 'sd-doc') return
      if (data.type === 'edit' && typeof data.markdown === 'string') {
        emittedRef.current = normalizeMarkdown(data.markdown)
        onChangeRef.current(data.markdown)
      }
      if (data.type === 'image-request' && data.token && data.dataUrl) {
        void api.addDocImage(docId, data.dataUrl, data.name).then((rel) => {
          frame.contentWindow?.postMessage({
            source: 'sd-doc-parent',
            type: 'image-insert',
            token: data.token,
            markdown: `![截图](${rel})`
          }, '*')
        }).catch((err) => onImageErrorRef.current(err))
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [docId])

  useEffect(() => {
    if (!insert || insert.id === lastInsertRef.current) return
    lastInsertRef.current = insert.id
    frameRef.current?.contentWindow?.postMessage({ source: 'sd-doc-parent', type: 'insert', markdown: insert.markdown }, '*')
  }, [insert])

  return (
    <iframe
      ref={frameRef}
      className="doc-live-frame"
      title="文档编辑器"
      sandbox="allow-scripts allow-same-origin allow-modals allow-popups"
      srcDoc={html}
    />
  )
}

function WaitingPane({ what, path, waited, timedOut, promptText, onRemove }: {
  what: string
  path: string
  waited: number
  timedOut: boolean
  promptText: string
  onRemove: () => void
}) {
  return (
    <div className="doc-waiting">
      <div className="waiting-head">
        <div className="waiting-title">{timedOut ? `${what}写入超时` : `等待 Agent 写入${what}`}</div>
        <div className="waiting-sub">
          {timedOut
            ? `已经等了 ${elapsedText(waited)}，可能 Agent 没写或路径不对。可以重新复制提示词，或者取消等待并移除。`
            : `已等待 ${elapsedText(waited)}，写好后会自动出现在这里。`}
        </div>
      </div>
      <code className="doc-waiting-path">{path}</code>
      <div className="waiting-actions">
        {promptText ? <CopyButton text={promptText} label={timedOut ? '重新复制提示词' : '复制提示词'} /> : null}
        <Button tone="ghost" onClick={onRemove}>{timedOut ? '移除' : '取消等待并移除'}</Button>
      </div>
      <div className="hint-line">提示词里已经写清模板、写作范围和保存路径，Agent 写完保存即可。</div>
    </div>
  )
}

// MARK: 新建文档

function NewDoc({ templates, prototypes, seedTemplateSlug, onImport, onPaywall, onCreated }: {
  templates: TemplateItem[]
  prototypes: ProtoItem[]
  seedTemplateSlug?: string
  onImport: () => void
  onPaywall: (trigger: 'doc') => void
  onCreated: (doc: DocItem) => void
}) {
  const readyTemplates = templates.filter((t) => t.isReady)
  const readyProtos = prototypes.filter((p) => p.hasHTML)
  const [title, setTitle] = useState('')
  const [templateSlug, setTemplateSlug] = useState(seedTemplateSlug || '')
  const [prototypeId, setPrototypeId] = useState('')
  const [scope, setScope] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!templateSlug && readyTemplates[0]) setTemplateSlug(readyTemplates[0].slug)
  }, [readyTemplates.map((t) => t.slug).join(','), templateSlug])

  useEffect(() => {
    if (seedTemplateSlug && readyTemplates.some((t) => t.slug === seedTemplateSlug)) setTemplateSlug(seedTemplateSlug)
  }, [seedTemplateSlug, readyTemplates.map((t) => t.slug).join(',')])

  const template = readyTemplates.find((t) => t.slug === templateSlug)
  const proto = readyProtos.find((p) => p.meta.id === prototypeId)
  const autoTitle = autoDocTitle(scope, proto?.meta.title, template?.name)

  async function create() {
    if (!template) { toast('先选一个模板'); return }
    const cleanScope = scope.trim()
    if (!prototypeId && !cleanScope) { toast('选一个设计，或者写一句要写的范围'); return }
    void api.track('btn.doc.create')
    setBusy(true)
    try {
      const doc = await api.createDoc({
        title: title.trim() || undefined,
        templateSlug: template.slug,
        prototypeId: prototypeId || undefined,
        scope: cleanScope
      })
      void api.track('feat.doc.create')
      try { await api.copy(doc.promptText) } catch {}
      toast('已创建文档，提示词已复制；写好后会自动出现')
      onCreated(doc)
      setTitle('')
      setScope('')
      setPrototypeId('')
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (msg.includes('PAYWALL_REQUIRED')) onPaywall('doc')
      else toast('创建文档失败：' + errText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="form form-wide docs-new-form">
      <div className="flow-head">
        <div>
          <h2>新建文档</h2>
          <div className="hint-line">选模板和设计，把提示词交给 Agent；也可以只写范围，让 Agent 按模板起草。</div>
        </div>
        <Button tone="ghost" onClick={onImport} title="Markdown 直接存成一份文档，也可以把文件拖进来">
          <Icon name="arrowDown" size={13} /> 导入本地文件
        </Button>
      </div>

      <div className="field">
        <label className="label">文档标题（留空自动起名）</label>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)}
          placeholder={autoTitle ? `留空会用「${autoTitle}」` : '留空时按写作范围第一句自动起名'} />
      </div>

      <div className="field">
        <label className="label">文档模板</label>
        {readyTemplates.length === 0 ? (
          <div className="inline-note">还没有可用的模板，先去「模板管理」新建或提取一个。</div>
        ) : (
          <div className="pick-grid">
            {readyTemplates.map((tpl) => {
              const on = tpl.slug === templateSlug
              return (
                <button key={tpl.slug} type="button" className={'pick-card card' + (on ? ' on' : '')} onClick={() => setTemplateSlug(tpl.slug)}>
                  <div className="pick-card-head">
                    <span className="pick-card-title">{tpl.name}</span>
                    {on && <span className="pick-check"><Icon name="check" size={11} /></span>}
                  </div>
                  <div className="pick-card-sub">{tpl.summary || tpl.description || '需求文档模板'}</div>
                  <div className="pick-card-foot"><span className="tag">{tpl.isBuiltIn ? '内置模板' : '我的模板'}</span></div>
                </button>
              )
            })}
          </div>
        )}
      </div>

      <div className="field">
        <label className="label">关联设计（可选，只列已经写好页面的）</label>
        <div className="pick-grid proto-pick-grid">
          <button type="button" className={'pick-card card' + (prototypeId === '' ? ' on' : '')} onClick={() => setPrototypeId('')}>
            <div className="pick-card-head">
              <span className="pick-card-title">不关联设计</span>
              {prototypeId === '' && <span className="pick-check"><Icon name="check" size={11} /></span>}
            </div>
            <div className="pick-card-sub">这时必须写一句写作范围，否则不知道写什么</div>
          </button>
          {readyProtos.map((p) => {
            const on = p.meta.id === prototypeId
            return (
              <button key={p.meta.id} type="button" className={'pick-card card' + (on ? ' on' : '')} onClick={() => setPrototypeId(p.meta.id)}>
                <div className="pick-card-head">
                  <span className="pick-card-title">{p.meta.title}</span>
                  {on && <span className="pick-check"><Icon name="check" size={11} /></span>}
                </div>
                <div className="pick-card-foot"><PlatformBadge platform={p.meta.platform} /><span className="tag">已有页面</span></div>
              </button>
            )
          })}
        </div>
        {readyProtos.length === 0 && <div className="hint-line">还没有写好页面的设计；不选设计时，写清楚这份文档要覆盖哪些功能。</div>}
      </div>

      <div className="field">
        <label className="label">写作范围</label>
        <textarea className="textarea" value={scope} onChange={(e) => setScope(e.target.value)}
          placeholder={prototypeId ? '不写就按设计新增的内容来写；也可以只写重点，例如：只写积分规则和权益领取流程' : '写清楚这份文档要覆盖哪些功能，例如：会员中心改版，包括等级、积分和权益三块。'} />
      </div>

      <div className="form-actions">
        <Button tone="primary" onClick={() => void create()} disabled={busy}>
          {busy ? '正在创建' : '创建并复制提示词'}
        </Button>
      </div>
      <div className="hint-line">创建后把提示词交给 Agent，文档写入 doc.md 后会自动出现并选中。</div>
    </div>
  )
}

// MARK: 新建模板（从素材提取，不需要 AI Key）

const DEFAULT_TEMPLATE_BODY = '# {需求名称}\n\n## 背景与目标\n\n> 填写说明：为什么要做，现在的问题是什么。\n\n## 需求范围\n\n## 功能需求\n\n## 待确认问题\n'

function NewTemplate({ onCancel, onCreated }: {
  onCancel: () => void
  onCreated: (tpl: TemplateItem) => void
}) {
  const [source, setSource] = useState('')
  const [name, setName] = useState('')
  const [manual, setManual] = useState(false)
  const [manualName, setManualName] = useState('')
  const [manualSummary, setManualSummary] = useState('')
  const [manualBody, setManualBody] = useState(DEFAULT_TEMPLATE_BODY)
  const [busy, setBusy] = useState(false)

  function sourceKind(): 'text' | 'link' | 'file' {
    const value = source.trim()
    if (!value.includes('\n') && /^https?:\/\//i.test(value)) return 'link'
    if (!value.includes('\n') && (/^[A-Za-z]:[\\/]/.test(value) || /^\/(Users|home|tmp|var)\//.test(value))) return 'file'
    return 'text'
  }

  async function pickFile() {
    try {
      const file = await api.pickTemplateSource()
      if (file) setSource(file)
    } catch (err) {
      toast('选择文件失败：' + errText(err))
    }
  }

  async function createSlot() {
    if (!source.trim()) { toast('先粘贴文档内容、链接，或选一个文件'); return }
    setBusy(true)
    try {
      const tpl = await api.createTemplateSlot({ name: name.trim() || undefined, kind: sourceKind(), value: source.trim() })
      const prompt = await api.templatePrompt(tpl.slug)
      try { await api.copy(prompt) } catch {}
      void api.track('feat.template.create')
      toast('已复制提示词，粘贴给 Agent，提取好后模板会自动出现')
      onCreated(tpl)
      setSource('')
      setName('')
    } catch (err) {
      toast('新建模板失败：' + errText(err))
    } finally {
      setBusy(false)
    }
  }

  async function createManual() {
    if (!manualName.trim()) { toast('先填模板名称'); return }
    setBusy(true)
    try {
      const tpl = await api.createTemplate({ name: manualName.trim(), description: manualSummary.trim(), body: manualBody })
      void api.track('feat.template.create')
      toast('已保存自定义模板')
      onCreated(tpl)
    } catch (err) {
      toast('保存模板失败：' + errText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="docs-form-pane">
      <div className="doc-detail-head">
        <div className="doc-detail-title-wrap">
          <div className="doc-detail-title">新建模板</div>
          <div className="doc-detail-sub">从一篇写得好的需求文档、文章链接或文件里提取结构，复制提示词给 Agent 即可，不需要 AI Key</div>
        </div>
        <div className="doc-detail-actions">
          <Button tone="ghost" onClick={() => setManual((v) => !v)}>{manual ? '从素材提取' : '手写模板'}</Button>
          <Button tone="ghost" onClick={onCancel}>取消</Button>
        </div>
      </div>
      <div className="doc-detail-body is-form-body">
        {manual ? (
          <div className="form">
            <div className="form-row-2">
              <div className="field">
                <label className="label">模板名称</label>
                <input className="input" value={manualName} onChange={(e) => setManualName(e.target.value)} placeholder="比如：增长实验 PRD" />
              </div>
              <div className="field">
                <label className="label">一句话说明</label>
                <input className="input" value={manualSummary} onChange={(e) => setManualSummary(e.target.value)} placeholder="适合写什么场景的需求" />
              </div>
            </div>
            <div className="field">
              <label className="label">模板正文（Markdown）</label>
              <textarea className="textarea doc-manual-body" value={manualBody} onChange={(e) => setManualBody(e.target.value)} spellCheck={false} />
            </div>
            <div className="form-actions">
              <Button tone="primary" disabled={busy} onClick={() => void createManual()}>{busy ? '保存中…' : '保存为自定义模板'}</Button>
            </div>
          </div>
        ) : (
          <div className="form">
            <div className="field">
              <label className="label">素材</label>
              <textarea className="textarea doc-source-input" value={source} onChange={(e) => setSource(e.target.value)}
                placeholder="粘贴一篇写得好的需求文档、文章链接，或本地文件路径，提取成可复用的模板。" />
              <div className="form-actions">
                <Button tone="ghost" onClick={() => void pickFile()}><Icon name="doc" size={13} /> 选择文件</Button>
                <span className="hint-line">支持 Markdown、TXT、HTML；交给 Agent 时 PDF、Word 也行</span>
              </div>
            </div>
            <div className="field">
              <label className="label">模板名称（可不填，Agent 会起）</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="比如：后台功能 PRD" />
            </div>
            <div className="form-actions">
              <Button tone="primary" disabled={busy} onClick={() => void createSlot()}>{busy ? '创建中…' : '创建并复制提取提示词'}</Button>
            </div>
            <div className="hint-line">创建后把提示词交给 Agent，Agent 写完 template.md 会自动出现在模板列表里。</div>
          </div>
        )}
      </div>
    </div>
  )
}

// MARK: 模板详情：预览、编辑、复制、删除

function TemplateDetail({ template, now, onReload, onUse, onDuplicate, onDelete, onToast }: {
  template: TemplateItem
  now: number
  onReload: () => void
  onUse: () => void
  onDuplicate: () => void
  onDelete: () => void
  onToast: (message: string, action?: { label: string; run: () => void | Promise<void> }) => void
}) {
  const ready = !!template.isReady
  const editable = ready && !template.isBuiltIn
  const [mode, setMode] = useState<'preview' | 'edit'>('preview')
  const [body, setBody] = useState(template.body)
  const [name, setName] = useState(template.name)
  const [summary, setSummary] = useState(template.summary || template.description || '')
  const [saving, setSaving] = useState(false)
  const [promptText, setPromptText] = useState('')
  const bodyRef = useRef(body)
  bodyRef.current = body
  const prevTplRef = useRef({ slug: template.slug, body: template.body, name: template.name, summary: template.summary || template.description || '' })

  // 换模板时整体重置；同一个模板被外部（Agent）写好后安静跟上，不覆盖正在改的内容
  useEffect(() => {
    const prev = prevTplRef.current
    const summary = template.summary || template.description || ''
    if (prev.slug !== template.slug) {
      setBody(template.body)
      setName(template.name)
      setSummary(summary)
      setMode('preview')
    } else {
      setBody((b) => (b === prev.body ? template.body : b))
      setName((n) => (n === prev.name ? template.name : n))
      setSummary((s) => (s === prev.summary ? summary : s))
    }
    prevTplRef.current = { slug: template.slug, body: template.body, name: template.name, summary }
  }, [template.slug, template.body, template.name, template.summary, template.description])

  useEffect(() => {
    if (ready) { setPromptText(''); return }
    api.templatePrompt(template.slug).then(setPromptText).catch(() => setPromptText(''))
  }, [ready, template.slug])

  const dirty = editable && (body !== template.body || name !== template.name || summary !== (template.summary || template.description || ''))
  const previewHtml = useMemo(() => renderMarkdownHtml(ready ? body : template.body), [body, ready, template.body])

  const save = useCallback(async () => {
    if (!editable) return
    const old = { body: template.body, name: template.name, summary: template.summary || template.description || '' }
    setSaving(true)
    try {
      await api.saveTemplate(template.slug, { name, summary, body })
      onReload()
      onToast('已保存模板', {
        label: '撤销',
        run: async () => {
          try {
            await api.saveTemplate(template.slug, old)
            onReload()
            onToast('已恢复模板')
          } catch (err) { onToast('撤销失败：' + errText(err)) }
        }
      })
    } catch (err) {
      onToast('保存失败：' + errText(err))
    } finally {
      setSaving(false)
    }
  }, [body, editable, name, onReload, onToast, summary, template.body, template.description, template.name, template.slug, template.summary])

  useEffect(() => {
    if (!editable || mode !== 'edit') return
    const onKey = (e: KeyboardEvent) => {
      if ((isMac ? e.metaKey : e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void save()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editable, mode, save])

  const waited = Math.max(0, now - (Date.parse(template.updated ?? '') || 0))
  const timedOut = waited > WRITE_TIMEOUT
  const promptPath = `doc-templates/${template.slug}/template.md`

  return (
    <div className="doc-detail">
      <div className="doc-detail-head">
        <div className="doc-detail-title-wrap">
          {editable && mode === 'edit' ? (
            <input className="input doc-tpl-name-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="模板名称" />
          ) : (
            <div className="doc-detail-title">{template.name}</div>
          )}
          <div className="doc-detail-sub">
            {template.isBuiltIn
              ? '内置模板 · 只读，想改就复制一份'
              : (template.summary || template.description || (template.source ? `来源：${template.source}` : '自定义模板'))}
          </div>
        </div>
        <div className="doc-detail-actions">
          {ready && editable && (
            <div className="doc-mode-switch">
              <button type="button" className={mode === 'preview' ? 'on' : ''} onClick={() => setMode('preview')}>预览</button>
              <button type="button" className={mode === 'edit' ? 'on' : ''} onClick={() => setMode('edit')}>编辑</button>
            </div>
          )}
          {dirty && (
            <Button tone="primary" disabled={saving} onClick={() => void save()}>{saving ? '保存中…' : `保存（${MOD}S）`}</Button>
          )}
          {ready && <Button onClick={onDuplicate}>{template.isBuiltIn ? '复制一份来改' : '复制一份'}</Button>}
          {ready && <Button tone="primary" onClick={onUse}>用它写文档</Button>}
          <Button tone="ghost" onClick={() => api.openPath(`doc-templates/${template.slug}`).then((err) => { if (err) onToast('打开失败：' + err) })} title="打开模板文件夹">
            <Icon name="folder" size={13} />
          </Button>
          {!template.isBuiltIn && <Button tone="danger" onClick={onDelete}>删除</Button>}
        </div>
      </div>
      <div className="doc-detail-body">
        {!ready ? (
          <WaitingPane
            what="模板"
            path={promptPath}
            waited={waited}
            timedOut={timedOut}
            promptText={promptText}
            onRemove={onDelete}
          />
        ) : mode === 'edit' && editable ? (
          <div className="doc-template-edit">
            <input className="input" value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="一句话说明适合写什么" />
            <textarea
              className="md-editor doc-md-editor"
              value={body}
              spellCheck={false}
              onChange={(e) => setBody(e.target.value)}
              onBlur={() => { if (bodyRef.current !== template.body) void save() }}
            />
          </div>
        ) : (
          <div className="doc-preview markdown" dangerouslySetInnerHTML={{ __html: previewHtml }} />
        )}
      </div>
    </div>
  )
}
