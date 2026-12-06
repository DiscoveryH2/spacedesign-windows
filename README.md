# SpaceDesign（macOS + Windows）

SpaceDesign 的跨平台客户端：**一份 Electron + React + TypeScript 代码，同时打 macOS（通用架构 dmg）和 Windows（NSIS 安装包）**。
加一个功能、修一个问题，两边一起改、一起发版。平台差异只在 `src/main/platform.ts` 一处。

数据目录：macOS 是 `~/Documents/SpaceDesign`，Windows 是 `%USERPROFILE%\Documents\SpaceDesign`（「文档」被 OneDrive
接管时跟着走），可用 `SPACEDESIGN_ROOT` 指向别的目录。目录结构、meta.json 字段、时间格式与 macOS 原生版（Swift，
仓库 space-design）完全一致，两边可以读写同一份数据。

改代码前先读 `AGENTS.md`。

## 已经做了什么

- 素材库：风格库（52 套内置卡，真实 `preview.html` 截图）、灵感库（设计案例瀑布流、悬停视频预览、AI 设计解读分栏）、元素库（78 个元素，实时预览 + 规范源码）、Skill 库（50 个设计 Skill，GitHub 星标刷新）、工具库（97 个设计工具）
- 风格工作区：提取风格（内置浏览器打开网页自动采样 `DESIGN.md`、截图/剪贴板粘贴/拖拽提取、本地 HTML 提取）、我的风格（在线编辑保存 `DESIGN.md`、重命名、删除、收藏）
- 设计工作区：新建设计（示例需求快填、目标平台分段胶囊、风格卡视觉平铺选择）、复刻页面（内置登录态浏览器逛到哪页加哪页、截图/HTML 拖入、多页排序）、我的设计（多页切换、APP/小程序手机框预览、重命名/删除、底部「一句话继续改」生成迭代提示词）
- 文档工作区：新建文档（模板与原型平铺选择）、我的文档（Markdown 预览与在线编辑保存、重命名/删除）、文档模板（内置模板浏览、新建与删除自定义模板）
- 连接 Agent：一键检测并写入/断开 11 款主流 Coding Agent 的 MCP 配置（Claude Code、Codex、Cursor、Claude Desktop、VS Code、Antigravity、WorkBuddy、Gemini CLI、Qwen Code、opencode、豆包工作）
- Pro 买断与授权：Ed25519 离线激活码校验、支付宝/微信扫码下单轮询、订单找回、免费额度计数（与 macOS 版一致）
- 交互细节：可折叠侧栏（`Ctrl+Shift+S`）与导航分组折叠、深浅色切换、首启种子补齐、文件变更实时监听

- 删除可撤销：提示条里点「撤销」放回原处，提示条消失后进 macOS 废纸篓 / Windows 回收站，不永久删除
- 设计预览：改文字（点字直接改，写回源文件，可撤销）、评论（点元素写评论，复制给 Agent，改完自动清除）
- 文档：推送到飞书（本机 lark-cli）、钉钉 / 腾讯文档（交给 Agent 或自定义命令）、自定义命令或 Webhook；导入本地 Markdown；编辑时 ⌘S / Ctrl+S 保存，切走自动保存
- 检查更新与 App 内更新：读公开仓库最新 Release，按平台挑安装包，Ed25519 验签后安装（macOS 替换 .app，Windows 运行安装包）
- 意见反馈：200 字以内，可粘贴或拖入截图，提交到官网后台
- macOS 外观：隐藏标题栏、红绿灯嵌进侧栏，菜单 ⌘1 到 ⌘4、⌘,、⌃⌘S

## 还没做（和原生版相比）

浏览器插件的原生消息宿主（macOS 写 NativeMessagingHosts 文件、Windows 写注册表）、MCP 的写入类工具（create_prototype、
add_page 等，当前只读）、文档块编辑器（当前是 Markdown 编辑）、风格混合、设计信息面板。

## 开发

```bash
npm install
npm run dev        # Electron 热更新
npm run build      # 编译主进程、预加载与界面
```

调试环境变量：

