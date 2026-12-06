---
version: alpha
name: "Nike SNKRS 球鞋发售 APP"
description: "1:1 参考 Nike SNKRS iOS 的潮流发售规范：画廊浅灰白衬底、全幅实景鞋款舞台、高反差黑红倒计时与弹簧形变抽签交互。"
colors:
  primary: "#111111"
  primaryText: "#FFFFFF"
  secondary: "#D91B24"
  background: "#F5F5F5"
  surface: "#FFFFFF"
  surfaceMuted: "#EAEAEA"
  sidebar: "#FFFFFF"
  text: "#111111"
  textSecondary: "#525252"
  border: "#E0E0E0"
  success: "#15803D"
  warning: "#D97706"
  danger: "#D91B24"
typography:
  h1:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "30px"
    fontWeight: "800"
    lineHeight: "1.25"
  h2:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: "800"
    lineHeight: "1.4"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: "400"
    lineHeight: "1.5"
  caption:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: "400"
    lineHeight: "1.5"
rounded:
  sm: "8px"
  md: "14px"
  lg: "22px"
spacing:
  sm: "8px"
  md: "14px"
  lg: "20px"
components:
  page:
    layout: "app-nike-snkrs"
    headingStyle: "display-bold"
    bgPattern: "none"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primaryText}"
    borderRadius: "999px"
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    borderRadius: "{rounded.lg}"
    shadow: "0 14px 30px -16px rgba(0,0,0,0.16)"
    style: "soft-shadow"
---

## 1. 视觉气质与布局骨架

- **目标平台**：原生移动 APP 视口（基准宽度 393×852，含顶部状态栏留白与底部 TabBar / Home Indicator 留白）
- **设计来源**：[1:1 参考 Nike SNKRS iOS](https://www.nike.com/launch)（CC0 / 自有提炼）
- **布局骨架**：标准侧栏中台（`layout: app-nike-snkrs`）
- **表面质感**：轻阴影悬浮（`style: soft-shadow`），按钮圆角 `999px`，卡片圆角 `22px`
- **整体气质**：像潮流球鞋美术馆配紧张的限量发售倒计时。球鞋在纯净画廊背景上轻盈浮游，点击尺码与抽签按钮会有干脆的形变反馈。
- **版式要点**：顶部发售分类栏 + 悬浮扫光球鞋舞台（实时倒计时 + 配色切换）+ EU 尺码选择网格与形变抽签主钮 + 3 页切换（精选发售/即将上架/我的鞋柜）。

## 2. 色彩角色与层级规则

- **主色（Primary `#111111`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#D91B24` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#F5F5F5`，侧栏底色 `#FFFFFF`，卡片表面 `#FFFFFF`，填充浅层 `#EAEAEA`，边框使用 `1px solid #E0E0E0`。
- **文字与语义色**：主文字 `#111111`，辅助文字 `#525252`，成功 `#15803D`、提醒 `#D97706`、危险 `#D91B24`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif`，标题性格为「紧字距大标题」。
- **字号与行高**：正文基准 `14px`，多行中文行高保持 `1.5`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 鞋款展示区留足纯白呼吸感，不叠花哨促销贴纸
- 倒计时、价格、尺码统一等宽粗体对齐
- 抽签按钮点击后平滑形变为已入队状态胶囊
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`app-nike-snkrs`）与按钮圆角（`999px`）。