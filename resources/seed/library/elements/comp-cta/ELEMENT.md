# 设计元素：首屏 CTA（组件）

落地页首屏的主次按钮组合：主按钮强调收益，次按钮降低尝试成本，下面一行打消顾虑。

来源：参考 CTA Gallery 的规律（CC0）：https://www.cta.gallery

使用规则：
- 主按钮文案写用户得到什么，例如「免费开始创建」，少用「提交」「确定」
- 主次按钮只能有一个主按钮，次按钮用描边
- 按钮下方一行写打消顾虑的信息：免费、无需注册、可随时取消

```html
<section style="text-align:center;max-width:560px">
  <h1 style="font-size:36px;line-height:1.2;font-weight:800;letter-spacing:-.02em">十分钟画出能点的原型</h1>
  <p style="color:var(--muted);font-size:16px;margin:12px 0 24px">选一张风格卡，写一段需求，交给 Agent 就能生成高保真可交互页面。</p>
  <div style="display:flex;gap:10px;justify-content:center">
    <a href="#" style="background:var(--primary);color:var(--primary-text);padding:12px 22px;border-radius:10px;font-weight:600;text-decoration:none">免费开始创建</a>
    <a href="#" style="border:1px solid var(--border);color:var(--text);padding:12px 22px;border-radius:10px;text-decoration:none;background:var(--bg)">看 2 分钟演示</a>
  </div>
  <p style="color:var(--muted);font-size:12px;margin-top:14px">无需注册 · 本地运行 · 数据不上传</p>
</section>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。