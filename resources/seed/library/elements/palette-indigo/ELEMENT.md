# 设计元素：靛蓝科技（配色）

冷静的靛蓝主色配天蓝辅助，SaaS 和效率工具最稳妥的选择。

来源：Tailwind CSS Colors（MIT）：https://tailwindcss.com/docs/colors

| 角色 | 色值 |
|---|---|
| 主色 primary | `#4F46E5` |
| 辅助色 secondary | `#0EA5E9` |
| 页面背景 background | `#FFFFFF` |
| 卡片 surface | `#F8FAFC` |
| 主文字 text | `#0F172A` |
| 次级文字 | `#747883` |
| 描边 | `#E5E5E8` |
| 主色上的文字 | `#FFFFFF` |

使用规则：
- 主色只用在主按钮、选中态和关键数据上，一屏不超过 3 处
- 辅助色用于图表第二序列和次要强调
- 大面积背景保持白和极浅灰

```css
:root {
  --primary: #4F46E5;
  --primary-text: #FFFFFF;
  --secondary: #0EA5E9;
  --bg: #FFFFFF;
  --surface: #F8FAFC;
  --surface-muted: #F7F7F8;
  --text: #0F172A;
  --muted: #747883;
  --border: #E5E5E8;
}
```

请在接下来生成或修改的界面里使用这套配色。项目里已有风格卡或 DESIGN.md 时，只替换和配色相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。