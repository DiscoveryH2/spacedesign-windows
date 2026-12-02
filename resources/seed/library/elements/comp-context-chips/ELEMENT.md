# 设计元素：上下文引用胶囊条（组件）

在输入框上方清晰列出已挂载的风格卡、文档或截图，支持一键移除，参考 The Shape of AI。

来源：参考 The Shape of AI（CC0）：https://www.shapeof.ai

使用规则：
- 每个引用胶囊明确标出类型色点与文件名，并带 × 移除入口
- 把上下文显性化，减少「AI 到底看没看到这份文件」的猜疑
- 超过 4 个胶囊时自动换行，不挤压输入框高度

```html
<div style="width:min(500px,100%);background:var(--bg);border:1px solid var(--border);border-radius:14px;padding:12px">
  <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px">
    <span style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:var(--surface-muted);border:1px solid var(--border);font-size:12px;font-weight:500"><span style="width:6px;height:6px;border-radius:50%;background:var(--primary)"></span>Linear 极光官网.md<span style="opacity:.45;cursor:pointer">×</span></span>
    <span style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:var(--surface-muted);border:1px solid var(--border);font-size:12px;font-weight:500"><span style="width:6px;height:6px;border-radius:50%;background:#10B981"></span>需求模板.md<span style="opacity:.45;cursor:pointer">×</span></span>
    <span style="display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:999px;border:1px dashed var(--border);font-size:12px;color:var(--muted);cursor:pointer">+ 添加上下文</span>
  </div>
  <div style="font-size:13.5px;color:var(--muted)">基于以上参考，帮我生成首页和定价区原型…</div>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。