---
version: alpha
name: "小红书双列种草 APP"
description: "1:1 参考小红书 iOS 的双列内容社区规范：浅灰 `#F7F7F7` 衬底、高点击 3:4 实景封面瀑布流、紧凑双行标题与底部红色加号。"
colors:
  primary: "#D91B36"
  primaryText: "#FFFFFF"
  secondary: "#181818"
  background: "#F7F7F7"
  surface: "#FFFFFF"
  surfaceMuted: "#EFEFEF"
  sidebar: "#FFFFFF"
  text: "#181818"
  textSecondary: "#5E5E5E"
  border: "#EAEAEA"
  success: "#16A34A"
  warning: "#D97706"
  danger: "#D91B36"
typography:
  h1:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: "600"
    lineHeight: "1.25"
  h2:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: "600"
    lineHeight: "1.4"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: "400"
    lineHeight: "1.5"
  caption:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: "400"
    lineHeight: "1.5"
rounded:
  sm: "6px"
  md: "10px"
  lg: "16px"
spacing:
  sm: "6px"
  md: "10px"
  lg: "14px"
components:
  page:
    layout: "app-xiaohongshu"
    headingStyle: "compact-ui"
    bgPattern: "none"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primaryText}"
    borderRadius: "999px"
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    borderRadius: "{rounded.lg}"
    shadow: "0 2px 8px rgba(0,0,0,0.03)"
    style: "hairline"
---

## 1. 视觉气质与布局骨架

- **目标平台**：原生移动 APP 视口（基准宽度 393×852，含顶部状态栏留白与底部 TabBar / Home Indicator 留白）
- **设计来源**：[1:1 参考小红书 iOS](https://www.xiaohongshu.com)（CC0 / 自有提炼）
- **布局骨架**：双列种草瀑布（`layout: app-xiaohongshu`）
- **表面质感**：1px 极细描边（`style: hairline`），按钮圆角 `999px`，卡片圆角 `16px`
- **整体气质**：真实、高效、一眼扫过 4 条笔记。浅灰底托起 6px 紧密间距的纯白 3:4 实景图文卡，底部居中小红书红发布键极具辨识度。
- **版式要点**：顶部「关注 / 发现 / 附近」+ 横向频道词条 + 双列 3:4 实景图文瀑布流 + 底部居中红底「+」与 3 页切换（发现/附近/我的）。

## 2. 色彩角色与层级规则

- **主色（Primary `#D91B36`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#181818` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#F7F7F7`，侧栏底色 `#FFFFFF`，卡片表面 `#FFFFFF`，填充浅层 `#EFEFEF`，边框使用 `1px solid #EAEAEA`。
- **文字与语义色**：主文字 `#181818`，辅助文字 `#5E5E5E`，成功 `#16A34A`、提醒 `#D97706`、危险 `#D91B36`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif`，标题性格为「紧凑工具字阶」。
- **字号与行高**：正文基准 `13px`，多行中文行高保持 `1.5`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 双列卡片间距控制在 6px 左右，封面优先 3:4 竖图
- 标题最多两行，底部一行左头像昵称、右心形点赞数
- 小红书红仅用于选中下划线、发布按钮与点赞激活态
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`app-xiaohongshu`）与按钮圆角（`999px`）。