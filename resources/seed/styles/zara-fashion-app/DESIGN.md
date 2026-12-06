---
version: alpha
name: "ZARA 时尚画报电商 APP"
description: "1:1 参考 ZARA iOS 的高定时装画报购物规范：满屏竖幅大片、极细全大写分类导航、严格 0px 直角单品卡片与极简纯文字底栏。"
colors:
  primary: "#0A0A0A"
  primaryText: "#FFFFFF"
  secondary: "#737373"
  background: "#FFFFFF"
  surface: "#FFFFFF"
  surfaceMuted: "#F5F5F4"
  sidebar: "#FFFFFF"
  text: "#0A0A0A"
  textSecondary: "#525252"
  border: "#E5E5E5"
  success: "#15803D"
  warning: "#B45309"
  danger: "#B91C1C"
typography:
  h1:
    fontFamily: "Georgia, 'Songti SC', 'STSong', 'Noto Serif SC', serif"
    fontSize: "30px"
    fontWeight: "500"
    lineHeight: "1.25"
  h2:
    fontFamily: "'Helvetica Neue', Helvetica, Arial, 'PingFang SC', sans-serif"
    fontSize: "16px"
    fontWeight: "500"
    lineHeight: "1.4"
  body:
    fontFamily: "'Helvetica Neue', Helvetica, Arial, 'PingFang SC', sans-serif"
    fontSize: "13px"
    fontWeight: "400"
    lineHeight: "1.45"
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
  sm: "6px"
  md: "14px"
  lg: "22px"
components:
  page:
    layout: "app-zara"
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

- **目标平台**：原生移动 APP 视口（基准宽度 393×852，含顶部状态栏留白与底部 TabBar / Home Indicator 留白）
- **设计来源**：[1:1 参考 ZARA iOS 购物 App](https://www.zara.com)（CC0 / 自有提炼）
- **布局骨架**：高冷画报电商（`layout: app-zara`）
- **表面质感**：1px 极细描边（`style: hairline`），按钮圆角 `0px`，卡片圆角 `0px`
- **整体气质**：像一本翻开的巴黎时装杂志。满屏画报留出极大呼吸感，几乎没有任何图标装饰、促销红标或圆角按钮，全靠极细字体、黑白对比和 0px 锐利切边营造高级感。
- **版式要点**：顶部大号重叠衬线品牌字标 + 极细全大写分类条（WOMAN / MAN / KIDS）+ 满屏画报主视觉 + 0px 单品价格与尺码选择条 + 双列画报瀑布流 + 极简纯文字底栏（首页 / 搜索 / MENU / 购物袋 / 我的）。

## 2. 色彩角色与层级规则

- **主色（Primary `#0A0A0A`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#737373` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#FFFFFF`，侧栏底色 `#FFFFFF`，卡片表面 `#FFFFFF`，填充浅层 `#F5F5F4`，边框使用 `1px solid #E5E5E5`。
- **文字与语义色**：主文字 `#0A0A0A`，辅助文字 `#525252`，成功 `#15803D`、提醒 `#B45309`、危险 `#B91C1C`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`'Helvetica Neue', Helvetica, Arial, 'PingFang SC', sans-serif`，标题性格为「人文衬线标题」。
- **字号与行高**：正文基准 `13px`，多行中文行高保持 `1.45`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 全站严格 0px 直角，禁止圆角卡片、彩色促销角标、弹窗红包和渐变按钮
- 价格、尺码、货号使用克制的 11 到 13px 细体无衬线，不加粗轰炸
- 底部导航栏只用极简文字与中央加粗 MENU，不要花哨彩色图标
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`app-zara`）与按钮圆角（`0px`）。