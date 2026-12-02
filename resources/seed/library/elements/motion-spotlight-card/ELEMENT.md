# 设计元素：鼠标聚光灯卡片（动效）

鼠标滑过时在卡片表面跟随柔和径向聚光灯晕，参考 Linear 与 Dark Design，让深浅卡片都更有触感。

来源：参考 React Bits / Dark Design（MIT）：https://www.dark.design

使用规则：
- 光晕透明度控制在 12% 到 18%，避免盖住文字对比度
- 用 CSS 变量更新坐标，不触发布局重排
- 非常适合 Bento 特性网格与深色模式卡片

```css
.spot-card { position:relative; overflow:hidden; background:var(--bg); border:1px solid var(--border); border-radius:16px; padding:22px; width:340px; cursor:pointer; }
.spot-card::before { content:""; position:absolute; inset:0; background:radial-gradient(220px circle at var(--x,50%) var(--y,50%), color-mix(in srgb,var(--primary) 16%,transparent), transparent 70%); opacity:0; transition:opacity .2s; pointer-events:none; }
.spot-card:hover::before { opacity:1; }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。