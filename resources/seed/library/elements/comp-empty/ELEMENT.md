# 设计元素：空状态（组件）

列表没有内容时告诉用户为什么空、下一步做什么，而不是只显示「暂无数据」。

来源：SpaceDesign 自制（CC0）

使用规则：
- 标题说清现状，描述说清下一步
- 给一个主操作，最多再给一个次操作
- 首次使用、搜索无结果、出错三种空状态文案要分开写

```html
<div style="text-align:center;max-width:360px;padding:36px;border:1px dashed var(--border);border-radius:14px;background:var(--bg)">
  <div style="width:56px;height:56px;margin:0 auto 16px;border-radius:14px;background:var(--surface-muted);display:flex;align-items:center;justify-content:center">
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h6l2 2h10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 12v5M9.5 14.5h5"/></svg>
  </div>
  <h3 style="font-size:16px;font-weight:600">还没有项目</h3>
  <p style="color:var(--muted);font-size:13px;margin:6px 0 18px">新建一个项目，或者从模板开始，几分钟就能跑起来。</p>
  <div style="display:flex;gap:8px;justify-content:center">
    <a href="#" style="background:var(--primary);color:var(--primary-text);padding:8px 16px;border-radius:8px;font-size:13px;font-weight:600;text-decoration:none">新建项目</a>
    <a href="#" style="color:var(--text);padding:8px 12px;font-size:13px;text-decoration:none">浏览模板</a>
  </div>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。