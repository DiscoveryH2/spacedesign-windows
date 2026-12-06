# 设计元素：通知铃铛角标弹跳（动效）

新消息到达时铃铛做自然阻尼摆动，红色角标同步弹性跳动并把数字从 2 滚成 3，比静态红点更有生命力。

来源：参考 60fps.design · Counter Badge 思路（MIT）：https://60fps.design

使用规则：
- 铃铛旋转轴心设在顶部挂环（50% 18%），摆幅逐次衰减模拟真实阻尼
- 角标外加 2px 背景色描边，把红点从按钮边缘 cleanly 切开
- 数字变化用纵向滚动替换，避免硬跳

```css
.nb-btn { position: relative; width: 58px; height: 58px; border-radius: 16px; background: var(--bg); border: 1px solid var(--border); box-shadow: 0 14px 30px -16px rgba(0,0,0,.22); display: grid; place-items: center; }
.nb-bell { transform-origin: 50% 18%; animation: nb-ring 2.8s ease-in-out infinite; color: var(--text); }
.nb-dot { position: absolute; right: -6px; top: -6px; min-width: 24px; height: 24px; padding: 0 6px; border-radius: 99px; background: #ef4444; color: #fff; font: 700 12px/24px ui-monospace, monospace; text-align: center; border: 2.5px solid var(--bg); overflow: hidden; animation: nb-pop 2.8s cubic-bezier(.34,1.56,.64,1) infinite; }
.nb-col { display: block; animation: nb-num 2.8s cubic-bezier(.22,1,.36,1) infinite; }
@keyframes nb-ring { 0%, 14%, 54%, 100% { transform: rotate(0deg); } 20% { transform: rotate(15deg); } 28% { transform: rotate(-13deg); } 36% { transform: rotate(9deg); } 44% { transform: rotate(-5deg); } }
@keyframes nb-pop { 0%, 16%, 100% { transform: scale(1); } 26% { transform: scale(1.26); } 40%, 88% { transform: scale(1); } }
@keyframes nb-num { 0%, 20% { transform: translateY(0); } 34%, 84% { transform: translateY(-24px); } 100% { transform: translateY(0); } }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。