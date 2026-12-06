---
version: alpha
name: "Awwwards 网页大赏官网"
description: "1:1 参考 Awwwards 官网的创意作品展评规范：暖灰 `#F4F4F4` 底、超大每日最佳作品实景封面、四维评分徽章与底部悬浮深色导航坞。"
colors:
  primary: "#222222"
  primaryText: "#FFFFFF"
  secondary: "#FA5D29"
  background: "#F4F4F4"
  surface: "#FFFFFF"
  surfaceMuted: "#EAEAEA"
  sidebar: "#F4F4F4"
  text: "#222222"
  textSecondary: "#595959"
  border: "#DCDCDC"
  success: "#16A34A"
  warning: "#D97706"
  danger: "#DC2626"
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
    fontSize: "14px"
    fontWeight: "400"
    lineHeight: "1.55"
  caption:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', 'PingFang SC', 'Hiragino Sans GB', sans-serif"
    fontSize: "12px"
    fontWeight: "400"
    lineHeight: "1.5"
rounded:
  sm: "8px"
  md: "14px"
  lg: "20px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "32px"
components:
  page:
    layout: "dm-awwwards"
    headingStyle: "display-bold"
    bgPattern: "none"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primaryText}"
    borderRadius: "10px"
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    borderRadius: "{rounded.lg}"
    shadow: "0 16px 36px -22px rgba(0,0,0,0.16)"
    style: "soft-shadow"
---

## 1. 视觉气质与布局骨架

- **目标平台**：桌面响应式网页（推荐基准宽度 1280px，流式自适应）
- **设计来源**：[1:1 参考 Awwwards 官网视觉规范](https://www.awwwards.com)（CC0 / 自有提炼）
- **布局骨架**：网页大赏官网（`layout: dm-awwwards`）
- **表面质感**：轻阴影悬浮（`style: soft-shadow`），按钮圆角 `10px`，卡片圆角 `20px`
- **整体气质**：像全球顶级交互设计年鉴。超紧凑粗体巨字配全幅大封面、清晰的设计/可用性/创意/内容四维评分与标志性的底部深色悬浮胶囊。
- **版式要点**：顶部搜索栏与 W. 字标 + 每日最佳 `SITE OF THE DAY` 实景大图与四维评分卡 + 3 列提名作品网格 + 底部悬浮切换胶囊（今日最佳/提名/机构）。

## 2. 色彩角色与层级规则

- **主色（Primary `#222222`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 `#FFFFFF`。次强调色 `#FA5D29` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 `#F4F4F4`，侧栏底色 `#F4F4F4`，卡片表面 `#FFFFFF`，填充浅层 `#EAEAEA`，边框使用 `1px solid #DCDCDC`。
- **文字与语义色**：主文字 `#222222`，辅助文字 `#595959`，成功 `#16A34A`、提醒 `#D97706`、危险 `#DC2626`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：`-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', 'PingFang SC', 'Hiragino Sans GB', sans-serif`，标题性格为「紧字距大标题」。
- **字号与行高**：正文基准 `14px`，多行中文行高保持 `1.55`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 `font-variant-numeric: tabular-nums`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 作品封面保持 16:10 大占比展示，不在图上叠加乱七八糟的文字遮罩
- 评分数字使用等宽小数（如 7.86 / 10）
- 底部悬浮胶囊固定在视口下方居中，方便随时切页
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 `1.5px` 线性内联 `<svg>`。
- 严格遵循上方 YAML 的精确色值、布局骨架（`dm-awwwards`）与按钮圆角（`10px`）。