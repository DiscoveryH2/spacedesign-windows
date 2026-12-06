---
version: alpha
name: "Polestar 极星汽车官网"
description: "1:1 参考 Polestar 官网的斯堪的纳维亚极简汽车规范：冷灰 `#F2F2F0` 底、极细文字链接加橙色箭头、大片实景公路摄影与精密参数对照。"
colors:
  primary: "#101010"
  primaryText: "#FFFFFF"
  secondary: "#E57A00"
  background: "#F2F2F0"
  surface: "#FFFFFF"
  surfaceMuted: "#E5E5E1"
  sidebar: "#F2F2F0"
  text: "#101010"
  textSecondary: "#555552"
  border: "#D5D5CF"
  success: "#16A34A"
  warning: "#C26100"
  danger: "#C81E1E"
typography:
  h1:
    fontFamily: "'Helvetica Neue', Helvetica, 'PingFang SC', sans-serif"
    fontSize: "30px"
    fontWeight: "500"
    lineHeight: "1.25"
  h2:
    fontFamily: "'Helvetica Neue', Helvetica, 'PingFang SC', sans-serif"
    fontSize: "16px"
    fontWeight: "500"
    lineHeight: "1.4"
  body:
    fontFamily: "'Helvetica Neue', Helvetica, 'PingFang SC', sans-serif"
    fontSize: "14.5px"
    fontWeight: "400"
    lineHeight: "1.55"
  caption:
    fontFamily: "'Helvetica Neue', Helvetica, 'PingFang SC', sans-serif"
    fontSize: "12px"
    fontWeight: "400"
    lineHeight: "1.5"
rounded:
  sm: "0px"
  md: "0px"
  lg: "0px"
spacing:
  sm: "8px"
  md: "18px"
  lg: "42px"
components:
  page:
    layout: "dm-polestar"
    headingStyle: "tight-display"
    bgPattern: "none"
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
- **设计来源**：[1:1 参考 Polestar 官网视觉规范](https://www.polestar.com)（CC0 / 自有提炼）
- **布局骨架**：北欧极星官网（`layout: dm-polestar`）
- **表面质感**：1px 极细描边（`style: hairline`），按钮圆角 `0px`，卡片圆角 `0px`
- **整体气质**：哥德堡建筑事务所式的纯粹与冷静。冷灰底色、零圆角切边、大幅北欧自然实景与仅出现在箭头和卡钳上的金橙点睛，高级感不言自明。
- **版式要点**：极简顶栏（Polestar 4 / 性能参数 / 外观选配多页切换）+ 满幅北欧公路实景首屏（左下车型名与橙色箭头链接）+ 精密性能参数带。

## 2. 色彩角色与层级规则

- **主色（Primary `#101010`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#E57A00` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#F2F2F0`，侧栏底色 `#F2F2F0`，卡片表面 `#FFFFFF`，填充浅层 `#E5E5E1`，边框使用 `1px solid #D5D5CF`。
- **文字与语义色**：主文字 `#101010`，辅助文字 `#555552`，成功 `#16A34A`、提醒 `#C26100`、危险 `#C81E1E`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`'Helvetica Neue', Helvetica, 'PingFang SC', sans-serif`，标题性格为「紧凑工具字阶」。
- **字号与行高**：正文基准 `14.5px`，多行中文行高保持 `1.55`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 严格 0px 直角与冷灰留白，拒绝汽配城风格的炫光特效
- 安全带金橙 `#E57A00` 只用在箭头指示、卡钳选配与焦点下划线
- 数字规格（续航、零百加速、功率）用纤细大号字体加细线分隔
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`dm-polestar`）与按钮圆角（`0px`）。