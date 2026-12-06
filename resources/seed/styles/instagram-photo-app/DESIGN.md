---
version: alpha
name: "Instagram 摄影社区 APP"
description: "1:1 参考 Instagram iOS 的图文社交规范：纯白 `#FFFFFF` 画布、彩色快拍圆环、全宽无边距实景大图与 3 列无缝网格。"
colors:
  primary: "#0064E0"
  primaryText: "#FFFFFF"
  secondary: "#E1306C"
  background: "#FFFFFF"
  surface: "#FAFAFA"
  surfaceMuted: "#EFEFEF"
  sidebar: "#FFFFFF"
  text: "#0A0A0A"
  textSecondary: "#595959"
  border: "#E5E5E5"
  success: "#16A34A"
  warning: "#F59E0B"
  danger: "#E11D48"
typography:
  h1:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: "600"
    lineHeight: "1.25"
  h2:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: "600"
    lineHeight: "1.4"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "13.5px"
    fontWeight: "400"
    lineHeight: "1.45"
  caption:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: "400"
    lineHeight: "1.5"
rounded:
  sm: "8px"
  md: "12px"
  lg: "18px"
spacing:
  sm: "6px"
  md: "12px"
  lg: "16px"
components:
  page:
    layout: "app-instagram"
    headingStyle: "compact-ui"
    bgPattern: "none"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primaryText}"
    borderRadius: "8px"
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    borderRadius: "{rounded.lg}"
    shadow: "none"
    style: "hairline"
---

## 1. 视觉气质与布局骨架

- **目标平台**：原生移动 APP 视口（基准宽度 393×852，含顶部状态栏留白与底部 TabBar / Home Indicator 留白）
- **设计来源**：[1:1 参考 Instagram iOS](https://www.instagram.com)（CC0 / 自有提炼）
- **布局骨架**：全宽摄影社区（`layout: app-instagram`）
- **表面质感**：1px 极细描边（`style: hairline`），按钮圆角 `8px`，卡片圆角 `18px`
- **整体气质**：视觉内容零干扰的纯白相框。界面退到最低限度，让 4:5 全宽摄影照片与 3 列无缝图片墙自己说话。
- **版式要点**：顶部字标 + 横向彩色光环 Story 条 + 全宽实景摄影动态卡片 + 底部 3 页切换（信息流/探索 3 列网格/个人摄影主页）。

## 2. 色彩角色与层级规则

- **主色（Primary `#0064E0`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#E1306C` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#FFFFFF`，侧栏底色 `#FFFFFF`，卡片表面 `#FAFAFA`，填充浅层 `#EFEFEF`，边框使用 `1px solid #E5E5E5`。
- **文字与语义色**：主文字 `#0A0A0A`，辅助文字 `#595959`，成功 `#16A34A`、提醒 `#F59E0B`、危险 `#E11D48`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif`，标题性格为「紧凑工具字阶」。
- **字号与行高**：正文基准 `13.5px`，多行中文行高保持 `1.45`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 信息流照片全宽铺满屏幕不留左右白边
- 探索与个人页采用 1.5px 极细间隙 3 列正方形网格
- 点赞、评论、分享图标用 1.8px 线性风格
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`app-instagram`）与按钮圆角（`8px`）。