# 设计元素：可撤销提示条（组件）

会丢东西的操作（删除、移除、清空）先温柔反馈并给「撤销」退路，而不是每次弹确认框打断。

来源：SpaceDesign 自制（CC0）

使用规则：
- 常规删除优先走废纸篓配撤销，减少确认弹窗打断
- 撤销按钮用主色高亮，一眼可点
- 明确写出操作对象名称，让用户知道撤销的是什么

```html
<div style="display:inline-flex;align-items:center;gap:10px;padding:10px 16px;border-radius:999px;background:var(--bg);border:1px solid var(--border);box-shadow:0 10px 28px -10px rgba(0,0,0,.18);font-size:13px">
  <span style="width:8px;height:8px;border-radius:50%;background:#16A34A"></span>
  <span>已移到废纸篓「会员中心原型」</span>
  <span style="width:1px;height:14px;background:var(--border)"></span>
  <button style="border:0;background:none;color:var(--primary);font:inherit;font-weight:600;cursor:pointer">撤销</button>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。