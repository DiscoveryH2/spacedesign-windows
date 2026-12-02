# 设计元素：命令面板（⌘K）（组件）

现代效率工具标配的快捷指令与全局搜索面板：键盘优先、分组清晰、右侧等宽快捷键。

来源：参考 Linear / Raycast 交互（CC0）：https://linear.app

使用规则：
- 打开后光标自动聚焦输入框，支持上下键选中与回车执行
- 每行右侧用等宽字体标出快捷键，减少鼠标来回移动
- 按功能分组，默认展示 3 到 5 条高频命令

```html
<div style="width:min(460px,100%);background:var(--bg);border:1px solid var(--border);border-radius:14px;box-shadow:0 18px 44px -16px rgba(0,0,0,.22);overflow:hidden">
  <div style="display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid var(--border)">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
    <input placeholder="搜索命令、风格卡或原型…" style="flex:1;border:0;outline:0;background:transparent;font:inherit;color:var(--text)">
    <span style="font-family:ui-monospace,monospace;font-size:11px;color:var(--muted);border:1px solid var(--border);border-radius:5px;padding:1px 6px">ESC</span>
  </div>
  <div style="padding:8px">
    <div style="font-size:11px;color:var(--muted);padding:4px 8px">常用操作</div>
    <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:8px;background:var(--surface-muted);font-size:13px;font-weight:500"><span>新建交互原型</span><span style="font-family:ui-monospace,monospace;font-size:11px;color:var(--muted)">⌘ N</span></div>
    <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:8px;font-size:13px"><span>从网页提炼风格卡</span><span style="font-family:ui-monospace,monospace;font-size:11px;color:var(--muted)">⌘ E</span></div>
    <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:8px;font-size:13px"><span>切换浅色 / 深色外观</span><span style="font-family:ui-monospace,monospace;font-size:11px;color:var(--muted)">⌘ T</span></div>
  </div>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。