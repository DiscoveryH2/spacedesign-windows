# 设计元素：骨架屏换内容（动效）

加载时先显示带流光的灰色骨架，数据到了再淡入真实内容，位置一一对应不跳动。

来源：SpaceDesign 自制（CC0）

使用规则：
- 骨架块的尺寸和位置要和真实内容一致，换内容时不能跳
- 流光周期 1 到 1.5 秒，方向从左到右
- 加载超过 300 毫秒才显示骨架，太快就直接出内容

```css
.sk { position: relative; width: 320px; padding: 16px; border-radius: 16px; background: var(--bg); border: 1px solid var(--border); }
.sk .row { display: flex; gap: 12px; align-items: center; }
.sk .layer { transition: none; }
.sk .ghost { animation: sk-ghost 4s ease infinite; }
.sk .real { position: absolute; inset: 16px; animation: sk-real 4s ease infinite; }
.sk .b { background: linear-gradient(90deg, var(--surface-muted) 25%, var(--border) 50%, var(--surface-muted) 75%); background-size: 200% 100%; animation: sk-shine 1.2s linear infinite; border-radius: 6px; }
.sk img, .sk .av { width: 44px; height: 44px; border-radius: 50%; flex: none; }
@keyframes sk-shine { to { background-position: -200% 0; } }
@keyframes sk-ghost { 0%, 45% { opacity: 1; } 55%, 92% { opacity: 0; } 100% { opacity: 1; } }
@keyframes sk-real { 0%, 45% { opacity: 0; transform: translateY(4px); } 55%, 92% { opacity: 1; transform: none; } 100% { opacity: 0; } }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。