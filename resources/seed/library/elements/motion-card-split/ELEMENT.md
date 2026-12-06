# 设计元素：卡片扇形展开（动效）

三张叠放的权益卡或照片弹性扇形散开，带景深旋转与阴影拉开层次，停留后收拢，适合礼包与专题入口。

来源：参考 60fps.design · Airbnb Card Split 思路（MIT）：https://60fps.design

使用规则：
- 左右卡片旋转角度控制在 12 到 16 度，避免遮挡中间主卡
- 使用带回弹的贝塞尔曲线 cubic-bezier(.34,1.4,.64,1)
- 三张卡色相拉开对比，叠加 1px 半透明白边更有实体卡片感

```css
.cs-wrap { position: relative; width: 250px; height: 150px; display: grid; place-items: center; }
.cs-card { position: absolute; width: 108px; height: 132px; border-radius: 16px; padding: 12px; color: #fff; display: flex; flex-direction: column; justify-content: space-between; box-shadow: 0 16px 32px -14px rgba(15,23,42,.35); border: 1px solid rgba(255,255,255,.28); }
.cs-card b { display: block; font-size: 13px; line-height: 1.25; }
.cs-card small { display: block; font-size: 10px; opacity: .82; margin-top: 2px; }
.cs-dot { width: 22px; height: 22px; border-radius: 7px; background: rgba(255,255,255,.24); }
.cs-1 { background: linear-gradient(145deg, #f97316, #e11d48); animation: cs-l 3.4s cubic-bezier(.34,1.4,.64,1) -1.5s infinite; }
.cs-2 { background: linear-gradient(145deg, #0ea5e9, #2563eb); animation: cs-r 3.4s cubic-bezier(.34,1.4,.64,1) -1.5s infinite; }
.cs-3 { background: linear-gradient(145deg, var(--primary), #18181b); z-index: 2; animation: cs-m 3.4s cubic-bezier(.34,1.4,.64,1) -1.5s infinite; }
@keyframes cs-l { 0%, 16%, 86%, 100% { transform: translate(0, 4px) rotate(-4deg) scale(.94); } 34%, 68% { transform: translate(-72px, 6px) rotate(-14deg) scale(.96); } }
@keyframes cs-r { 0%, 16%, 86%, 100% { transform: translate(0, 4px) rotate(4deg) scale(.94); } 34%, 68% { transform: translate(72px, 6px) rotate(14deg) scale(.96); } }
@keyframes cs-m { 0%, 16%, 86%, 100% { transform: translateY(0) scale(1); } 34%, 68% { transform: translateY(-10px) scale(1.04); } }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。