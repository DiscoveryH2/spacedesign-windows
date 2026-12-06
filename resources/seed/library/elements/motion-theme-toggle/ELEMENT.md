# 设计元素：昼夜主题丝滑切换（动效）

浅色日光晴空与深色星夜月牙在胶囊开关内平滑变形过渡，云朵退场、星光亮起，让深浅模式切换成为记忆点。

来源：参考 60fps.design · Theme Switch 思路（MIT）：https://60fps.design

使用规则：
- 太阳用遮罩圆滑入形成月牙，避免直接硬切两张图标
- 背景天空渐变、云朵退场与星光入场同步在 400ms 内完成
- 适合顶栏或设置页主题切换，给产品留一个耐玩的交互彩蛋

```css
.th-pill { position: relative; width: 120px; height: 56px; border-radius: 99px; padding: 6px; overflow: hidden; box-shadow: inset 0 4px 12px rgba(0,0,0,.22), 0 12px 24px -14px rgba(0,0,0,.28); animation: th-sky 4.2s ease-in-out infinite; }
.th-knob { position: relative; z-index: 2; width: 44px; height: 44px; border-radius: 50%; overflow: hidden; animation: th-move 4.2s cubic-bezier(.34,1.35,.64,1) infinite; }
.th-knob::after { content: ""; position: absolute; width: 34px; height: 34px; border-radius: 50%; top: -4px; right: -12px; background: #1e293b; animation: th-moon 4.2s ease-in-out infinite; }
.th-cloud { position: absolute; right: 16px; bottom: 10px; width: 32px; height: 12px; border-radius: 99px; background: rgba(255,255,255,.88); animation: th-cld 4.2s ease-in-out infinite; }
.th-cloud::before { content: ""; position: absolute; left: 6px; top: -7px; width: 16px; height: 16px; border-radius: 50%; background: rgba(255,255,255,.88); }
.th-stars { position: absolute; left: 16px; top: 14px; display: flex; gap: 8px; animation: th-st 4.2s ease-in-out infinite; }
.th-stars i { width: 4px; height: 4px; border-radius: 50%; background: #fef08a; box-shadow: 0 0 6px #fef08a; }
.th-stars i:nth-child(2) { margin-top: 14px; width: 3px; height: 3px; }
@keyframes th-sky { 0%, 24%, 92%, 100% { background: linear-gradient(135deg, #38bdf8, #60a5fa); } 48%, 74% { background: linear-gradient(135deg, #0f172a, #1e293b); } }
@keyframes th-move { 0%, 24%, 92%, 100% { transform: translateX(0); background: #fde047; box-shadow: 0 0 16px rgba(253,224,71,.85); } 48%, 74% { transform: translateX(64px); background: #e2e8f0; box-shadow: 0 0 14px rgba(226,232,240,.5); } }
@keyframes th-moon { 0%, 26%, 92%, 100% { transform: translate(22px, -16px); opacity: 0; } 48%, 74% { transform: translate(0, 0); opacity: 1; } }
@keyframes th-cld { 0%, 24%, 92%, 100% { transform: translateY(0); opacity: 1; } 44%, 76% { transform: translateY(22px); opacity: 0; } }
@keyframes th-st { 0%, 30%, 92%, 100% { transform: translateY(-16px); opacity: 0; } 50%, 74% { transform: translateY(0); opacity: 1; } }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。