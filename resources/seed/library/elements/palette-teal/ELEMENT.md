# 设计元素：青绿清新（配色）

青绿主色配钴蓝，适合健康、教育、协作类产品，干净不冷硬。

来源：Radix Colors（MIT）：https://www.radix-ui.com/colors

| 角色 | 色值 |
|---|---|
| 主色 primary | `#12A594` |
| 辅助色 secondary | `#3E63DD` |
| 页面背景 background | `#FCFCFD` |
| 卡片 surface | `#F9F9FB` |
| 主文字 text | `#1C2024` |
| 次级文字 | `#7A7C7F` |
| 描边 | `#E3E4E5` |
| 主色上的文字 | `#0A0A0A` |

使用规则：
- 青绿用于主操作和成功反馈之外的品牌强调，成功状态另用绿色
- 正文用接近黑的蓝灰，避免纯黑
- 图标和描边用中性灰，不染色

```css
:root {
  --primary: #12A594;
  --primary-text: #0A0A0A;
  --secondary: #3E63DD;
  --bg: #FCFCFD;
  --surface: #F9F9FB;
  --surface-muted: #F4F4F5;
  --text: #1C2024;
  --muted: #7A7C7F;
  --border: #E3E4E5;
}
```

请在接下来生成或修改的界面里使用这套配色。项目里已有风格卡或 DESIGN.md 时，只替换和配色相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。