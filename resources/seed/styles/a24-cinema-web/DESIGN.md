---
version: alpha
name: "A24 独立电影画廊官网"
description: "1:1 参考 A24 官网的电影展映规范：纯黑 `#0A0A0A` 背景、零圆角结构、极简全大写导航、2.39:1 宽银幕主剧照与 2:3 竖幅海报片单墙。"
colors:
  primary: "#FFFFFF"
  primaryText: "#0A0A0A"
  secondary: "#D4AF37"
  background: "#0A0A0A"
  surface: "#121212"
  surfaceMuted: "#1C1C1E"
  sidebar: "#0A0A0A"
  text: "#FFFFFF"
  textSecondary: "#A1A1A6"
  border: "#2A2A2D"
  success: "#22C55E"
  warning: "#D4AF37"
  danger: "#EF4444"
typography:
  h1:
    fontFamily: "'Helvetica Neue', Helvetica, Arial, 'PingFang SC', sans-serif"
    fontSize: "30px"
    fontWeight: "700"
    lineHeight: "1.25"
  h2:
    fontFamily: "'Helvetica Neue', Helvetica, Arial, 'PingFang SC', sans-serif"
    fontSize: "16px"
    fontWeight: "700"
    lineHeight: "1.4"
  body:
    fontFamily: "'Helvetica Neue', Helvetica, Arial, 'PingFang SC', sans-serif"
    fontSize: "14px"
    fontWeight: "400"
    lineHeight: "1.55"
  caption:
    fontFamily: "'Helvetica Neue', Helvetica, Arial, 'PingFang SC', sans-serif"
    fontSize: "12px"
    fontWeight: "400"
    lineHeight: "1.5"
rounded:
  sm: "0px"
  md: "0px"
  lg: "0px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "36px"
components:
  page:
    layout: "dm-a24"
    headingStyle: "display-bold"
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
- **设计来源**：[1:1 参考 A24 Films 官网视觉规范](https://a24films.com)（CC0 / 自有提炼）
- **布局骨架**：电影画廊官网（`layout: dm-a24`）
- **表面质感**：深色阶分层（`style: filled-dark`），按钮圆角 `0px`，卡片圆角 `0px`
- **整体气质**：像深夜独立影院的放映厅。纯黑界面完全退后，只剩宽银幕剧照光影、锋利直角边框、全大写片名与克制的上映档期信息。
- **版式要点**：透明极简全大写顶栏（左 A24 字标，中 FILMS/TV/DOCS/SHOP，右 AAA24）+ 全宽宽银幕电影主视觉（左下片名与直角描边按钮）+ 下方 4 列 2:3 竖版电影海报片单墙。

## 2. 色彩角色与层级规则

- **主色（Primary `#FFFFFF`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#0A0A0A`。次强调色 `#D4AF37` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#0A0A0A`，侧栏底色 `#0A0A0A`，卡片表面 `#121212`，填充浅层 `#1C1C1E`，边框使用 `1px solid #2A2A2D`。
- **文字与语义色**：主文字 `#FFFFFF`，辅助文字 `#A1A1A6`，成功 `#22C55E`、提醒 `#D4AF37`、危险 `#EF4444`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`'Helvetica Neue', Helvetica, Arial, 'PingFang SC', sans-serif`，标题性格为「紧字距大标题」。
- **字号与行高**：正文基准 `14px`，多行中文行高保持 `1.55`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 全站严格 0px 直角，禁用圆角卡片、彩色徽章和柔和投影
- 正文与标签保持全大写或极简短语，不写冗长产品营销文案
- 影片海报保持统一 2:3 竖幅比例，片名与上映状态紧贴海报下方左对齐
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`dm-a24`）与按钮圆角（`0px`）。