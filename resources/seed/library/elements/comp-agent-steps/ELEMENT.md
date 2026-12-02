# 设计元素：Agent 执行步骤（组件）

AI 代替用户执行多步任务时，展示每一步的进度，关键操作停下来等用户确认。

来源：参考 The Shape of AI（CC0）：https://www.shapeof.ai

使用规则：
- 每一步写清对象和数量，例如「读取 126 条订单」
- 已完成、进行中、待执行三种状态视觉要分明
- 对外发送、删除、付款等操作必须停下来等用户确认
- 随时可以暂停或取消

```html
<div style="width:min(520px,100%);border:1px solid var(--border);border-radius:14px;background:var(--bg);padding:18px">
  <b style="font-size:14px">正在整理本周销售周报</b>
  <div style="display:grid;gap:12px;margin-top:14px;font-size:13px">
    <div style="display:flex;gap:10px;align-items:center"><span style="width:18px;height:18px;border-radius:50%;background:var(--primary);color:var(--primary-text);font-size:11px;display:flex;align-items:center;justify-content:center">✓</span>读取 CRM 中本周的 126 条订单</div>
    <div style="display:flex;gap:10px;align-items:center"><span style="width:18px;height:18px;border-radius:50%;background:var(--primary);color:var(--primary-text);font-size:11px;display:flex;align-items:center;justify-content:center">✓</span>按区域汇总并生成 3 张图表</div>
    <div style="display:flex;gap:10px;align-items:center"><span style="width:18px;height:18px;border-radius:50%;border:2px solid var(--primary)"></span>撰写周报正文<span style="margin-left:auto;color:var(--muted);font-size:12px">进行中</span></div>
    <div style="display:flex;gap:10px;align-items:center;color:var(--muted)"><span style="width:18px;height:18px;border-radius:50%;border:2px solid var(--border)"></span>发送给销售团队 12 人</div>
  </div>
  <div style="margin-top:16px;padding:12px;border-radius:10px;background:var(--surface-muted);display:flex;align-items:center;gap:10px;font-size:13px">
    <span style="flex:1">下一步会发送邮件给 12 人，是否继续？</span>
    <span style="border:1px solid var(--border);background:var(--bg);border-radius:8px;padding:5px 12px">先预览</span>
    <span style="background:var(--primary);color:var(--primary-text);border-radius:8px;padding:5px 12px;font-weight:600">确认发送</span>
  </div>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。