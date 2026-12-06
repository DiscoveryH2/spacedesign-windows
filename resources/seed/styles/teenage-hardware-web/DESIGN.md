---
version: alpha
name: "Teenage 工业器械官网"
description: "北欧工业设计官网：哑光铝灰底、零圆角 1px 瑞士分栏网格、实体器械主视觉舞台、彩色功能旋钮与等宽工程参数表。"
colors:
  primary: "#C8380B"
  primaryText: "#FFFFFF"
  secondary: "#141413"
  background: "#F2F1EC"
  surface: "#FFFFFF"
  surfaceMuted: "#E7E5DE"
  sidebar: "#ECEAE3"
  text: "#141413"
  textSecondary: "#52514D"
  border: "#CFCBC2"
  success: "#1B7A46"
  warning: "#B45309"
  danger: "#C8380B"
typography:
  h1:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', 'PingFang SC', 'Hiragino Sans GB', sans-serif"
    fontSize: "30px"
    fontWeight: "700"
    lineHeight: "1.25"
  h2:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', 'PingFang SC', 'Hiragino Sans GB', sans-serif"
    fontSize: "16px"
    fontWeight: "700"
    lineHeight: "1.4"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', 'PingFang SC', 'Hiragino Sans GB', sans-serif"
    fontSize: "14.5px"
    fontWeight: "400"
    lineHeight: "1.55"
  caption:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', 'PingFang SC', 'Hiragino Sans GB', sans-serif"
    fontSize: "12px"
    fontWeight: "400"
    lineHeight: "1.5"
rounded:
  sm: "0px"
  md: "2px"
  lg: "4px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "32px"
components:
  page:
    layout: "dm-teenage"
    headingStyle: "tight-display"
    bgPattern: "dots"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primaryText}"
    borderRadius: "0px"
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    borderRadius: "{rounded.lg}"
    shadow: "none"
    style: "hairline"
---

## 1. 视觉气质与布局骨架

- **目标平台**：桌面响应式网页（推荐基准宽度 1280px，流式自适应）
- **设计来源**：[参考 Teenage Engineering · Dieter Rams 工业美学](https://teenage.engineering)（CC0 / 自有提炼）
- **布局骨架**：工业器械官网（`layout: dm-teenage`）
- **表面质感**：1px 极细描边（`style: hairline`），按钮圆角 `0px`，卡片圆角 `4px`
- **整体气质**：像斯德哥尔摩工业设计实验室的说明书。没有多余装饰和柔和渐变，全部靠 1px 瑞士网格、等宽参数、阳极铝器械实体与信号橙功能标识建立极强辨识度。
- **版式要点**：全宽 1px 分隔顶栏（最右橙色商店色块）+ 左文右器械不对称主舞台（实体阳极铝合成器带旋转彩钮、OLED 实时波形与步进键盘灯）+ 底部 4 格瑞士参数索引条。

## 2. 色彩角色与层级规则

- **主色（Primary `#C8380B`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#141413` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#F2F1EC`，侧栏底色 `#ECEAE3`，卡片表面 `#FFFFFF`，填充浅层 `#E7E5DE`，边框使用 `1px solid #CFCBC2`。
- **文字与语义色**：主文字 `#141413`，辅助文字 `#52514D`，成功 `#1B7A46`、提醒 `#B45309`、危险 `#C8380B`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', 'PingFang SC', 'Hiragino Sans GB', sans-serif`，标题性格为「紧凑工具字阶」。
- **字号与行高**：正文基准 `14.5px`，多行中文行高保持 `1.55`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 不要居中 SaaS 模板、胶囊按钮和模糊渐变阴影，坚持 0px 直角与 1px 实线分栏
- 信号橙 `#C8380B` 只给商店入口、录制指示与关键型号后缀，旋钮按功能区分蓝/黄/灰/橙
- 所有编号、重量、采样率、续航数据统一用等宽字体 tabular-nums 对齐
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`dm-teenage`）与按钮圆角（`0px`）。