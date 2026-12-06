# 设计元素：长按蓄力确认（动效）

高风险或关键发布动作的防误触按钮：按住时进度条从左向右注满并伴随微震提示，满格后切为绿色已确认态。

来源：参考 60fps.design · Hold Gesture 思路（MIT）：https://60fps.design

使用规则：
- 蓄力时长控制在 0.8 到 1.2 秒，过短易误触、过长显得卡顿
- 中途松手立即回退到 0%，不触发后续动作
- 满格切换为成功色时加 1.04 倍轻微弹起，提供清晰完成节点

```css
.hc-btn { position: relative; width: 224px; height: 48px; border-radius: 14px; background: #18181b; color: #fff; overflow: hidden; display: grid; place-items: center; font-size: 13.5px; font-weight: 600; box-shadow: 0 14px 28px -14px rgba(0,0,0,.45); animation: hc-press 3.8s ease infinite; }
.hc-fill { position: absolute; inset: 0 auto 0 0; width: 0%; background: var(--primary); animation: hc-bar 3.8s linear infinite; }
.hc-t1, .hc-t2 { position: relative; z-index: 2; grid-area: 1 / 1; display: flex; align-items: center; gap: 6px; }
.hc-t1 { animation: hc-a 3.8s ease infinite; }
.hc-t2 { opacity: 0; animation: hc-b 3.8s cubic-bezier(.34,1.56,.64,1) infinite; }
@keyframes hc-bar { 0%, 14% { width: 0%; background: var(--primary); } 56% { width: 100%; background: var(--primary); } 60%, 88% { width: 100%; background: #16a34a; } 100% { width: 0%; background: var(--primary); } }
@keyframes hc-press { 0%, 12%, 100% { transform: scale(1); } 18%, 55% { transform: scale(.96); } 62% { transform: scale(1.04); } 72%, 90% { transform: scale(1); } }
@keyframes hc-a { 0%, 54% { opacity: 1; } 60%, 92% { opacity: 0; } 100% { opacity: 1; } }
@keyframes hc-b { 0%, 56% { opacity: 0; transform: scale(.7); } 64%, 88% { opacity: 1; transform: scale(1); } 98%, 100% { opacity: 0; } }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。