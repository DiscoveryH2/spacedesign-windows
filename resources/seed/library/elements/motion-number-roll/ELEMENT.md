# 设计元素：数字滚动（动效）

每一位数字像老式计数器一样纵向滚到目标值，适合余额、销量、计数类的大数字。

来源：SpaceDesign 自制（CC0）

使用规则：
- 每一位错开 40 到 80 毫秒开始，读起来更像真的在数
- 必须用等宽数字（tabular-nums），否则会左右抖动
- 数值变化时才播放，不要无限循环在真实产品里

```css
.roll { display: flex; font: 700 56px/1 -apple-system, sans-serif; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }
.roll .col { height: 1em; overflow: hidden; }
.roll .col span { display: block; animation: roll 3.4s cubic-bezier(.2,.8,.2,1) infinite; }
.roll .col:nth-child(2) span { animation-delay: .06s; } .roll .col:nth-child(4) span { animation-delay: .12s; } .roll .col:nth-child(5) span { animation-delay: .18s; } .roll .col:nth-child(6) span { animation-delay: .24s; }
.roll .sep { padding: 0 2px; }
@keyframes roll { 0%, 8% { transform: translateY(0); } 45%, 90% { transform: translateY(var(--to)); } 100% { transform: translateY(0); } }
.roll-cap { font-size: 13px; color: var(--muted); margin-bottom: 6px; }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。