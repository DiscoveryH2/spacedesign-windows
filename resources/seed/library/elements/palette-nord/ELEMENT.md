# 设计元素：Nord 北欧（配色）

低饱和的雾蓝与雪白，安静克制，适合开发者工具和内容阅读。

来源：Nord（MIT）：https://www.nordtheme.com

| 角色 | 色值 |
|---|---|
| 主色 primary | `#5E81AC` |
| 辅助色 secondary | `#88C0D0` |
| 页面背景 background | `#ECEFF4` |
| 卡片 surface | `#F8F9FB` |
| 主文字 text | `#2E3440` |
| 次级文字 | `#7E838C` |
| 描边 | `#D7DAE0` |
| 主色上的文字 | `#0A0A0A` |

使用规则：
- 整体对比度偏柔，主按钮文字务必加粗保证可读
- 不要再引入高饱和色，状态色也选偏灰的版本
- 卡片比背景亮一级，靠明度区分层级

```css
:root {
  --primary: #5E81AC;
  --primary-text: #0A0A0A;
  --secondary: #88C0D0;
  --bg: #ECEFF4;
  --surface: #F8F9FB;
  --surface-muted: #E5E8EE;
  --text: #2E3440;
  --muted: #7E838C;
  --border: #D7DAE0;
}
```

请在接下来生成或修改的界面里使用这套配色。项目里已有风格卡或 DESIGN.md 时，只替换和配色相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。