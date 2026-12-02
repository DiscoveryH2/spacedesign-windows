# 设计元素：MingCute 圆润双态（图标）

2800+ 线面成对的精致圆角图标库，细节圆润饱满，与中文产品、小程序与移动端 APP 高度契合。

来源：MingCute 圆润双态（Apache-2.0）：https://www.mingcute.com

使用规则：
- 默认态用 Line 线性，TabBar 或收藏选中态切 Fill 面性
- 圆润端点与中文圆体/苹方搭配非常柔和
- 适合电商、生活服务与社交类小程序

```html
<!-- MingCute 圆润双态：默认 1.9px 线性，选中态切面性填充 -->
<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
  <circle cx="12" cy="12" r="8.5"/><path d="M9 12.2l2 2 4-4.2"/>
</svg>
```

请在接下来生成或修改的界面里使用这套图标。项目里已有风格卡或 DESIGN.md 时，只替换和图标相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。