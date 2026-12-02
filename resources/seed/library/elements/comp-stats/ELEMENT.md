# 设计元素：数据指标卡（组件）

后台首页最常见的一排 KPI：数值、趋势和对比周期一眼读完。

来源：SpaceDesign 自制（CC0）

使用规则：
- 指标名在上、数值最大、趋势在下
- 趋势同时用颜色和箭头表达，不只靠颜色
- 注明对比周期：环比、同比或较昨日

```html
<div style="display:grid;grid-template-columns:repeat(4,150px);gap:12px;font-variant-numeric:tabular-nums">
  <div style="border:1px solid var(--border);border-radius:12px;padding:14px;background:var(--bg)"><div style="font-size:12px;color:var(--muted)">销售额</div><div style="font-size:22px;font-weight:700;margin:4px 0">¥86.2万</div><div style="font-size:12px;color:#12A150">↑ 12.4% 环比</div></div>
  <div style="border:1px solid var(--border);border-radius:12px;padding:14px;background:var(--bg)"><div style="font-size:12px;color:var(--muted)">订单数</div><div style="font-size:22px;font-weight:700;margin:4px 0">3,902</div><div style="font-size:12px;color:#12A150">↑ 5.1% 环比</div></div>
  <div style="border:1px solid var(--border);border-radius:12px;padding:14px;background:var(--bg)"><div style="font-size:12px;color:var(--muted)">转化率</div><div style="font-size:22px;font-weight:700;margin:4px 0">4.8%</div><div style="font-size:12px;color:#E5484D">↓ 0.6% 环比</div></div>
  <div style="border:1px solid var(--border);border-radius:12px;padding:14px;background:var(--bg)"><div style="font-size:12px;color:var(--muted)">客单价</div><div style="font-size:22px;font-weight:700;margin:4px 0">¥216</div><div style="font-size:12px;color:var(--muted)">持平</div></div>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。