# 设计元素：Catppuccin 拿铁（配色）

柔和的紫与蓝搭配奶咖底色，亲和、有个性，适合创作者和社区产品。

来源：Catppuccin（MIT）：https://catppuccin.com

| 角色 | 色值 |
|---|---|
| 主色 primary | `#8839EF` |
| 辅助色 secondary | `#1E66F5` |
| 页面背景 background | `#EFF1F5` |
| 卡片 surface | `#FFFFFF` |
| 主文字 text | `#4C4F69` |
| 次级文字 | `#9093A4` |
| 描边 | `#DDDFE6` |
| 主色上的文字 | `#FFFFFF` |

使用规则：
- 紫色做品牌主色，蓝色只做链接和信息提示
- 背景是带暖意的灰白，卡片用纯白拉开层次
- 插画和标签可以用低饱和的辅助色

```css
:root {
  --primary: #8839EF;
  --primary-text: #FFFFFF;
  --secondary: #1E66F5;
  --bg: #EFF1F5;
  --surface: #FFFFFF;
  --surface-muted: #E9EBF0;
  --text: #4C4F69;
  --muted: #9093A4;
  --border: #DDDFE6;
}
```

请在接下来生成或修改的界面里使用这套配色。项目里已有风格卡或 DESIGN.md 时，只替换和配色相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。