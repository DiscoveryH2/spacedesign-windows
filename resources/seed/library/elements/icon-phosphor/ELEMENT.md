# 设计元素：Phosphor（图标）

同一个图标有细、常规、粗、填充、双色等 6 种粗细，适合需要层次变化的界面。

来源：Phosphor（MIT）：https://phosphoricons.com

使用规则：
- 默认用 regular，选中态切换为 fill，形成明确的状态对比
- 同一界面最多用两种粗细
- 图标尺寸 20 到 24px

```html
<script src="https://unpkg.com/@phosphor-icons/web@2.1.1"></script>
<i class="ph ph-magnifying-glass"></i>      <!-- 常规 -->
<i class="ph-fill ph-house"></i>            <!-- 填充，用于选中态 -->
```

请在接下来生成或修改的界面里使用这套图标。项目里已有风格卡或 DESIGN.md 时，只替换和图标相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。