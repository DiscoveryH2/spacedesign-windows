# 设计元素：Remix Icon（图标）

线性和面性两套成对的图标，风格中性，国内产品用得很多，适合 APP 和小程序。

来源：Remix Icon（Apache-2.0）：https://remixicon.com

使用规则：
- 底部 TabBar 用 line 表示未选中、fill 表示选中
- 移动端图标 22 到 24px，点击区域不小于 44px
- 名称在 remixicon.com 搜索

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/remixicon@4.6.0/fonts/remixicon.css">
<i class="ri-home-5-line"></i>   <!-- 未选中 -->
<i class="ri-home-5-fill"></i>   <!-- 选中 -->
```

请在接下来生成或修改的界面里使用这套图标。项目里已有风格卡或 DESIGN.md 时，只替换和图标相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。