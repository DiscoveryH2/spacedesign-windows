# SpaceDesign Windows 客户端：给 Agent 的说明

Electron + React + TypeScript 的 Windows 客户端，当前版本 1.5.0，正式发布只发 Windows（MSI 安装包 / 便携包）。
代码里保留 macOS 打包配置，但 macOS 不在发布范围内，也不需要 Apple 证书或 Mac 环境。

## 加功能的规则

- 一个功能只写一次。界面在 `src/renderer`，业务和文件读写在 `src/main`，两边共用。
- 要碰系统的地方（废纸篓、跑命令、找命令行工具、装更新、设备号、快捷键文案），先在 `src/main/platform.ts` 加一个函数，
  macOS 和 Windows 都实现，业务代码只调它。不要在业务代码里写 `process.platform === ...`。
- 界面上的快捷键和系统叫法从 `boot.modKey`（⌘ 或 Ctrl+）、`boot.trashName`（废纸篓或回收站）取，不写死。
- 新的 IPC：主进程 `ipcMain.handle` → `src/preload/index.ts` → `src/renderer/src/api.ts` 的类型，三处一起加。
- 改完跑：`npm run typecheck`、`npm run build`、`SPACEDESIGN_ROOT=<临时目录> SD_SELFTEST=1 npx electron .`
  （macOS 上要 `env -u ELECTRON_RUN_AS_NODE`）。新的数据层逻辑顺手加进自检。

## 数据格式（和原生版必须一致）

- 数据目录结构见 README。`meta.json` 字段要让原生版的 Swift Codable 能解码：缺字段或多出类型不对的字段，原生版会读不出这份数据。
- 时间一律用 `isoNow()`（`src/main/store.ts`），不带毫秒。Swift `.iso8601` 解码器不认毫秒。
- 文档 meta 必须有 `templateSlug`、`templateName`、`protoID`、`scope`、`created`、`updated`。
- 评论存在设计目录的 `comments.json`，按页面文件名分组；风格卡、设计、文档的其余文件格式见原生版 AGENTS.md。
- 授权文件 `entitlement.json` 在 userData（macOS `~/Library/Application Support/SpaceDesign`，Windows `%APPDATA%\SpaceDesign`），
  格式 `{ code, used }`，与原生版同一个文件。设备号是平台硬件编号（IOPlatformUUID / MachineGuid）加盐 SHA-256 取前 32 位，
  macOS 上和原生版算出来一样，老用户换到这一版不用重新激活。

## 作者的规则（必须遵守）

- 界面文案、提示词：不用破折号，不用 emoji，不用「不是 X，是 Y」句式；简练，直接说痛点。
- 不 commit、不 push、不发版、不部署，除非作者明确要求；对外的写操作都先问。
- 密钥只放钥匙串、系统安全存储（`safeStorage`）或 Cloudflare 加密变量，不写进任何文件、提交或回复。
- 删除走 `store.stageDelete` + 提示条「撤销」，最后进废纸篓 / 回收站，不永久删除。
- 复杂留给系统，不留给用户：能判断的不问，此刻没用的不出现；会丢东西的操作可撤销；文件变化安静刷新。
- 预览只在页面文件真的改了时重载（`prototypes:mtime`），评论、meta 变化不刷预览。

## 发版

见 `RELEASE.md`。版本号只改 `package.json`，说明写 `CHANGELOG.md`。
Windows 正式包用 `npm run pack:win:msi`，免安装包用 `npm run pack:win:portable`，
打包后跑 `npm run verify:release` 与 `npm run stage:release`。
本机启用 WDAC 时 NSIS 会在生成阶段被拦截，用 MSI；`build.msi.additionalLightArgs` 里的 `-sval`
是为了在受限机器上跳过 WiX 的 ICE 校验，正常机器可以删掉。
证书、密码和签名私钥只从环境变量取，不写进任何文件。
