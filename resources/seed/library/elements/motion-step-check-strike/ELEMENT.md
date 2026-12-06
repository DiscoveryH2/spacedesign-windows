# 设计元素：步骤勾选删除线（动效）

任务完成时数字徽章平滑变成绿色对勾，同时删除线从左向右划过文案并柔化降权，适合清单与引导流程。

来源：参考 60fps.design · Particle News 思路（MIT）：https://60fps.design

使用规则：
- 徽章变绿时配 1.15 倍轻微弹性缩放，强化完成手感
- 删除线从左到右 240ms 扫过，不要瞬间闪现
- 完成项文字透明度或灰阶同步降权，把视觉留给下一项

```css
.st-list { width: 270px; display: grid; gap: 8px; }
.st-row { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; background: var(--bg); border: 1px solid var(--border); font-size: 13px; }
.st-badge { position: relative; width: 22px; height: 22px; border-radius: 50%; background: var(--surface-muted); color: var(--text); font: 700 11px ui-monospace, monospace; display: grid; place-items: center; flex: none; overflow: hidden; }
.st-badge.done { background: #16a34a; color: #fff; }
.st-badge.anim { animation: st-bg 3.2s cubic-bezier(.34,1.56,.64,1) infinite; }
.st-badge.anim .num { animation: st-num 3.2s ease infinite; }
.st-badge.anim .chk { position: absolute; opacity: 0; animation: st-chk 3.2s cubic-bezier(.34,1.56,.64,1) infinite; }
.st-txt { position: relative; font-weight: 500; }
.st-txt.muted { color: var(--muted); text-decoration: line-through; }
.st-txt.anim { animation: st-fade 3.2s ease infinite; }
.st-txt.anim::after { content: ""; position: absolute; left: 0; top: 52%; height: 1.5px; width: 0; background: var(--muted); animation: st-line 3.2s cubic-bezier(.22,1,.36,1) infinite; }
@keyframes st-bg { 0%, 24% { background: var(--surface-muted); transform: scale(1); } 34% { transform: scale(1.16); background: #16a34a; } 42%, 86% { transform: scale(1); background: #16a34a; } 100% { background: var(--surface-muted); } }
@keyframes st-num { 0%, 20% { opacity: 1; transform: scale(1); } 25%, 90% { opacity: 0; transform: scale(.35); } 100% { opacity: 1; transform: scale(1); } }
@keyframes st-chk { 0%, 26% { opacity: 0; transform: scale(.3) rotate(-20deg); } 34%, 86% { opacity: 1; transform: scale(1) rotate(0); } 100% { opacity: 0; transform: scale(.3); } }
@keyframes st-line { 0%, 30% { width: 0; } 46%, 86% { width: 100%; } 100% { width: 0; } }
@keyframes st-fade { 0%, 32% { color: var(--text); } 48%, 86% { color: var(--muted); } 100% { color: var(--text); } }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。