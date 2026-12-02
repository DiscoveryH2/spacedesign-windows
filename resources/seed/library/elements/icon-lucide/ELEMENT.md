# 设计元素：Lucide（图标）

线条干净统一的开源图标库，1500 多个图标，是 shadcn/ui 的默认图标。

来源：Lucide（ISC）：https://lucide.dev

使用规则：
- 统一 24px 网格、1.75 到 2 的线宽，不混用其他图标库
- 图标颜色跟随文字色，强调时才用主色
- 名称在 lucide.dev 搜索，例如 house、search、bell

```html
<!-- 原型里可直接用 CDN；正式页面建议到 lucide.dev 复制 SVG 内联 -->
<script src="https://unpkg.com/lucide@latest/dist/umd/lucide.min.js"></script>
<i data-lucide="search"></i>
<script>lucide.createIcons();</script>
```

请在接下来生成或修改的界面里使用这套图标。项目里已有风格卡或 DESIGN.md 时，只替换和图标相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。