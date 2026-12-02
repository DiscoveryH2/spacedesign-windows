# 设计元素：验证码输入（组件）

6 位验证码分格输入：当前格高亮带光标，下面是倒计时和重新发送。

来源：SpaceDesign 自制（CC0）

使用规则：
- 输完最后一位自动提交，不需要再点按钮
- 支持直接粘贴整串验证码
- 输错时整排轻微左右晃动并清空

```html
<div style="width:340px;text-align:center">
  <div style="font-size:20px;font-weight:800;letter-spacing:-.02em">输入验证码</div>
  <div style="font-size:13px;color:var(--muted);margin:6px 0 20px">已发送到 138 **** 6621</div>
  <div style="display:flex;gap:8px;justify-content:center">
    <div style="width:46px;height:56px;border-radius:12px;border:1.5px solid var(--border);display:grid;place-items:center;font:600 22px ui-monospace,monospace">4</div>
    <div style="width:46px;height:56px;border-radius:12px;border:1.5px solid var(--border);display:grid;place-items:center;font:600 22px ui-monospace,monospace">8</div>
    <div style="width:46px;height:56px;border-radius:12px;border:1.5px solid var(--border);display:grid;place-items:center;font:600 22px ui-monospace,monospace">1</div>
    <div style="width:46px;height:56px;border-radius:12px;border:2px solid var(--primary);box-shadow:0 0 0 4px color-mix(in srgb,var(--primary) 15%,transparent);display:grid;place-items:center"><span style="width:2px;height:24px;background:var(--primary);animation:otp-c 1s steps(2) infinite"></span></div>
    <div style="width:46px;height:56px;border-radius:12px;border:1.5px solid var(--border)"></div>
    <div style="width:46px;height:56px;border-radius:12px;border:1.5px solid var(--border)"></div>
  </div>
  <div style="font-size:13px;color:var(--muted);margin-top:18px">42 秒后可重新发送</div>
  <style>@keyframes otp-c{50%{opacity:0}}</style>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。