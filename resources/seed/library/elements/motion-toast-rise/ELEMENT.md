# 设计元素：提示条底部浮起（动效）

操作完成后底部胶囊提示条轻盈上浮，短暂停留后收起，不打断用户当前视线。

来源：SpaceDesign 自制（CC0）

使用规则：
- 出现在底部居中，避免遮挡顶部导航和核心标题
- 带撤销动作的提示条停留 4 到 5 秒，纯通知 2 秒即可
- 同时只显示一条提示，新消息平滑替换旧消息

```css
@keyframes toast-rise { from { opacity: 0; transform: translateY(10px) scale(0.97); } to { opacity: 1; transform: none; } }
.play .toast { animation: toast-rise 240ms cubic-bezier(0.2, 0.9, 0.3, 1) both; }
.toast { display:inline-flex; align-items:center; gap:8px; padding:9px 16px; border-radius:999px; background:var(--text); color:var(--bg); font-size:13px; box-shadow:0 10px 26px rgba(0,0,0,.18); }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。