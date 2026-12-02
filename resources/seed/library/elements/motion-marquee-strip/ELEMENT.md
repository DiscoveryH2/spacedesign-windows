# 设计元素：无缝滚动标识墙（动效）

品牌 Logo、Agent 徽章或客户评价无缝横向循环滚动，悬停自动暂停，参考 Stripe 与 Vercel。

来源：参考 Stripe / Vercel（MIT）：https://vercel.com

使用规则：
- 容器左右两侧加渐隐 mask，进出边缘更柔和
- 鼠标悬停时暂停滚动，方便用户阅读或点击
- 内容复制两份并位移 -50% 即可完美无缝循环

```css
@keyframes mq { from { transform: translateX(0); } to { transform: translateX(-50%); } }
.mq-box { width:min(460px,100%); overflow:hidden; mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent); -webkit-mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent); }
.mq-track { display:flex; gap:10px; width:max-content; animation:mq 14s linear infinite; }
.mq-box:hover .mq-track { animation-play-state:paused; }
.mq-pill { padding:7px 14px; border-radius:999px; background:var(--bg); border:1px solid var(--border); font-size:12.5px; font-weight:600; white-space:nowrap; }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。