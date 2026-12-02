# 设计元素：焦糖暖咖（配色）

奶油纸白配深烘咖啡棕与抹茶绿点缀，适合茶饮咖啡、烘焙零售与家居品牌。

来源：SpaceDesign 自制（CC0）

| 角色 | 色值 |
|---|---|
| 主色 primary | `#3B2314` |
| 辅助色 secondary | `#4D7C0F` |
| 页面背景 background | `#FAF8F5` |
| 卡片 surface | `#FFFFFF` |
| 主文字 text | `#1F1611` |
| 次级文字 | `#7B7571` |
| 描边 | `#E2DFDC` |
| 主色上的文字 | `#FFFFFF` |

使用规则：
- 深烘棕做主按钮和选中态，抹茶绿做强调与结算按钮
- 背景用暖奶油白 `#FAF8F5`，比纯白更有手工温度
- 禁用高饱和霓虹蓝或紫破坏暖调氛围

```css
:root {
  --primary: #3B2314;
  --primary-text: #FFFFFF;
  --secondary: #4D7C0F;
  --bg: #FAF8F5;
  --surface: #FFFFFF;
  --surface-muted: #F2F0ED;
  --text: #1F1611;
  --muted: #7B7571;
  --border: #E2DFDC;
}
```

请在接下来生成或修改的界面里使用这套配色。项目里已有风格卡或 DESIGN.md 时，只替换和配色相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。