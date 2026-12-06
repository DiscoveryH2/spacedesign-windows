# SpaceDesign（Windows 正式版）

SpaceDesign 的 Windows 客户端，Electron + React + TypeScript。当前版本 1.5.0，正式发布只发 Windows：
MSI 安装包、免安装便携包，数据目录 `%USERPROFILE%\Documents\SpaceDesign`（「文档」被 OneDrive 接管时跟着走），
可用 `SPACEDESIGN_ROOT` 指向别的目录。

代码里仍保留 macOS 打包配置，数据格式与 macOS 原生版（Swift，仓库 space-design）一致，但 macOS 不在这次发布范围内，
也不需要 Apple 证书或 Mac 环境。平台差异只在 `src/main/platform.ts` 一处。

改代码前先读 `AGENTS.md`。

## 已经做了什么

- 素材库：风格库（65 套内置卡，真实 `preview.html` 截图）、灵感库（设计案例瀑布流、悬停视频预览、AI 设计解读分栏）、元素库（92 个元素，实时预览 + 规范源码）、Skill 库（50 个设计 Skill，GitHub 星标刷新）、工具库（97 个设计工具）
- 风格工作区：提取风格（内置浏览器打开网页自动采样 `DESIGN.md`、截图/剪贴板粘贴/拖拽提取、本地 HTML 提取）、我的风格（在线编辑保存 `DESIGN.md`、重命名、删除、收藏）
- 设计工作区：新建设计（示例需求快填、目标平台分段胶囊、风格卡视觉平铺选择）、复刻页面（内置登录态浏览器逛到哪页加哪页、截图/HTML 拖入、多页排序）、我的设计（多页切换、APP/小程序手机框预览、重命名/删除、底部「一句话继续改」生成迭代提示词）
- 文档工作区：新建文档（模板与原型平铺选择）、我的文档（Markdown 预览与在线编辑保存、重命名/删除）、文档模板（内置模板浏览、新建与删除自定义模板）
- 连接 Agent：一键检测并写入/断开 11 款主流 Coding Agent 的 MCP 配置（Claude Code、Codex、Cursor、Claude Desktop、VS Code、Antigravity、WorkBuddy、Gemini CLI、Qwen Code、opencode、豆包工作）
- 浏览器插件：Chrome / Edge / Arc / Brave 通用的 MV3 插件，在本机通过 Native Messaging 把网页交给 App，一键复刻页面或提取风格，需要登录的页面也能用
- Pro 买断与授权：Ed25519 离线激活码校验、支付宝/微信扫码下单轮询、订单找回、免费额度计数（与 macOS 版一致）
- 交互细节：可折叠侧栏（`Ctrl+Shift+S`）与导航分组折叠、深浅色切换、首启种子补齐、文件变更实时监听

- 删除可撤销：提示条里点「撤销」放回原处，提示条消失后进 macOS 废纸篓 / Windows 回收站，不永久删除
- 设计预览：改文字（点字直接改，写回源文件，可撤销）、评论（点元素写评论，复制给 Agent，改完自动清除）
- 文档：推送到飞书（本机 lark-cli）、钉钉 / 腾讯文档（交给 Agent 或自定义命令）、自定义命令或 Webhook；导入本地 Markdown；编辑时 ⌘S / Ctrl+S 保存，切走自动保存
- 检查更新与 App 内更新：读公开仓库最新 Release，按平台挑安装包，核对版本与大小、Ed25519 验签后安装（macOS 替换 .app，Windows 先读安装包版本再运行）
- 发布链路：Windows 安装包 Authenticode 签名；macOS dmg 用 Developer ID 单独签名、公证、staple，全部通过后才签 SDU1 更新签名
- 意见反馈：200 字以内，可粘贴或拖入截图，提交到官网后台
- macOS 外观：隐藏标题栏、红绿灯嵌进侧栏，菜单 ⌘1 到 ⌘4、⌘,、⌃⌘S

## 1.5.0 还在补齐（和原生版相比）

1.5.0 按 `PORTING-PLAN.md` 的 Wave B 继续补：MCP 的写入类工具（create_prototype、add_page 等）、
文档块编辑器（当前是 Markdown 编辑）、风格混合、设计信息面板。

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
| `SPACEDESIGN_HOST_NO_LAUNCH=1` | 通信程序收到消息后不叫醒 App，测试用 |

