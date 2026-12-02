# 设计元素：数据等宽（字体）

正文用系统字体，数字、编号、代码用 JetBrains Mono，适合数据后台和开发工具。

来源：JetBrains Mono（OFL）：https://www.jetbrains.com/lp/mono/

- 标题字体栈：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`
- 正文字体栈：`-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`
- 在 HTML `<head>` 中引入：`<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet">`

使用规则：
- 金额、ID、时间戳、代码用 `'JetBrains Mono', ui-monospace, monospace`
- 其他文字保持系统字体
- 等宽数字字号比正文小 1px 视觉更协调

```html
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet">
<style>
  h1, h2, h3 { font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif; }
</style>
```

请在接下来生成或修改的界面里使用这套字体。项目里已有风格卡或 DESIGN.md 时，只替换和字体相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。