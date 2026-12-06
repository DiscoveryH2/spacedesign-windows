# 设计元素：AI 语音聆听光球（动效）

多圈扩散声波配流体渐变核心与实时律动声条，清晰传达 AI 正在聆听或思考的状态，适合语音对话入口。

来源：参考 60fps.design · Voice AI 思路（MIT）：https://60fps.design

使用规则：
- 声波圆环用 3 圈错峰扩散，间隔 0.8 秒形成连续呼吸感
- 中间 5 根声条按错峰相位上下缩放，高度变化幅度克制
- 静音或空闲态时暂停外圈扩散，仅保留缓慢呼吸

```css
.vo-box { position: relative; width: 170px; height: 150px; display: grid; place-items: center; }
.vo-ring { position: absolute; width: 78px; height: 78px; border-radius: 50%; border: 1.5px solid color-mix(in srgb, var(--primary) 45%, transparent); animation: vo-wave 2.4s cubic-bezier(.15,.7,.3,1) infinite; }
.vo-ring.r2 { animation-delay: .8s; }
.vo-ring.r3 { animation-delay: 1.6s; }
.vo-core { position: relative; width: 76px; height: 76px; border-radius: 50%; display: flex; align-items: center; justify-content: center; gap: 4px; background: radial-gradient(circle at 30% 25%, #60a5fa, var(--primary) 52%, #7c3aed 100%); box-shadow: 0 14px 32px -10px color-mix(in srgb, var(--primary) 65%, transparent); animation: vo-breathe 2.4s ease-in-out infinite; }
.vo-bar { width: 4px; border-radius: 4px; background: #fff; animation: vo-eq 1.1s ease-in-out infinite; }
.vo-bar:nth-child(1) { height: 12px; animation-delay: 0s; }
.vo-bar:nth-child(2) { height: 22px; animation-delay: .12s; }
.vo-bar:nth-child(3) { height: 30px; animation-delay: .24s; }
.vo-bar:nth-child(4) { height: 20px; animation-delay: .36s; }
.vo-bar:nth-child(5) { height: 14px; animation-delay: .48s; }
@keyframes vo-wave { 0% { transform: scale(1); opacity: .7; } 100% { transform: scale(2.05); opacity: 0; } }
@keyframes vo-breathe { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.07); } }
@keyframes vo-eq { 0%, 100% { transform: scaleY(.42); } 50% { transform: scaleY(1.1); } }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。