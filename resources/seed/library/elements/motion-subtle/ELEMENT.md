# 设计元素：克制过渡（动效）

只给颜色和背景加很短的过渡，几乎察觉不到但让界面不生硬，适合 B 端和效率工具。

来源：SpaceDesign 自制（CC0）

使用规则：
- 悬停只改颜色，不位移、不缩放
- 时长 120 到 200ms，统一用 ease-out 曲线
- 不使用弹跳和循环动画

```css
:root { --dur-fast: 120ms; --dur-base: 200ms; --ease-out: cubic-bezier(0.2, 0, 0, 1); }
.btn, .row, a { transition: background-color var(--dur-fast) var(--ease-out), color var(--dur-fast) var(--ease-out), border-color var(--dur-fast) var(--ease-out); }
.panel { transition: opacity var(--dur-base) var(--ease-out), transform var(--dur-base) var(--ease-out); }
.btn { border:1px solid var(--border); background:var(--surface); color:var(--text); padding:10px 18px; border-radius:8px; font:inherit; cursor:pointer; }
.btn:hover { background:var(--primary); color:var(--primary-text); border-color:var(--primary); }
.row { padding:12px 16px; border-bottom:1px solid var(--border); cursor:pointer; }
.row:hover { background:var(--surface-muted); }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。