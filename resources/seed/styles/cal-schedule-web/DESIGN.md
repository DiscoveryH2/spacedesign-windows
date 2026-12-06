---
version: alpha
name: "Cal.com 开源预约官网"
description: "1:1 参考 Cal.com 官网的开源效率工具规范：浅灰白画布 `#F4F4F5` 托起纯白细边框容器、纯黑 `#111111` 胶囊主按钮与首屏嵌入式真实日历预约器。"
colors:
  primary: "#111111"
  primaryText: "#FFFFFF"
  secondary: "#2563EB"
  background: "#FFFFFF"
  surface: "#FFFFFF"
  surfaceMuted: "#F4F4F5"
  sidebar: "#FAFAFA"
  text: "#111111"
  textSecondary: "#52525B"
  border: "#E4E4E7"
  success: "#16A34A"
  warning: "#D97706"
  danger: "#DC2626"
typography:
  h1:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', 'PingFang SC', 'Hiragino Sans GB', sans-serif"
    fontSize: "30px"
    fontWeight: "700"
    lineHeight: "1.25"
  h2:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', 'PingFang SC', 'Hiragino Sans GB', sans-serif"
    fontSize: "16px"
    fontWeight: "700"
    lineHeight: "1.4"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', 'PingFang SC', 'Hiragino Sans GB', sans-serif"
    fontSize: "15px"
    fontWeight: "400"
    lineHeight: "1.6"
  caption:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', 'PingFang SC', 'Hiragino Sans GB', sans-serif"
    fontSize: "12px"
    fontWeight: "400"
    lineHeight: "1.5"
rounded:
  sm: "8px"
  md: "12px"
  lg: "18px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "32px"
components:
  page:
    layout: "dm-cal"
    headingStyle: "tight-display"
    bgPattern: "none"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primaryText}"
    borderRadius: "10px"
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    borderRadius: "{rounded.lg}"
    shadow: "0 16px 40px -20px rgba(17,17,17,0.14)"
    style: "hairline"
---

## 1. 视觉气质与布局骨架

- **目标平台**：桌面响应式网页（推荐基准宽度 1280px，流式自适应）
- **设计来源**：[1:1 参考 Cal.com 官网与预约组件规范](https://cal.com)（CC0 / 自有提炼）
- **布局骨架**：开源预约官网（`layout: dm-cal`）
- **表面质感**：1px 极细描边（`style: hairline`），按钮圆角 `10px`，卡片圆角 `18px`
- **整体气质**：克制、利落、开箱即用。没有花哨色彩，几乎只用黑白灰三阶建立极清晰的秩序，首屏直接把真实可交互的产品预约组件搬到用户面前。
- **版式要点**：白色细边顶栏（Cal.com + 4 项导航 + 纯黑 Get started）+ 左文右实机预约器的不对称首屏（左侧大标题与评星徽章，右侧三栏嵌入式日历与可点时段列表）。

## 2. 色彩角色与层级规则

- **主色（Primary `#111111`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#2563EB` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#FFFFFF`，侧栏底色 `#FAFAFA`，卡片表面 `#FFFFFF`，填充浅层 `#F4F4F5`，边框使用 `1px solid #E4E4E7`。
- **文字与语义色**：主文字 `#111111`，辅助文字 `#52525B`，成功 `#16A34A`、提醒 `#D97706`、危险 `#DC2626`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', 'PingFang SC', 'Hiragino Sans GB', sans-serif`，标题性格为「紧凑工具字阶」。
- **字号与行高**：正文基准 `15px`，多行中文行高保持 `1.6`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 坚持纯黑 `#111111` 与中性灰白体系，不加花哨彩虹渐变或发光特效
- 日历网格和时段按钮必须使用 tabular-nums 等宽数字，选中态反白为纯黑底白字
- 首屏右侧直接展示真实产品交互片段，不用抽象装饰插画
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`dm-cal`）与按钮圆角（`10px`）。