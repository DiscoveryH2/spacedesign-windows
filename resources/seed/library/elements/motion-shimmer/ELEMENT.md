# 设计元素：骨架屏流光（动效）

加载时用骨架占位并扫过一道光，告诉用户内容正在来的路上。

来源：SpaceDesign 自制（CC0）

使用规则：
- 骨架形状要接近真实内容的布局
- 超过 300ms 的加载才显示骨架，避免闪一下
- 流光一圈 1.2 到 1.6 秒

```css
.sk { background: linear-gradient(90deg, var(--surface-muted) 0%, color-mix(in srgb, var(--surface-muted) 40%, var(--bg)) 50%, var(--surface-muted) 100%); background-size: 200% 100%; animation: shimmer 1.4s linear infinite; border-radius: 6px; }
@keyframes shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。