---
version: alpha
name: "Leica 徕卡光学官网"
description: "1:1 参考 Leica 官网的德国光学工业画廊规范：深黑 `#0E0E0F` 画布、唯一标志性红点 `#E20613`、全幅纪实摄影与极简参数对照。"
colors:
  primary: "#E20613"
  primaryText: "#FFFFFF"
  secondary: "#FFFFFF"
  background: "#0E0E0F"
  surface: "#17171A"
  surfaceMuted: "#222226"
  sidebar: "#0E0E0F"
  text: "#FFFFFF"
  textSecondary: "#A1A1AA"
  border: "#2E2E33"
  success: "#22C55E"
  warning: "#F59E0B"
  danger: "#E20613"
typography:
  h1:
    fontFamily: "'Helvetica Neue', Arial, 'PingFang SC', sans-serif"
    fontSize: "30px"
    fontWeight: "500"
    lineHeight: "1.25"
  h2:
    fontFamily: "'Helvetica Neue', Arial, 'PingFang SC', sans-serif"
    fontSize: "16px"
    fontWeight: "500"
    lineHeight: "1.4"
  body:
    fontFamily: "'Helvetica Neue', Arial, 'PingFang SC', sans-serif"
    fontSize: "14.5px"
    fontWeight: "400"
    lineHeight: "1.6"
  caption:
    fontFamily: "'Helvetica Neue', Arial, 'PingFang SC', sans-serif"
    fontSize: "12px"
    fontWeight: "400"
    lineHeight: "1.5"
rounded:
  sm: "0px"
  md: "2px"
  lg: "4px"
spacing:
  sm: "8px"
  md: "18px"
  lg: "40px"
components:
  page:
    layout: "dm-leica"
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
    style: "filled-dark"
---

## 1. 视觉气质与布局骨架

- **目标平台**：桌面响应式网页（推荐基准宽度 1280px，流式自适应）
- **设计来源**：[1:1 参考 Leica Camera 官网视觉规范](https://leica-camera.com)（CC0 / 自有提炼）
- **布局骨架**：徕卡光学官网（`layout: dm-leica`）
- **表面质感**：深色阶分层（`style: filled-dark`），按钮圆角 `0px`，卡片圆角 `4px`
- **整体气质**：德系光学仪器的冷峻与克制。深黑底色托起高对比黑白与低饱和纪实大片，整屏只有一枚经典红色圆点与主按钮释放视觉焦点。
- **版式要点**：黑色细边顶栏（左红点字标 + M 系列/光学镜头/影廊多页切换）+ 全幅摄影大片主视觉 + 下方暗色机型与光学参数对照表。

## 2. 色彩角色与层级规则

- **主色（Primary `#E20613`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#FFFFFF` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#0E0E0F`，侧栏底色 `#0E0E0F`，卡片表面 `#17171A`，填充浅层 `#222226`，边框使用 `1px solid #2E2E33`。
- **文字与语义色**：主文字 `#FFFFFF`，辅助文字 `#A1A1AA`，成功 `#22C55E`、提醒 `#F59E0B`、危险 `#E20613`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`'Helvetica Neue', Arial, 'PingFang SC', sans-serif`，标题性格为「紧凑工具字阶」。
- **字号与行高**：正文基准 `14.5px`，多行中文行高保持 `1.6`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 红点 `#E20613` 全屏克制出现，只给品牌标和主行动按钮
- 摄影画面边缘锐利 0px，不加彩色滤镜与多余角标
- 焦段、光圈、传感器规格统一使用等宽数字排版
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`dm-leica`）与按钮圆角（`0px`）。