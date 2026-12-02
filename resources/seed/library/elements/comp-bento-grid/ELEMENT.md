# 设计元素：Bento 特性网格（组件）

落地页与产品介绍最常用的不对称网格卡片，用大中小比例建立视觉节奏，一屏讲清核心卖点。

来源：SpaceDesign 自制（CC0）

使用规则：
- 左侧大卡放核心卖点，右侧两张小卡放数据或轻量亮点
- 每张卡片只讲一件事，标题不超过 8 个字
- 统一圆角和 1px 描边，靠留白和大小比例做节奏

```html
<div style="display:grid;grid-template-columns:1.35fr 1fr;gap:12px;width:min(540px,100%)">
  <div style="grid-row:span 2;background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:18px;display:flex;flex-direction:column;justify-content:space-between">
    <div><span style="font-size:11px;color:var(--primary);font-weight:600">核心能力</span><h3 style="font-size:17px;margin-top:6px">本地唯一真相</h3><p style="font-size:12.5px;color:var(--muted);margin-top:6px">风格卡、原型和文档全都是本地标准文件，任意 Agent 可直接读写。</p></div>
    <div style="margin-top:16px;height:56px;border-radius:10px;background:var(--bg);border:1px solid var(--border);padding:10px;font-family:ui-monospace,monospace;font-size:11px;color:var(--muted)">~/Documents/SpaceDesign/<br>styles/ · prototypes/</div>
  </div>
  <div style="background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:16px"><div style="font-size:22px;font-weight:800;color:var(--primary)">24 套</div><div style="font-size:12px;color:var(--muted);margin-top:3px">网页、小程序、APP 精选风格</div></div>
  <div style="background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:16px"><div style="font-size:15px;font-weight:700">所见即改字</div><div style="font-size:12px;color:var(--muted);margin-top:4px">点预览里的文字直接改并写回源码</div></div>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。