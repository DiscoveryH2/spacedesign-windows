---
version: alpha
name: "Monzo 现代珊瑚金融 APP"
description: "1:1 参考 Monzo iOS 的消费级数字银行规范：标志亮珊瑚实体卡面、午夜海军蓝主色、即时消费分类流水与可视化存钱罐。"
colors:
  primary: "#112231"
  primaryText: "#FFFFFF"
  secondary: "#FF4F40"
  background: "#F6F7F9"
  surface: "#FFFFFF"
  surfaceMuted: "#EBEEF3"
  sidebar: "#FFFFFF"
  text: "#112231"
  textSecondary: "#52606D"
  border: "#DFE4EC"
  success: "#16A34A"
  warning: "#D97706"
  danger: "#E11D48"
typography:
  h1:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "30px"
    fontWeight: "700"
    lineHeight: "1.25"
  h2:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: "700"
    lineHeight: "1.4"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: "400"
    lineHeight: "1.45"
  caption:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: "400"
    lineHeight: "1.5"
rounded:
  sm: "10px"
  md: "16px"
  lg: "22px"
spacing:
  sm: "8px"
  md: "14px"
  lg: "20px"
components:
  page:
    layout: "app-monzo"
    headingStyle: "tight-display"
    bgPattern: "none"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primaryText}"
    borderRadius: "999px"
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    borderRadius: "{rounded.lg}"
    shadow: "0 14px 30px -14px rgba(17,34,49,0.16)"
    style: "soft-shadow"
---

## 1. 视觉气质与布局骨架

- **目标平台**：原生移动 APP 视口（基准宽度 393×852，含顶部状态栏留白与底部 TabBar / Home Indicator 留白）
- **设计来源**：[1:1 参考 Monzo iOS 现代银行](https://monzo.com)（CC0 / 自有提炼）
- **布局骨架**：珊瑚数字银行（`layout: app-monzo`）
- **表面质感**：轻阴影悬浮（`style: soft-shadow`），按钮圆角 `999px`，卡片圆角 `22px`
- **整体气质**：明亮可信赖又有年轻活力。一张标志性的珊瑚色实体卡悬浮在顶部，下方用极其干净的商户图标流水和目标存钱罐管理日常收支。
- **版式要点**：顶部荧光珊瑚实体卡 + 快捷操作圆钮 + 即时商户消费流水 + 底部 3 页切换（总览/存钱罐 Pots/月度支出）。

## 2. 色彩角色与层级规则

- **主色（Primary `#112231`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#FF4F40` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#F6F7F9`，侧栏底色 `#FFFFFF`，卡片表面 `#FFFFFF`，填充浅层 `#EBEEF3`，边框使用 `1px solid #DFE4EC`。
- **文字与语义色**：主文字 `#112231`，辅助文字 `#52606D`，成功 `#16A34A`、提醒 `#D97706`、危险 `#E11D48`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif`，标题性格为「紧凑工具字阶」。
- **字号与行高**：正文基准 `14px`，多行中文行高保持 `1.45`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 所有金额使用 tabular-nums 对齐，支出用深墨黑、入账用翡翠绿
- 珊瑚色 `#FF4F40` 集中在银行卡面与关键提醒，界面主体保持干净浅灰白
- 每笔流水配商户彩色圆标与清晰消费分类
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`app-monzo`）与按钮圆角（`999px`）。