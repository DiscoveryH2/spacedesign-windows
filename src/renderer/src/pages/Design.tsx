import React, { useEffect, useState } from 'react'
import type { Platform, ProtoItem, StyleCard } from '@shared/types'
import { api } from '../api'
import { useAsync, platformTitle, relativeTime } from '../hooks'
import { Drawer } from '../components/Drawer'
import { Button, CopyButton, Empty, Icon, PlatformBadge, Search, Tabs, toast } from '../components/ui'

export function DesignPage({ styles, mode, setMode }: {
  styles: StyleCard[]
  mode: 'mine' | 'new'
  setMode: (mode: 'mine' | 'new') => void
}) {
  const { data, reload } = useAsync(api.prototypes)
  const [selected, setSelected] = useState<ProtoItem | null>(null)
  const [showPrompt, setShowPrompt] = useState(false)
  const [search, setSearch] = useState('')

  const list = (data ?? []).filter((p) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return `${p.meta.title} ${p.meta.id}`.toLowerCase().includes(q)
  })

  return (
    <>
      <header className="topbar">
        <div className="page-title" style={{ marginRight: 6 }}>设计</div>
        <Tabs items={[{ value: 'mine', title: '我的设计', count: (data ?? []).length }, { value: 'new', title: '新建设计' }]} value={mode} onChange={(v) => setMode(v as 'mine' | 'new')} />
        <div className="trailing">
          {mode === 'mine' && <Search value={search} onChange={setSearch} placeholder="搜索设计…" />}
        </div>
      </header>
      <div className="content">
        {mode === 'new'
          ? <NewPrototype styles={styles} onCreated={(item) => { reload(); setSelected(item); setMode('mine'); toast('已创建设计，Agent 提示词已复制') }} />
          : list.length === 0
            ? <Empty title="还没有设计" hint="写一句需求，叫 Agent 来写第一版" />
            : <div className="grid wide">
                {list.map((item) => (
                  <div key={item.meta.id} className="row-card card hoverable" onClick={() => { setSelected(item); setShowPrompt(false) }}>
                    <span className={'dot' + (item.hasHTML ? '' : ' pending')} />
                    <div style={{ minWidth: 0 }}>
                      <div className="row-title">{item.meta.title}</div>
                      <div className="row-meta">{platformTitle(item.meta.platform)} · {item.meta.styleName || '未绑定风格'} · {relativeTime(item.meta.updated)}</div>
                    </div>
                    <span className="row-arrow"><Icon name="chevronLeft" size={14} /></span>
                  </div>
                ))}
              </div>}
      </div>

      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className={'dot' + (selected.hasHTML ? '' : ' pending')} />
            {selected.meta.title}
            <PlatformBadge platform={selected.meta.platform} />
          </div>
        ) : ''}
        actions={selected && (
          <>
            <Tabs items={[{ value: 'page', title: '页面' }, { value: 'prompt', title: '提示词' }]} value={showPrompt ? 'prompt' : 'page'} onChange={(v) => setShowPrompt(v === 'prompt')} />
            <Button tone="ghost" onClick={() => api.openPath(`prototypes/${selected.meta.id}`)}>打开文件夹</Button>
            <CopyButton text={selected.promptText} label={selected.hasHTML ? '复制提示词' : '复制给 Agent'} />
          </>
        )}
      >
        {selected && (showPrompt
          ? <pre className="code-view">{selected.promptText}</pre>
          : selected.hasHTML && selected.indexUrl
            ? <iframe className="iframe-frame" src={selected.indexUrl} title={selected.meta.title} />
            : <div className="empty">
                <div className="empty-title">等 Agent 写入页面</div>
                <div className="empty-hint">提示词已经生成，复制给 Claude Code、Codex 或任意 Agent，写好后这里就会显示页面</div>
              </div>)}
      </Drawer>
    </>
  )
}

function NewPrototype({ styles, onCreated }: { styles: StyleCard[]; onCreated: (item: ProtoItem) => void }) {
  const [requirement, setRequirement] = useState('')
  const [title, setTitle] = useState('')
  const [platform, setPlatform] = useState<Platform>('web')
  const [styleSlug, setStyleSlug] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const preferred = styles.find((s) => s.meta.platform === platform && s.meta.isBuiltIn) ?? styles.find((s) => s.meta.platform === platform) ?? styles[0]
    const current = styles.find((s) => s.meta.slug === styleSlug)
    if (!current || current.meta.platform !== platform) {
      if (preferred) setStyleSlug(preferred.meta.slug)
    }
  }, [styles, platform, styleSlug])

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
      toast('创建设计失败：' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="form">
      <div className="field">
        <label className="label">需求</label>
        <textarea
          className="textarea"
          value={requirement}
          onChange={(e) => setRequirement(e.target.value)}
          placeholder="比如：做一个企业 SaaS 的成员与角色权限管理页，顶部显示席位使用量与待审批申请数，点击新建角色弹出勾选模块读写权限的弹窗"
        />
        <div className="hint-line">名称不填会取需求第一句，和 Mac 版一致。</div>
      </div>
      <div className="field">
        <label className="label">设计名称</label>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={finalTitle || '自动命名'} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div className="field">
          <label className="label">平台</label>
          <select className="select" value={platform} onChange={(e) => setPlatform(e.target.value as Platform)}>
            <option value="web">网页/PPT</option>
            <option value="app">APP</option>
            <option value="miniapp">小程序</option>
          </select>
        </div>
        <div className="field">
          <label className="label">风格卡</label>
          <select className="select" value={styleSlug} onChange={(e) => setStyleSlug(e.target.value)}>
            {styles.map((s) => <option key={s.meta.slug} value={s.meta.slug}>{s.meta.name}</option>)}
          </select>
        </div>
      </div>
      <div className="form-actions">
        <Button tone="primary" onClick={create} disabled={busy}>{busy ? '正在创建' : '创建并复制提示词'}</Button>
      </div>
    </div>
  )
}

function deriveTitle(requirement: string): string {
  const first = requirement.trim().split(/[。\n，,]/)[0] ?? ''
  return first.replace(/^(帮我|请|想|要|做一?个|来一?个)\s*/g, '').slice(0, 18)
}
