import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Platform, StyleCard } from '@shared/types'
import { api } from '../api'
import { stylePrompt } from '../lib/designMd'
import { Drawer } from '../components/Drawer'
import { StyleGallery } from '../components/StyleGallery'
import { showPaywall } from '../components/PaywallModal'
import { Button, Empty, Icon, PlatformBadge, Search, Tabs, toast, toastUndoDelete } from '../components/ui'

export type StyleMode = 'extract' | 'mine'

const PLATFORMS: Array<{ value: Platform; label: string }> = [
  { value: 'web', label: '网页/PPT' },
  { value: 'app', label: 'APP' },
  { value: 'miniapp', label: '小程序' }
]

/** DESIGN.md 校验结果：主进程 designlint 的 findings 子集，界面只展示错误和警告 */
interface LintFindingView {
  code?: string
  message: string
  path?: string
  line?: number
}

interface LintReportView {
  errors: LintFindingView[]
  warnings: LintFindingView[]
  infos?: LintFindingView[]
}

/**
 * 主进程的 lint 接口。等接线代理在 index.ts / preload / api.ts 补上就能用：
 * - ipcMain.handle('styles:lint', (_e, md: string) => validateDesignMD(md))
 * - preload：lintDesignMD: (md) => ipcRenderer.invoke('styles:lint', md)
 * - api.ts：lintDesignMD(md: string): Promise<LintReportView>
 * 没接之前退回已保存的计数，保存时也会拿到主进程返回的逐条结果。
 */
type LintProbe = (designMD: string) => Promise<LintReportView>
const lintProbe = (api as unknown as { lintDesignMD?: LintProbe }).lintDesignMD

function readLintResult(card: StyleCard): LintReportView | null {
  const candidate = (card as unknown as { lint?: LintReportView }).lint
  if (!candidate || !Array.isArray(candidate.errors) || !Array.isArray(candidate.warnings)) return null
  return candidate
}

function lintSummary(errors: number, warnings: number): string {
  if (errors > 0) return `${errors} 个错误`
  if (warnings > 0) return `${warnings} 条建议`
  return '通过校验'
}

function LintBadge({ errors, warnings, open, onToggle }: {
  errors: number
  warnings: number
  open: boolean
  onToggle: () => void
}) {
  const tone = errors > 0 ? 'is-error' : warnings > 0 ? 'is-warn' : 'is-ok'
  return (
    <button className={`lint-badge ${tone}${open ? ' is-open' : ''}`} onClick={onToggle} title="查看 DESIGN.md 校验结果">
      <span className="lint-badge-dot" />
      <span>{lintSummary(errors, warnings)}</span>
      <Icon name={open ? 'chevronDown' : 'chevronRight'} size={11} />
    </button>
  )
}

