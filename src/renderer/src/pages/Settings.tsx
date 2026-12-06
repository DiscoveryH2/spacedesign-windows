import React, { useEffect, useState } from 'react'
import type { AIConfigPublic, AIProvider, BootInfo, BrowserHostStatus, CheckoutConfig, EntitlementState, UpdateState } from '@shared/types'
import { api, type AnalyticsState } from '../api'
import { Button, Icon, SectionTitle, toast } from '../components/ui'
import { FeedbackModal, PushSettingsSection, UpdateSection } from '../components/SettingsExtras'

export function SettingsPage({ boot, theme, setTheme, entitlement, onOpenPaywall, onOpenAgents, onEntitlementChange, update }: {
  boot: BootInfo | null
  theme: string
  setTheme: (theme: string) => void
  entitlement: EntitlementState | null
  onOpenPaywall: () => void
  onOpenAgents: () => void
  onEntitlementChange: (next: EntitlementState) => void
  update: UpdateState | null
}) {
  const isMac = boot?.platform === 'darwin'
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [deactivating, setDeactivating] = useState(false)
  const [confirmDeactivate, setConfirmDeactivate] = useState(false)
  const [checkoutCfg, setCheckoutCfg] = useState<CheckoutConfig | null>(null)
  const [aiCfg, setAiCfg] = useState<AIConfigPublic>({
    provider: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    hasKey: false
  })
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [savingAi, setSavingAi] = useState(false)
  const [analytics, setAnalytics] = useState<AnalyticsState>({ enabled: true, active: true, available: true })
  const [pluginStatuses, setPluginStatuses] = useState<BrowserHostStatus[]>([])
  const [pluginBusy, setPluginBusy] = useState(false)

  useEffect(() => {
    api.aiGetConfig().then(setAiCfg).catch(() => {})
  }, [])

  useEffect(() => {
    // 价格只从结算配置取，弹窗和设置页用同一份，不各写一套
    api.checkoutConfig().then(setCheckoutCfg).catch(() => {})
  }, [])

  useEffect(() => {
    api.analyticsState().then(setAnalytics).catch(() => {})
  }, [])

  useEffect(() => {
    api.pluginStatus().then(setPluginStatuses).catch(() => {})
  }, [])

  async function registerPlugin() {
    setPluginBusy(true)
    try {
      const list = await api.registerPlugin()
      setPluginStatuses(list)
      const names = list.filter((item) => item.registered).map((item) => item.name)
      toast(names.length ? `已登记到 ${names.join('、')}` : '没有找到已安装的浏览器')
    } catch (err) {
      toast('登记失败：' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setPluginBusy(false)
    }
  }

  async function openPluginFolder() {
    try {
      await api.openPluginFolder()
      setPluginStatuses(await api.pluginStatus())
    } catch (err) {
      toast('打开插件文件夹失败：' + (err instanceof Error ? err.message : String(err)))
    }
  }

  async function toggleAnalytics(on: boolean) {
    setAnalytics((prev) => ({ ...prev, enabled: on }))
    try {
      if (!on) void api.track('btn.settings.analyticsOff')
      setAnalytics(await api.setAnalyticsEnabled(on))
    } catch {
      toast('保存失败，请稍后再试')
    }
  }

  async function switchProvider(provider: AIProvider) {
    const cfg = await api.aiGetConfig(provider)
    setAiCfg(cfg)
    setApiKeyInput('')
  }

  async function saveAi() {
    setSavingAi(true)
    try {
      const next = await api.aiSaveConfig({
        provider: aiCfg.provider,
        baseUrl: aiCfg.baseUrl,
        model: aiCfg.model,
        apiKey: apiKeyInput.trim() ? apiKeyInput.trim() : undefined
      })
      setAiCfg(next)
      setApiKeyInput('')
      toast('AI 解读模型设置已保存')
    } catch (err) {
      toast('保存失败：' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setSavingAi(false)
    }
  }

  async function clearKey() {
    const next = await api.aiSaveConfig({
      provider: aiCfg.provider,
      baseUrl: aiCfg.baseUrl,
      model: aiCfg.model,
      apiKey: ''
    })
    setAiCfg(next)
    setApiKeyInput('')
    toast('已清除 API Key')
  }

  async function handleDeactivate() {
    setDeactivating(true)
    try {
      const next = await api.deactivateLicense()
      onEntitlementChange(next)
      setConfirmDeactivate(false)
      toast('已移除本机激活，可在其他电脑重新绑定')
    } catch {
      toast('移除激活失败，请稍后重试')
    } finally {
      setDeactivating(false)
    }
  }

  return (
    <>
      <header className="topbar"><div className="page-title">设置</div></header>
      <div className="content">
        <div className="form">
          <SectionTitle title="授权与 Pro 买断版" />
          <div className="license-card card">
            {entitlement?.isPro ? (
              <div className="license-row">
                <div>
                  <div className="license-title">SpaceDesign Pro · {entitlement.edition || '买断版'}</div>
                  <div className="hint-line">
                    序列号：{entitlement.serial || '-'} · 设计、复刻、灵感解读与需求文档不限次数
                  </div>
                </div>
                <Button tone="ghost" disabled={deactivating} onClick={() => setConfirmDeactivate(true)}>
                  {deactivating ? '解绑中…' : '移除本机激活'}
                </Button>
              </div>
            ) : (
              <div className="license-row">
                <div>
                  <div className="license-title">免费体验版</div>
                  <div className="hint-line">
                    剩余体验：新建设计/复刻 {entitlement?.remaining.prototype ?? 1} 次 · 需求文档 {entitlement?.remaining.doc ?? 1} 次 · 灵感解读 {entitlement?.remaining.insight ?? 10} 次
                  </div>
                  {checkoutCfg && (
                    <div className="hint-line">
                      ¥{checkoutCfg.price} 买断{checkoutCfg.earlyBird ? `（原价 ¥${checkoutCfg.originalPrice}）` : ''}
                      {checkoutCfg.earlyBird ? ' · 早鸟价截止 12 月 15 日' : ''}
                    </div>
                  )}
                </div>
                <Button tone="primary" onClick={onOpenPaywall}>升级 Pro</Button>
              </div>
            )}
          </div>

          <SectionTitle title="AI 设计解读模型" note="用于灵感库「设计解读」，Key 经系统安全存储加密保存在本机" />
          <div className="seg-pills" style={{ gridTemplateColumns: '1fr 1fr', maxWidth: 340 }}>
            <button type="button" className={'seg-pill' + (aiCfg.provider === 'openai' ? ' on' : '')} onClick={() => void switchProvider('openai')}>
              OpenAI 兼容接口
            </button>
            <button type="button" className={'seg-pill' + (aiCfg.provider === 'anthropic' ? ' on' : '')} onClick={() => void switchProvider('anthropic')}>
              Anthropic Claude
            </button>
          </div>
          <div className="form-row-2">
            <div className="field">
              <label className="label">接口地址（Base URL）</label>
              <input className="input" value={aiCfg.baseUrl} onChange={(e) => setAiCfg({ ...aiCfg, baseUrl: e.target.value })} style={{ fontFamily: 'var(--mono)' }} />
            </div>
            <div className="field">
              <label className="label">模型名称（建议支持看图）</label>
              <input className="input" value={aiCfg.model} onChange={(e) => setAiCfg({ ...aiCfg, model: e.target.value })} style={{ fontFamily: 'var(--mono)' }} />
            </div>
          </div>
          <div className="field">
            <label className="label">API Key {aiCfg.hasKey ? '（已加密保存，留空不修改）' : ''}</label>
            <input
              type="password"
              className="input"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={aiCfg.hasKey ? '••••••••（输入新 Key 将覆盖）' : 'sk-...'}
              style={{ fontFamily: 'var(--mono)' }}
            />
          </div>
          <div className="form-actions">
            <Button tone="primary" disabled={savingAi} onClick={saveAi}>{savingAi ? '保存中…' : '保存模型设置'}</Button>
            {aiCfg.hasKey && <Button tone="ghost" onClick={clearKey}>清除 Key</Button>}
          </div>

          <UpdateSection update={update} />

          <PushSettingsSection />

          <SectionTitle title="浏览器插件" note="在任意网页复刻页面或提取风格" />
          <div className="update-card">
            <div className="hint-line">支持 Chrome、Edge、Arc、Brave 等浏览器。装好后在任意网页点插件图标，页面就会交给 SpaceDesign。</div>
            <ol style={{ margin: '2px 0 0 18px', padding: 0, fontSize: 12.5, lineHeight: 1.8, color: 'var(--secondary)' }}>
              <li>在浏览器地址栏打开 chrome://extensions，Edge 是 edge://extensions</li>
              <li>打开右上角的「开发者模式」</li>
              <li>点「加载已解压的扩展程序」，选下面「打开插件文件夹」打开的文件夹</li>
            </ol>
            <div className="form-actions">
              <Button onClick={() => void registerPlugin()} disabled={pluginBusy}>{pluginBusy ? '登记中…' : '登记到浏览器'}</Button>
              <Button onClick={() => void openPluginFolder()}><Icon name="folder" size={13} /> 打开插件文件夹</Button>
            </div>
            {pluginStatuses.length > 0 && (
              <div style={{ display: 'grid', gap: 6, borderTop: '1px solid var(--border)', paddingTop: 9 }}>
                {pluginStatuses.map((browser) => (
                  <div className="license-row" key={browser.name} style={{ fontSize: 12.5 }}>
                    <span style={{ color: 'var(--secondary)' }}>{browser.name}</span>
                    <span style={{ color: browser.installed && browser.registered ? 'var(--success)' : 'var(--tertiary)' }}>
                      {!browser.installed ? '未安装' : browser.registered ? '已登记' : '未登记'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <SectionTitle title="数据目录" note="macOS 与 Windows 同一套纯文件结构，任何 Agent 都能直接读写" />
          <div className="field">
            <label className="label">当前目录</label>
            <input className="input" readOnly value={boot?.root ?? ''} />
            <div className="hint-line">{isMac ? '默认是「文稿」文件夹下的 SpaceDesign。' : '默认是「文档」文件夹下的 SpaceDesign，OneDrive 接管文档目录时也会跟着走。'}</div>
          </div>
          <div className="form-actions">
            <Button onClick={() => api.openPath('').then((err) => { if (err) toast('打不开数据目录：' + err) })}>
              <Icon name="folder" size={13} /> 打开数据目录
            </Button>
            <Button onClick={onOpenAgents}>
              <Icon name="agent" size={13} /> 管理 Agent 连接
            </Button>
          </div>

          <SectionTitle title="外观" />
          <div className="form-actions">
            <Button tone={theme === 'light' ? 'primary' : 'secondary'} onClick={() => setTheme('light')}>浅色</Button>
            <Button tone={theme === 'dark' ? 'primary' : 'secondary'} onClick={() => setTheme('dark')}>深色</Button>
            <Button tone={theme === 'system' ? 'primary' : 'secondary'} onClick={() => setTheme('system')}>跟随系统</Button>
          </div>

          <SectionTitle title="匿名使用统计" note="只上报功能使用次数，不含任何内容" />
          <div className="license-row">
            <div className="hint-line">默认开启。关闭后立即停止记录，并清空本地还没发出去的数据。</div>
            <label className="check-row" style={{ flex: '0 0 auto' }}>
              <input type="checkbox" checked={analytics.enabled} onChange={(e) => void toggleAnalytics(e.target.checked)} /> 开启
            </label>
          </div>

          <SectionTitle title="意见反馈" />
          <div className="license-row">
            <div className="hint-line">遇到问题或想要的功能，直接告诉我们，可以附截图。</div>
            <Button onClick={() => setFeedbackOpen(true)}>写反馈</Button>
          </div>

          <SectionTitle title="关于" />
          <div className="hint-line">
            SpaceDesign {boot?.version ?? ''} · {isMac ? 'macOS' : boot?.platform === 'win32' ? 'Windows' : boot?.platform ?? ''}
          </div>
          <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
          {confirmDeactivate && (
            <div className="modal-mask" onMouseDown={(e) => { if (e.target === e.currentTarget) setConfirmDeactivate(false) }}>
              <div className="modal" role="dialog" aria-label="移除本机激活">
                <div className="modal-title">移除这台电脑上的激活？</div>
                <div className="hint-line">
                  激活码会回到未绑定状态，可以拿到别的电脑重新激活。这台电脑会回到免费版，体验次数不会重置。
                </div>
                <div className="modal-actions">
                  <Button tone="ghost" disabled={deactivating} onClick={() => setConfirmDeactivate(false)}>取消</Button>
                  <Button tone="danger" disabled={deactivating} onClick={() => void handleDeactivate()}>
                    {deactivating ? '解绑中…' : '移除激活'}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
