# 设计元素：暗夜翡翠（配色）

深曜石表面配单一翡翠绿焦点，适合开发者工具、云数据库与专业数据平台。

来源：参考 Supabase 配色规律（CC0）：https://supabase.com

| 角色 | 色值 |
|---|---|
| 主色 primary | `#3ECF8E` |
| 辅助色 secondary | `#38BDF8` |
| 页面背景 background | `#121212` |
| 卡片 surface | `#1C1C1C` |
| 主文字 text | `#EDEDED` |
| 次级文字 | `#919191` |
| 描边 | `#313131` |
| 主色上的文字 | `#0A0A0A` |

使用规则：
- 翡翠绿按钮文字必须用深黑 `#0A0A0A` 保证高对比度
- 深色层级靠 `#121212` 和 `#1C1C1C` 的明度差建立
- 避免大面积铺绿，只点亮核心交互与在线状态

```css
:root {
  --primary: #3ECF8E;
  --primary-text: #0A0A0A;
  --secondary: #38BDF8;
  --bg: #121212;
  --surface: #1C1C1C;
  --surface-muted: #1F1F1F;
  --text: #EDEDED;
  --muted: #919191;
  --border: #313131;
}
```

请在接下来生成或修改的界面里使用这套配色。项目里已有风格卡或 DESIGN.md 时，只替换和配色相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。