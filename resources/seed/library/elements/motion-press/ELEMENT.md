# 设计元素：按压回弹（动效）

按下时轻微缩小、松开回弹，让点击有手感，适合移动端和消费类产品。

来源：SpaceDesign 自制（CC0）

使用规则：
- 只用在主按钮、卡片等可点击元素上
- 缩放幅度 0.96 到 0.98，过大会显得廉价
- 回弹曲线 cubic-bezier(0.34, 1.56, 0.64, 1)

```css
.press { transition: transform 160ms cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 160ms ease; }
.press:hover { transform: translateY(-1px); box-shadow: 0 6px 16px -6px color-mix(in srgb, var(--primary) 50%, transparent); }
.press:active { transform: scale(0.97); }
.press { border:0; background:var(--primary); color:var(--primary-text); padding:12px 22px; border-radius:12px; font:inherit; font-weight:600; cursor:pointer; }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。