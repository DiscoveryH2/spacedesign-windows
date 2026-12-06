# 设计元素：滑动票券弹出（动效）

拖动滑块时上方悬浮票券卡片随速度微微倾斜并弹性跃起，实时反馈金额或档位，适合定价与额度调节。

来源：参考 60fps.design · CRED Slider Pop 思路（MIT）：https://60fps.design

使用规则：
- 气泡跟随滑块移动时加入 5 到 8 度的惯性倾斜，模拟物理阻尼
- 松手后气泡轻落回正，不要生硬消失
- 滑块轨道下方给出 3 个刻度参考值，帮助用户快速判断区间

```css
.sl-wrap { width: 270px; padding-top: 56px; position: relative; }
.sl-track { position: relative; height: 8px; border-radius: 99px; background: var(--surface-muted); border: 1px solid var(--border); }
.sl-fill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 99px; background: linear-gradient(90deg, var(--primary), var(--secondary)); animation: sl-w 3.4s cubic-bezier(.45,.05,.25,1) infinite; }
.sl-knob { position: absolute; top: 50%; width: 22px; height: 22px; margin: -11px 0 0 -11px; border-radius: 50%; background: #fff; border: 2.5px solid var(--primary); box-shadow: 0 6px 16px -4px rgba(0,0,0,.28); animation: sl-x 3.4s cubic-bezier(.45,.05,.25,1) infinite; }
.sl-pop { position: absolute; bottom: 26px; left: 50%; margin-left: -34px; width: 68px; padding: 6px 0; text-align: center; border-radius: 10px; background: var(--text); color: var(--bg); font: 700 12.5px ui-monospace, monospace; box-shadow: 0 12px 24px -10px rgba(0,0,0,.36); animation: sl-tilt 3.4s cubic-bezier(.34,1.56,.64,1) infinite; }
.sl-pop::after { content: ""; position: absolute; left: 50%; bottom: -4px; width: 8px; height: 8px; margin-left: -4px; background: var(--text); transform: rotate(45deg); }
.sl-ticks { display: flex; justify-content: space-between; margin-top: 10px; font: 500 11px ui-monospace, monospace; color: var(--muted); }
@keyframes sl-w { 0%, 15%, 100% { width: 24%; } 52%, 72% { width: 78%; } }
@keyframes sl-x { 0%, 15%, 100% { left: 24%; } 52%, 72% { left: 78%; } }
@keyframes sl-tilt { 0%, 15%, 100% { transform: translateY(4px) scale(.92) rotate(0deg); } 34% { transform: translateY(-6px) scale(1.06) rotate(-7deg); } 52%, 72% { transform: translateY(-4px) scale(1) rotate(0deg); } 86% { transform: translateY(-4px) scale(1.04) rotate(6deg); } }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。