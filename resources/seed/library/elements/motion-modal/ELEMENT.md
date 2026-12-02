# 设计元素：弹窗缩放进入（动效）

弹窗从 96% 缩放淡入，遮罩同步变暗，比直接出现更自然。

来源：SpaceDesign 自制（CC0）

使用规则：
- 进入 200ms，退出 150ms，退出比进入快
- 缩放从 0.96 开始，不要从 0
- 遮罩和弹窗同时出现

```css
@keyframes pop-in { from { opacity: 0; transform: scale(0.96) translateY(4px); } to { opacity: 1; transform: none; } }
@keyframes dim-in { from { opacity: 0; } to { opacity: 1; } }
.play .mask { animation: dim-in 180ms ease-out both; }
.play .dialog { animation: pop-in 200ms cubic-bezier(0.2, 0, 0, 1) both; }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。