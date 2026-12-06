# 设计元素：下拉弹性刷新（动效）

顶部列表带阻尼下移露出渐显圆环指示器，进入旋转加载后柔和回弹，是移动端信息流最核心的手势反馈。

来源：参考 60fps.design · Pull Gesture 思路（MIT）：https://60fps.design

使用规则：
- 下拉位移控制在 36 到 48px，带轻微橡皮筋阻尼感
- 未达阈值前旋转角度跟随手指位移，松手触发连续自转
- 数据回来后平滑回弹归位，避免列表瞬间跳回顶部

```css
.pr-box { position: relative; width: 244px; height: 152px; border-radius: 18px; background: var(--surface-muted); border: 1px solid var(--border); overflow: hidden; padding: 10px; }
.pr-spin { position: absolute; left: 50%; top: 14px; width: 22px; height: 22px; margin-left: -11px; border-radius: 50%; border: 2.5px solid color-mix(in srgb, var(--primary) 22%, transparent); border-top-color: var(--primary); animation: pr-ic 3.2s linear infinite; }
.pr-list { display: grid; gap: 8px; animation: pr-y 3.2s cubic-bezier(.34,1.28,.64,1) infinite; }
.pr-card { background: var(--bg); border: 1px solid var(--border); border-radius: 12px; padding: 10px 12px; display: flex; align-items: center; gap: 10px; }
.pr-av { width: 28px; height: 28px; border-radius: 8px; background: color-mix(in srgb, var(--primary) 18%, var(--surface-muted)); flex: none; }
.pr-ln { height: 8px; border-radius: 4px; background: var(--surface-muted); }
@keyframes pr-y { 0%, 14%, 86%, 100% { transform: translateY(0); } 30%, 66% { transform: translateY(38px); } }
@keyframes pr-ic { 0%, 14% { opacity: 0; transform: scale(.4) rotate(0deg); } 28% { opacity: 1; transform: scale(1) rotate(120deg); } 68% { opacity: 1; transform: scale(1) rotate(540deg); } 84%, 100% { opacity: 0; transform: scale(.4) rotate(660deg); } }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。