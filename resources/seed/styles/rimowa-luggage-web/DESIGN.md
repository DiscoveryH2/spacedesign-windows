---
version: alpha
name: "RIMOWA 奢华旅行官网"
description: "1:1 参考 RIMOWA 官网的德系奢华旅行规范：银白 `#F8F8F7` 画布、标志性沟槽竖纹纹理、纤细全大写字距与大幅建筑旅行摄影。"
colors:
  primary: "#141414"
  primaryText: "#FFFFFF"
  secondary: "#8C8C88"
  background: "#F8F8F7"
  surface: "#FFFFFF"
  surfaceMuted: "#ECECE9"
  sidebar: "#F8F8F7"
  text: "#141414"
  textSecondary: "#575755"
  border: "#DCDCD7"
  success: "#1F6E43"
  warning: "#9A6700"
  danger: "#B42318"
typography:
  h1:
    fontFamily: "'Helvetica Neue', Helvetica, 'PingFang SC', sans-serif"
    fontSize: "30px"
    fontWeight: "400"
    lineHeight: "1.25"
  h2:
    fontFamily: "'Helvetica Neue', Helvetica, 'PingFang SC', sans-serif"
    fontSize: "16px"
    fontWeight: "400"
    lineHeight: "1.4"
  body:
    fontFamily: "'Helvetica Neue', Helvetica, 'PingFang SC', sans-serif"
    fontSize: "13.5px"
    fontWeight: "400"
    lineHeight: "1.6"
  caption:
    fontFamily: "'Helvetica Neue', Helvetica, 'PingFang SC', sans-serif"
    fontSize: "12px"
    fontWeight: "400"
    lineHeight: "1.5"
rounded:
  sm: "0px"
  md: "0px"
  lg: "0px"
spacing:
  sm: "8px"
  md: "18px"
  lg: "44px"
components:
  page:
    layout: "dm-rimowa"
    headingStyle: "tight-display"
    bgPattern: "none"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primaryText}"
    borderRadius: "0px"
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    borderRadius: "{rounded.lg}"
    shadow: "none"
    style: "hairline"
---

## 1. 视觉气质与布局骨架

- **目标平台**：桌面响应式网页（推荐基准宽度 1280px，流式自适应）
- **设计来源**：[1:1 参考 RIMOWA 官网视觉规范](https://www.rimowa.com)（CC0 / 自有提炼）
- **布局骨架**：沟槽奢旅官网（`layout: dm-rimowa`）
- **表面质感**：1px 极细描边（`style: hairline`），按钮圆角 `0px`，卡片圆角 `0px`
- **整体气质**：德系奢华工艺的克制与冷冽。标志性的铝镁合金垂直沟槽肌理、宽字距纤细全大写字标与大片建筑感旅行摄影，几乎不用彩色。
- **版式要点**：居中宽字距字标顶栏（Classic 系列/旅行故事/终身质保多页切换）+ 全幅旅行大片首屏 + 沟槽纹理背景上的 3 列商品陈列。

## 2. 色彩角色与层级规则

- **主色（Primary `#141414`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#8C8C88` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#F8F8F7`，侧栏底色 `#F8F8F7`，卡片表面 `#FFFFFF`，填充浅层 `#ECECE9`，边框使用 `1px solid #DCDCD7`。
- **文字与语义色**：主文字 `#141414`，辅助文字 `#575755`，成功 `#1F6E43`、提醒 `#9A6700`、危险 `#B42318`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`'Helvetica Neue', Helvetica, 'PingFang SC', sans-serif`，标题性格为「紧凑工具字阶」。
- **字号与行高**：正文基准 `13.5px`，多行中文行高保持 `1.6`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 全站 0px 直角与极细边框，禁用卡通图标与促销标签
- 品牌字标与分类标题拉宽字距（0.18em 到 0.28em）
- 配色严格收敛在银白、浅灰、石墨黑与少量香槟金金属质感
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`dm-rimowa`）与按钮圆角（`0px`）。