# 设计元素：高光文字扫过（动效）

一道细腻的金属高光沿文字缓慢扫过，参考 React Bits Shiny Text，适合首屏徽章与品牌标语。

来源：参考 React Bits Shiny Text（MIT）：https://reactbits.dev

使用规则：
- 仅用于简短标语、徽章或加载提示，正文段落禁止使用
- 扫光周期保持 3 秒以上，避免眼花
- 在 prefers-reduced-motion 下回退为纯色文字

```css
@keyframes shiny-sweep { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
.shiny { font-size: 22px; font-weight: 800; letter-spacing: -0.02em; background: linear-gradient(110deg, var(--text) 35%, var(--primary) 50%, var(--text) 65%); background-size: 220% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; animation: shiny-sweep 3.2s linear infinite; }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。