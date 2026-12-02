---
version: alpha
name: "暗房胶片相机 APP"
description: "参考 Dazz 相机设计的纯黑暗房胶片摄影界面规范：OLED 纯黑画布、光学取景框与白平衡色温条、3D 拟物复古相机机身抽屉与 35mm 胶片齿孔相册。"
colors:
  primary: "#FFFFFF"
  primaryText: "#040404"
  secondary: "#D9613C"
  background: "#040404"
  surface: "#141414"
  surfaceMuted: "#262625"
  sidebar: "#040404"
  text: "#F2F0EC"
  textSecondary: "#9A9894"
  border: "#2E2E2D"
  success: "#34C759"
  warning: "#E69B45"
  danger: "#DB3C31"
typography:
  h1:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'PingFang SC', 'Hiragino Sans GB', system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: "600"
    lineHeight: "1.25"
  h2:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'PingFang SC', 'Hiragino Sans GB', system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: "600"
    lineHeight: "1.4"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', 'Hiragino Sans GB', system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: "400"
    lineHeight: "1.5"
  caption:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', 'Hiragino Sans GB', system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: "400"
    lineHeight: "1.5"
rounded:
  sm: "6px"
  md: "14px"
  lg: "20px"
spacing:
  sm: "8px"
  md: "14px"
  lg: "20px"
components:
  page:
    layout: "app-dazz-camera"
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
    shadow: "none"
    style: "filled-dark"
---

## 1. 视觉气质与布局骨架

- **目标平台**：原生移动 APP 视口（基准宽度 393×852，含顶部状态栏留白与底部 Home Indicator 留白）
- **设计来源**：[参考自 Dazz 相机（UI Notes）](https://uinotes.com/app/275584716366135903)（CC0 / 学习提炼，界面文案与机身图形原创自绘）
- **布局骨架**：纯黑暗房摄影工作台（`layout: app-dazz-camera`）
- **表面质感**：深色阶分层（`style: filled-dark`），按钮圆角 `999px`，取景与横幅圆角 `20px`
- **整体气质**：纯黑 `#040404` OLED 暗房底色消隐界面边界，让 3D 拟物复古机身（拉丝银铝、荔枝纹黑皮、镀膜镜头反光）、蓝橙色温渐变速控条、钴蓝至绯红 Pro 渐变横幅、光学滤镜球与琥珀色 7 段数码日期印成为绝对视觉焦点。
- **版式要点**：三屏闭环复刻：01 光学取景器与实控台（1px 纯白取景框 + 3 枚参数胶囊 + 蓝紫橙 5500K 色温条 / 焦段环 / EV 滑轨可切换 + 经典双环纯白快门与右下拟物相机入口）、02 复古机身与镜头抽屉（蓝红渐变横幅 + 视频/照片双排 3D 拟物相机架 + 选中反白胶囊 + 光学镀膜滤镜球与橙光 10s 定时键）、03 暗房胶片卷相册（35mm 齿孔胶片条配琥珀色数码日期印 + 紧排 3 列暗房网格 + 左下纯白悬浮返回相机按钮）。

## 2. 色彩角色与层级规则

- **主色（Primary `#FFFFFF`）**：用于双环快门、选中机型反白胶囊、选中焦段圆环与返回相机悬浮圆钮，反白文字固定使用 `#040404`。
- **硬件与光效强调色**：次强调色 `#D9613C`（暖橙红）用于 Pro 横幅右端与 10 秒自拍光环；色温滑块使用 `#4B74EC` → `#9798B4` → `#E68B4F` 连续渐变；Pro 横幅使用 `#235AA5` → `#A65669` → `#D9613C`；胶片日期印使用琥珀荧光 `#E69B45`；状态指示灯使用 `#34C759`。
- **暗房底色与阶差**：画布底色 `#040404`，局部面板 `#141414`，控制胶囊与滑轨 `#262625`，细描边 `#2E2E2D`。
- **文字层级**：主信息 `#F2F0EC`，技术参数与分组标签 `#9A9894` / `#636360`。

## 3. 中文（CJK）排版与数字规范

- **字体栈**：系统无衬线用于简洁中文控件（`管理`、`样图`、`视频`、`照片`），所有焦段、色温、EV 与曝光编号（`35mm`、`5500K`、`0.0`、`24 / 36`）启用等宽数字 `font-variant-numeric: tabular-nums`。
- **胶片日期印**：使用等宽微发光琥珀数字（`'26 12 01`），营造真实胶片后背打印质感。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

- 严格保持纯黑 `#040404` 暗房底色，不要把背景改成亮灰或加厚重外发光卡片边框。
- 全页文案极度克制，除必要参数数字与 2 到 4 字短标签外，不堆砌任何解释性副标题与营销长句。
- 严禁使用任何 Emoji 充当相机、滤镜或导航图标，一律使用高精内联 `<svg>` 拟物硬件图形或 `1.5px` 线性图标。
- 严格遵循上方 YAML 的精确色值、布局骨架（`app-dazz-camera`）与纯白高对比反白胶囊规则。
