# 设计元素：灵动岛展开（动效）

黑色胶囊弹性展开成通知卡片，停留后收回。适合来电、计时、下载完成这类实时状态。

来源：SpaceDesign 自制（CC0）

使用规则：
- 展开用带回弹的缓动（cubic-bezier(.32,.72,0,1)），收回略快
- 展开后只放一行标题和一行说明
- 停留 1.5 到 3 秒，可点击的要给出明确入口

```css
.island { width: 120px; height: 36px; border-radius: 22px; background: #0b0b0c; color: #fff; display: flex; align-items: center; gap: 12px; padding: 0 12px; overflow: hidden; animation: island 3.6s cubic-bezier(.32,.72,0,1) infinite; box-shadow: 0 12px 30px -12px rgba(0,0,0,.45); }
.island .dot { width: 26px; height: 26px; border-radius: 50%; flex: none; background: linear-gradient(135deg, var(--primary), var(--secondary)); }
.island .txt { opacity: 0; white-space: nowrap; font-size: 13px; animation: island-txt 3.6s ease infinite; }
.island .txt b { display: block; font-size: 14px; }
@keyframes island { 0%, 12% { width: 120px; height: 36px; border-radius: 22px; } 28%, 72% { width: 300px; height: 76px; border-radius: 30px; } 88%, 100% { width: 120px; height: 36px; border-radius: 22px; } }
@keyframes island-txt { 0%, 26% { opacity: 0; transform: translateY(4px); } 34%, 66% { opacity: 1; transform: none; } 74%, 100% { opacity: 0; } }
```

请在接下来生成或修改的界面里使用这套动效。项目里已有风格卡或 DESIGN.md 时，只替换和动效相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。