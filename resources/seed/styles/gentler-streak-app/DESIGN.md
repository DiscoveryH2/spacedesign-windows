---
version: alpha
name: "Gentler Streak 柔和健康 APP"
description: "1:1 参考 Gentler Streak iOS 的反焦虑健康规范：暖纸白 `#FBF9F5`、深森翡翠主色 `#0E6B4E`、有机流动体能区间带与呼吸感状态球。"
colors:
  primary: "#0E6B4E"
  primaryText: "#FFFFFF"
  secondary: "#F97316"
  background: "#FBF9F5"
  surface: "#FFFFFF"
  surfaceMuted: "#F2EFE9"
  sidebar: "#FBF9F5"
  text: "#1B1E1C"
  textSecondary: "#555C58"
  border: "#E5E0D6"
  success: "#16A34A"
  warning: "#EA580C"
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
  sm: "10px"
  md: "18px"
  lg: "26px"
spacing:
  sm: "8px"
  md: "14px"
  lg: "20px"
components:
  page:
    layout: "app-gentler-streak"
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
    shadow: "0 14px 28px -18px rgba(27,30,28,0.14)"
    style: "soft-shadow"
---

## 1. 视觉气质与布局骨架

- **目标平台**：原生移动 APP 视口（基准宽度 393×852，含顶部状态栏留白与底部 TabBar / Home Indicator 留白）
- **设计来源**：[1:1 参考 Gentler Streak iOS（Apple Design Award）](https://gentler.app)（CC0 / 自有提炼）
- **布局骨架**：标准侧栏中台（`layout: app-gentler-streak`）
- **表面质感**：轻阴影悬浮（`style: soft-shadow`），按钮圆角 `999px`，卡片圆角 `26px`
- **整体气质**：温柔、鼓励、拒绝健身焦虑。柔和的有机波浪带替代冷冰冰的折线图，呼吸圆球会随你切换今日体能状态实时变色。
- **版式要点**：顶部柔和问候与呼吸状态球 + 液态活动区间波浪仪（带实时浮标）+ 三态体能切换胶囊 + 3 页切换（今日状态/运动记录/健康趋势）。

## 2. 色彩角色与层级规则

- **主色（Primary `#0E6B4E`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#F97316` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#FBF9F5`，侧栏底色 `#FBF9F5`，卡片表面 `#FFFFFF`，填充浅层 `#F2EFE9`，边框使用 `1px solid #E5E0D6`。
- **文字与语义色**：主文字 `#1B1E1C`，辅助文字 `#555C58`，成功 `#16A34A`、提醒 `#EA580C`、危险 `#DC2626`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif`，标题性格为「紧凑工具字阶」。
- **字号与行高**：正文基准 `14px`，多行中文行高保持 `1.5`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 拒绝尖锐高饱和警示红与强迫打卡文案，整体采用圆润大圆角
- 体能状态球与波浪区间保持舒缓呼吸节律
- 数据卡配清晰心率区间色条与自然实景配图
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`app-gentler-streak`）与按钮圆角（`999px`）。