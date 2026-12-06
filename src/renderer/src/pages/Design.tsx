import React, { useEffect, useMemo, useRef, useState } from 'react'
import type { ForkSourceInput, Platform, ProtoItem, StyleCard } from '@shared/types'
import { api } from '../api'
import { useAsync, platformTitle, relativeTime } from '../hooks'
import { parseStyle } from '../lib/designMd'
import { Drawer } from '../components/Drawer'
import { Button, CopyButton, Empty, Icon, PlatformBadge, Search, Tabs, toast } from '../components/ui'

export type DesignMode = 'mine' | 'new' | 'fork'

const PLATFORMS: Array<{ value: Platform; label: string }> = [
  { value: 'web', label: '网页/PPT' },
  { value: 'app', label: 'APP' },
  { value: 'miniapp', label: '小程序' }
]

const EXAMPLE_PROMPTS: Array<{ label: string; platform: Platform; prompt: string }> = [
  {
    label: '中台权限配置',
    platform: 'web',
    prompt: '做一个企业 SaaS 成员与角色权限管理页：顶部显示席位使用量与待审批申请数，中间支持按部门和角色筛选员工列表，点击「新建角色」弹出弹窗勾选模块读写权限。'
  },
  {
    label: '门店课程预约',
    platform: 'miniapp',
    prompt: '做一个精品网球馆场地与教练预约小程序首页：顶部选择近 7 天日期，中间按时段展示可约球场卡片与价格，点击时段底部弹出确认预约单。'
  },
  {
    label: 'AI 会议纪要',
    platform: 'app',
    prompt: '做一个移动办公录音纪要 APP 主界面：顶部搜索与未整理提示，中间按「全部 / 待办跟进 / 客户访谈」切换纪要卡片，点开任意卡片查看核心结论与待办勾选列表。'
  }
]

