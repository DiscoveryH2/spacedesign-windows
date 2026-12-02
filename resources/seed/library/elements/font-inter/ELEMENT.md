# 设计元素：Inter + 苹方（字体）

英文和数字用 Inter，中文自动回落苹方，适合中英混排的 SaaS 产品。

来源：Inter（OFL）：https://rsms.me/inter/

- 标题字体栈：`'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`
- 正文字体栈：`'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`
- 在 HTML `<head>` 中引入：`<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">`

使用规则：
- Inter 写在字体栈第一位，中文字符会自动使用后面的苹方
- 数字开启 tabular-nums，表格对齐更整齐
- 大标题字距 -0.01em 到 -0.02em

```html
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  h1, h2, h3 { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif; }
  body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif; }
</style>
```

请在接下来生成或修改的界面里使用这套字体。项目里已有风格卡或 DESIGN.md 时，只替换和字体相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。