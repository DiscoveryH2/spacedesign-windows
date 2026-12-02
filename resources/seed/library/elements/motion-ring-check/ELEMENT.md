# 设计元素：进度环完成打勾（动效）

圆环从 0 走到 100%，满了以后变成主色并画出对勾。适合上传、导出、支付成功。

来源：SpaceDesign 自制（CC0）

使用规则：
- 进度部分用匀速偏慢的缓动，完成那一下用回弹
- 对勾在圆填满之后再画，间隔约 100 毫秒
- 失败状态换成红色叉号，同样的节奏

```css
.ring { width: 96px; height: 96px; }
.ring .track { stroke: var(--surface-muted); }
.ring .bar { stroke: var(--primary); stroke-dasharray: 251; stroke-dashoffset: 251; transform: rotate(-90deg); transform-origin: 50% 50%; animation: ring-bar 3.2s cubic-bezier(.4,0,.2,1) infinite; }
.ring .fill { fill: var(--primary); transform-origin: 50% 50%; transform: scale(0); animation: ring-fill 3.2s cubic-bezier(.2,.8,.2,1) infinite; }
.ring .tick { stroke: var(--primary-text); stroke-dasharray: 40; stroke-dashoffset: 40; animation: ring-tick 3.2s ease infinite; }
@keyframes ring-bar { 0% { stroke-dashoffset: 251; } 45%, 100% { stroke-dashoffset: 0; } }
@keyframes ring-fill { 0%, 46% { transform: scale(0); } 56%, 90% { transform: scale(1); } 100% { transform: scale(0); } }
@keyframes ring-tick { 0%, 54% { stroke-dashoffset: 40; } 66%, 90% { stroke-dashoffset: 0; } 100% { stroke-dashoffset: 40; } }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。