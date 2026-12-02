# 设计元素：Heroicons（图标）

Tailwind CSS 官方团队打造的 24px 线性与面性图标，线条匀称克制，适合简洁现代的 Web 界面。

来源：Heroicons（MIT）：https://heroicons.com

使用规则：
- 直接内联 24px viewBox 的 SVG，零外部网络依赖
- 导航栏用 20px Outline，小按钮用 16px Mini
- 线宽统一 1.5 到 1.75，端点圆角

```html
<!-- Heroicons 24px Outline 规范：统一 stroke-width="1.5"、圆头圆角 -->
<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
  <path d="M5 13l4 4L19 7"/>
</svg>
```

请在接下来生成或修改的界面里使用这套图标。项目里已有风格卡或 DESIGN.md 时，只替换和图标相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。