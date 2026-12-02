# 设计元素：黑白极简（配色）

几乎只有黑白灰，靠排版和留白建立层级，适合高端品牌和作品集。

来源：SpaceDesign 自制（CC0）

| 角色 | 色值 |
|---|---|
| 主色 primary | `#111111` |
| 辅助色 secondary | `#6B7280` |
| 页面背景 background | `#FFFFFF` |
| 卡片 surface | `#FAFAFA` |
| 主文字 text | `#0A0A0A` |
| 次级文字 | `#717171` |
| 描边 | `#E4E4E4` |
| 主色上的文字 | `#FFFFFF` |

使用规则：
- 主按钮用纯黑，次按钮用白底细框
- 层级靠字号、字重和留白拉开，不靠颜色
- 状态色只在必要时出现，面积尽量小

```css
:root {
  --primary: #111111;
  --primary-text: #FFFFFF;
  --secondary: #6B7280;
  --bg: #FFFFFF;
  --surface: #FAFAFA;
  --surface-muted: #F6F6F6;
  --text: #0A0A0A;
  --muted: #717171;
  --border: #E4E4E4;
}
```

请在接下来生成或修改的界面里使用这套配色。项目里已有风格卡或 DESIGN.md 时，只替换和配色相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。