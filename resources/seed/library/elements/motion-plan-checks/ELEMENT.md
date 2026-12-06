# 设计元素：权益清单逐项打勾（动效）

套餐升级卡片里的每条权益依次亮起对勾并轻扫高光，引导视线自上而下读完核心卖点，提升付费页转化。

来源：参考 60fps.design · Plan Comparison Checks 思路（MIT）：https://60fps.design

使用规则：
- 每项错峰延迟 180 到 240ms，3 到 5 项刚好在 1 秒内演完
- 对勾弹入时给整行叠加一道极淡的高光掠过，增强扫读节奏
- 适合弹窗和付费卡片首次出现时播放一次

```css
.pc-card { width: 258px; padding: 14px 16px; border-radius: 16px; background: var(--bg); border: 1.5px solid color-mix(in srgb, var(--primary) 35%, var(--border)); box-shadow: 0 16px 34px -20px rgba(0,0,0,.22); display: grid; gap: 10px; }
.pc-hd { display: flex; justify-content: space-between; align-items: center; font-size: 13px; }
.pc-tag { font-size: 10.5px; font-weight: 700; padding: 2px 8px; border-radius: 99px; background: color-mix(in srgb, var(--primary) 14%, transparent); color: var(--primary); }
.pc-item { display: flex; align-items: center; gap: 9px; font-size: 12.5px; padding: 4px 6px; border-radius: 8px; animation: pc-row 3.2s ease infinite; animation-delay: var(--d); }
.pc-ic { width: 18px; height: 18px; border-radius: 50%; background: #16a34a; color: #fff; font-size: 11px; font-weight: 700; display: grid; place-items: center; flex: none; animation: pc-ic 3.2s cubic-bezier(.34,1.56,.64,1) infinite; animation-delay: var(--d); }
@keyframes pc-ic { 0%, 10% { transform: scale(.3); opacity: .2; background: var(--border); } 24%, 82% { transform: scale(1); opacity: 1; background: #16a34a; } 96%, 100% { transform: scale(.3); opacity: .2; } }
@keyframes pc-row { 0%, 10% { background: transparent; } 22% { background: color-mix(in srgb, var(--primary) 10%, transparent); } 36%, 100% { background: transparent; } }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。