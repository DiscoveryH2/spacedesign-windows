# SpaceDesign Windows 版

macOS 版 SpaceDesign 的 Windows 客户端，Electron + React + TypeScript。它是一个**独立仓库**，不参与
`space-proto`（mac 版）的分支、提交和发版；两边只共用 `SpaceDesign` 的纯文件数据格式。

数据目录：`%USERPROFILE%\Documents\SpaceDesign`（「文档」被 OneDrive 接管时跟着走），可用
`SPACEDESIGN_ROOT` 指向别的目录。目录结构与 mac 版一致：`styles/`、`prototypes/`、`docs/`、
`doc-templates/`、`library/`、`favorites.json`。

## 已经做了什么

- 素材库：风格库（52 套内置卡，真实 `preview.html` 截图）、灵感库（设计案例瀑布流、悬停视频预览、AI 设计解读分栏）、元素库（78 个元素，实时预览 + 规范源码）、Skill 库（50 个设计 Skill，GitHub 星标刷新）、工具库（97 个设计工具）
- 风格工作区：提取风格（内置浏览器打开网页自动采样 `DESIGN.md`、截图/剪贴板粘贴/拖拽提取、本地 HTML 提取）、我的风格（在线编辑保存 `DESIGN.md`、重命名、删除、收藏）
- 设计工作区：新建设计（示例需求快填、目标平台分段胶囊、风格卡视觉平铺选择）、复刻页面（内置登录态浏览器逛到哪页加哪页、截图/HTML 拖入、多页排序）、我的设计（多页切换、APP/小程序手机框预览、重命名/删除、底部「一句话继续改」生成迭代提示词）
- 文档工作区：新建文档（模板与原型平铺选择）、我的文档（Markdown 预览与在线编辑保存、重命名/删除）、文档模板（内置模板浏览、新建与删除自定义模板）
- 连接 Agent：一键检测并写入/断开 11 款主流 Coding Agent 的 MCP 配置（Claude Code、Codex、Cursor、Claude Desktop、VS Code、Antigravity、WorkBuddy、Gemini CLI、Qwen Code、opencode、豆包工作）
- Pro 买断与授权：Ed25519 离线激活码校验、支付宝/微信扫码下单轮询、订单找回、免费额度计数（与 macOS 版一致）
- 交互细节：可折叠侧栏（`Ctrl+Shift+S`）与导航分组折叠、深浅色切换、首启种子补齐、文件变更实时监听

## 还没做

飞书文档推送（依赖飞书应用授权）、自动更新（依赖 Windows 代码签名证书与正式发布渠道）、Chrome 插件 Windows 原生消息宿主注册表安装器。数据格式已与 macOS 版完全对齐，后续可按需接入。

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
| `SD_SELFTEST` | 建一个原型和一份文档后退出，校验数据层 |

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

## 打包

Windows 上：

```bash
npm run pack:win   # release/SpaceDesign-<版本>-setup.exe
```

仓库自带 `.github/workflows/windows.yml`，在 `windows-latest` 上跑 `npm ci`、编译、NSIS 打包，
产物上传为 `SpaceDesign-windows` artifact。安装包目前未签名，Windows 会拦 SmartScreen；正式发布要
Authenticode 证书，接在 CI 签名步骤即可。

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
src/preload/    contextBridge API
src/renderer/   React 界面与样式
src/shared/     类型与目录数据
resources/     种子内容与 Windows 图标
scripts/       种子、目录与图标脚本
```