在 macOS 上开发时，宿主环境可能带着 `ELECTRON_RUN_AS_NODE`，启动要显式去掉：

```bash
env -u ELECTRON_RUN_AS_NODE npx electron .
```

## MCP

带 `--mcp` 启动就是 MCP stdio 服务，不创建窗口、不占端口。工具 13 个：

- 写：`create_prototype`（画原型）、`revise_prototype`（改原型）、`add_page`（新增页面）、`create_doc`（写需求文档）
- 读：`list_styles`、`get_style`、`list_prototypes`、`get_prototype`、`list_docs`、`get_doc`、`list_elements`、`get_element`、`get_inspiration`

名字支持模糊匹配，匹配到多个会返回候选让 Agent 反问；连接时带总说明，并提供
`draw_prototype`、`revise_prototype`、`write_doc` 三条斜杠命令。写工具受免费额度限制，读工具不限。
连接与调用记录在 `<数据目录>/.mcp/sessions/` 和 `.mcp/history.json`。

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

## 浏览器插件

仓库里的 `extension/` 是 Chrome / Edge / Arc / Brave 通用的 Manifest V3 插件，通过本机 Native Messaging
把当前网页交给 App。插件固定 ID `lddjlbijnkgglojcdcdelenmphpelkcd`（manifest 里带 key），通信程序名
`dev.space.spacedesign`，协议是 4 字节小端长度加 JSON，支持 `ping`、`extract`、`fork` 三种消息。

- 安装：装好 App 打开一次，设置里「浏览器插件」点「打开插件文件夹」；浏览器打开 `chrome://extensions`
  （Edge 是 `edge://extensions`），打开开发者模式，点「加载已解压的扩展程序」，选 `<数据目录>/浏览器插件`。
- 宿主登记：macOS 写各浏览器 `~/Library/Application Support/<浏览器>/NativeMessagingHosts/dev.space.spacedesign.json`；
  Windows 把清单写到 `%APPDATA%\SpaceDesign\native-hosts\dev.space.spacedesign.json`，再登记
  `HKCU\Software\<浏览器>\NativeMessagingHosts\dev.space.spacedesign` 的注册表键。只登记已安装的浏览器。
- Windows 兼容：Electron 的 GUI 进程被浏览器当子进程启动时，会在 JS 运行前先往 stdout 写一个 `\r\n`，
  主进程也读不到 `process.stdin`（electron/electron#28072）。所以 Windows 的清单指向 App 生成的
  `native-hosts/dev.space.spacedesign.cmd`，它用 `ELECTRON_RUN_AS_NODE` 跑 `extension/host/native-host.cjs`，
  去掉多余字节后转发到 `SpaceDesign.exe --native-host`；协议和收件箱逻辑仍然只在 App 里。macOS 直接登记 App。
