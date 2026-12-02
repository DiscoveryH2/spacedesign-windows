import React from 'react'
import type { BootInfo } from '@shared/types'
import { api } from '../api'
import { Button, Icon, SectionTitle, toast } from '../components/ui'

export function SettingsPage({ boot, theme, setTheme }: {
  boot: BootInfo | null
  theme: string
  setTheme: (theme: string) => void
}) {
  return (
    <>
      <header className="topbar"><div className="page-title">设置</div></header>
      <div className="content">
        <div className="form">
          <SectionTitle title="数据目录" note="和 Mac 版共用同一套纯文件结构，路径不同，内容一致" />
          <div className="field">
            <label className="label">当前目录</label>
            <input className="input" readOnly value={boot?.root ?? ''} />
            <div className="hint-line">Windows 上默认是「文档」文件夹下的 SpaceDesign，OneDrive 接管文档目录时也会跟着走。</div>
          </div>
          <div className="form-actions">
            <Button onClick={() => api.openPath('').then((err) => { if (err) toast('打不开数据目录：' + err) })}>
              <Icon name="folder" size={13} /> 打开数据目录
            </Button>
          </div>

          <SectionTitle title="外观" />
          <div className="form-actions">
            <Button tone={theme === 'light' ? 'primary' : 'secondary'} onClick={() => setTheme('light')}>浅色</Button>
            <Button tone={theme === 'dark' ? 'primary' : 'secondary'} onClick={() => setTheme('dark')}>深色</Button>
          </div>

          <SectionTitle title="关于" />
          <div className="hint-line">
            SpaceDesign {boot?.version ?? ''} · {boot?.platform ?? ''}<br />
            当前 Windows 版先做素材库、风格库、设计预览、文档模板与 Agent 提示词；内置 AI 生成、网页提炼、浏览器插件、收费与自动更新还没有接。
          </div>
        </div>
      </div>
    </>
  )
}
