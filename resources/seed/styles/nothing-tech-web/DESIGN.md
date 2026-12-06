---
version: alpha
name: "Nothing 点阵科技官网"
description: "1:1 参考 Nothing 官网的透明极客美学：工业浅灰 `#F5F5F5`、纯黑点阵风格等宽标题、信号红 `#D71921` 指示灯与极简网格产品卡。"
colors:
  primary: "#D71921"
  primaryText: "#FFFFFF"
  secondary: "#0B0B0B"
  background: "#F5F5F5"
  surface: "#FFFFFF"
  surfaceMuted: "#EAEAEA"
  sidebar: "#F5F5F5"
  text: "#0B0B0B"
  textSecondary: "#525252"
  border: "#D4D4D4"
  success: "#16A34A"
  warning: "#D97706"
  danger: "#D71921"
typography:
  h1:
    fontFamily: "ui-monospace, 'SF Mono', Menlo, 'PingFang SC', monospace"
    fontSize: "30px"
    fontWeight: "700"
    lineHeight: "1.25"
  h2:
    fontFamily: "ui-monospace, 'SF Mono', Menlo, 'PingFang SC', monospace"
    fontSize: "16px"
    fontWeight: "700"
    lineHeight: "1.4"
  body:
    fontFamily: "ui-monospace, 'SF Mono', Menlo, 'PingFang SC', monospace"
    fontSize: "14px"
    fontWeight: "400"
    lineHeight: "1.6"
  caption:
    fontFamily: "ui-monospace, 'SF Mono', Menlo, 'PingFang SC', monospace"
    fontSize: "12px"
    fontWeight: "400"
    lineHeight: "1.5"
rounded:
  sm: "2px"
  md: "6px"
  lg: "12px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "32px"
components:
  page:
    layout: "dm-nothing"
    headingStyle: "display-bold"
    bgPattern: "dots"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primaryText}"
    borderRadius: "999px"
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    borderRadius: "{rounded.lg}"
    shadow: "none"
    style: "hairline"
---

## 1. 视觉气质与布局骨架

- **目标平台**：桌面响应式网页（推荐基准宽度 1280px，流式自适应）
- **设计来源**：[1:1 参考 Nothing Tech 官网视觉规范](https://nothing.tech)（CC0 / 自有提炼）
- **布局骨架**：点阵科技官网（`layout: dm-nothing`）
- **表面质感**：1px 极细描边（`style: hairline`），按钮圆角 `999px`，卡片圆角 `12px`
- **整体气质**：像拆开外壳的未来消费电子。纯白点阵网格背景、等宽大写编号、单颗信号红圆点与高对比产品实拍，极客感拉满。
- **版式要点**：点阵等宽顶栏（Phone/Ear/OS 多页切换）+ 满幅左右分栏产品舞台（带点阵标题、红色呼吸灯与实拍图）+ 下方硬件模块网格。

## 2. 色彩角色与层级规则

- **主色（Primary `#D71921`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#0B0B0B` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#F5F5F5`，侧栏底色 `#F5F5F5`，卡片表面 `#FFFFFF`，填充浅层 `#EAEAEA`，边框使用 `1px solid #D4D4D4`。
- **文字与语义色**：主文字 `#0B0B0B`，辅助文字 `#525252`，成功 `#16A34A`、提醒 `#D97706`、危险 `#D71921`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`ui-monospace, 'SF Mono', Menlo, 'PingFang SC', monospace`，标题性格为「紧字距大标题」。
- **字号与行高**：正文基准 `14px`，多行中文行高保持 `1.6`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 标题与编号用等宽/点阵气质字形，拒绝花哨艺术字
- 信号红 `#D71921` 只用在状态圆点与核心订购入口
- 界面保持黑白灰三色高反差，不混入紫蓝科技渐变
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`dm-nothing`）与按钮圆角（`999px`）。