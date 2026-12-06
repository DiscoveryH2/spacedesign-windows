---
version: alpha
name: "Anthropic 研究官网"
description: "1:1 参考 Anthropic 官网实测设计系统：暖米 `#FAF9F5` 画布、深炭 `#141413` 衬线标题、陶土/鼠尾草/燕麦哑光色块与新闻论文行列表。"
colors:
  primary: "#B84B2A"
  primaryText: "#FFFFFF"
  secondary: "#2F6F5B"
  background: "#FAF9F5"
  surface: "#F0EDE4"
  surfaceMuted: "#E7E2D6"
  sidebar: "#F5F4ED"
  text: "#141413"
  textSecondary: "#595750"
  border: "#DDD7C9"
  success: "#2F6F5B"
  warning: "#B45309"
  danger: "#B91C1C"
typography:
  h1:
    fontFamily: "Georgia, 'Songti SC', 'STSong', 'Noto Serif SC', serif"
    fontSize: "30px"
    fontWeight: "500"
    lineHeight: "1.25"
  h2:
    fontFamily: "Georgia, 'Songti SC', -apple-system, 'PingFang SC', serif"
    fontSize: "16px"
    fontWeight: "500"
    lineHeight: "1.4"
  body:
    fontFamily: "Georgia, 'Songti SC', -apple-system, 'PingFang SC', serif"
    fontSize: "15.5px"
    fontWeight: "400"
    lineHeight: "1.65"
  caption:
    fontFamily: "Georgia, 'Songti SC', -apple-system, 'PingFang SC', serif"
    fontSize: "12px"
    fontWeight: "400"
    lineHeight: "1.5"
rounded:
  sm: "8px"
  md: "16px"
  lg: "22px"
spacing:
  sm: "8px"
  md: "18px"
  lg: "40px"
components:
  page:
    layout: "dm-anthropic"
    headingStyle: "editorial-serif"
    bgPattern: "none"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primaryText}"
    borderRadius: "10px"
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    borderRadius: "{rounded.lg}"
    shadow: "none"
    style: "hairline"
---

## 1. 视觉气质与布局骨架

- **目标平台**：桌面响应式网页（推荐基准宽度 1280px，流式自适应）
- **设计来源**：[1:1 参考 Anthropic 官网与 Uizze 实测规范](https://www.anthropic.com)（CC0 / 自有提炼）
- **布局骨架**：暖纸研究官网（`layout: dm-anthropic`）
- **表面质感**：1px 极细描边（`style: hairline`），按钮圆角 `10px`，卡片圆角 `22px`
- **整体气质**：克制、学术、充满人文温度。没有炫技暗黑发光，用暖纸米白、陶土与鼠尾草哑光大色块配衬线标题，建立极高的专业可信度。
- **版式要点**：极简暖纸顶栏（研究/安全对齐/最新论文多页切换）+ 巨型左对齐衬线宣言 + 非对称哑光色块与实景图拼贴 + 1px 细线研究动态列表。

## 2. 色彩角色与层级规则

- **主色（Primary `#B84B2A`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#2F6F5B` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#FAF9F5`，侧栏底色 `#F5F4ED`，卡片表面 `#F0EDE4`，填充浅层 `#E7E2D6`，边框使用 `1px solid #DDD7C9`。
- **文字与语义色**：主文字 `#141413`，辅助文字 `#595750`，成功 `#2F6F5B`、提醒 `#B45309`、危险 `#B91C1C`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`Georgia, 'Songti SC', -apple-system, 'PingFang SC', serif`，标题性格为「人文衬线标题」。
- **字号与行高**：正文基准 `15.5px`，多行中文行高保持 `1.65`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 严禁冷紫蓝霓虹渐变与重投影，全部色块保持低饱和纸感哑光
- 大标题用中细字重衬线体，不要粗笨黑体
- 新闻与论文列表用 1px 细线上下分隔，右对齐日期
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`dm-anthropic`）与按钮圆角（`10px`）。