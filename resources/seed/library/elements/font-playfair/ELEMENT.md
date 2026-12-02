# 设计元素：Playfair 杂志衬线（字体）

高对比度的编辑衬线英文配宋体中文标题，极具画册与高级品牌官网气质。

来源：Playfair Display（OFL）：https://fonts.google.com/specimen/Playfair+Display

- 标题字体栈：`'Playfair Display', 'Songti SC', 'Noto Serif SC', serif`
- 正文字体栈：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`
- 在 HTML `<head>` 中引入：`<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&display=swap" rel="stylesheet">`

使用规则：
- 只用于首屏大标题、章节标题和引用金句
- 正文、按钮和表单控件坚持无衬线黑体
- 给标题留足上下间距，让衬线笔画舒展

```html
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&display=swap" rel="stylesheet">
<style>
  h1, h2, h3 { font-family: 'Playfair Display', 'Songti SC', 'Noto Serif SC', serif; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif; }
</style>
```

请在接下来生成或修改的界面里使用这套字体。项目里已有风格卡或 DESIGN.md 时，只替换和字体相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。