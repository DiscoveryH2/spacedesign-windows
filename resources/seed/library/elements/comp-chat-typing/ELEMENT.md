# 设计元素：对话与输入中（组件）

聊天界面的气泡列表：左右区分、连续消息合并圆角、对方正在输入的三点动画。

来源：SpaceDesign 自制（CC0）

使用规则：
- 同一人连续发的消息，靠近彼此的那个角改成小圆角
- 自己的消息用主色，对方用浅灰
- 输入中的三个点依次跳动，周期 1.2 秒左右

```html
<div style="width:320px;display:grid;gap:6px;font-size:14px">
  <div style="justify-self:start;max-width:78%;padding:10px 14px;border-radius:18px 18px 18px 6px;background:var(--surface-muted)">首页的按钮颜色定了吗？</div>
  <div style="justify-self:end;max-width:78%;padding:10px 14px;border-radius:18px 18px 6px 18px;background:var(--primary);color:var(--primary-text)">定了，用主色</div>
  <div style="justify-self:end;max-width:78%;padding:10px 14px;border-radius:18px 6px 18px 18px;background:var(--primary);color:var(--primary-text)">原型我已经更新了</div>
  <div style="justify-self:start;display:flex;gap:4px;padding:14px 16px;border-radius:18px 18px 18px 6px;background:var(--surface-muted)">
    <span style="width:7px;height:7px;border-radius:50%;background:var(--muted);animation:ty 1.2s infinite"></span><span style="width:7px;height:7px;border-radius:50%;background:var(--muted);animation:ty 1.2s .15s infinite"></span><span style="width:7px;height:7px;border-radius:50%;background:var(--muted);animation:ty 1.2s .3s infinite"></span>
  </div>
  <style>@keyframes ty{0%,60%,100%{transform:translateY(0);opacity:.5}30%{transform:translateY(-4px);opacity:1}}</style>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。