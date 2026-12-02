# 设计元素：Tabler Icons（图标）

5000 多个线性图标，覆盖面最广，B 端后台里冷门的业务图标也基本能找到。

来源：Tabler Icons（MIT）：https://tabler.io/icons

使用规则：
- 适合信息密度高的后台，图标 18 到 20px
- 线宽默认 2，和 13 到 14px 的正文搭配
- 名称在 tabler.io/icons 搜索

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@latest/dist/tabler-icons.min.css">
<i class="ti ti-search"></i>
```

请在接下来生成或修改的界面里使用这套图标。项目里已有风格卡或 DESIGN.md 时，只替换和图标相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。