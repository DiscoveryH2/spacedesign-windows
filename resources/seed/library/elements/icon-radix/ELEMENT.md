# 设计元素：Radix Icons 精密工具（图标）

专为高密度工具与桌面端打造的 15px 精密锐利图标，与 Linear、Vercel 的极简工程气质天然契合。

来源：Radix Icons 精密工具（MIT）：https://www.radix-ui.com/icons

使用规则：
- 基准尺寸 15×15px，工具栏和表格操作列极度清晰不发虚
- 搭配 1px 细边框卡片和等宽数字，呈现专业 SaaS 气质
- 避免放大超过 24px 使用

```html
<!-- Radix 15px 精密网格规范：清晰像素对齐，适合紧凑工具栏 -->
<svg width="15" height="15" viewBox="0 0 15 15" fill="none" stroke="currentColor" stroke-width="1.2">
  <path d="M3 7.5L6.2 10.7L12 4.5"/>
</svg>
```

请在接下来生成或修改的界面里使用这套图标。项目里已有风格卡或 DESIGN.md 时，只替换和图标相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。