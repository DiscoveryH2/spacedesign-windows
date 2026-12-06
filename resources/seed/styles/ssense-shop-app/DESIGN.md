---
version: alpha
name: "SSENSE 买手电商购物 APP"
description: "1:1 参考 SSENSE iOS 的极简奢侈品买手规范：纯白 `#FFFFFF` 画布、1px 极细网格、全大写品牌名与悬浮实算购物袋胶囊。"
colors:
  primary: "#0A0A0A"
  primaryText: "#FFFFFF"
  secondary: "#737373"
  background: "#FFFFFF"
  surface: "#FFFFFF"
  surfaceMuted: "#F4F4F4"
  sidebar: "#FFFFFF"
  text: "#0A0A0A"
  textSecondary: "#595959"
  border: "#E5E5E5"
  success: "#15803D"
  warning: "#B45309"
  danger: "#B91C1C"
typography:
  h1:
    fontFamily: "'Helvetica Neue', Helvetica, Arial, 'PingFang SC', sans-serif"
    fontSize: "20px"
    fontWeight: "600"
    lineHeight: "1.25"
  h2:
    fontFamily: "'Helvetica Neue', Helvetica, Arial, 'PingFang SC', sans-serif"
    fontSize: "16px"
    fontWeight: "600"
    lineHeight: "1.4"
  body:
    fontFamily: "'Helvetica Neue', Helvetica, Arial, 'PingFang SC', sans-serif"
    fontSize: "13px"
    fontWeight: "400"
    lineHeight: "1.5"
  caption:
    fontFamily: "'Helvetica Neue', Helvetica, Arial, 'PingFang SC', sans-serif"
    fontSize: "12px"
    fontWeight: "400"
    lineHeight: "1.5"
rounded:
  sm: "0px"
  md: "2px"
  lg: "4px"
spacing:
  sm: "6px"
  md: "14px"
  lg: "20px"
components:
  page:
    layout: "app-ssense"
    headingStyle: "compact-ui"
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

- **目标平台**：原生移动 APP 视口（基准宽度 393×852，含顶部状态栏留白与底部 TabBar / Home Indicator 留白）
- **设计来源**：[1:1 参考 SSENSE iOS 买手电商](https://www.ssense.com)（CC0 / 自有提炼）
- **布局骨架**：标准侧栏中台（`layout: app-ssense`）
- **表面质感**：1px 极细描边（`style: hairline`），按钮圆角 `0px`，卡片圆角 `4px`
- **整体气质**：冷静凌厉的当代买手店气质。极细黑线与纯白留白衬托实景造型大片，每次点击加购，底部黑色购物袋胶囊都会即时弹跳算总价。
- **版式要点**：顶部全大写字标与分类筛选 + Ken Burns 慢缩放时尚主视觉 + 双列买手单品网格（支持实时加购算总价与推入详情）+ 3 页切换（精选/品牌/购物袋）。

## 2. 色彩角色与层级规则

- **主色（Primary `#0A0A0A`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#737373` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#FFFFFF`，侧栏底色 `#FFFFFF`，卡片表面 `#FFFFFF`，填充浅层 `#F4F4F4`，边框使用 `1px solid #E5E5E5`。
- **文字与语义色**：主文字 `#0A0A0A`，辅助文字 `#595959`，成功 `#15803D`、提醒 `#B45309`、危险 `#B91C1C`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`'Helvetica Neue', Helvetica, Arial, 'PingFang SC', sans-serif`，标题性格为「紧凑工具字阶」。
- **字号与行高**：正文基准 `13px`，多行中文行高保持 `1.5`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 全站克制零圆角或极小切角，禁用满减红包与大红促销角标
- 品牌名全大写、价格用等宽细体
- 底部悬浮购物袋条随加购即时跳动更新件数与总金额
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`app-ssense`）与按钮圆角（`0px`）。