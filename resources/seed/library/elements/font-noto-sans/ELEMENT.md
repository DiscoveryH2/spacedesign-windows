# 设计元素：思源黑体（字体）

开源的思源黑体，跨平台显示一致，适合需要在 Windows 和安卓上也统一观感的产品。

来源：Noto Sans SC（OFL）：https://fonts.google.com/noto/specimen/Noto+Sans+SC

- 标题字体栈：`'Noto Sans SC', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`
- 正文字体栈：`'Noto Sans SC', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`
- 在 HTML `<head>` 中引入：`<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;700&display=swap" rel="stylesheet">`

使用规则：
- 只加载 400、500、700 三个字重，控制体积
- 字体加载失败时回退系统字体，布局不能因此错位
- 标题字距可略收紧

```html
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;700&display=swap" rel="stylesheet">
<style>
  h1, h2, h3 { font-family: 'Noto Sans SC', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif; }
  body { font-family: 'Noto Sans SC', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif; }
</style>
```

请在接下来生成或修改的界面里使用这套字体。项目里已有风格卡或 DESIGN.md 时，只替换和字体相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。