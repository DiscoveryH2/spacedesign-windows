# 设计元素：Iconoir 轻盈几何（图标）

1600+ 极简几何线性图标，线条轻巧均匀、留白感强，适合极简官网、设计工具与现代 SaaS。

来源：Iconoir 轻盈几何（MIT）：https://iconoir.com

使用规则：
- 固定 1.5px 线宽，视觉轻盈不抢占文字重心
- 适合放在 Bento 特性卡片标题旁或极简导航栏
- 图标与文字间距保持 6 到 8px

```html
<!-- Iconoir 24px 轻盈几何线宽 1.5 -->
<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
  <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/>
</svg>
```

请在接下来生成或修改的界面里使用这套图标。项目里已有风格卡或 DESIGN.md 时，只替换和图标相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。