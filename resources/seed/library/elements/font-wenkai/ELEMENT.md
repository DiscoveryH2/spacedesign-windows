# 设计元素：霞鹜文楷标题（字体）

开源霞鹜文楷做标题，温和有书卷气，适合阅读、教育、生活方式类产品。

来源：LXGW WenKai（OFL）：https://github.com/lxgw/LxgwWenKai

- 标题字体栈：`'LXGW WenKai', 'Kaiti SC', serif`
- 正文字体栈：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`
- 在 HTML `<head>` 中引入：`<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/lxgw-wenkai-webfont@1.7.0/style.css">`

使用规则：
- 文楷只用于标题和引用，正文保持黑体
- 字号不小于 18px 才能体现笔画质感
- 搭配暖色或纸感背景效果最好

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/lxgw-wenkai-webfont@1.7.0/style.css">
<style>
  h1, h2, h3 { font-family: 'LXGW WenKai', 'Kaiti SC', serif; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif; }
</style>
```

请在接下来生成或修改的界面里使用这套字体。项目里已有风格卡或 DESIGN.md 时，只替换和字体相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。