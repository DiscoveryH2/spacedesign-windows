# 设计元素：迷你播放器（组件）

悬浮在底部导航上方的播放条：封面、标题、进度细线和播放按钮，点开进入全屏播放。

来源：SpaceDesign 自制（CC0）

使用规则：
- 高度控制在 64 像素左右，不挡住底部导航
- 进度用 2 像素细线贴底，不单独占一行
- 整条可点击进入全屏，按钮区域单独响应

```html
<div style="width:340px;display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:18px;background:color-mix(in srgb,var(--text) 92%,var(--primary));color:#fff;box-shadow:0 18px 40px -18px rgba(0,0,0,.5);position:relative;overflow:hidden">
  <div style="width:44px;height:44px;border-radius:10px;background:conic-gradient(from 200deg,var(--primary),var(--secondary),#f59e0b,var(--primary));flex:none"></div>
  <div style="flex:1;min-width:0"><div style="font-size:14px;font-weight:600">产品设计的一百个细节</div><div style="font-size:12px;opacity:.6">第 12 期 · 空格</div></div>
  <svg width="22" height="22" viewBox="0 0 24 24" fill="#fff"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>
  <svg width="22" height="22" viewBox="0 0 24 24" fill="#fff" opacity=".7"><path d="M5 5l9 7-9 7zM16 5h3v14h-3z"/></svg>
  <div style="position:absolute;left:12px;right:12px;bottom:4px;height:2px;border-radius:1px;background:rgba(255,255,255,.2)"><div style="width:38%;height:100%;background:#fff;border-radius:1px"></div></div>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。