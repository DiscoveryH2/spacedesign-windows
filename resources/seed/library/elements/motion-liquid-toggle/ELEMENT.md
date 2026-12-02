# 设计元素：弹性开关（动效）

圆点滑动时先被拉长再回弹成圆形，底色同步过渡。比普通开关多一点手感。

来源：SpaceDesign 自制（CC0）

使用规则：
- 拉长只出现在运动中段，停下时一定是圆形
- 回弹幅度小一点，超过 1.3 会显得廉价
- 开关文案写开启后的状态，不写「开关」

```css
.lt { width: 64px; height: 36px; border-radius: 18px; padding: 4px; background: var(--border); animation: lt-bg 2.8s ease infinite; }
.lt i { display: block; width: 28px; height: 28px; border-radius: 14px; background: #fff; box-shadow: 0 2px 6px rgba(0,0,0,.2); animation: lt-k 2.8s cubic-bezier(.3,.7,.3,1.3) infinite; }
@keyframes lt-bg { 0%, 20% { background: var(--border); } 35%, 70% { background: var(--primary); } 85%, 100% { background: var(--border); } }
@keyframes lt-k { 0%, 20% { width: 28px; transform: translateX(0); } 27% { width: 40px; transform: translateX(0); } 35%, 70% { width: 28px; transform: translateX(28px); } 77% { width: 40px; transform: translateX(16px); } 85%, 100% { width: 28px; transform: translateX(0); } }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。