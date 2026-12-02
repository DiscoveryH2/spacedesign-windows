# 设计元素：筛选工具栏（组件）

列表和表格上方最常用的组合栏：左侧状态分段切换，右侧搜索框与主操作按钮，紧凑有序。

来源：SpaceDesign 自制（CC0）

使用规则：
- 状态筛选项控制在 4 到 5 个以内，超过改用下拉框
- 所有控件高度对齐在同一基准线（30 到 34px）
- 主操作按钮放最右侧，整条工具栏只有一个主色按钮

```html
<div style="width:min(580px,100%);display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;background:var(--bg);border:1px solid var(--border);border-radius:12px">
  <div style="display:flex;gap:4px;background:var(--surface-muted);padding:3px;border-radius:8px;font-size:12.5px">
    <span style="padding:4px 10px;border-radius:6px;background:var(--bg);font-weight:600;box-shadow:0 1px 2px rgba(0,0,0,.06)">全部 24</span>
    <span style="padding:4px 10px;color:var(--muted)">网页</span>
    <span style="padding:4px 10px;color:var(--muted)">小程序</span>
    <span style="padding:4px 10px;color:var(--muted)">APP</span>
  </div>
  <div style="display:flex;align-items:center;gap:8px">
    <input placeholder="搜索…" style="width:140px;padding:6px 10px;border:1px solid var(--border);border-radius:8px;background:var(--surface);font:inherit;font-size:12.5px;outline:none">
    <button style="border:0;background:var(--primary);color:var(--primary-text);padding:6px 12px;border-radius:8px;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer">新建</button>
  </div>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。