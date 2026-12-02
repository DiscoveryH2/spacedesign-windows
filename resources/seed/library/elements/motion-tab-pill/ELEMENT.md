# 设计元素：分段滑块切换（动效）

顶部导航或分段筛选的选中底块平滑滑动，还原 macOS / iOS 原生分段控件质感。

来源：SpaceDesign 自制（CC0）

使用规则：
- 滑块使用 transform 位移，不要动画化 left 属性
- 时长 200 到 240ms，轻微过冲曲线更像原生控件
- 点击后立即响应，不阻塞内容切换

```css
.seg { position:relative; display:inline-grid; grid-template-columns:repeat(3,86px); padding:3px; background:var(--surface); border:1px solid var(--border); border-radius:10px; }
.seg .thumb { position:absolute; top:3px; left:3px; width:86px; height:calc(100% - 6px); border-radius:7px; background:var(--bg); box-shadow:0 1px 4px rgba(0,0,0,.08); transition:transform 220ms cubic-bezier(0.2, 0.9, 0.3, 1); }
.seg button { position:relative; z-index:1; border:0; background:none; padding:7px 0; font:inherit; font-size:13px; color:var(--muted); cursor:pointer; }
.seg button.on { color:var(--text); font-weight:600; }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。