- 收件箱：通信程序把 `sample.json`、`page.html`、`page-full.html`、`capture.png`、`meta.json` 写到
  `%APPDATA%\SpaceDesign\Inbox\<毫秒 id>\`（macOS 是 `~/Library/Application Support/SpaceDesign/Inbox`），
  最后写 `.ready`；App 启动、窗口聚焦、每 30 秒各处理一次，处理完删除收件目录。
- 打包：`extension/` 要放进 electron-builder 的 `extraResources`，装好后的路径是 `<安装目录>/resources/extension`；
  开发时用仓库根目录的 `extension/`。
- 调试：`npx electron . --native-host` 直接当通信程序跑；`node scripts/plugin-test.mjs` 走一遍 ping、复刻、
  提取和注册表登记；`SPACEDESIGN_HOST_NO_LAUNCH=1` 让通信程序不唤醒 App。

## 测试

```bash
npm run typecheck                       # 类型检查
npm run build                           # 编译主进程、预加载、界面
node scripts/regression.mjs             # 数据格式、seed、自检、MCP 工具
node scripts/smoke.mjs                  # 逐页启动并用 CDP 截图，收集渲染层异常
node scripts/mcp-test.mjs               # MCP 协议、13 个工具、额度、会话记录
node scripts/plugin-test.mjs            # 插件协议、收件箱、注册表登记、垫片
node scripts/design-core-test.mjs       # DESIGN.md 校验与风格混搭内核
node scripts/style-extract-test.mjs     # 提取保真度、截图取色、lint、套用元素
node scripts/verify-release.mjs        # 发布前检查安装包、固定名副本与 SDU1 更新签名
```

冒烟和回归都会用临时数据目录，不碰真实数据。发布前这些命令必须全绿。

## 打包与发布

当前正式发布只发 Windows。

```bash
npm run pack:win:msi        # 正式安装包 release/SpaceDesign-<版本>.msi
npm run pack:win:portable   # 免安装单文件 release/SpaceDesign-<版本>-portable.exe
npm run pack:win            # NSIS 安装包，需要没有被 WDAC 拦截的 Windows 机器
npm run stage:release       # 整理发布目录、SHA256 与更新说明
npm run verify:release      # 校验 MSI 元数据、体积与产物完整性
```

- 版本号只改 `package.json` 的 `version`，说明写在 `CHANGELOG.md` 的 `## v版本号`。
- 本机启用 WDAC 时 NSIS 生成会被系统拦截，用 MSI 作为正式包；MSI 的 `additionalLightArgs` 带了 `-sval`，
  在没有策略限制的机器上可以删掉，让 WiX 的 ICE 校验正常跑。
- Windows 安装包建议做 Authenticode 签名，证书和密码从环境变量读（`CSC_LINK` / `CSC_KEY_PASSWORD`
  或 `WIN_CSC_LINK` / `WIN_CSC_KEY_PASSWORD`），`build.win.signtoolOptions` 里配了 SHA-256 与 RFC 3161 时间戳。
- 用 MSI 分发时暂不启用 App 内更新，用户手动下载新 MSI 覆盖安装；App 内更新只认 NSIS `-setup.exe` 与 SDU1 签名。
- 完整的发布步骤、安装验收与回滚见 `RELEASE.md`。
- CI（`.github/workflows/build.yml`）在 macOS 和 Windows 上各跑类型检查、编译、打包和冒烟；Windows 上跑
  `SD_SELFTEST=1` 的无窗口自检。CI 产物是不签名的测试包。
- mac 的打包命令（`pack:mac`、`pack:mac:dir`、`release`）保留着，但不属于这次 Windows 发布的范围。

### 发布环境变量

| 变量 | 用在哪 | 作用 |
|---|---|---|
| `CSC_LINK` / `WIN_CSC_LINK` | Windows | Authenticode 证书 `.pfx` 的 base64 或路径 |
| `CSC_KEY_PASSWORD` / `WIN_CSC_KEY_PASSWORD` | Windows | 证书密码 |
| `SD_UPDATE_SIGNING_KEY` | 可选 | Ed25519 更新签名私钥的 hex 或 base64，只在需要 `.sig` 时用 |

证书、密码和私钥不要写进仓库。

## 数据与种子

`resources/seed` 是内置内容（65 套风格卡、92 个元素、27 个灵感站、4 个文档模板），构建时打进安装包。
首启按缺失文件补齐，不覆盖已有内容；运行时还会从 `media.spacedesign.art` 增量同步。重新生成：

```bash
SD_SEED_SOURCE=~/Documents/SpaceDesign npm run seed
```

目录数据（Skill 与工具）由 `scripts/build-catalogs.mjs` 从 mac 版 Swift 源同步，默认找
`~/Documents/GitHub/space-proto`；找不到就沿用已提交的 `src/shared/catalogs.ts`，不影响构建。

## 目录

```
extension/      Manifest V3 浏览器插件（打包时进 extraResources）
src/main/       Electron 主进程：数据读写、sd:// 协议、隐藏窗口截图、自检、浏览器插件宿主
  platform.ts   macOS / Windows 差异（废纸篓、跑命令、找命令行工具、更新包安装、Node 宿主登记）
src/preload/    contextBridge API
src/renderer/   React 界面与样式
src/shared/     类型与目录数据
resources/     种子内容、两个平台的图标、macOS 签名权限
scripts/       种子、目录、图标与发布脚本
```
