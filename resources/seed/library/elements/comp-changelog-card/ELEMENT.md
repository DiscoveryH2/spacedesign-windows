# 设计元素：版本更新日志卡（组件）

左日期时间轴 + 右侧版本徽章与结构化改动列表，参考 Linear 与 Vercel，建立产品持续进化的信任感。

来源：参考 Linear / Vercel Changelog（CC0）：https://linear.app

使用规则：
- 版本号统一用等宽字体徽章，日期用 tabular-nums 垂直对齐
- 每条更新只写对用户有感知的变化，不堆砌技术提交记录
- 最多列 3 到 5 条重点，避免长篇流水账

```html
<div style="width:min(520px,100%);display:grid;grid-template-columns:92px 1fr;gap:16px;padding:18px;background:var(--bg);border:1px solid var(--border);border-radius:14px">
  <div style="font-size:12px;color:var(--muted);padding-top:3px;font-variant-numeric:tabular-nums">2026-11-25</div>
  <div>
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
      <span style="padding:2px 8px;border-radius:999px;background:color-mix(in srgb,var(--primary) 14%,transparent);color:var(--primary);font-size:11.5px;font-weight:700;font-family:ui-monospace,monospace">v1.0.4</span>
      <b style="font-size:14.5px">新增 8 套官网动态风格与实时更新</b>
    </div>
    <ul style="margin:0;padding-left:16px;font-size:12.5px;color:var(--muted);line-height:1.7">
      <li>网页、小程序、APP 三端示例全面支持卡片微动效</li>
      <li>支持实时自动检测更新并在顶栏一键升级</li>
    </ul>
  </div>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。