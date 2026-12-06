---
version: alpha
name: "Apple 地图城市探索 APP"
description: "1:1 参考 Apple Maps iOS 的空间探索规范：细腻浅色城市道路与绿地底图、悬浮圆角毛玻璃搜索抽屉与实景城市指南。"
colors:
  primary: "#0066CC"
  primaryText: "#FFFFFF"
  secondary: "#34C759"
  background: "#F2F4F7"
  surface: "#FFFFFF"
  surfaceMuted: "#E8ECF2"
  sidebar: "#FFFFFF"
  text: "#111827"
  textSecondary: "#525B6B"
  border: "#DCE2EC"
  success: "#16A34A"
  warning: "#D97706"
  danger: "#DC2626"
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
  lg: "24px"
spacing:
  sm: "8px"
  md: "14px"
  lg: "20px"
components:
  page:
    layout: "app-apple-maps"
    headingStyle: "compact-ui"
    bgPattern: "none"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primaryText}"
    borderRadius: "999px"
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    borderRadius: "{rounded.lg}"
    shadow: "0 14px 34px rgba(15,23,42,0.12)"
    style: "soft-shadow"
---

## 1. 视觉气质与布局骨架

- **目标平台**：原生移动 APP 视口（基准宽度 393×852，含顶部状态栏留白与底部 TabBar / Home Indicator 留白）
- **设计来源**：[1:1 参考 Apple Maps iOS](https://www.apple.com/maps)（CC0 / 自有提炼）
- **布局骨架**：城市地图抽屉（`layout: app-apple-maps`）
- **表面质感**：轻阴影悬浮（`style: soft-shadow`），按钮圆角 `999px`，卡片圆角 `24px`
- **整体气质**：苹果原生空间感与通透毛玻璃。上半屏展示细腻的街区、公园和水系底图，下半屏抽屉以清晰分组承接搜索、收藏与实景城市指南。
- **版式要点**：顶部城市地图画布（带定位蓝点与地标气泡）+ 毛玻璃底部抽屉（搜索框、收藏圆标、实景指南卡）+ 3 页切换（地图/指南/导航）。

## 2. 色彩角色与层级规则

- **主色（Primary `#0066CC`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#34C759` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#F2F4F7`，侧栏底色 `#FFFFFF`，卡片表面 `#FFFFFF`，填充浅层 `#E8ECF2`，边框使用 `1px solid #DCE2EC`。
- **文字与语义色**：主文字 `#111827`，辅助文字 `#525B6B`，成功 `#16A34A`、提醒 `#D97706`、危险 `#DC2626`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif`，标题性格为「紧凑工具字阶」。
- **字号与行高**：正文基准 `14px`，多行中文行高保持 `1.45`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 地图底色柔和低饱和，道路与绿地不抢地标气泡焦点
- 抽屉顶部必须保留居中抓手横条
- 路线耗时与距离使用粗体蓝色与等宽数字
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`app-apple-maps`）与按钮圆角（`999px`）。