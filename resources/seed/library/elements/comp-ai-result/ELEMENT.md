# 设计元素：AI 结果卡（组件）

展示 AI 回答时让用户能追溯来源、重新生成、给反馈，建立信任和控制感。

来源：参考 The Shape of AI（CC0）：https://www.shapeof.ai

使用规则：
- 结论先行，数字和依据放在同一段
- 引用来源可点击，指向原始数据
- 必须有重新生成、复制和反馈操作
- 底部提示内容由 AI 生成

```html
<div style="width:min(600px,100%);border:1px solid var(--border);border-radius:14px;background:var(--bg);padding:18px">
  <div style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--muted);margin-bottom:10px"><span style="width:20px;height:20px;border-radius:6px;background:var(--primary)"></span>AI 助手 · 用时 3 秒</div>
  <p style="font-size:14px;line-height:1.7">根据上季度数据，复购率下降主要来自新客，30 天内二次购买的比例从 18% 降到 12%。建议优先优化首单后的召回节奏。</p>
  <div style="display:flex;gap:6px;margin:12px 0;flex-wrap:wrap">
    <span style="font-size:12px;background:var(--surface-muted);border-radius:6px;padding:3px 8px">[1] 季度经营报表</span>
    <span style="font-size:12px;background:var(--surface-muted);border-radius:6px;padding:3px 8px">[2] 用户分群数据</span>
  </div>
  <div style="display:flex;gap:6px;align-items:center;border-top:1px solid var(--border);padding-top:10px;font-size:12px;color:var(--muted)">
    <span style="border:1px solid var(--border);border-radius:7px;padding:4px 10px">重新生成</span>
    <span style="border:1px solid var(--border);border-radius:7px;padding:4px 10px">复制</span>
    <span style="border:1px solid var(--border);border-radius:7px;padding:4px 10px">有用</span>
    <span style="border:1px solid var(--border);border-radius:7px;padding:4px 10px">没用</span>
    <span style="margin-left:auto">内容由 AI 生成，请核对关键数据</span>
  </div>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。