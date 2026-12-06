# 设计元素：礼花粒子庆祝（动效）

核心成功徽章弹性跃起瞬间，10 颗彩色几何纸屑沿抛物线向外爆散并淡出，适合支付成功、打卡连胜与任务达成。

来源：参考 60fps.design · Confetti Reward 思路（MIT）：https://60fps.design

使用规则：
- 粒子数量控制在 8 到 14 颗，形状混用小方块、短条和圆点
- 先爆发再带轻微向下重力下落，整体在 1 秒内收尾
- 仅用在真正值得庆祝的节点，不要给普通保存按钮加礼花

```css
.cf-stage { position: relative; width: 240px; height: 140px; display: grid; place-items: center; }
.cf-pill { position: relative; z-index: 2; display: inline-flex; align-items: center; gap: 8px; padding: 11px 20px; border-radius: 999px; background: #16a34a; color: #fff; font-weight: 700; font-size: 14px; box-shadow: 0 14px 30px -12px rgba(22,163,74,.6); animation: cf-pop 2.8s cubic-bezier(.34,1.56,.64,1) -1.0s infinite; }
.cf-p { position: absolute; width: 8px; height: 8px; border-radius: 2px; opacity: 0; animation: cf-fly 2.8s cubic-bezier(.16,.84,.44,1) -1.0s infinite; }
.cf-p.c1 { background: #f43f5e; --tx: -86px; --ty: -48px; --r: -140deg; }
.cf-p.c2 { background: #f59e0b; --tx: -58px; --ty: -64px; --r: 120deg; border-radius: 50%; }
.cf-p.c3 { background: #3b82f6; --tx: 0px; --ty: -68px; --r: 180deg; width: 6px; height: 11px; }
.cf-p.c4 { background: #10b981; --tx: 56px; --ty: -62px; --r: -110deg; }
.cf-p.c5 { background: #8b5cf6; --tx: 88px; --ty: -42px; --r: 160deg; border-radius: 50%; }
.cf-p.c6 { background: #ec4899; --tx: -92px; --ty: 18px; --r: -95deg; width: 10px; height: 5px; }
.cf-p.c7 { background: #06b6d4; --tx: 94px; --ty: 20px; --r: 135deg; width: 10px; height: 5px; }
.cf-p.c8 { background: #eab308; --tx: -64px; --ty: 54px; --r: 190deg; }
.cf-p.c9 { background: #6366f1; --tx: 62px; --ty: 52px; --r: -155deg; border-radius: 50%; }
.cf-p.c10 { background: #fb7185; --tx: 12px; --ty: 62px; --r: 110deg; }
@keyframes cf-pop { 0%, 10%, 100% { transform: scale(.92); } 22% { transform: scale(1.1); } 34%, 84% { transform: scale(1); } }
@keyframes cf-fly { 0%, 14% { transform: translate(0, 0) scale(.2) rotate(0); opacity: 0; } 22% { opacity: 1; } 68% { transform: translate(var(--tx), var(--ty)) scale(1) rotate(var(--r)); opacity: 1; } 86%, 100% { transform: translate(var(--tx), calc(var(--ty) + 18px)) scale(.5) rotate(var(--r)); opacity: 0; } }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。