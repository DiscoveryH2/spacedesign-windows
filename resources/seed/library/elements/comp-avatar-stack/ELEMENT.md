# 设计元素：协作者头像组（组件）

重叠的头像加在线状态和「+N」，旁边写谁正在编辑。适合协作文档、原型和看板的顶栏。

来源：SpaceDesign 自制（CC0）

使用规则：
- 最多露出 3 到 4 个头像，其余合并成「+N」
- 头像之间用背景色描边隔开，重叠 30% 左右
- 在线状态点放右下角，悬停显示全名

```html
<div style="display:flex;align-items:center;gap:14px;padding:14px 18px;border-radius:16px;background:var(--bg);border:1px solid var(--border)">
  <div style="display:flex">
    <div style="position:relative;width:38px;height:38px;border-radius:50%;border:2.5px solid var(--bg);background:linear-gradient(135deg,#f472b6,#fb923c)"><span style="position:absolute;right:-1px;bottom:-1px;width:11px;height:11px;border-radius:50%;background:#22c55e;border:2px solid var(--bg)"></span></div>
    <div style="width:38px;height:38px;border-radius:50%;border:2.5px solid var(--bg);margin-left:-12px;background:linear-gradient(135deg,var(--primary),var(--secondary))"></div>
    <div style="width:38px;height:38px;border-radius:50%;border:2.5px solid var(--bg);margin-left:-12px;background:linear-gradient(135deg,#34d399,#0ea5e9)"></div>
    <div style="width:38px;height:38px;border-radius:50%;border:2.5px solid var(--bg);margin-left:-12px;background:var(--surface-muted);display:grid;place-items:center;font-size:12px;font-weight:600;color:var(--muted)">+5</div>
  </div>
  <div style="font-size:13px"><b>林夏</b> <span style="color:var(--muted)">正在编辑首页</span></div>
  <div style="margin-left:8px;font-size:13px;font-weight:600;padding:7px 14px;border-radius:999px;background:var(--primary);color:var(--primary-text)">邀请</div>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。