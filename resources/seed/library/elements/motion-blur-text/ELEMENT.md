# 设计元素：文字模糊浮现（动效）

标题逐字从模糊到清晰，适合落地页首屏和品牌时刻，参考 React Bits 的 Blur Text 思路用纯 CSS 实现。

来源：React Bits 思路（MIT）：https://reactbits.dev

使用规则：
- 一屏只用一次，只给主标题
- 每个字延迟 30 到 60ms
- 页面开启减少动态效果时直接显示

```css
@keyframes blur-in { from { opacity: 0; filter: blur(10px); transform: translateY(6px); } to { opacity: 1; filter: none; transform: none; } }
.play .ch { display: inline-block; animation: blur-in 600ms cubic-bezier(0.2, 0, 0, 1) both; animation-delay: calc(var(--i) * 45ms); }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。