| 变量 | 作用 |
|---|---|
| `SPACEDESIGN_ROOT` | 指定数据目录，不碰真实数据 |
| `SD_ROUTE` | 启动页：`skills`、`tools`、`styles`、`inspirations`、`elements`、`design`、`design-new`、`docs`、`docs-new`、`docs-templates`、`mine`、`settings` |
| `SD_THEME` | `light` 或 `dark` |
| `SD_SHOT_DIR` | 截一张窗口图到目录后退出 |
| `SD_SELFTEST` | 建原型和文档、删除再撤销、导入 Markdown、改文字定位，全部通过输出 `SELFTEST OK` |
| `SPACEDESIGN_DEVICE_ID` | 模拟另一台电脑（激活码一码一机） |
| `SPACEDESIGN_API_BASE` | 激活、下单、反馈接口指向本地预览 |
| `SPACEDESIGN_UPDATE_CHECK=1` | 开发时也检查更新，并且不受 30 分钟间隔限制 |
| `SPACEDESIGN_UPDATE_FEED` | 用本地假 Release（`file://…json`，格式同 GitHub API） |
| `SPACEDESIGN_UPDATE_AUTOINSTALL=1` | 下载验签后自动安装 |
| `SPACEDESIGN_FEISHU_DRYRUN=1` | 推送飞书只跑 lark-cli 的 dry-run |

在 macOS 上开发时，宿主环境可能带着 `ELECTRON_RUN_AS_NODE`，启动要显式去掉：

```bash
env -u ELECTRON_RUN_AS_NODE npx electron .
```

## MCP

带 `--mcp` 启动就是只读的 MCP stdio 服务，不创建窗口、不占端口。工具包括
`list_styles`、`get_style`、`list_prototypes`、`get_prototype`、`list_docs`、`get_doc`、
`list_templates`、`list_design_skills`、`list_design_tools`。

Claude Code（Windows）示例，路径换成安装后的 exe：

```bash
claude mcp add spacedesign -- "C:\\Program Files\\SpaceDesign\\SpaceDesign.exe" --mcp
```

Codex 在 `%USERPROFILE%\\.codex\\config.toml`：

```toml
[mcp_servers.spacedesign]
command = "C:\\Program Files\\SpaceDesign\\SpaceDesign.exe"
args = ["--mcp"]
```

开发时用 `env -u ELECTRON_RUN_AS_NODE npx electron . --mcp` 管道测试即可。

## 打包与发布

```bash
npm run pack:mac:dir   # 本机快速打一个不签名的 .app（release/mac-*/SpaceDesign.app）
npm run pack:mac       # 通用架构 dmg，签名 + 公证（需要 Developer ID 证书和 APPLE_KEYCHAIN_PROFILE）
npm run pack:win       # Windows 安装包 release/SpaceDesign-<版本>-setup.exe
npm run release -- --dry-run   # 两个平台一起打包并签更新签名，不上传
npm run release                # 正式发布到 SpaceZephyr/space-design-releases
```

- 版本号只改 `package.json` 的 `version`，说明写在 `CHANGELOG.md` 的 `## v版本号`。
- `npm run release` 只能在作者的 Mac 上跑：macOS 包用和 SpaceCut 同一张 Developer ID 证书签名，公证用钥匙串里的
  notarytool 配置（默认 `spacedesign-notary`，可用 `NOTARY_PROFILE` 改）；更新签名的私钥在钥匙串
  `dev.space.SpaceDesign.license-signing`（和激活码同一把，换掉会让已售激活码全部失效）。
- Release 里的文件：`SpaceDesign-<版本>.dmg`、`.dmg.sig`、固定名 `SpaceDesign.dmg`；`SpaceDesign-<版本>-setup.exe`、
  `.exe.sig`、固定名 `SpaceDesign-setup.exe`。原生 Swift 版的 App 内更新认带版本号的 dmg，所以老用户会直接更新到这一版。
- CI（`.github/workflows/build.yml`）在 macOS 和 Windows 上各跑一遍类型检查、编译和打包，产物是不签名的测试包。
  Windows 安装包还没有 Authenticode 签名，SmartScreen 会提示；有证书后在 `build.win` 加签名配置即可。

## 数据与种子

`resources/seed` 是从 mac 版数据目录复制出的内置内容（52 套风格卡、78 个元素、27 个灵感站、6 个文档
模板）。首启按缺失文件补齐，不覆盖已有内容。重新生成：

```bash
SD_SEED_SOURCE=~/Documents/SpaceDesign npm run seed
```

目录数据（Skill 与工具）由 `scripts/build-catalogs.mjs` 从 mac 版 Swift 源同步，默认找
`~/Documents/GitHub/space-proto`；找不到就沿用已提交的 `src/shared/catalogs.ts`，不影响构建。

## 目录

```
src/main/       Electron 主进程：数据读写、sd:// 协议、隐藏窗口截图、自检
  platform.ts   macOS / Windows 差异（废纸篓、跑命令、找命令行工具、更新包安装）
src/preload/    contextBridge API
src/renderer/   React 界面与样式
src/shared/     类型与目录数据
resources/     种子内容、两个平台的图标、macOS 签名权限
scripts/       种子、目录、图标与发布脚本
```
