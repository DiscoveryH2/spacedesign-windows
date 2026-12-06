---
version: alpha
name: "Calm 午夜助眠剧场 APP"
description: "1:1 参考 Calm iOS 的沉浸冥想规范：午夜湖蓝 `#0D1B2A` 渐变底、自然山湖夜景摄影、通透深色毛玻璃卡片与柔和冰蓝高亮。"
colors:
  primary: "#7DD3FC"
  primaryText: "#082032"
  secondary: "#A78BFA"
  background: "#0D1B2A"
  surface: "#15283E"
  surfaceMuted: "#1E3652"
  sidebar: "#0D1B2A"
  text: "#F8FAFC"
  textSecondary: "#A5B8CC"
  border: "#26405E"
  success: "#4ADE80"
  warning: "#FBBF24"
  danger: "#F87171"
typography:
  h1:
    fontFamily: "Georgia, 'Songti SC', 'STSong', 'Noto Serif SC', serif"
    fontSize: "30px"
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
    lineHeight: "1.55"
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
  md: "16px"
  lg: "22px"
components:
  page:
    layout: "app-calm"
    headingStyle: "editorial-serif"
    bgPattern: "glow"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primaryText}"
    borderRadius: "999px"
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    borderRadius: "{rounded.lg}"
    shadow: "0 20px 44px rgba(4,10,18,0.5)"
    style: "filled-dark"
---

## 1. 视觉气质与布局骨架

- **目标平台**：原生移动 APP 视口（基准宽度 393×852，含顶部状态栏留白与底部 TabBar / Home Indicator 留白）
- **设计来源**：[1:1 参考 Calm iOS 冥想助眠](https://www.calm.com)（CC0 / 自有提炼）
- **布局骨架**：午夜助眠剧场（`layout: app-calm`）
- **表面质感**：深色阶分层（`style: filled-dark`），按钮圆角 `999px`，卡片圆角 `26px`
- **整体气质**：睡前 10 分钟的宁静湖面。深邃湖蓝渐变叠合山野夜景实拍，所有按钮圆润柔和，动画节奏缓慢舒展。
- **版式要点**：全屏山湖夜景背景 + 柔和晚安问候与每日冥想卡片 + 横向助眠故事实景封面 + 底部 3 页切换（今日/助眠故事/呼吸圆环）。

## 2. 色彩角色与层级规则

- **主色（Primary `#7DD3FC`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#082032`。次强调色 `#A78BFA` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#0D1B2A`，侧栏底色 `#0D1B2A`，卡片表面 `#15283E`，填充浅层 `#1E3652`，边框使用 `1px solid #26405E`。
- **文字与语义色**：主文字 `#F8FAFC`，辅助文字 `#A5B8CC`，成功 `#4ADE80`、提醒 `#FBBF24`、危险 `#F87171`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif`，标题性格为「人文衬线标题」。
- **字号与行高**：正文基准 `14px`，多行中文行高保持 `1.55`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 禁用高饱和警示红与生硬直角，保持大圆角与低对比柔和光晕
- 呼吸与波纹动画周期放慢到 5 到 6 秒，避免急促感
- 封面全部采用低亮度自然风光摄影
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`app-calm`）与按钮圆角（`999px`）。