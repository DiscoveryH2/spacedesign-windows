# 设计元素：森林绿（配色）

沉稳的祖母绿配琥珀黄，适合金融、环保、农业和户外类产品。

来源：Tailwind CSS Colors（MIT）：https://tailwindcss.com/docs/colors

| 角色 | 色值 |
|---|---|
| 主色 primary | `#059669` |
| 辅助色 secondary | `#CA8A04` |
| 页面背景 background | `#FFFFFF` |
| 卡片 surface | `#F6F8F7` |
| 主文字 text | `#0F1F17` |
| 次级文字 | `#747D78` |
| 描边 | `#E5E6E5` |
| 主色上的文字 | `#0A0A0A` |

使用规则：
- 绿色是品牌色，涨跌和成功状态要换用其他绿或加图标区分
- 琥珀黄用于提醒和重点数字
- 背景略带绿调的灰，保持统一气质

```css
:root {
  --primary: #059669;
  --primary-text: #0A0A0A;
  --secondary: #CA8A04;
  --bg: #FFFFFF;
  --surface: #F6F8F7;
  --surface-muted: #F7F7F7;
  --text: #0F1F17;
  --muted: #747D78;
  --border: #E5E6E5;
}
```

请在接下来生成或修改的界面里使用这套配色。项目里已有风格卡或 DESIGN.md 时，只替换和配色相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。