# 设计元素：通知堆叠（动效）

新通知从上方滑入，旧通知依次缩小后退形成一叠。适合消息中心、操作结果和多条提醒。

来源：SpaceDesign 自制（CC0）

使用规则：
- 最多露出 3 层，更旧的直接收起
- 每层缩小 5% 左右、下移十几像素，靠透明度区分新旧
- 点击整叠可以展开成列表

```css
.stack { position: relative; width: 320px; height: 150px; }
.note { position: absolute; left: 0; right: 0; top: 0; display: flex; gap: 12px; align-items: center; padding: 14px; border-radius: 18px; background: var(--bg); border: 1px solid var(--border); box-shadow: 0 14px 30px -18px rgba(0,0,0,.35); animation: note 4.5s cubic-bezier(.2,.8,.2,1) infinite; }
.note i { width: 34px; height: 34px; border-radius: 10px; flex: none; }
.note b { display: block; font-size: 13px; } .note span { font-size: 12px; color: var(--muted); }
.note:nth-child(1) { animation-delay: -3s; } .note:nth-child(2) { animation-delay: -1.5s; } .note:nth-child(3) { animation-delay: 0s; }
@keyframes note {
  0% { transform: translateY(-40px) scale(1); opacity: 0; z-index: 3; }
  8%, 30% { transform: translateY(0) scale(1); opacity: 1; z-index: 3; }
  38%, 63% { transform: translateY(18px) scale(.94); opacity: .85; z-index: 2; }
  71%, 92% { transform: translateY(34px) scale(.88); opacity: .55; z-index: 1; }
  100% { transform: translateY(44px) scale(.84); opacity: 0; z-index: 0; }
}
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。