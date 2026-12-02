# 设计元素：石墨暗色（配色）

深石墨底配紫罗兰主色，适合开发工具、数据平台和夜间场景。

来源：Radix Colors（MIT）：https://www.radix-ui.com/colors

| 角色 | 色值 |
|---|---|
| 主色 primary | `#6E56CF` |
| 辅助色 secondary | `#3E63DD` |
| 页面背景 background | `#111113` |
| 卡片 surface | `#18191B` |
| 主文字 text | `#EDEEF0` |
| 次级文字 | `#919193` |
| 描边 | `#303032` |
| 主色上的文字 | `#FFFFFF` |

使用规则：
- 暗色里用明度区分层级：背景最暗，卡片亮一级，悬停再亮一级
- 主色只点亮最重要的操作，不要大面积铺紫
- 正文用浅灰而不是纯白，减少刺眼

```css
:root {
  --primary: #6E56CF;
  --primary-text: #FFFFFF;
  --secondary: #3E63DD;
  --bg: #111113;
  --surface: #18191B;
  --surface-muted: #1E1E20;
  --text: #EDEEF0;
  --muted: #919193;
  --border: #303032;
}
```

请在接下来生成或修改的界面里使用这套配色。项目里已有风格卡或 DESIGN.md 时，只替换和配色相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。