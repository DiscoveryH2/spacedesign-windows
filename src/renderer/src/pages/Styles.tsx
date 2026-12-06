import React, { useEffect, useMemo, useState } from 'react'
import type { Platform, StyleCard } from '@shared/types'
import { api } from '../api'
import { parseStyle, stylePrompt } from '../lib/designMd'
import { Drawer } from '../components/Drawer'
import { Button, CopyButton, Empty, Icon, PlatformBadge, Search, Tabs, toast } from '../components/ui'

export type StyleMode = 'extract' | 'mine'

const PLATFORMS: Array<{ value: Platform; label: string }> = [
  { value: 'web', label: '网页/PPT' },
  { value: 'app', label: 'APP' },
  { value: 'miniapp', label: '小程序' }
]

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

  useEffect(() => {
    return api.onStyleExtracted((card) => {
      onStylesChanged()
      setMode('mine')
      setSelectedSlug(card.meta.slug)
      setDrawerTab('edit')
      setDraftMD(card.designMD)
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

  useEffect(() => {
    if (!selected) return
    setDraftMD(selected.designMD)
    setRenameText(selected.meta.name)
    setRenaming(false)
  }, [selected?.meta.slug])

  function openBrowser() {
    void api.extractStyleBrowser(urlInput.trim() || 'https://linear.app/')
  }

  async function pickFile(kind: 'image' | 'html') {
    try {
      const card = await api.extractStyleFile(kind, extractPlatform)
      if (!card) return
      onStylesChanged()
      setMode('mine')
      setSelectedSlug(card.meta.slug)
      setDrawerTab('edit')
      setDraftMD(card.designMD)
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
    try {
      const card = await api.extractStylePath(fp, extractPlatform)
      onStylesChanged()
      setMode('mine')
      setSelectedSlug(card.meta.slug)
      setDrawerTab('edit')
      setDraftMD(card.designMD)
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
    const reader = new FileReader()
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return
      try {
        const card = await api.extractStyleDataUrl({
          title: '剪贴板截图风格',
          platform: extractPlatform,
          shotDataUrl: reader.result
        })
        onStylesChanged()
        setMode('mine')
        setSelectedSlug(card.meta.slug)
        setDrawerTab('edit')
        setDraftMD(card.designMD)
        toast('已从剪贴板截图创建风格卡')
      } catch (err) {
        toast('提取失败：' + (err instanceof Error ? err.message : String(err)))
      }
    }
    reader.readAsDataURL(file)
  }

  async function saveDraft() {
    if (!selected) return
    setSaving(true)
    try {
      await api.updateStyleMD(selected.meta.slug, draftMD)
      onStylesChanged()
      toast('已保存 DESIGN.md')
    } catch (err) {
      toast('保存失败：' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setSaving(false)
    }
  }

  async function commitRename() {
    if (!selected || !renameText.trim()) { setRenaming(false); return }
    try {
      await api.renameStyle(selected.meta.slug, renameText.trim())
      onStylesChanged()
      setRenaming(false)
      toast('已重命名')
    } catch (err) {
      toast('重命名失败：' + (err instanceof Error ? err.message : String(err)))
    }
  }

  async function handleDelete(card: StyleCard) {
    try {
      await api.deleteStyle(card.meta.slug)
      onStylesChanged()
      if (selectedSlug === card.meta.slug) setSelectedSlug(null)
      toast('已删除自定义风格')
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <>
      <header className="topbar">
        <div className="page-title" style={{ marginRight: 6 }}>风格</div>
        <Tabs
          items={[
            { value: 'extract', title: '提取风格' },
            { value: 'mine', title: '我的风格', count: myStyles.length }
          ]}
          value={mode}
          onChange={(v) => setMode(v as StyleMode)}
        />
        <div className="trailing">
          {mode === 'mine' && (
            <>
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
              <Search value={search} onChange={setSearch} placeholder="搜索我的风格…" />
            </>
          )}
        </div>
      </header>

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
          <div className="grid styles">
            {filtered.map((card) => {
              const tokens = parseStyle(card.designMD, card.meta.name)
              const swatches = card.meta.palette.length > 0 ? card.meta.palette.slice(0, 5) : [tokens.primary, tokens.accent, tokens.surface, tokens.border, tokens.text]
              return (
                <div key={card.meta.slug} className="style-card card hoverable" onClick={() => { setSelectedSlug(card.meta.slug); setDrawerTab('preview') }}>
                  <div className="style-cover" style={{ background: tokens.background }}>
                    <div className="style-mock" style={{ background: tokens.background }}>
                      <div className="mock-side" style={{ background: tokens.surface, borderColor: tokens.border }} />
                      <div className="mock-main">
                        <div className="mock-bar" style={{ background: tokens.surface, borderColor: tokens.border }}>
                          <i style={{ background: tokens.primary }} /><i /><i />
                        </div>
                        <div className="mock-cards">
                          {[0, 1, 2].map((i) => (
                            <div key={i} className="mock-tile" style={{ background: tokens.surface, borderColor: tokens.border }}>
                              <i className="mock-line" style={{ background: tokens.text, opacity: .75 }} />
                              <i className="mock-line short" style={{ background: tokens.textSecondary, opacity: .5 }} />
                              <i className="mock-chip" style={{ background: tokens.primary }} />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="style-cover-swatches">
                      {swatches.map((hex, i) => <i key={i} style={{ background: hex }} />)}
                    </div>
                  </div>
                  <div className="style-body">
                    <div className="style-name">{card.meta.name}</div>
                    <div className="style-sub">{card.meta.subtitle || tokens.layout}</div>
                    <div className="style-tags">
                      <PlatformBadge platform={card.meta.platform} />
                      {!card.meta.isBuiltIn && <span className="tag">自建提取</span>}
                      {favorites.includes(card.meta.slug) && <span className="tag">已收藏</span>}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <Drawer
        open={!!selected}
        onClose={() => setSelectedSlug(null)}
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
              <Button tone="primary" disabled={saving || draftMD === selected.designMD} onClick={() => void saveDraft()}>
                {saving ? '保存中…' : '保存'}
              </Button>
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
            <CopyButton text={stylePrompt(selected)} label="复制给 Agent" />
          </>
        )}
      >
        {selected && (drawerTab === 'preview' ? (
          selected.previewUrl
            ? <iframe className="iframe-frame" src={selected.previewUrl} title={selected.meta.name} />
            : <div className="empty"><div className="empty-title">这张卡没有示例页面</div></div>
        ) : (
          <textarea
            className="md-editor"
            value={draftMD}
            onChange={(e) => setDraftMD(e.target.value)}
            spellCheck={false}
          />
        ))}
      </Drawer>
    </>
  )
}
