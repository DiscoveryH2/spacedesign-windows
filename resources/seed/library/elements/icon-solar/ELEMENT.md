# 设计元素：Solar 轻圆图标（图标）

圆角饱满的双色/线性现代图标风格，视觉友好柔和，适合消费级 APP 与小程序 TabBar。

来源：Solar 轻圆图标（CC BY 4.0）：https://icon-sets.iconify.design/solar/

使用规则：
- 外轮廓采用大圆角矩形或圆形，亲和力高于锐角图标
- 选中态可叠加 15% 主色半透明填充形成双色感
- 移动端 TabBar 尺寸 22 到 24px

```html
<!-- Solar 轻圆风格：大圆角几何外形 + 1.8px 均匀线宽 -->
<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
  <circle cx="12" cy="12" r="9"/><path d="M8.5 12.5l2.3 2.3 4.7-5"/>
</svg>
```

请在接下来生成或修改的界面里使用这套图标。项目里已有风格卡或 DESIGN.md 时，只替换和图标相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。