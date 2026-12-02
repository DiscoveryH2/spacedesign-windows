# 设计元素：文件拖放上传（组件）

虚线拖放区加上传队列：每个文件显示进度、大小和状态，失败可以重试。

来源：SpaceDesign 自制（CC0）

使用规则：
- 拖放区要写清楚接受什么文件
- 拖入时整块高亮，边框从虚线变实线
- 每个文件独立显示进度和失败原因，不要只有一个总进度

```html
<div style="width:380px;display:grid;gap:12px">
  <div style="border:1.5px dashed color-mix(in srgb,var(--primary) 45%,var(--border));border-radius:16px;padding:26px;text-align:center;background:color-mix(in srgb,var(--primary) 5%,var(--bg))">
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="1.8" stroke-linecap="round"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>
    <div style="font-weight:600;margin-top:8px">拖入截图或 HTML 文件</div>
    <div style="font-size:12px;color:var(--muted)">也可以直接粘贴截图</div>
  </div>
  <div style="display:flex;align-items:center;gap:12px;padding:12px;border-radius:12px;border:1px solid var(--border);background:var(--bg)">
    <div style="width:36px;height:36px;border-radius:8px;background:var(--surface-muted)"></div>
    <div style="flex:1"><div style="display:flex;justify-content:space-between;font-size:13px"><b style="font-weight:600">首页截图.png</b><span style="color:var(--muted)">68%</span></div><div style="height:4px;border-radius:2px;background:var(--surface-muted);margin-top:8px"><div style="width:68%;height:100%;border-radius:2px;background:var(--primary)"></div></div></div>
  </div>
  <div style="display:flex;align-items:center;gap:12px;padding:12px;border-radius:12px;border:1px solid var(--border);background:var(--bg)">
    <div style="width:36px;height:36px;border-radius:8px;background:#fee2e2"></div>
    <div style="flex:1;font-size:13px"><b style="font-weight:600">landing.html</b><div style="color:#ef4444;font-size:12px">上传失败，网络中断</div></div>
    <span style="font-size:12px;font-weight:600;color:var(--primary)">重试</span>
  </div>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。