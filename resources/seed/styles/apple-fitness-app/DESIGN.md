---
version: alpha
name: "Apple Fitness+ 健身三环 APP"
description: "1:1 参考 Apple Fitness+ iOS 的运动数据规范：纯黑 `#000000` 画布、霓虹绿/玫红/冰蓝三环进度、等宽大号运动指标与实景训练课卡片。"
colors:
  primary: "#A6FF00"
  primaryText: "#091200"
  secondary: "#FA114F"
  background: "#000000"
  surface: "#15171A"
  surfaceMuted: "#22252A"
  sidebar: "#0A0B0D"
  text: "#FFFFFF"
  textSecondary: "#A1A7B3"
  border: "#2C3038"
  success: "#92E82A"
  warning: "#FF9F0A"
  danger: "#FA114F"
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
  md: "16px"
  lg: "22px"
spacing:
  sm: "8px"
  md: "14px"
  lg: "20px"
components:
  page:
    layout: "app-apple-fitness"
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
    shadow: "0 14px 32px rgba(0,0,0,0.5)"
    style: "filled-dark"
---

## 1. 视觉气质与布局骨架

- **目标平台**：原生移动 APP 视口（基准宽度 393×852，含顶部状态栏留白与底部 TabBar / Home Indicator 留白）
- **设计来源**：[1:1 参考 Apple Fitness+ iOS](https://www.apple.com/apple-fitness-plus)（CC0 / 自有提炼）
- **布局骨架**：标准侧栏中台（`layout: app-apple-fitness`）
- **表面质感**：深色阶分层（`style: filled-dark`），按钮圆角 `999px`，卡片圆角 `22px`
- **整体气质**：高能、克制、数据即激励。深黑底衬托发光的活动三环与实时脉搏波，点按加练按钮能实时看到三环顺滑推进闭合。
- **版式要点**：顶部大标题与日期 + 同心活动三环卡（带一键闭合动效）+ 实时 ECG 心率波形卡 + 3 页切换（摘要/训练课/金属奖章）。

## 2. 色彩角色与层级规则

- **主色（Primary `#A6FF00`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#091200`。次强调色 `#FA114F` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#000000`，侧栏底色 `#0A0B0D`，卡片表面 `#15171A`，填充浅层 `#22252A`，边框使用 `1px solid #2C3038`。
- **文字与语义色**：主文字 `#FFFFFF`，辅助文字 `#A1A7B3`，成功 `#92E82A`、提醒 `#FF9F0A`、危险 `#FA114F`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif`，标题性格为「紧凑工具字阶」。
- **字号与行高**：正文基准 `14px`，多行中文行高保持 `1.5`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 严格保留活动玫红 `#FA114F`、锻炼荧光绿 `#92E82A`、站立冰蓝 `#00D5FF` 三色语义
- 卡路里、心率、时长全部使用 tabular-nums 等宽加粗
- 保持纯黑背景与深灰卡片层级，禁用白底刺眼块
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`app-apple-fitness`）与按钮圆角（`999px`）。