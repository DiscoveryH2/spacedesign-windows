# 设计元素：点赞爆开（动效）

心形按下后放大回弹，周围一圈小圆点向外散开。适合收藏、点赞、完成打卡这类情绪反馈。

来源：SpaceDesign 自制（CC0）

使用规则：
- 先缩小再放大回弹，总时长 400 毫秒以内
- 粒子 6 到 8 个就够，颜色取品牌色和两三个辅助色
- 取消点赞时不放粒子，只做淡出

```css
.like { position: relative; width: 120px; height: 120px; display: grid; place-items: center; }
.like svg { width: 56px; height: 56px; animation: like-pop 2.4s cubic-bezier(.2,.8,.2,1) infinite; }
.like path { fill: #f43f5e; animation: like-fill 2.4s ease infinite; }
.like .p { position: absolute; left: 50%; top: 50%; width: 8px; height: 8px; margin: -4px; border-radius: 50%; background: var(--c); opacity: 0; animation: like-p 2.4s ease-out infinite; transform: rotate(var(--a)) translateY(0); }
@keyframes like-pop { 0%, 20% { transform: scale(1); } 28% { transform: scale(.75); } 40% { transform: scale(1.18); } 52%, 100% { transform: scale(1); } }
@keyframes like-fill { 0%, 27% { fill: transparent; stroke: var(--muted); } 30%, 100% { fill: #f43f5e; stroke: #f43f5e; } }
@keyframes like-p { 0%, 30% { opacity: 0; transform: rotate(var(--a)) translateY(0) scale(1); } 34% { opacity: 1; } 60% { opacity: 0; transform: rotate(var(--a)) translateY(-52px) scale(.4); } 100% { opacity: 0; } }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。