export function DesignPage({ styles, mode, setMode, onPaywall, onUsageChanged }: {
  styles: StyleCard[]
  mode: DesignMode
  setMode: (mode: DesignMode) => void
  onPaywall: (trigger: 'prototype') => void
  onUsageChanged: () => void
}) {
  const { data, reload } = useAsync(api.prototypes)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [fallbackSelected, setFallbackSelected] = useState<ProtoItem | null>(null)
  const [activeFile, setActiveFile] = useState<string>('index.html')
  const [showPrompt, setShowPrompt] = useState(false)
  const [deviceFrame, setDeviceFrame] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [renameText, setRenameText] = useState('')
  const [revision, setRevision] = useState('')
  const [revising, setRevising] = useState(false)
  const [reloadTick, setReloadTick] = useState(0)
  const [search, setSearch] = useState('')

  useEffect(() => {
    return api.onStoreChanged((kind) => {
      if (kind !== 'prototypes') return
      void reload()
      setReloadTick((n) => n + 1)
    })
  }, [reload])

  const selected = useMemo(() => {
    if (!selectedId) return null
    return (data ?? []).find((p) => p.meta.id === selectedId) ?? (fallbackSelected?.meta.id === selectedId ? fallbackSelected : null)
  }, [data, selectedId, fallbackSelected])

  const activePage = useMemo(() => {
    if (!selected) return null
    return selected.pages.find((p) => p.file === activeFile) ?? selected.pages[0] ?? null
  }, [selected, activeFile])

  const iframeSrc = useMemo(() => {
    if (!selected || !selected.hasHTML) return null
    const base = activePage?.url ?? selected.indexUrl
    if (!base) return null
    const stamp = `${selected.meta.updated ?? ''}-${reloadTick}`
    return `${base}?v=${encodeURIComponent(stamp)}`
  }, [selected, activePage, reloadTick])

  const list = (data ?? []).filter((p) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return `${p.meta.title} ${p.meta.id}`.toLowerCase().includes(q)
  })

  function openItem(item: ProtoItem) {
    setSelectedId(item.meta.id)
    setFallbackSelected(item)
    setActiveFile(item.pages[0]?.file ?? 'index.html')
    setShowPrompt(false)
    setDeviceFrame(item.meta.platform !== 'web')
    setRenaming(false)
    setRenameText(item.meta.title)
    setRevision('')
  }

  async function commitRename() {
    if (!selected || !renameText.trim()) { setRenaming(false); return }
    try {
      const updated = await api.renamePrototype(selected.meta.id, renameText.trim())
      setFallbackSelected(updated)
      void reload()
      setRenaming(false)
      toast('已重命名')
    } catch (err) {
      toast('重命名失败：' + (err instanceof Error ? err.message : String(err)))
    }
  }

  async function handleDelete(item: ProtoItem) {
    try {
      await api.deletePrototype(item.meta.id)
      setSelectedId(null)
      setFallbackSelected(null)
      void reload()
      onUsageChanged()
      toast('已删除设计')
    } catch (err) {
      toast('删除失败：' + (err instanceof Error ? err.message : String(err)))
    }
  }

  async function submitRevision() {
    if (!selected) return
    const text = revision.trim()
    if (!text) { toast('先写一句要改什么'); return }
    setRevising(true)
    try {
      const res = await api.revisePrototype(selected.meta.id, text)
      await api.copy(res.prompt)
      setFallbackSelected(res.item)
      setRevision('')
      void reload()
      toast('修改提示词已复制，粘贴给 Agent 即可继续迭代')
    } catch (err) {
      toast('生成修改提示词失败：' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setRevising(false)
    }
  }

  return (
    <>
      <header className="topbar">
        <div className="page-title" style={{ marginRight: 6 }}>设计</div>
        <Tabs
          items={[
            { value: 'new', title: '新建设计' },
            { value: 'fork', title: '复刻页面' },
            { value: 'mine', title: '我的设计', count: (data ?? []).length }
          ]}
          value={mode}
          onChange={(v) => setMode(v as DesignMode)}
        />
        <div className="trailing">
          {mode === 'mine' && (
            <>
              <Button tone="ghost" onClick={() => { void reload(); setReloadTick((n) => n + 1) }}>
                <Icon name="refresh" size={13} /> 刷新
              </Button>
              <Search value={search} onChange={setSearch} placeholder="搜索设计…" />
            </>
          )}
        </div>
      </header>
      <div className="content">
        {mode === 'new' ? (
          <NewPrototype
            styles={styles}
            onPaywall={onPaywall}
            onCreated={(item) => {
              void reload()
              onUsageChanged()
              openItem(item)
              setMode('mine')
              toast('已创建设计，Agent 提示词已复制')
            }}
          />
        ) : mode === 'fork' ? (
          <ForkPanel
            onPaywall={onPaywall}
            onCreated={(item, directHtml) => {
              void reload()
              onUsageChanged()
              openItem(item)
              setMode('mine')
              toast(directHtml ? '已导入我的设计，可直接预览' : '已创建复刻任务，Agent 提示词已复制')
            }}
          />
        ) : list.length === 0 ? (
          <Empty title="还没有设计" hint="新建设计或复刻现成页面，交给 Agent 生成第一版" />
        ) : (
          <div className="grid wide">
            {list.map((item) => (
              <div key={item.meta.id} className="row-card card hoverable" onClick={() => openItem(item)}>
                <span className={'dot' + (item.hasHTML ? '' : ' pending')} />
                <div style={{ minWidth: 0 }}>
                  <div className="row-title">{item.meta.title}</div>
                  <div className="row-meta">{platformTitle(item.meta.platform)} · {item.meta.styleName || '未绑定风格'} · {relativeTime(item.meta.updated)}</div>
                </div>
                <span className="row-arrow"><Icon name="chevronRight" size={14} /></span>
              </div>
            ))}
          </div>
        )}
      </div>

      <Drawer
        open={!!selected}
        onClose={() => { setSelectedId(null); setFallbackSelected(null); setRenaming(false) }}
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
              <span className={'dot' + (selected.hasHTML ? '' : ' pending')} />
              {selected.meta.title}
              <PlatformBadge platform={selected.meta.platform} />
            </div>
          )
        ) : ''}
        actions={selected && (
          <>
            <Tabs items={[{ value: 'page', title: '页面' }, { value: 'prompt', title: '提示词' }]} value={showPrompt ? 'prompt' : 'page'} onChange={(v) => setShowPrompt(v === 'prompt')} />
            {selected.hasHTML && !showPrompt && selected.meta.platform !== 'web' && (
              <Button tone="ghost" onClick={() => setDeviceFrame((v) => !v)}>
                {deviceFrame ? '全宽' : '手机框'}
              </Button>
            )}
            <Button tone="ghost" onClick={() => { setRenameText(selected.meta.title); setRenaming(true) }}>重命名</Button>
            <Button tone="danger" onClick={() => void handleDelete(selected)}>删除</Button>
            <Button tone="ghost" onClick={() => { void reload(); setReloadTick((n) => n + 1) }}>
              <Icon name="refresh" size={13} />
            </Button>
            <Button tone="ghost" onClick={() => api.openPath(`prototypes/${selected.meta.id}`).then((err) => { if (err) toast('打开失败：' + err) })}>打开文件夹</Button>
            <CopyButton text={selected.promptText} label={selected.hasHTML ? '复制提示词' : '复制给 Agent'} />
          </>
        )}
      >
        {selected && (showPrompt
          ? <pre className="code-view">{selected.promptText}</pre>
          : (
            <div className="proto-stage">
              {selected.hasHTML && iframeSrc ? (
                <>
                  {selected.pages.length > 1 && (
                    <div className="proto-pages-bar">
                      <Tabs
                        items={selected.pages.map((p) => ({ value: p.file, title: p.title || p.file }))}
                        value={activePage?.file ?? 'index.html'}
                        onChange={setActiveFile}
                      />
                    </div>
                  )}
                  {deviceFrame && selected.meta.platform !== 'web' ? (
                    <div className="proto-device-wrap">
                      <div className="proto-device-frame">
                        <div className="proto-device-notch" />
                        <iframe className="iframe-frame" src={iframeSrc} title={selected.meta.title} />
                      </div>
                    </div>
                  ) : (
                    <iframe className="iframe-frame" src={iframeSrc} title={selected.meta.title} />
                  )}
                </>
              ) : (
                <div className="empty" style={{ flex: 1 }}>
                  <div className="empty-title">等 Agent 写入页面</div>
                  <div className="empty-hint">提示词已经生成，复制给 Claude Code、Codex 或任意 Agent，写好 index.html 后这里会自动刷新预览</div>
                </div>
              )}
              <div className="proto-revision-bar">
                <input
                  className="input"
                  value={revision}
                  onChange={(e) => setRevision(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) void submitRevision() }}
                  placeholder="一句话继续改：比如「把顶栏改成白底，右侧加导出按钮」…"
                />
                <Button tone="primary" disabled={revising} onClick={() => void submitRevision()}>
                  {revising ? '生成中…' : '复制修改提示词'}
                </Button>
              </div>
            </div>
          ))}
      </Drawer>
    </>
  )
}

