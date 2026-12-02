# 设计元素：Geist + 苹方（字体）

Vercel 开源的 Geist，几何感强、现代利落，适合开发者工具和科技产品。

来源：Geist（OFL）：https://vercel.com/font

- 标题字体栈：`'Geist', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`
- 正文字体栈：`'Geist', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`
- 在 HTML `<head>` 中引入：`<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap" rel="stylesheet">`

使用规则：
- 标题 600 字重配紧凑字距，正文 400
- 代码和数字可以配 Geist Mono
- 适合黑白或暗色风格，和高饱和配色搭配要谨慎

```html
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  h1, h2, h3 { font-family: 'Geist', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif; }
  body { font-family: 'Geist', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif; }
</style>
```

请在接下来生成或修改的界面里使用这套字体。项目里已有风格卡或 DESIGN.md 时，只替换和字体相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。