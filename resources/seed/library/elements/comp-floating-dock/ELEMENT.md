# 设计元素：悬浮灵动工具坞（组件）

底部居中悬浮的毛玻璃快捷工具栏，适合画布编辑、原型预览或批量选择后的高频动作。

来源：参考 Design Spells / Raycast（CC0）：https://designspells.com

使用规则：
- 工具坞内按钮控制在 3 到 5 个以内，最右侧放唯一主操作
- 底部留出 20 到 24px 安全边距，配合柔和阴影拉开层次
- 仅在需要上下文操作时浮现，不常驻遮挡内容

```html
<div style="display:inline-flex;align-items:center;gap:4px;padding:5px;border-radius:999px;background:var(--bg);border:1px solid var(--border);box-shadow:0 14px 36px -12px rgba(0,0,0,.22)">
  <button style="height:34px;padding:0 14px;border-radius:999px;border:0;background:var(--surface-muted);color:var(--text);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer">改文字</button>
  <button style="height:34px;padding:0 14px;border-radius:999px;border:0;background:transparent;color:var(--muted);font:inherit;font-size:12.5px;font-weight:500;cursor:pointer">换风格</button>
  <button style="height:34px;padding:0 14px;border-radius:999px;border:0;background:transparent;color:var(--muted);font:inherit;font-size:12.5px;font-weight:500;cursor:pointer">导出 HTML</button>
  <span style="width:1px;height:16px;background:var(--border);margin:0 2px"></span>
  <button style="height:34px;padding:0 16px;border-radius:999px;border:0;background:var(--primary);color:var(--primary-text);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer">推到飞书</button>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。