# 更新记录

每个版本一节，标题写 `## v版本号`，`npm run release` 会把对应一节作为 GitHub Release 的说明。macOS 和 Windows 共用一份。

## v1.5.0

Electron 版从这一版起取代 macOS 原生版，原生版冻结在 1.4.0。App 的 bundle id 保持 `dev.space.SpaceDesign`，数据目录和授权文件不变，macOS 老用户会通过原生版既有更新器升级到这一版。

- macOS 与 Windows 共用一份 Electron 代码，功能与发版保持一致
- 浏览器插件进入正式版：Chrome、Edge、Arc 的 MV3 插件，Native Messaging 宿主在 macOS 写文件、Windows 写注册表
- MCP 增加写工具 `create_prototype`、`revise_prototype`、`add_page`、`create_doc`，保留免费额度校验；名字支持模糊匹配，带斜杠命令和会话记录
- 素材库改为从云端清单同步，风格 65 套、元素 92 个，已下架内容自动清理，种子随安装包内置
- 文档支持块编辑器（斜杠菜单、拖动排序、表格、快捷键），飞书推送改为覆盖同一份并记录文档地址，新增模板复制与编辑、目录树拖拽
- 新建设计补齐风格混搭、参考图、设计信息面板与推荐 Agent；等待页显示「谁在写」，风格提取做真实背景 Alpha 合成、截图真实取色和 DESIGN.md 校验
- 元素支持「套用到风格」，内置卡自动另存为我的风格，可撤销；重命名风格同步 DESIGN.md
- 侧栏收起后悬停浮出完整菜单，窗口位置与大小记忆，Windows 也有菜单和快捷键
- 风格卡支持三屏截图轮播与悬停实时预览；灵感库限制并发视频、失焦暂停，补上 27 个灵感站点
- 免费版不能复制精选风格和元素给 Agent；新增匿名使用统计与开关
- 发布链路：Windows 安装包加 Authenticode 签名；macOS dmg 单独 Developer ID 签名、公证并 staple，之后才签 SDU1 更新签名

## v1.2.0

- macOS 与 Windows 改为同一份代码，功能和发版保持一致
- 删除设计、文档、风格和模板后可以撤销，之后放进废纸篓或回收站
- 设计预览支持改文字和评论，评论一键复制给 Agent，改完自动清除
- 文档支持推送到飞书、钉钉、腾讯文档或自定义目标，支持导入本地 Markdown
- 新增检查更新与 App 内更新、意见反馈
