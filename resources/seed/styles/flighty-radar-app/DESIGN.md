---
version: alpha
name: "Flighty 航空雷达 APP"
description: "1:1 参考 Flighty iOS 的航空驾驶舱式界面规范：顶部暗色地球航线雷达、底部叠层深灰卡片、翡翠绿准点状态与大号三字码时刻板。"
colors:
  primary: "#22C55E"
  primaryText: "#052010"
  secondary: "#38BDF8"
  background: "#080A0F"
  surface: "#131722"
  surfaceMuted: "#1C2230"
  sidebar: "#0D1018"
  text: "#F8FAFC"
  textSecondary: "#94A3B8"
  border: "#262E40"
  success: "#22C55E"
  warning: "#F59E0B"
  danger: "#EF4444"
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
  sm: "8px"
  md: "14px"
  lg: "22px"
spacing:
  sm: "8px"
  md: "14px"
  lg: "20px"
components:
  page:
    layout: "app-flighty"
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
    shadow: "0 18px 40px rgba(0,0,0,0.45)"
    style: "filled-dark"
---

## 1. 视觉气质与布局骨架

- **目标平台**：原生移动 APP 视口（基准宽度 393×852，含顶部状态栏留白与底部 TabBar / Home Indicator 留白）
- **设计来源**：[1:1 参考 Flighty iOS（Apple Design Award）](https://flighty.com)（CC0 / 自有提炼）
- **布局骨架**：航空雷达仪表盘（`layout: app-flighty`）
- **表面质感**：深色阶分层（`style: filled-dark`），按钮圆角 `999px`，卡片圆角 `22px`
- **整体气质**：像夜间驾驶舱一样冷静、精准、让人安心。上部是实时飞行的深色航线地图，下半屏抽屉以大号三字码和翡翠绿准点状态一眼交代所有关键信息。
- **版式要点**：顶部全幅暗色雷达航线图（带大圆航迹弧线与移动飞机图标）+ 叠层深空灰圆角抽屉（准点绿胶囊、SFO → HND 超大三字码、2×2 登机口/航站楼数据格、前序航班追踪条）+ 底部浮层 TabBar。

## 2. 色彩角色与层级规则

- **主色（Primary `#22C55E`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#052010`。次强调色 `#38BDF8` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#080A0F`，侧栏底色 `#0D1018`，卡片表面 `#131722`，填充浅层 `#1C2230`，边框使用 `1px solid #262E40`。
- **文字与语义色**：主文字 `#F8FAFC`，辅助文字 `#94A3B8`，成功 `#22C55E`、提醒 `#F59E0B`、危险 `#EF4444`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif`，标题性格为「紧凑工具字阶」。
- **字号与行高**：正文基准 `14px`，多行中文行高保持 `1.45`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 航班号、三字码、起降时间、倒计时全部使用加粗等宽数字 tabular-nums
- 准点用翡翠绿 `#22C55E`、提醒用琥珀橙、延误用红色，语义色严禁混用
- 保持深色夜航画布与高对比白字，不加纯白卡片刺眼
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`app-flighty`）与按钮圆角（`999px`）。