function PlatformPicker({ value, onChange }: { value: Platform; onChange: (p: Platform) => void }) {
  return (
    <div className="seg-pills" role="radiogroup" aria-label="平台">
      {PLATFORMS.map((p) => (
        <button
          key={p.value}
          type="button"
          className={'seg-pill' + (value === p.value ? ' on' : '')}
          onClick={() => onChange(p.value)}
        >
          {p.label}
        </button>
      ))}
    </div>
  )
}

function NewPrototype({ styles, onPaywall, onCreated }: {
  styles: StyleCard[]
  onPaywall: (trigger: 'prototype') => void
  onCreated: (item: ProtoItem) => void
}) {
  const [requirement, setRequirement] = useState('')
  const [title, setTitle] = useState('')
  const [platform, setPlatform] = useState<Platform>('web')
  const [styleSlug, setStyleSlug] = useState('')
  const [styleFilter, setStyleFilter] = useState<'match' | 'all'>('match')
  const [styleQuery, setStyleQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const prevPlatformRef = useRef<Platform | null>(null)

  useEffect(() => {
    if (styles.length === 0) return
    const platformChanged = prevPlatformRef.current !== platform
    prevPlatformRef.current = platform
    const currentExists = styles.some((s) => s.meta.slug === styleSlug)
    if (!currentExists || platformChanged) {
      const preferred =
        styles.find((s) => s.meta.platform === platform && s.meta.isBuiltIn) ??
        styles.find((s) => s.meta.platform === platform) ??
        styles[0]
      if (preferred) setStyleSlug(preferred.meta.slug)
    }
  }, [styles, platform, styleSlug])

  const visibleStyles = useMemo(() => {
    const q = styleQuery.trim().toLowerCase()
    return styles.filter((s) => {
      if (styleFilter === 'match' && s.meta.platform !== platform) return false
      if (!q) return true
      return `${s.meta.name} ${s.meta.subtitle} ${s.meta.tags.join(' ')}`.toLowerCase().includes(q)
    })
  }, [styles, styleFilter, platform, styleQuery])

  const finalTitle = title.trim() || deriveTitle(requirement)

  async function create() {
    if (!requirement.trim() && !title.trim()) {
      toast('先写一句需求')
      return
    }
    setBusy(true)
    try {
      const item = await api.createPrototype({
        title: finalTitle || '新设计',
        platform,
        styleSlug,
        requirement
      })
      await api.copy(item.promptText)
      onCreated(item)
      setRequirement('')
      setTitle('')
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (msg.includes('PAYWALL_REQUIRED')) {
        onPaywall('prototype')
      } else {
        toast('创建设计失败：' + msg)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="form form-wide">
      <div className="field">
        <div className="picker-head">
          <label className="label">需求描述</label>
          <div className="example-chips">
            <span className="hint-line">示例：</span>
            {EXAMPLE_PROMPTS.map((ex) => (
              <button
                key={ex.label}
                type="button"
                className="example-chip"
                onClick={() => {
                  setRequirement(ex.prompt)
                  setTitle(ex.label)
                  setPlatform(ex.platform)
                }}
              >
                {ex.label}
              </button>
            ))}
          </div>
        </div>
        <textarea
          className="textarea"
          value={requirement}
          onChange={(e) => setRequirement(e.target.value)}
          placeholder="比如：做一个企业 SaaS 的成员与角色权限管理页，顶部显示席位使用量与待审批申请数，点击新建角色弹出勾选模块读写权限的弹窗"
        />
        <div className="hint-line">名称不填会取需求第一句，和 Mac 版一致。</div>
      </div>

      <div className="form-row-2">
        <div className="field">
          <label className="label">设计名称</label>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={finalTitle || '自动命名'} />
        </div>
        <div className="field">
          <label className="label">目标平台</label>
          <PlatformPicker value={platform} onChange={setPlatform} />
        </div>
      </div>

      <div className="field">
        <div className="picker-head">
          <label className="label">选择风格卡</label>
          <div className="picker-controls">
            <Tabs
              items={[
                { value: 'match', title: `推荐（${platformTitle(platform)}）` },
                { value: 'all', title: '全部风格', count: styles.length }
              ]}
              value={styleFilter}
              onChange={(v) => setStyleFilter(v as 'match' | 'all')}
            />
            <Search value={styleQuery} onChange={setStyleQuery} placeholder="筛选风格…" />
          </div>
        </div>
        <div className="pick-grid style-pick-grid">
          {visibleStyles.map((s) => (
            <StylePickTile
              key={s.meta.slug}
              card={s}
              selected={s.meta.slug === styleSlug}
              onSelect={() => setStyleSlug(s.meta.slug)}
            />
          ))}
        </div>
      </div>

      <div className="form-actions">
        <Button tone="primary" onClick={create} disabled={busy}>{busy ? '正在创建' : '创建并复制提示词'}</Button>
      </div>
    </div>
  )
}

function StylePickTile({ card, selected, onSelect }: { card: StyleCard; selected: boolean; onSelect: () => void }) {
  const tokens = useMemo(() => parseStyle(card.designMD, card.meta.name), [card.designMD, card.meta.name])
  const swatches = card.meta.palette.length > 0
    ? card.meta.palette.slice(0, 5)
    : [tokens.background, tokens.surface, tokens.primary, tokens.accent, tokens.text]

  return (
    <button type="button" className={'pick-card card' + (selected ? ' on' : '')} onClick={onSelect}>
      <div className="pick-swatches">
        {swatches.map((hex, i) => <i key={i} style={{ background: hex }} />)}
      </div>
      <div className="pick-card-head">
        <span className="pick-card-title">{card.meta.name}</span>
        {selected && <span className="pick-check"><Icon name="check" size={11} /></span>}
      </div>
      <div className="pick-card-sub">{card.meta.subtitle || tokens.layout}</div>
      <div className="pick-card-foot">
        <PlatformBadge platform={card.meta.platform} />
        {card.meta.tags[0] && <span className="tag">{card.meta.tags[0]}</span>}
      </div>
    </button>
  )
}

function ForkPanel({ onPaywall, onCreated }: {
  onPaywall: (trigger: 'prototype') => void
  onCreated: (item: ProtoItem, directHtml: boolean) => void
}) {
  const [urlInput, setUrlInput] = useState('')
  const [sources, setSources] = useState<ForkSourceInput[]>([])
  const [name, setName] = useState('')
  const [platform, setPlatform] = useState<Platform>('web')
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    return api.onForkCaptured((source) => {
      setSources((prev) => [...prev, source])
      toast(`已加入页面：${source.title}`)
    })
  }, [])

  function openBrowser() {
    void api.forkOpenBrowser(urlInput.trim() || 'https://spacedesign.art/')
  }

  async function addFiles(kind: 'image' | 'html') {
    const added = await api.forkPickFiles(kind)
    if (added.length > 0) {
      setSources((prev) => [...prev, ...added])
      toast(`已添加 ${added.length} 个文件`)
    }
  }

  async function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setDragging(false)
    const files = [...e.dataTransfer.files]
    const paths = files.map((f) => api.getFilePath(f)).filter(Boolean)
    if (paths.length === 0) return
    const added = await api.forkReadPaths(paths)
    if (added.length > 0) {
      setSources((prev) => [...prev, ...added])
      toast(`已添加 ${added.length} 个文件`)
    } else {
      toast('仅支持拖入 PNG/JPG/WebP 截图或 HTML 文件')
    }
  }

  function move(idx: number, delta: number) {
    setSources((prev) => {
      const next = [...prev]
      const target = idx + delta
      if (target < 0 || target >= next.length) return prev
      ;[next[idx], next[target]] = [next[target], next[idx]]
      return next
    })
  }

  function rename(id: string, title: string) {
    setSources((prev) => prev.map((s) => s.id === id ? { ...s, title } : s))
  }

  function remove(id: string) {
    setSources((prev) => prev.filter((s) => s.id !== id))
  }

  const allHtml = sources.length > 0 && sources.every((s) => s.kind === 'html')

  async function startFork() {
    if (sources.length === 0) {
      toast('先打开网页加入要复刻的页面，或添加截图、HTML')
      return
    }
    setBusy(true)
    try {
      const item = await api.createForkPrototype({
        title: name.trim() || sources[0].title || '复刻设计',
        platform,
        sources
      })
      if (!allHtml) await api.copy(item.promptText)
      onCreated(item, allHtml)
      setSources([])
      setName('')
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (msg.includes('PAYWALL_REQUIRED')) {
        onPaywall('prototype')
      } else {
        toast('复刻创建失败：' + msg)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className={'form form-wide' + (dragging ? ' is-dragging' : '')}
      onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      <div className="fork-hero">
        <h2>把现成产品 1:1 复刻成你的设计</h2>
        <p className="hint-line">打开网页逛到哪页就加哪页，或者直接添加截图与 HTML 文件，保存到我的设计后可以继续扩展新页面。</p>
      </div>

      <div className={'fork-source-box card' + (dragging ? ' is-drop-active' : '')}>
        <div className="fork-url-row">
          <div className="fork-url-input">
            <Icon name="globe" size={14} />
            <input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') openBrowser() }}
              placeholder="粘贴网址，打开内置浏览器逛到哪页就加哪页（支持已登录页面）"
            />
          </div>
          <Button tone="primary" onClick={openBrowser}>打开网页</Button>
        </div>

        <div className="fork-tools-row">
          <Button onClick={() => addFiles('image')}><Icon name="image" size={13} /> 添加截图</Button>
          <Button onClick={() => addFiles('html')}><Icon name="code" size={13} /> 添加 HTML</Button>
          <span className="hint-line" style={{ marginLeft: 'auto' }}>也可以直接把图片或 HTML 文件拖进来</span>
        </div>
      </div>

      {sources.length > 0 && (
        <div className="field">
          <label className="label">已收集 {sources.length} 页</label>
          <div className="fork-list card">
            {sources.map((s, idx) => (
              <div key={s.id} className="fork-row">
                <span className="fork-idx">{idx + 1}</span>
                <div className="fork-thumb">
                  {s.shotDataUrl
                    ? <img src={s.shotDataUrl} alt="" />
                    : <Icon name="code" size={15} />}
                </div>
                <div className="fork-meta">
                  <input
                    className="fork-title-input"
                    value={s.title}
                    onChange={(e) => rename(s.id, e.target.value)}
                    placeholder="页面名称"
                  />
                  <div className="fork-sub">{s.url || s.filePath || (s.kind === 'html' ? 'HTML 文件' : '参考截图')}</div>
                </div>
                <div className="fork-row-actions">
                  <button type="button" className="btn ghost icon sm" disabled={idx === 0} onClick={() => move(idx, -1)} aria-label="上移"><Icon name="arrowUp" size={12} /></button>
                  <button type="button" className="btn ghost icon sm" disabled={idx === sources.length - 1} onClick={() => move(idx, 1)} aria-label="下移"><Icon name="arrowDown" size={12} /></button>
                  <button type="button" className="btn danger icon sm" onClick={() => remove(s.id)} aria-label="移除"><Icon name="trash" size={12} /></button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="form-row-2">
        <div className="field">
          <label className="label">设计名称（可不填）</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={sources[0]?.title || '默认取第一页标题'} />
        </div>
        <div className="field">
          <label className="label">目标平台</label>
          <PlatformPicker value={platform} onChange={setPlatform} />
        </div>
      </div>

      <div className="form-actions">
        <Button tone="primary" disabled={busy} onClick={startFork}>
          {busy
            ? '正在创建…'
            : allHtml
              ? `加入我的设计（${sources.length} 页）`
              : sources.length > 0
                ? `创建并复制提示词给 Agent（${sources.length} 页）`
                : '创建并复制提示词给 Agent'}
        </Button>
      </div>
    </div>
  )
}

function deriveTitle(requirement: string): string {
  const first = requirement.trim().split(/[。\n，,]/)[0] ?? ''
  return first.replace(/^(帮我|请|想|要|做一?个|来一?个)\s*/g, '').slice(0, 18)
}
