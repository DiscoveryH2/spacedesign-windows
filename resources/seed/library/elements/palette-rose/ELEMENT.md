# 设计元素：玫瑰珊瑚（配色）

温暖克制的珊瑚玫红配浅粉白表面，适合消费品牌、民宿旅行与生活方式产品。

来源：Tailwind CSS Colors（MIT）：https://tailwindcss.com/docs/colors

| 角色 | 色值 |
|---|---|
| 主色 primary | `#E11D48` |
| 辅助色 secondary | `#F59E0B` |
| 页面背景 background | `#FFFDFD` |
| 卡片 surface | `#FFF5F6` |
| 主文字 text | `#1F1216` |
| 次级文字 | `#7D7577` |
| 描边 | `#E6E3E4` |
| 主色上的文字 | `#FFFFFF` |

使用规则：
- 玫红只用在主按钮、收藏心标与关键价格上
- 大面积画布保持纯白或极淡暖粉，避免甜腻
- 正文用深梅黑而不是纯黑，整体更柔和

```css
:root {
  --primary: #E11D48;
  --primary-text: #FFFFFF;
  --secondary: #F59E0B;
  --bg: #FFFDFD;
  --surface: #FFF5F6;
  --surface-muted: #F7F5F5;
  --text: #1F1216;
  --muted: #7D7577;
  --border: #E6E3E4;
}
```

请在接下来生成或修改的界面里使用这套配色。项目里已有风格卡或 DESIGN.md 时，只替换和配色相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。