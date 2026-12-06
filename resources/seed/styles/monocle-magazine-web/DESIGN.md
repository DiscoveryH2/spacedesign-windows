---
version: alpha
name: "Monocle 全球杂志官网"
description: "1:1 参考 Monocle 官网的全球时事与生活方式杂志规范：纯白报刊底、黑色极细栏线、标志性暖黄 `#F5C400` 电台带与高对比衬线头条。"
colors:
  primary: "#1A1A1A"
  primaryText: "#FFFFFF"
  secondary: "#F5C400"
  background: "#FFFFFF"
  surface: "#F7F6F2"
  surfaceMuted: "#EFECE4"
  sidebar: "#F7F6F2"
  text: "#1A1A1A"
  textSecondary: "#57554E"
  border: "#DCD8CE"
  success: "#1B7A46"
  warning: "#B45309"
  danger: "#B91C1C"
typography:
  h1:
    fontFamily: "Georgia, 'Songti SC', 'STSong', 'Noto Serif SC', serif"
    fontSize: "30px"
    fontWeight: "700"
    lineHeight: "1.25"
  h2:
    fontFamily: "Georgia, 'Songti SC', 'PingFang SC', serif"
    fontSize: "16px"
    fontWeight: "700"
    lineHeight: "1.4"
  body:
    fontFamily: "Georgia, 'Songti SC', 'PingFang SC', serif"
    fontSize: "14.5px"
    fontWeight: "400"
    lineHeight: "1.65"
  caption:
    fontFamily: "Georgia, 'Songti SC', 'PingFang SC', serif"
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
  lg: "32px"
components:
  page:
    layout: "dm-monocle"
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
    style: "structured"
---

## 1. 视觉气质与布局骨架

- **目标平台**：桌面响应式网页（推荐基准宽度 1280px，流式自适应）
- **设计来源**：[1:1 参考 Monocle 杂志官网视觉规范](https://monocle.com)（CC0 / 自有提炼）
- **布局骨架**：全球杂志官网（`layout: dm-monocle`）
- **表面质感**：规整表格框线（`style: structured`），按钮圆角 `0px`，卡片圆角 `0px`
- **整体气质**：像翻开伦敦编辑部出版的精装月刊。黑色竖线切割报刊多栏、标志性暖黄 M24 广播直播条与全球城市实景摄影，干练又有品位。
- **版式要点**：顶部暖黄 M24 电台直播带 + 经典居中衬线刊头 + 多页分类导航（封面报道/城市指南/24h 电台）+ 报刊 3 栏头条与实景专题网格。

## 2. 色彩角色与层级规则

- **主色（Primary `#1A1A1A`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#F5C400` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#FFFFFF`，侧栏底色 `#F7F6F2`，卡片表面 `#F7F6F2`，填充浅层 `#EFECE4`，边框使用 `1px solid #DCD8CE`。
- **文字与语义色**：主文字 `#1A1A1A`，辅助文字 `#57554E`，成功 `#1B7A46`、提醒 `#B45309`、危险 `#B91C1C`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`Georgia, 'Songti SC', 'PingFang SC', serif`，标题性格为「人文衬线标题」。
- **字号与行高**：正文基准 `14.5px`，多行中文行高保持 `1.65`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 坚持报刊 1px 直线分栏，不要卡片圆角与浮夸投影
- 暖黄 `#F5C400` 只用于电台直播条与刊期徽章，文字保持纯黑保证对比度
- 正文和头条坚持衬线字体，栏目名用全大写无衬线拉出层级
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`dm-monocle`）与按钮圆角（`0px`）。