# 设计元素：流光渐变描边（动效）

卡片边缘平滑流动的极光渐变边框，参考 React Bits 与 Linear，适合 Pro 买断卡与核心特性突出。

来源：参考 React Bits / Linear（MIT）：https://reactbits.dev

使用规则：
- 整页只给 1 张主推卡片使用流光边框，避免视觉过载
- 渐变移动周期控制在 4 到 6 秒，保持克制优雅
- 边框厚度控制在 1 到 1.5px

```css
@keyframes aurora-spin { 0% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } 100% { background-position: 0% 50%; } }
.aurora-wrap { padding: 1.5px; border-radius: 16px; background: linear-gradient(120deg, #6366F1, #A855F7, #06B6D4, #6366F1); background-size: 260% 260%; animation: aurora-spin 4.5s ease infinite; }
.aurora-inner { background: var(--bg); border-radius: 14.5px; padding: 18px 22px; }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。