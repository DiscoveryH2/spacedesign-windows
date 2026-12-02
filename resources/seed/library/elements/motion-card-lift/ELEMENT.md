# 设计元素：卡片轻浮聚焦（动效）

悬停卡片时轻微上浮 2px 并点亮边框与柔影，让画廊与商品流更有触感。

来源：SpaceDesign 自制（CC0）

使用规则：
- 上浮位移不超过 2 到 3px，过大显得漂浮
- 同步过渡边框色与柔和阴影，时长 160 到 200ms
- 移动端触屏无悬停态，可改用按压缩放

```css
.lift { background:var(--bg); border:1px solid var(--border); border-radius:14px; padding:18px; cursor:pointer;
  transition: transform 180ms cubic-bezier(0.2, 0, 0, 1), box-shadow 180ms ease, border-color 180ms ease; }
.lift:hover { transform: translateY(-2px); border-color: var(--primary); box-shadow: 0 12px 28px -12px rgba(15,23,42,.18); }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。