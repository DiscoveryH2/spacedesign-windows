# 设计元素：列表依次浮现（动效）

列表或卡片进入时依次上浮淡入，适合首屏、搜索结果和数据加载完成。

来源：SpaceDesign 自制（CC0）

使用规则：
- 每项延迟 40 到 60ms，总时长不超过 600ms
- 位移不超过 12px
- 只在首次进入时播放，不要每次滚动都触发

```css
@keyframes fade-up { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
.play > * { animation: fade-up 360ms cubic-bezier(0.2, 0, 0, 1) both; animation-delay: calc(var(--i, 0) * 50ms); }
.card { background:var(--surface); border:1px solid var(--border); border-radius:12px; padding:16px; }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。