---
version: alpha
name: "Waterllama 饮水习惯 APP"
description: "1:1 参考 Waterllama iOS 的趣味习惯养成规范：清新水蓝浅底、双层正弦波实时晃动液面容器、饮品补水系数与连续打卡日历。"
colors:
  primary: "#0369A1"
  primaryText: "#FFFFFF"
  secondary: "#38BDF8"
  background: "#F4F9FC"
  surface: "#FFFFFF"
  surfaceMuted: "#E6F2F8"
  sidebar: "#FFFFFF"
  text: "#0F172A"
  textSecondary: "#475569"
  border: "#D5E6F0"
  success: "#16A34A"
  warning: "#D97706"
  danger: "#DC2626"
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
    lineHeight: "1.5"
  caption:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: "400"
    lineHeight: "1.5"
rounded:
  sm: "12px"
  md: "18px"
  lg: "26px"
spacing:
  sm: "8px"
  md: "14px"
  lg: "20px"
components:
  page:
    layout: "app-waterllama"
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
    shadow: "0 14px 30px -16px rgba(3,105,161,0.16)"
    style: "soft-shadow"
---

## 1. 视觉气质与布局骨架

- **目标平台**：原生移动 APP 视口（基准宽度 393×852，含顶部状态栏留白与底部 TabBar / Home Indicator 留白）
- **设计来源**：[1:1 参考 Waterllama iOS（Apple Design Award）](https://waterllama.com)（CC0 / 自有提炼）
- **布局骨架**：标准侧栏中台（`layout: app-waterllama`）
- **表面质感**：轻阴影悬浮（`style: soft-shadow`），按钮圆角 `999px`，卡片圆角 `26px`
- **整体气质**：治愈、灵动、点一下就上瘾。居中玻璃容器内有双层持续轻晃的 60fps 液面波纹与上升气泡，点按纯净水、乌龙茶或拿铁会真实抬升水位并改变液色。
- **版式要点**：顶部今日目标与连续天数 + 居中动态双层波浪液面容器 + 4 格快捷饮品加杯键 + 3 页切换（今日补水/饮品系数/连续打卡）。

## 2. 色彩角色与层级规则

- **主色（Primary `#0369A1`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#38BDF8` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#F4F9FC`，侧栏底色 `#FFFFFF`，卡片表面 `#FFFFFF`，填充浅层 `#E6F2F8`，边框使用 `1px solid #D5E6F0`。
- **文字与语义色**：主文字 `#0F172A`，辅助文字 `#475569`，成功 `#16A34A`、提醒 `#D97706`、危险 `#DC2626`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif`，标题性格为「紧凑工具字阶」。
- **字号与行高**：正文基准 `14px`，多行中文行高保持 `1.5`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 液面升降过渡使用顺滑弹簧曲线，并持续保留双层波纹与气泡上浮
- 不同饮品按真实补水系数换算并轻柔改变液面色调
- 保持大圆角、充足留白与清晰大号毫升数字
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`app-waterllama`）与按钮圆角（`999px`）。