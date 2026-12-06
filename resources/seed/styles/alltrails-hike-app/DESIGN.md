---
version: alpha
name: "AllTrails 户外徒步 APP"
description: "1:1 参考 AllTrails iOS 的户外路线规范：深松林绿 `#1B4332` 主色、暖白 `#FAFBF8` 画布、16:10 山野实景大片与海拔爬升数据。"
colors:
  primary: "#1B4332"
  primaryText: "#FFFFFF"
  secondary: "#40916C"
  background: "#FAFBF8"
  surface: "#FFFFFF"
  surfaceMuted: "#EEF2EC"
  sidebar: "#FFFFFF"
  text: "#14261C"
  textSecondary: "#4D5E54"
  border: "#DCE4DC"
  success: "#2D6A4F"
  warning: "#C26D00"
  danger: "#C1121F"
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
  lg: "20px"
spacing:
  sm: "8px"
  md: "14px"
  lg: "20px"
components:
  page:
    layout: "app-alltrails"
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
    shadow: "0 10px 24px -14px rgba(20,38,28,0.14)"
    style: "soft-shadow"
---

## 1. 视觉气质与布局骨架

- **目标平台**：原生移动 APP 视口（基准宽度 393×852，含顶部状态栏留白与底部 TabBar / Home Indicator 留白）
- **设计来源**：[1:1 参考 AllTrails iOS 户外徒步](https://www.alltrails.com)（CC0 / 自有提炼）
- **布局骨架**：山野徒步路线（`layout: app-alltrails`）
- **表面质感**：轻阴影悬浮（`style: soft-shadow`），按钮圆角 `999px`，卡片圆角 `20px`
- **整体气质**：清爽有呼吸感的户外自然气质。满眼的松林实景摄影、清晰标注难度/里程/爬升/耗时的路线卡与一目了然的海拔曲线。
- **版式要点**：顶部悬浮搜索与筛选胶囊 + 全宽 16:10 山野实景路线卡 + 底部 3 页切换（附近路线/路线海拔地形/我的徒步足迹）。

## 2. 色彩角色与层级规则

- **主色（Primary `#1B4332`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#40916C` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#FAFBF8`，侧栏底色 `#FFFFFF`，卡片表面 `#FFFFFF`，填充浅层 `#EEF2EC`，边框使用 `1px solid #DCE4DC`。
- **文字与语义色**：主文字 `#14261C`，辅助文字 `#4D5E54`，成功 `#2D6A4F`、提醒 `#C26D00`、危险 `#C1121F`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif`，标题性格为「紧凑工具字阶」。
- **字号与行高**：正文基准 `14px`，多行中文行高保持 `1.45`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 每张路线卡必须同时展示难度、星级评分、距离与预计耗时
- 绿松林色 `#1B4332` 用于主按钮与选中 Tab，难度用柔和徽章区分
- 优先使用自然光线充足的山野实景照片
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`app-alltrails`）与按钮圆角（`999px`）。