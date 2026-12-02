# 设计元素：暖纸编辑（配色）

米白纸感底色配赭橙主色和墨绿点缀，适合知识、阅读、编辑型产品。

来源：SpaceDesign 自制（CC0）

| 角色 | 色值 |
|---|---|
| 主色 primary | `#C2410C` |
| 辅助色 secondary | `#0F766E` |
| 页面背景 background | `#FAF7F2` |
| 卡片 surface | `#FFFFFF` |
| 主文字 text | `#1C1917` |
| 次级文字 | `#797673` |
| 描边 | `#E2DFDA` |
| 主色上的文字 | `#FFFFFF` |

使用规则：
- 标题可搭配衬线字体，正文保持无衬线
- 赭橙只用于主操作和重点标注
- 分割线用极淡的暖灰，少用阴影

```css
:root {
  --primary: #C2410C;
  --primary-text: #FFFFFF;
  --secondary: #0F766E;
  --bg: #FAF7F2;
  --surface: #FFFFFF;
  --surface-muted: #F2EFEA;
  --text: #1C1917;
  --muted: #797673;
  --border: #E2DFDA;
}
```

请在接下来生成或修改的界面里使用这套配色。项目里已有风格卡或 DESIGN.md 时，只替换和配色相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。