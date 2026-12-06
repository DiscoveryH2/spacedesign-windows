# 设计元素：磁吸图标波浪放大（动效）

底部悬浮工具坞图标依次呈波浪状抬起并弹性放大，还原桌面 Dock 扫过时的物理跟随手感。

来源：参考 60fps.design · Scrub / Dock 思路（MIT）：https://60fps.design

使用规则：
- 缩放基点固定在底部中心 transform-origin: bottom center，图标只向上跃起不撑坏底栏
- 最大放大倍率 1.25 到 1.35，相邻图标按距离衰减联动
- 适合工具栏、表情选择器和桌面端快捷坞

```css
.dk-bar { display: inline-flex; align-items: flex-end; gap: 10px; padding: 10px 14px; border-radius: 20px; background: color-mix(in srgb, var(--bg) 88%, transparent); border: 1px solid var(--border); box-shadow: 0 18px 40px -18px rgba(0,0,0,.28); backdrop-filter: blur(12px); }
.dk-ic { width: 38px; height: 38px; border-radius: 11px; display: grid; place-items: center; color: #fff; font-weight: 700; font-size: 13px; transform-origin: bottom center; animation: dk-wave 3s cubic-bezier(.34,1.56,.64,1) infinite; animation-delay: var(--d); box-shadow: 0 8px 16px -8px rgba(0,0,0,.35); }
@keyframes dk-wave { 0%, 38%, 100% { transform: translateY(0) scale(1); } 16% { transform: translateY(-9px) scale(1.28); } }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。