function LintPopover({ errors, warnings, findings, onRefresh, probing }: {
  errors: number
  warnings: number
  findings: LintReportView | null
  onRefresh: () => void
  probing: boolean
}) {
  const items: Array<LintFindingView & { severity: 'error' | 'warning' }> = findings
    ? [
      ...findings.errors.map((item) => ({ ...item, severity: 'error' as const })),
      ...findings.warnings.map((item) => ({ ...item, severity: 'warning' as const }))
    ]
    : []
  return (
    <div className="lint-popover">
      <div className="lint-popover-head">
        <span>{errors > 0 ? `${errors} 个错误` : '没有错误'}</span>
        <span className="lint-popover-sep">·</span>
        <span>{warnings > 0 ? `${warnings} 条建议` : '没有建议'}</span>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
          {probing && <span className="hint-line">校验中…</span>}
          <Button tone="ghost" className="sm" onClick={onRefresh} disabled={probing}>重新校验</Button>
        </div>
      </div>
      {items.length > 0 ? (
        <div className="lint-list">
          {items.map((item, index) => (
            <div key={`${item.code ?? 'item'}-${index}`} className={'lint-item ' + (item.severity === 'error' ? 'is-error' : 'is-warn')}>
              <div className="lint-item-msg">{item.message}</div>
              {(item.path || item.line) && (
                <div className="lint-item-path">
                  {item.path}{item.line ? ` · 第 ${item.line} 行` : ''}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="lint-empty">
          {errors + warnings === 0
            ? '这份 DESIGN.md 通过了全部规范检查。'
            : '逐条结果由主进程返回。保存一次后会显示完整列表。'}
        </div>
      )}
    </div>
  )
}

/** 复制给 Agent：内置卡需要 Pro，自建卡直接复制 */
function CopyAgentButton({ card, root }: { card: StyleCard; root: string }) {
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)

  async function copy() {
    if (busy) return
    setBusy(true)
    try {
      if (card.meta.isBuiltIn) {
        const state = await api.licenseState()
        if (!state.isPro) {
          showPaywall('copyStyle')
          return
        }
      }
      await api.copy(stylePrompt(card, root))
      void api.track('btn.myStyle.copyAgent')
      void api.track('feat.copyAgent')
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      toast('复制失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  return <Button tone="primary" disabled={busy} onClick={() => void copy()}>{copied ? '已复制' : '复制给 Agent'}</Button>
}

export function StylesWorkspace({ mode, setMode, styles, favorites, onToggleFavorite, onStylesChanged }: {
  mode: StyleMode
  setMode: (m: StyleMode) => void
  styles: StyleCard[]
  favorites: string[]
  onToggleFavorite: (slug: string) => void
  onStylesChanged: () => void
}) {
  const [urlInput, setUrlInput] = useState('')
  const [extractPlatform, setExtractPlatform] = useState<Platform>('web')
  const [dragging, setDragging] = useState(false)
  const [search, setSearch] = useState('')
  const [platform, setPlatform] = useState('all')
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null)
  const [drawerTab, setDrawerTab] = useState<'preview' | 'edit'>('preview')
  const [draftMD, setDraftMD] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [renameText, setRenameText] = useState('')
  const [saving, setSaving] = useState(false)
  const [root, setRoot] = useState('')
  const [lintOpen, setLintOpen] = useState(false)
  const [savedLint, setSavedLint] = useState<LintReportView | null>(null)
  const [draftLint, setDraftLint] = useState<LintReportView | null>(null)
  const [probing, setProbing] = useState(false)

  useEffect(() => { api.boot().then((info) => setRoot(info.root)).catch(() => {}) }, [])

  useEffect(() => {
    return api.onStyleExtracted((card) => {
      void api.track('feat.style.extract')
      onStylesChanged()
      setMode('mine')
      setSelectedSlug(card.meta.slug)
      setDrawerTab('edit')
      setDraftMD(card.designMD)
      setSavedLint(readLintResult(card))
      setDraftLint(null)
      toast(`已提取风格：${card.meta.name}`)
    })
  }, [onStylesChanged, setMode])

  const myStyles = useMemo(() => {
    return styles.filter((s) => !s.meta.isBuiltIn || favorites.includes(s.meta.slug))
  }, [styles, favorites])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return myStyles.filter((card) => {
      if (platform !== 'all' && card.meta.platform !== platform) return false
      if (!q) return true
      return `${card.meta.name} ${card.meta.subtitle} ${card.meta.sourceName} ${card.meta.tags.join(' ')}`.toLowerCase().includes(q)
    })
  }, [myStyles, platform, search])

  const selected = useMemo(() => styles.find((s) => s.meta.slug === selectedSlug) ?? null, [styles, selectedSlug])
  const dirty = !!selected && draftMD !== selected.designMD

  const selectedRef = useRef<StyleCard | null>(null)
  const draftRef = useRef('')
  const savingRef = useRef(false)
  const mountedRef = useRef(true)
  selectedRef.current = selected
  draftRef.current = draftMD
  savingRef.current = saving

  useEffect(() => () => { mountedRef.current = false }, [])

  useEffect(() => {
    if (!selected) return
    setDraftMD(selected.designMD)
    setRenameText(selected.meta.name)
    setRenaming(false)
    setDraftLint(null)
    setSavedLint(null)
    setLintOpen(false)
  }, [selected?.meta.slug])

  // 有主进程 lint 接口时，边写边校验；没有接口就退回保存后返回的结果
  useEffect(() => {
    if (!lintProbe || !selected || !dirty) {
      setDraftLint(null)
      return
    }
    let alive = true
    const timer = window.setTimeout(() => {
      setProbing(true)
      lintProbe(draftMD)
        .then((report) => { if (alive) setDraftLint(report) })
        .catch(() => {})
        .finally(() => { if (alive) setProbing(false) })
    }, 400)
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [draftMD, dirty, selected?.meta.slug, selected])

  const lintCounts = useMemo(() => {
    if (draftLint) return { errors: draftLint.errors.length, warnings: draftLint.warnings.length }
    if (savedLint) return { errors: savedLint.errors.length, warnings: savedLint.warnings.length }
    return { errors: selected?.meta.lintErrors ?? 0, warnings: selected?.meta.lintWarnings ?? 0 }
  }, [draftLint, savedLint, selected?.meta.lintErrors, selected?.meta.lintWarnings])

  const lintFindings = draftLint ?? savedLint

  function openBrowser() {
    void api.track('btn.extract.web')
    void api.extractStyleBrowser(urlInput.trim() || 'https://linear.app/')
  }

  async function pickFile(kind: 'image' | 'html') {
    void api.track(kind === 'html' ? 'btn.extract.html' : 'btn.extract.image')
    try {
      const card = await api.extractStyleFile(kind, extractPlatform)
      if (!card) return
      void api.track('feat.style.extract')
      onStylesChanged()
      setMode('mine')
      setSelectedSlug(card.meta.slug)
      setDrawerTab('edit')
      setDraftMD(card.designMD)
      setSavedLint(readLintResult(card))
      toast(`已创建风格卡：${card.meta.name}`)
    } catch (err) {
      toast('提取失败：' + (err instanceof Error ? err.message : String(err)))
    }
  }

  async function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files[0]
    if (!file) return
    const fp = api.getFilePath(file)
    if (!fp) return
    void api.track(/\.html?$/i.test(fp) ? 'btn.extract.html' : 'btn.extract.image')
    try {
      const card = await api.extractStylePath(fp, extractPlatform)
      void api.track('feat.style.extract')
      onStylesChanged()
      setMode('mine')
      setSelectedSlug(card.meta.slug)
      setDrawerTab('edit')
      setDraftMD(card.designMD)
      setSavedLint(readLintResult(card))
      toast(`已创建风格卡：${card.meta.name}`)
    } catch (err) {
      toast('提取失败：' + (err instanceof Error ? err.message : String(err)))
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLDivElement>) {
    const items = [...e.clipboardData.items]
    const imgItem = items.find((it) => it.type.startsWith('image/'))
    if (!imgItem) return
    const file = imgItem.getAsFile()
    if (!file) return
    e.preventDefault()
    void api.track('btn.extract.image')
    const reader = new FileReader()
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return
      try {
        const card = await api.extractStyleDataUrl({
          title: '剪贴板截图风格',
          platform: extractPlatform,
          shotDataUrl: reader.result
        })
        void api.track('feat.style.extract')
        onStylesChanged()
        setMode('mine')
        setSelectedSlug(card.meta.slug)
        setDrawerTab('edit')
        setDraftMD(card.designMD)
        setSavedLint(readLintResult(card))
        toast('已从剪贴板截图创建风格卡')
      } catch (err) {
        toast('提取失败：' + (err instanceof Error ? err.message : String(err)))
      }
    }
    reader.readAsDataURL(file)
  }

  async function saveDraft() {
    const card = selectedRef.current
    if (!card) return
    const draft = draftRef.current
    setSaving(true)
    try {
      const result = await api.updateStyleMD(card.meta.slug, draft)
      const lint = readLintResult(result)
      setSavedLint(lint)
      setDraftLint(null)
      onStylesChanged()
      if (!lint) {
        toast('已保存 DESIGN.md')
      } else if (lint.errors.length > 0) {
        setLintOpen(true)
        toast(`已保存，发现 ${lint.errors.length} 个规范错误，点校验徽标查看`)
      } else if (lint.warnings.length > 0) {
        toast(`已保存，${lint.warnings.length} 条建议`)
      } else {
        toast('已保存并通过 DESIGN.md 校验')
      }
    } catch (err) {
      toast('保存失败：' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setSaving(false)
    }
  }

  /** 切走或关闭前自动保存，参考原生 autoSaveDraft：可撤销，不打断 */
  const flushDraft = useCallback(async (card: StyleCard | null, draft: string, options?: { manual?: boolean }) => {
    if (!card) return
    if (draft === card.designMD) return
    if (savingRef.current) return
    const previous = card.designMD
    try {
      savingRef.current = true
      if (mountedRef.current) setSaving(true)
      const result = await api.updateStyleMD(card.meta.slug, draft)
      const lint = readLintResult(result)
      if (mountedRef.current && selectedRef.current?.meta.slug === card.meta.slug) {
        setSavedLint(lint)
        setDraftLint(null)
      }
      onStylesChanged()
      toast(`已自动保存「${card.meta.name}」的修改`, {
        label: '撤销',
        run: async () => {
          await api.updateStyleMD(card.meta.slug, previous)
          onStylesChanged()
        }
      })
    } catch (err) {
      if (mountedRef.current && !options?.manual) {
        toast('自动保存失败：' + (err instanceof Error ? err.message : String(err)))
      }
    } finally {
      savingRef.current = false
      if (mountedRef.current) setSaving(false)
    }
  }, [onStylesChanged])

  const flushRef = useRef(flushDraft)
  flushRef.current = flushDraft

  // 切到别的页面会把整个风格页卸载，离开前把草稿存好
  useEffect(() => () => {
    const card = selectedRef.current
    if (card) void flushRef.current(card, draftRef.current)
  }, [])

  function closeDrawer() {
    const card = selectedRef.current
    if (card) void flushDraft(card, draftRef.current)
    setSelectedSlug(null)
  }

  function openCard(card: StyleCard, nextTab: 'preview' | 'edit' = 'preview') {
    const previous = selectedRef.current
    if (previous && previous.meta.slug !== card.meta.slug) void flushDraft(previous, draftRef.current)
    setSelectedSlug(card.meta.slug)
    setDrawerTab(nextTab)
  }

  async function commitRename() {
    if (!selected || !renameText.trim()) { setRenaming(false); return }
    try {
      await api.renameStyle(selected.meta.slug, renameText.trim())
      setRenaming(false)
      onStylesChanged()
      toast('已重命名，DESIGN.md 里的 name 与标题同步更新')
    } catch (err) {
      toast('重命名失败：' + (err instanceof Error ? err.message : String(err)))
    }
  }

  async function handleDelete(card: StyleCard) {
    try {
      const token = await api.deleteStyle(card.meta.slug)
      onStylesChanged()
      if (selectedSlug === card.meta.slug) setSelectedSlug(null)
      toastUndoDelete('已删除自定义风格', token, onStylesChanged)
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <>
      {mode === 'mine' ? (
        <header className="topbar">
          <Tabs
            items={[
              { value: 'all', title: '全部' },
              { value: 'web', title: '网页/PPT' },
              { value: 'app', title: 'APP' },
              { value: 'miniapp', title: '小程序' }
            ]}
            value={platform}
            onChange={setPlatform}
          />
          <div className="trailing">
            <Search value={search} onChange={setSearch} placeholder="搜索我的风格…" />
          </div>
        </header>
      ) : <header className="topbar is-strip" />}

      <div className="content" onPaste={mode === 'extract' ? handlePaste : undefined}>
        {mode === 'extract' ? (
          <div
            className="form form-wide"
            onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
          >
            <div className="fork-hero">
              <h2>把喜欢的设计变成风格 Skill</h2>
              <p className="hint-line">只提炼配色、字体、圆角与组件规则，保存为标准 DESIGN.md 风格卡供任意 Agent 复用。</p>
            </div>

            <div className="fork-source-box card">
              <div className="label">从网页提取</div>
              <div className="fork-url-row">
                <div className="fork-url-input">
                  <Icon name="globe" size={14} />
                  <input
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') openBrowser() }}
                    placeholder="粘贴网址，比如 https://linear.app（支持需要登录的页面）"
                  />
                </div>
                <Button tone="primary" onClick={openBrowser}>打开并提取</Button>
              </div>
              <div className="hint-line">会在内置浏览器里打开，先登录或滚动到目标页面，再点顶部「提取这一页风格」即可自动采样生成 DESIGN.md。</div>
            </div>

            <div className="field">
              <label className="label">文件/截图提取目标平台</label>
              <div className="seg-pills" style={{ maxWidth: 340 }}>
                {PLATFORMS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    className={'seg-pill' + (extractPlatform === p.value ? ' on' : '')}
                    onClick={() => setExtractPlatform(p.value)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-row-2">
              <button type="button" className="extract-tile card hoverable" onClick={() => void pickFile('image')}>
                <Icon name="image" size={18} />
                <strong>从截图提取</strong>
                <span>选择图片，或直接按 Ctrl+V 粘贴剪贴板截图</span>
              </button>
              <button type="button" className="extract-tile card hoverable" onClick={() => void pickFile('html')}>
                <Icon name="code" size={18} />
                <strong>从 HTML 提取</strong>
                <span>选择本地 HTML 文件，自动扫描色板与字体并保留源码</span>
              </button>
            </div>

            <div className={'drop-banner' + (dragging ? ' is-drop-active' : '')}>
              {dragging ? '松手就开始提取风格' : '也可以把 PNG/JPG 截图或 HTML 文件直接拖到这里'}
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <Empty title="我的风格还是空的" hint="去「提取风格」采一个网页，或在素材库「风格库」里收藏喜欢的风格卡" />
        ) : (
          <StyleGallery cards={filtered} favorites={favorites} onOpen={(card) => openCard(card, 'preview')} />
        )}
      </div>

      <Drawer
        full
        backLabel="我的风格"
        open={!!selected}
        onClose={closeDrawer}
        title={selected ? (
          renaming ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                className="input"
                style={{ height: 28, padding: '0 8px', width: 220 }}
                value={renameText}
                onChange={(e) => setRenameText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') void commitRename(); if (e.key === 'Escape') setRenaming(false) }}
                autoFocus
              />
              <Button tone="primary" className="sm" onClick={() => void commitRename()}>保存</Button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="dot" style={{ background: selected.meta.palette[0] ?? '#888', width: 10, height: 10, borderRadius: 10 }} />
              {selected.meta.name}
              <PlatformBadge platform={selected.meta.platform} />
              {dirty && <span className="badge">未保存</span>}
            </div>
          )
        ) : ''}
        actions={selected && (
          <>
            <Tabs
              items={[{ value: 'preview', title: '示例页面' }, { value: 'edit', title: '编辑 DESIGN.md' }]}
              value={drawerTab}
              onChange={(v) => setDrawerTab(v as 'preview' | 'edit')}
            />
            {drawerTab === 'edit' && (
              <>
                <LintBadge
                  errors={lintCounts.errors}
                  warnings={lintCounts.warnings}
                  open={lintOpen}
                  onToggle={() => setLintOpen((value) => !value)}
                />
                {dirty && <Button tone="ghost" onClick={() => { setDraftMD(selected.designMD); setDraftLint(null) }}>还原</Button>}
                <Button tone="primary" disabled={saving || !dirty} onClick={() => void saveDraft()}>
                  {saving ? '保存中…' : '保存'}
                </Button>
              </>
            )}
            <Button tone="ghost" onClick={() => setRenaming(true)}>重命名</Button>
            {selected.meta.isBuiltIn ? (
              <Button tone="ghost" onClick={() => onToggleFavorite(selected.meta.slug)}>
                {favorites.includes(selected.meta.slug) ? '取消收藏' : '收藏'}
              </Button>
            ) : (
              <Button tone="danger" onClick={() => void handleDelete(selected)}>删除</Button>
            )}
            <Button tone="ghost" onClick={() => api.openPath(`styles/${selected.meta.slug}`)}>打开文件夹</Button>
            <CopyAgentButton card={selected} root={root} />
          </>
        )}
      >
        {selected && (drawerTab === 'preview' ? (
          selected.displayUrl
            ? <iframe className="iframe-frame" src={selected.displayUrl} title={selected.meta.name} />
            : <div className="empty"><div className="empty-title">这张卡没有示例页面</div></div>
        ) : (
          <div className="md-edit">
            {lintOpen && (
              <LintPopover
                errors={lintCounts.errors}
                warnings={lintCounts.warnings}
                findings={lintFindings}
                probing={probing}
                onRefresh={() => {
                  if (!lintProbe) { toast('校验接口还没接好，先保存一次看结果'); return }
                  setProbing(true)
                  lintProbe(draftMD)
                    .then((report) => setDraftLint(report))
                    .catch(() => toast('校验失败，请重试'))
                    .finally(() => setProbing(false))
                }}
              />
            )}
            <div className="md-edit-hint hint-line">
              保存后主进程会用 designlint 重新校验，结果写回 meta 的 lintErrors / lintWarnings；切走或关闭前会自动保存草稿。
            </div>
            <textarea
              className="md-editor"
              value={draftMD}
              onChange={(e) => setDraftMD(e.target.value)}
              spellCheck={false}
            />
          </div>
        ))}
      </Drawer>
    </>
  )
}
