# 设计元素：Satoshi + 苹方（字体）

Fontshare 免费商用的 Satoshi，圆润有亲和力，适合消费类产品和落地页。

来源：Fontshare（ITF 免费字体许可）：https://www.fontshare.com/fonts/satoshi

- 标题字体栈：`'Satoshi', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`
- 正文字体栈：`'Satoshi', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`
- 在 HTML `<head>` 中引入：`<link href="https://api.fontshare.com/v2/css?f[]=satoshi@400,500,700&display=swap" rel="stylesheet">`

使用规则：
- 大标题用 700 字重，适当放大到 40px 以上更有气势
- 正文 16px 起，留白给足
- 中文部分自动回落苹方

```html
<link href="https://api.fontshare.com/v2/css?f[]=satoshi@400,500,700&display=swap" rel="stylesheet">
<style>
  h1, h2, h3 { font-family: 'Satoshi', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif; }
  body { font-family: 'Satoshi', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif; }
</style>
```

请在接下来生成或修改的界面里使用这套字体。项目里已有风格卡或 DESIGN.md 时，只替换和字体相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。