---
version: alpha
name: "Letterboxd 影评社区 APP"
description: "1:1 参考 Letterboxd iOS 的影迷社区规范：深影院灰蓝 `#14181C` 底、绿星评分 `#00E054`、密集 4 列海报网格与影评动态流。"
colors:
  primary: "#00E054"
  primaryText: "#061A0D"
  secondary: "#FF8000"
  background: "#14181C"
  surface: "#1E242B"
  surfaceMuted: "#28303A"
  sidebar: "#14181C"
  text: "#FFFFFF"
  textSecondary: "#9AB0C4"
  border: "#2F3944"
  success: "#00E054"
  warning: "#FF8000"
  danger: "#F43F5E"
typography:
  h1:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: "700"
    lineHeight: "1.25"
  h2:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: "700"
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
  sm: "4px"
  md: "8px"
  lg: "12px"
spacing:
  sm: "6px"
  md: "12px"
  lg: "18px"
components:
  page:
    layout: "app-letterboxd"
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
    shadow: "0 12px 28px rgba(0,0,0,0.4)"
    style: "filled-dark"
---

## 1. 视觉气质与布局骨架

- **目标平台**：原生移动 APP 视口（基准宽度 393×852，含顶部状态栏留白与底部 TabBar / Home Indicator 留白）
- **设计来源**：[1:1 参考 Letterboxd iOS](https://letterboxd.com)（CC0 / 自有提炼）
- **布局骨架**：影评海报社区（`layout: app-letterboxd`）
- **表面质感**：深色阶分层（`style: filled-dark`），按钮圆角 `999px`，卡片圆角 `12px`
- **整体气质**：纯粹的影迷暗房氛围。海报占据绝对主角，绿色半星评分和克制短评让浏览片单像翻阅私人胶片档案馆。
- **版式要点**：顶部三色圆点标与分类分段 + 4 列高密度 2:3 电影海报墙 + 底部 3 页切换（热门影片/好友动态/观影日记）。

## 2. 色彩角色与层级规则

- **主色（Primary `#00E054`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#061A0D`。次强调色 `#FF8000` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#14181C`，侧栏底色 `#14181C`，卡片表面 `#1E242B`，填充浅层 `#28303A`，边框使用 `1px solid #2F3944`。
- **文字与语义色**：主文字 `#FFFFFF`，辅助文字 `#9AB0C4`，成功 `#00E054`、提醒 `#FF8000`、危险 `#F43F5E`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif`，标题性格为「紧凑工具字阶」。
- **字号与行高**：正文基准 `13.5px`，多行中文行高保持 `1.45`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 海报严格保持 2:3 竖幅与细微 1px 半透明描边
- 绿色 `#00E054` 专用于星级评分与已看标记
- 影评卡片短平快，不堆冗长工具栏
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`app-letterboxd`）与按钮圆角（`999px`）。