---
version: alpha
name: "素墨光影笔记 APP"
description: "暖白画廊纸感与光学磨砂玻璃结合的极简移动笔记规范，以哑光炭黑、香槟暖金与极疏朗留白构建三屏手记体验。"
colors:
  primary: "#171512"
  primaryText: "#F6F2E9"
  secondary: "#BE9948"
  background: "#FCFAF6"
  surface: "#FFFFFF"
  surfaceMuted: "#F5F2EB"
  sidebar: "#F5F2EB"
  text: "#1A1917"
  textSecondary: "#6E685E"
  border: "#E8E4DC"
  success: "#4B7D5B"
  warning: "#B8842E"
  danger: "#B84A39"
typography:
  h1:
    fontFamily: "Georgia, 'Songti SC', 'STSong', 'Noto Serif SC', serif"
    fontSize: "30px"
    fontWeight: "600"
    lineHeight: "1.25"
  h2:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: "600"
    lineHeight: "1.4"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: "400"
    lineHeight: "1.6"
  caption:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: "400"
    lineHeight: "1.5"
rounded:
  sm: "3px"
  md: "18px"
  lg: "22px"
spacing:
  sm: "8px"
  md: "14px"
  lg: "20px"
components:
  page:
    layout: "app-ink-frost-notes"
    headingStyle: "editorial-serif"
    bgPattern: "none"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primaryText}"
    borderRadius: "999px"
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    borderRadius: "{rounded.lg}"
    shadow: "0 10px 26px rgba(32,26,18,0.05)"
    style: "soft-shadow"
---

## 1. 视觉气质与布局骨架

- **目标平台**：原生移动 APP 视口（基准宽度 393×852，含顶部状态栏留白与底部 TabBar / Home Indicator 留白）
- **设计来源**：每日精选 · 东方画廊光影提炼（CC0 / 自有提炼）
- **布局骨架**：素墨光影三屏手记（`layout: app-ink-frost-notes`）
- **表面质感**：轻阴影悬浮（`style: soft-shadow`），按钮圆角 `999px`，卡片圆角 `22px`
- **整体气质**：东方画廊的静谧秩序与光学材质张力并存。暖白宣纸画布叠加左半屏磨砂玻璃与鎏金墨石主视觉，以深炭黑金卡片锚定重点，文案极简克制，留白承担呼吸感。
- **版式要点**：三屏联动骨架：01 今日灵感（半屏磨砂光学切分 + 宋体诗意主标题 + 分体胶囊主按钮 + 黑金节律卡）、02 笔记目录（暖金与雾蓝光晕卡片流 + 炭黑精选合集卡）、03 语音手记（暖光阅读纸面 + 哑光黑金音频进度台 + 极简续读列）。

## 2. 色彩角色与层级规则

- **主色（Primary `#171512`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#F6F2E9`。次强调色 `#BE9948` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#FCFAF6`，侧栏底色 `#F5F2EB`，卡片表面 `#FFFFFF`，填充浅层 `#F5F2EB`，边框使用 `1px solid #E8E4DC`。
- **文字与语义色**：主文字 `#1A1917`，辅助文字 `#6E685E`，成功 `#4B7D5B`、提醒 `#B8842E`、危险 `#B84A39`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif`，标题性格为「人文衬线标题」。
- **字号与行高**：正文基准 `14px`，多行中文行高保持 `1.6`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 严禁堆砌密集小字与长段落副标题，每张卡片副信息控制在单行短字段内
- 主视觉光晕仅局部漫反射在卡片一角或磨砂层背后，保持画布 50% 以上纯净留白
- 微标签保持 2px 到 3px 硬朗微圆角与极细描边，主按钮与状态胶囊采用高对比黑金配色
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`app-ink-frost-notes`）与按钮圆角（`999px`）。