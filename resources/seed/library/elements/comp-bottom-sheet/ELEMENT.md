# 设计元素：底部弹出面板（组件）

移动端最常用的操作面板：顶部拖拽条、标题、选项列表和取消按钮，背后页面压暗。

来源：SpaceDesign 自制（CC0）

使用规则：
- 拖拽条必须有，用户靠它知道可以下拉关闭
- 选项超过 6 个改成可滚动，或者拆成两级
- 背景压暗 30% 到 40%，点击空白处关闭

```html
<div style="width:300px;height:420px;border-radius:34px;background:#0b0b0c;padding:8px;box-shadow:0 30px 60px -30px rgba(0,0,0,.5)">
  <div style="position:relative;height:100%;border-radius:27px;overflow:hidden;background:linear-gradient(160deg,color-mix(in srgb,var(--primary) 30%,#fff),color-mix(in srgb,var(--secondary) 30%,#fff))">
    <div style="position:absolute;inset:0;background:rgba(0,0,0,.35)"></div>
    <div style="position:absolute;left:0;right:0;bottom:0;background:var(--bg);border-radius:22px 22px 0 0;padding:10px 18px 18px">
      <div style="width:38px;height:5px;border-radius:3px;background:var(--border);margin:0 auto 14px"></div>
      <div style="font-weight:700;font-size:16px;margin-bottom:10px">分享原型</div>
      <div style="display:flex;gap:14px;margin-bottom:14px">
        <div style="text-align:center;font-size:11px"><div style="width:48px;height:48px;border-radius:14px;background:#07c160;margin-bottom:6px"></div>微信</div>
        <div style="text-align:center;font-size:11px"><div style="width:48px;height:48px;border-radius:14px;background:#3370ff;margin-bottom:6px"></div>飞书</div>
        <div style="text-align:center;font-size:11px"><div style="width:48px;height:48px;border-radius:14px;background:var(--surface-muted);margin-bottom:6px"></div>复制链接</div>
      </div>
      <div style="font-size:14px;padding:12px 0;border-top:1px solid var(--border)">导出为图片</div>
      <div style="font-size:14px;padding:12px 0;border-top:1px solid var(--border)">导出 HTML 文件</div>
      <div style="text-align:center;font-weight:600;padding:12px;border-radius:12px;background:var(--surface-muted);margin-top:6px">取消</div>
    </div>
  </div>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。