# 设计元素：液态玻璃球按钮（动效）

流光折射边缘加内部焦散高光，循环轻压回弹，适合 AI 语音入口、主悬浮创建按钮与移动端高光操作。

来源：参考 60fps.design 液态玻璃按钮思路（MIT）：https://60fps.design

使用规则：
- 整屏只放 1 颗作为唯一主入口，避免和普通按钮抢焦点
- 折射光环旋转周期控制在 4 到 6 秒，过快会让人烦躁
- 按压缩小到 0.91 再轻微回弹到 1.04，松手回位不超过 220ms

```css
.orb-stage { position: relative; display: grid; place-items: center; gap: 14px; }
.orb-halo { position: absolute; width: 112px; height: 112px; border-radius: 50%; background: radial-gradient(circle, color-mix(in srgb, var(--primary) 34%, transparent), transparent 70%); filter: blur(12px); animation: orb-glow 3.2s ease-in-out infinite; }
.orb-btn { position: relative; width: 76px; height: 76px; border-radius: 50%; border: 0; padding: 3px; cursor: pointer; background: transparent; animation: orb-press 3.2s cubic-bezier(.34,1.56,.64,1) infinite; box-shadow: 0 18px 34px -14px color-mix(in srgb, var(--primary) 55%, rgba(0,0,0,.35)), inset 0 1px 2px rgba(255,255,255,.85); }
.orb-btn::before { content: ""; position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(from 0deg, var(--primary), var(--secondary), #f472b6, #38bdf8, var(--primary)); animation: orb-spin 4.6s linear infinite; }
.orb-core { position: relative; width: 100%; height: 100%; border-radius: 50%; display: grid; place-items: center; overflow: hidden; background: radial-gradient(circle at 30% 24%, rgba(255,255,255,.92) 0%, color-mix(in srgb, var(--primary) 26%, rgba(255,255,255,.72)) 48%, color-mix(in srgb, var(--secondary) 44%, rgba(15,23,42,.55)) 100%); backdrop-filter: blur(10px); }
.orb-core::after { content: ""; position: absolute; left: 14%; top: 10%; width: 52%; height: 28%; border-radius: 50%; background: linear-gradient(180deg, rgba(255,255,255,.9), rgba(255,255,255,0)); transform: rotate(-16deg); }
.orb-core svg { position: relative; z-index: 1; color: #fff; filter: drop-shadow(0 2px 6px rgba(0,0,0,.22)); }
.orb-label { font-size: 12px; color: var(--muted); font-weight: 500; }
@keyframes orb-spin { to { transform: rotate(360deg); } }
@keyframes orb-glow { 0%, 100% { transform: scale(.92); opacity: .65; } 50% { transform: scale(1.12); opacity: 1; } }
@keyframes orb-press { 0%, 58%, 100% { transform: scale(1); } 68% { transform: scale(.91); } 78% { transform: scale(1.04); } }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。