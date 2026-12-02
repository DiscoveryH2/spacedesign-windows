# 设计元素：实时在线脉冲指示（动效）

实心状态点搭配向外扩散的呼吸光环，直观传达实时连接、运行中或新版本就绪。

来源：参考 Vercel / Resend（MIT）：https://vercel.com

使用规则：
- 仅用于真正处于「进行中 / 在线」的动态状态，静态状态不要加动画
- 绿色表在线、主色表运行中、琥珀色表等待确认
- 扩散周期保持 1.6 到 2.2 秒

```css
@keyframes ping-ring { 0% { transform: scale(1); opacity: 0.75; } 100% { transform: scale(2.4); opacity: 0; } }
.status-pill { display:inline-flex; align-items:center; gap:9px; padding:7px 14px; border-radius:999px; background:var(--bg); border:1px solid var(--border); font-size:13px; font-weight:600; }
.s-dot { position:relative; width:8px; height:8px; border-radius:50%; background:#10B981; }
.s-dot::after { content:""; position:absolute; inset:0; border-radius:50%; background:#10B981; animation:ping-ring 1.8s cubic-bezier(0,0,0.2,1) infinite; }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。