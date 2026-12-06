---
version: alpha
name: "Craft 精致卡片文档 APP"
description: "1:1 参考 Craft iOS 的高质感文档笔记规范：纯净纸白 `#FBFBFB`、实景风景封面头图、嵌套子页面卡片与极轻阴影层次。"
colors:
  primary: "#2563EB"
  primaryText: "#FFFFFF"
  secondary: "#7C3AED"
  background: "#FBFBFB"
  surface: "#FFFFFF"
  surfaceMuted: "#F2F3F5"
  sidebar: "#F7F7F9"
  text: "#18181B"
  textSecondary: "#5C5C66"
  border: "#E5E7EB"
  success: "#16A34A"
  warning: "#D97706"
  danger: "#DC2626"
typography:
  h1:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "30px"
    fontWeight: "700"
    lineHeight: "1.25"
  h2:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: "700"
    lineHeight: "1.4"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "14.5px"
    fontWeight: "400"
    lineHeight: "1.6"
  caption:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: "400"
    lineHeight: "1.5"
rounded:
  sm: "10px"
  md: "16px"
  lg: "22px"
spacing:
  sm: "8px"
  md: "14px"
  lg: "20px"
components:
  page:
    layout: "app-craft"
    headingStyle: "tight-display"
    bgPattern: "none"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primaryText}"
    borderRadius: "12px"
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    borderRadius: "{rounded.lg}"
    shadow: "0 12px 28px -16px rgba(24,24,27,0.14)"
    style: "soft-shadow"
---

## 1. 视觉气质与布局骨架

- **目标平台**：原生移动 APP 视口（基准宽度 393×852，含顶部状态栏留白与底部 TabBar / Home Indicator 留白）
- **设计来源**：[1:1 参考 Craft Docs iOS（Apple Design Award）](https://www.craft.do)（CC0 / 自有提炼）
- **布局骨架**：精致卡片文档（`layout: app-craft`）
- **表面质感**：轻阴影悬浮（`style: soft-shadow`），按钮圆角 `12px`，卡片圆角 `22px`
- **整体气质**：把冰冷的文档变成拿得出手的精美画册。实景风景头图卡、温润圆角嵌套子页与克制留白，让笔记阅读充满愉悦感。
- **版式要点**：顶部大标题与搜索 + 2 列带风景封面的文档卡片网格 + 底部 3 页切换（文档库/今日日程/单篇沉浸阅读）。

## 2. 色彩角色与层级规则

- **主色（Primary `#2563EB`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#7C3AED` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#FBFBFB`，侧栏底色 `#F7F7F9`，卡片表面 `#FFFFFF`，填充浅层 `#F2F3F5`，边框使用 `1px solid #E5E7EB`。
- **文字与语义色**：主文字 `#18181B`，辅助文字 `#5C5C66`，成功 `#16A34A`、提醒 `#D97706`、危险 `#DC2626`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif`，标题性格为「紧凑工具字阶」。
- **字号与行高**：正文基准 `14.5px`，多行中文行高保持 `1.6`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 文档卡片封面保持统一 4:3 圆角比例，标题左对齐贴底清晰可读
- 嵌套子页面用带左色条或小缩略图的独立圆角块呈现
- 避免工具栏图标堆砌，保留极简正文留白
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`app-craft`）与按钮圆角（`12px`）。