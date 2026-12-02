# 设计元素：复制成功图标变形（动效）

点击复制后按钮文字与图标原地切换为绿色对勾并轻微弹跳，1.6 秒后复原，参考 Design Spells。

来源：参考 Design Spells（MIT）：https://designspells.com

使用规则：
- 原地反馈比弹全局 Toast 更贴近用户的点击焦点
- 成功态停留 1.5 到 1.8 秒后自动复原
- 保持按钮最小宽度避免文字切换导致周边抖动

```css
@keyframes pop-in { 0% { transform: scale(0.75); opacity: 0; } 100% { transform: scale(1); opacity: 1; } }
.cp-btn { display:inline-flex; align-items:center; gap:7px; height:38px; padding:0 16px; border-radius:10px; border:1px solid var(--border); background:var(--bg); color:var(--text); font:inherit; font-size:13.5px; font-weight:600; cursor:pointer; transition:border-color .15s, color .15s; }
.cp-btn.ok { border-color:#16A34A; color:#16A34A; }
.cp-btn.ok svg { animation: pop-in 200ms cubic-bezier(0.2, 0.9, 0.3, 1); }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。