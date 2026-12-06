# 设计元素：3D 翻卡数据揭晓（动效）

带真实透视和表面流光的 180 度翻转卡片，从封面徽章翻到核心数据面，适合年度总结、会员卡与闪卡学习。

来源：参考 60fps.design · ChatGPT Stats Flip 思路（MIT）：https://60fps.design

使用规则：
- 外层容器设置 perspective: 800 到 1000px，透视自然不畸变
- 正反两面都加 backface-visibility: hidden 防止翻转穿帮
- 翻转前 200ms 扫过一道微弱反光，增强卡片材质感

```css
.fl-scene { width: 224px; height: 136px; perspective: 900px; }
.fl-card { position: relative; width: 100%; height: 100%; transform-style: preserve-3d; animation: fl-turn 4s cubic-bezier(.45,.05,.25,1) infinite; }
.fl-face { position: absolute; inset: 0; border-radius: 18px; backface-visibility: hidden; padding: 18px; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; box-shadow: 0 20px 38px -18px rgba(15,23,42,.38); }
.fl-front { background: linear-gradient(135deg, #18181b, #27272a 55%, color-mix(in srgb, var(--primary) 55%, #18181b)); color: #fff; border: 1px solid rgba(255,255,255,.14); }
.fl-front::after { content: ""; position: absolute; inset: -40%; background: linear-gradient(115deg, transparent 42%, rgba(255,255,255,.22) 50%, transparent 58%); animation: fl-sheen 4s ease-in-out infinite; }
.fl-back { background: var(--bg); color: var(--text); border: 1.5px solid var(--border); transform: rotateY(180deg); }
.fl-k { font: 600 10.5px ui-monospace, monospace; letter-spacing: .08em; opacity: .72; }
.fl-num { font: 800 34px/1 -apple-system, sans-serif; letter-spacing: -.03em; color: var(--primary); font-variant-numeric: tabular-nums; }
@keyframes fl-turn { 0%, 24% { transform: rotateY(0deg); } 44%, 76% { transform: rotateY(180deg); } 96%, 100% { transform: rotateY(360deg); } }
@keyframes fl-sheen { 0%, 20% { transform: translateX(-60%); } 42%, 100% { transform: translateX(65%); } }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。