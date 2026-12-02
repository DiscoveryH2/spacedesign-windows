# 设计元素：订单确认卡（组件）

下单前的确认卡：商品、优惠、合计和支付方式，主按钮写清楚金额。

来源：SpaceDesign 自制（CC0）

使用规则：
- 主按钮直接写金额，用户不用再往上找
- 优惠用绿色负数，原价划掉或单列
- 支付方式放在按钮上方，可以一键更换

```html
<div style="width:340px;border-radius:20px;background:var(--bg);border:1px solid var(--border);padding:20px;box-shadow:0 20px 40px -24px rgba(0,0,0,.25)">
  <div style="display:flex;gap:12px;align-items:center">
    <div style="width:52px;height:52px;border-radius:12px;background:linear-gradient(135deg,var(--primary),var(--secondary))"></div>
    <div style="flex:1"><b style="font-size:14px">Pro 买断版</b><div style="font-size:12px;color:var(--muted)">永久使用 · 后续版本免费更新</div></div>
    <b>¥99</b>
  </div>
  <div style="border-top:1px dashed var(--border);margin:16px 0;padding-top:14px;display:grid;gap:8px;font-size:13px">
    <div style="display:flex;justify-content:space-between"><span style="color:var(--muted)">早鸟优惠</span><span style="color:#16a34a">-¥50</span></div>
    <div style="display:flex;justify-content:space-between;font-size:15px"><b>合计</b><b>¥49</b></div>
  </div>
  <div style="display:flex;align-items:center;gap:10px;padding:12px;border-radius:12px;background:var(--surface-muted);font-size:13px;margin-bottom:14px"><span style="width:22px;height:22px;border-radius:6px;background:#07c160"></span>微信支付<span style="margin-left:auto;color:var(--muted)">更换</span></div>
  <div style="text-align:center;padding:14px;border-radius:14px;background:var(--text);color:var(--bg);font-weight:600">确认支付 ¥49</div>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。