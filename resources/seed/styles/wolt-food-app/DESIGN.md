---
version: alpha
name: "Wolt 城市美食外卖 APP"
description: "1:1 参考 Wolt iOS 的本地生活规范：清爽天蓝点缀、高食欲实景餐品大图、实时滑行配送追踪条与底部弹簧算价购物袋。"
colors:
  primary: "#00699E"
  primaryText: "#FFFFFF"
  secondary: "#009DE0"
  background: "#F6F8FA"
  surface: "#FFFFFF"
  surfaceMuted: "#EAF1F6"
  sidebar: "#FFFFFF"
  text: "#14191F"
  textSecondary: "#515C66"
  border: "#DCE4EC"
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
  sm: "10px"
  md: "16px"
  lg: "22px"
spacing:
  sm: "8px"
  md: "14px"
  lg: "20px"
components:
  page:
    layout: "app-wolt"
    headingStyle: "tight-display"
    bgPattern: "none"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primaryText}"
    borderRadius: "14px"
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    borderRadius: "{rounded.lg}"
    shadow: "0 12px 26px -16px rgba(0,105,158,0.16)"
    style: "soft-shadow"
---

## 1. 视觉气质与布局骨架

- **目标平台**：原生移动 APP 视口（基准宽度 393×852，含顶部状态栏留白与底部 TabBar / Home Indicator 留白）
- **设计来源**：[1:1 参考 Wolt iOS 本地生活外卖](https://wolt.com)（CC0 / 自有提炼）
- **布局骨架**：标准侧栏中台（`layout: app-wolt`）
- **表面质感**：轻阴影悬浮（`style: soft-shadow`），按钮圆角 `14px`，卡片圆角 `22px`
- **整体气质**：明快轻盈、让人立刻产生食欲。顶部实时骑手航迹条持续平滑动效，点按每道餐品的加减按钮即可联动底部结算栏弹跳算总价。
- **版式要点**：顶部地址选择与实时配送追踪条 + 美食分类筛选 + 实景餐厅菜品卡（支持步进器加减与推入菜单详情）+ 悬浮蓝底结算条 + 3 页切换。

## 2. 色彩角色与层级规则

- **主色（Primary `#00699E`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#009DE0` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#F6F8FA`，侧栏底色 `#FFFFFF`，卡片表面 `#FFFFFF`，填充浅层 `#EAF1F6`，边框使用 `1px solid #DCE4EC`。
- **文字与语义色**：主文字 `#14191F`，辅助文字 `#515C66`，成功 `#16A34A`、提醒 `#D97706`、危险 `#DC2626`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif`，标题性格为「紧凑工具字阶」。
- **字号与行高**：正文基准 `14px`，多行中文行高保持 `1.5`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 菜品图采用 16:10 饱满实景摄影，搭配预计送达分钟数徽章
- 价格与配送时间使用 tabular-nums 对齐
- 底部悬浮结算条随菜品数量实时更新金额并弹跳反馈
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`app-wolt`）与按钮圆角（`14px`）。