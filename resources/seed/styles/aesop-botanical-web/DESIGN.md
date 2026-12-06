---
version: alpha
name: "Aesop 植物护肤官网"
description: "1:1 参考 Aesop 官网的自然建筑美学：暖米 `#FFFEF2` 画布、深炭褐 `#333333` 主文、左文右大片实景摄影与无圆角边框按钮。"
colors:
  primary: "#333333"
  primaryText: "#FFFEF2"
  secondary: "#6B5B45"
  background: "#FFFEF2"
  surface: "#F6F5E8"
  surfaceMuted: "#ECEAD9"
  sidebar: "#F6F5E8"
  text: "#333333"
  textSecondary: "#5E5C54"
  border: "#D6D3C4"
  success: "#2F6846"
  warning: "#9A6700"
  danger: "#B42318"
typography:
  h1:
    fontFamily: "Georgia, 'Songti SC', 'STSong', 'Noto Serif SC', serif"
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
    fontSize: "14.5px"
    fontWeight: "400"
    lineHeight: "1.7"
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
    layout: "dm-aesop"
    headingStyle: "editorial-serif"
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
- **设计来源**：[1:1 参考 Aesop 官网视觉规范](https://www.aesop.com)（CC0 / 自有提炼）
- **布局骨架**：植物护肤官网（`layout: dm-aesop`）
- **表面质感**：1px 极细描边（`style: hairline`），按钮圆角 `0px`，卡片圆角 `0px`
- **整体气质**：像走进木质与石材构成的植物实验室。大片暖米亚麻底色、克制衬线标题、低饱和实景摄影与 0px 细边按钮，安静而极具质感。
- **版式要点**：顶部公告细条 + 炭褐顶栏导航（支持切换护肤/香氛/门店空间 3 个页面）+ 左右不对称大片首屏 + 横排琥珀瓶商品画廊。

## 2. 色彩角色与层级规则

- **主色（Primary `#333333`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFEF2`。次强调色 `#6B5B45` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#FFFEF2`，侧栏底色 `#F6F5E8`，卡片表面 `#F6F5E8`，填充浅层 `#ECEAD9`，边框使用 `1px solid #D6D3C4`。
- **文字与语义色**：主文字 `#333333`，辅助文字 `#5E5C54`，成功 `#2F6846`、提醒 `#9A6700`、危险 `#B42318`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`'Helvetica Neue', Helvetica, 'PingFang SC', sans-serif`，标题性格为「人文衬线标题」。
- **字号与行高**：正文基准 `14.5px`，多行中文行高保持 `1.7`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 全站 0px 直角，不用阴影和彩色渐变按钮
- 背景坚持暖米 `#FFFEF2` 与亚麻浅灰 `#F6F5E8`，不漂白成刺眼纯白
- 按钮固定 1px 细描边配右向细箭头，悬停反转为深炭褐底
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`dm-aesop`）与按钮圆角（`0px`）。