# 设计元素：定价卡（组件）

三档定价并排，中间一档推荐，用户一眼看出差别和该选哪个。

来源：SpaceDesign 自制（CC0）

使用规则：
- 推荐档用主色描边和角标突出，其余档保持中性
- 每档 3 到 5 条权益，按重要性排序
- 价格数字最大，单位和周期缩小变灰

```html
<div style="display:grid;grid-template-columns:repeat(3,180px);gap:12px;align-items:stretch">
  <div style="border:1px solid var(--border);border-radius:14px;padding:18px;background:var(--bg)"><div style="font-size:13px;color:var(--muted)">个人</div><div style="font-size:28px;font-weight:800;margin:6px 0">免费</div><div style="font-size:12px;color:var(--muted);line-height:2">3 个项目<br>基础风格卡<br>社区支持</div><div style="margin-top:14px;text-align:center;border:1px solid var(--border);border-radius:8px;padding:7px;font-size:13px">开始使用</div></div>
  <div style="border:2px solid var(--primary);border-radius:14px;padding:18px;background:var(--bg);position:relative"><span style="position:absolute;top:-11px;left:18px;background:var(--primary);color:var(--primary-text);font-size:11px;border-radius:99px;padding:2px 9px">最受欢迎</span><div style="font-size:13px;color:var(--muted)">专业</div><div style="font-size:28px;font-weight:800;margin:6px 0">¥39<span style="font-size:13px;font-weight:400;color:var(--muted)">/月</span></div><div style="font-size:12px;color:var(--muted);line-height:2">无限项目<br>全部风格卡<br>优先支持</div><div style="margin-top:14px;text-align:center;background:var(--primary);color:var(--primary-text);border-radius:8px;padding:7px;font-size:13px;font-weight:600">免费试用 14 天</div></div>
  <div style="border:1px solid var(--border);border-radius:14px;padding:18px;background:var(--bg)"><div style="font-size:13px;color:var(--muted)">团队</div><div style="font-size:28px;font-weight:800;margin:6px 0">¥99<span style="font-size:13px;font-weight:400;color:var(--muted)">/人</span></div><div style="font-size:12px;color:var(--muted);line-height:2">共享风格库<br>权限管理<br>专属顾问</div><div style="margin-top:14px;text-align:center;border:1px solid var(--border);border-radius:8px;padding:7px;font-size:13px">联系销售</div></div>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。