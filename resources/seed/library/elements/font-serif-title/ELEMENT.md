# 设计元素：宋体标题 + 黑体正文（字体）

思源宋体做标题、系统黑体做正文，编辑感强，适合内容、知识、品牌官网。

来源：Noto Serif SC（OFL）：https://fonts.google.com/noto/specimen/Noto+Serif+SC

- 标题字体栈：`'Noto Serif SC', 'Songti SC', serif`
- 正文字体栈：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`
- 在 HTML `<head>` 中引入：`<link href="https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@600;700&display=swap" rel="stylesheet">`

使用规则：
- 衬线只用于 H1 和 H2，按钮、表单、表格一律用正文黑体
- 标题字号可以放大，用对比制造层级
- 不要在小于 14px 的文字上用衬线

```html
<link href="https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@600;700&display=swap" rel="stylesheet">
<style>
  h1, h2, h3 { font-family: 'Noto Serif SC', 'Songti SC', serif; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif; }
</style>
```

请在接下来生成或修改的界面里使用这套字体。项目里已有风格卡或 DESIGN.md 时，只替换和字体相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。