# 设计元素：左滑删除（动效）

列表行向左滑出，露出红色删除区，确认后整行收起，下面的行顺势补上。

来源：SpaceDesign 自制（CC0）

使用规则：
- 滑出到删除按钮宽度时停住，继续滑才直接删除
- 删除后整行高度收起，不要直接消失
- 提供撤销提示，几秒内可以恢复

```css
.swl { width: 320px; border-radius: 16px; overflow: hidden; background: var(--bg); border: 1px solid var(--border); }
.sw { position: relative; height: 60px; background: #ef4444; overflow: hidden; animation: sw-h 4s ease infinite; }
.sw .del { position: absolute; right: 18px; top: 50%; transform: translateY(-50%); color: #fff; font-size: 13px; font-weight: 600; }
.sw .item, .row2 { display: flex; align-items: center; gap: 12px; height: 60px; padding: 0 16px; background: var(--bg); font-size: 14px; }
.sw .item { position: absolute; inset: 0; animation: sw-x 4s cubic-bezier(.2,.8,.2,1) infinite; }
.row2 { border-top: 1px solid var(--border); }
.swl i { width: 32px; height: 32px; border-radius: 9px; flex: none; }
@keyframes sw-x { 0%, 15% { transform: translateX(0); } 35%, 55% { transform: translateX(-88px); } 70%, 100% { transform: translateX(-100%); } }
@keyframes sw-h { 0%, 68% { height: 60px; } 82%, 94% { height: 0; } 100% { height: 60px; } }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。