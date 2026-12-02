# 设计元素：引导页轮播（组件）

首次打开的引导页：大插画区、标题、一句说明、页码点和主按钮，右上角可跳过。

来源：SpaceDesign 自制（CC0）

使用规则：
- 每页只讲一件事，标题 8 个字以内
- 最多 3 页，最后一页按钮写「开始使用」
- 当前页码点拉长成胶囊，比单纯变色更好认

```html
<div style="width:300px;height:520px;border-radius:34px;background:#0b0b0c;padding:8px;box-shadow:0 30px 60px -30px rgba(0,0,0,.5)">
  <div style="height:100%;border-radius:27px;background:var(--bg);padding:22px;display:flex;flex-direction:column">
    <div style="text-align:right;font-size:13px;color:var(--muted)">跳过</div>
    <div style="flex:1;display:grid;place-items:center">
      <div style="position:relative;width:180px;height:180px">
        <div style="position:absolute;inset:0;border-radius:50%;background:color-mix(in srgb,var(--primary) 14%,var(--bg))"></div>
        <div style="position:absolute;left:30px;top:44px;width:96px;height:120px;border-radius:14px;background:var(--bg);box-shadow:0 12px 30px -12px rgba(0,0,0,.3);transform:rotate(-8deg)"></div>
        <div style="position:absolute;left:66px;top:30px;width:96px;height:120px;border-radius:14px;background:var(--primary);box-shadow:0 12px 30px -12px rgba(0,0,0,.35);transform:rotate(6deg)"></div>
      </div>
    </div>
    <div style="font-size:22px;font-weight:800;letter-spacing:-.02em">挑一套风格</div>
    <div style="font-size:13.5px;color:var(--muted);margin:8px 0 18px">原型会照着它的配色、字体和组件来画。</div>
    <div style="display:flex;gap:6px;margin-bottom:18px"><span style="width:20px;height:6px;border-radius:3px;background:var(--primary)"></span><span style="width:6px;height:6px;border-radius:3px;background:var(--border)"></span><span style="width:6px;height:6px;border-radius:3px;background:var(--border)"></span></div>
    <div style="text-align:center;padding:14px;border-radius:14px;background:var(--primary);color:var(--primary-text);font-weight:600">下一步</div>
  </div>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。