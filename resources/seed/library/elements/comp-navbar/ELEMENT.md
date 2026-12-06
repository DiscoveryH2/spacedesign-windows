# 设计元素：悬浮导航 + 展开菜单（组件）

现代旗舰产品官网的标志性顶栏结构：毛玻璃悬浮胶囊导航，下方锚定双栏 Mega-Menu（左侧带图标功能项，右侧新品动态预览卡）。

来源：参考 Uizze / Stripe / Linear 导航菜单模式（CC0）：https://uizze.com/examples/navigation-bars

使用规则：
- 导航栏超过 3 个子产品时用双栏 Mega-Menu 承接，不要把所有链接硬塞进顶栏
- 左侧每项配线性图标和一句利益点说明，悬停整行高亮并出现右箭头
- 右侧放 1 张当期新品或更新预告卡，提高二跳率，整条顶栏加 white-space: nowrap 防折行

```html
<div style="width:min(560px,100%);padding:18px;border-radius:20px;background:radial-gradient(circle at 18% 0%,color-mix(in srgb,var(--primary) 16%,var(--surface-muted)),var(--surface-muted) 68%);border:1px solid var(--border)">
  <header style="display:flex;align-items:center;gap:6px;padding:6px 8px 6px 12px;border-radius:13px;border:1px solid color-mix(in srgb,var(--border) 85%,transparent);background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(14px);box-shadow:0 8px 24px -16px rgba(0,0,0,.22);white-space:nowrap">
    <div style="display:flex;align-items:center;gap:7px;font-weight:700;font-size:13px;flex:none;margin-right:4px">
      <span style="width:22px;height:22px;border-radius:6px;background:linear-gradient(135deg,var(--primary),var(--secondary));display:grid;place-items:center;color:var(--primary-text)"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/><circle cx="16.5" cy="7.5" r="3"/></svg></span>
      <span>SpaceDesign</span>
    </div>
    <nav style="display:flex;align-items:center;gap:2px;font-size:12px">
      <span style="display:inline-flex;align-items:center;gap:3px;padding:5px 9px;border-radius:8px;background:var(--surface-muted);color:var(--text);font-weight:600">产品 <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 15l-6-6-6 6"/></svg></span>
      <span style="padding:5px 9px;color:var(--muted)">风格库</span>
      <span style="padding:5px 9px;color:var(--muted)">定价</span>
    </nav>
    <div style="margin-left:auto;display:flex;align-items:center;gap:6px;flex:none">
      <span style="display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border-radius:7px;border:1px solid var(--border);background:var(--surface);font-size:11px;color:var(--muted)">⌘K</span>
      <span style="padding:6px 11px;border-radius:8px;background:var(--text);color:var(--bg);font-size:12px;font-weight:600">免费开始</span>
    </div>
  </header>
  <div style="margin-top:8px;border-radius:16px;border:1px solid var(--border);background:var(--bg);box-shadow:0 22px 48px -20px rgba(0,0,0,.24);display:grid;grid-template-columns:1.35fr 1fr;overflow:hidden">
    <div style="padding:10px;display:grid;gap:4px">
      <div style="display:flex;align-items:flex-start;gap:10px;padding:9px 10px;border-radius:10px;background:var(--surface-muted)">
        <span style="width:32px;height:32px;border-radius:9px;background:color-mix(in srgb,var(--primary) 16%,var(--bg));color:var(--primary);display:grid;place-items:center;flex:none"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/></svg></span>
        <div style="min-width:0;flex:1"><div style="font-size:12.5px;font-weight:700;display:flex;justify-content:space-between"><span>风格提炼引擎</span><span style="color:var(--primary)">→</span></div><div style="font-size:11px;color:var(--muted);margin-top:2px">网页和截图一键转成 DESIGN.md</div></div>
      </div>
      <div style="display:flex;align-items:flex-start;gap:10px;padding:9px 10px;border-radius:10px">
        <span style="width:32px;height:32px;border-radius:9px;background:var(--surface-muted);color:var(--text);display:grid;place-items:center;flex:none"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M8 20h8"/></svg></span>
        <div style="min-width:0"><div style="font-size:12.5px;font-weight:600">可点击原型画布</div><div style="font-size:11px;color:var(--muted);margin-top:2px">点预览里的字直接改并写回源码</div></div>
      </div>
      <div style="display:flex;align-items:flex-start;gap:10px;padding:9px 10px;border-radius:10px">
        <span style="width:32px;height:32px;border-radius:9px;background:var(--surface-muted);color:var(--text);display:grid;place-items:center;flex:none"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg></span>
        <div style="min-width:0"><div style="font-size:12.5px;font-weight:600">PRD 一键推飞书</div><div style="font-size:11px;color:var(--muted);margin-top:2px">对照原型和模板自动成稿</div></div>
      </div>
    </div>
    <div style="padding:14px;border-left:1px solid var(--border);background:linear-gradient(160deg,color-mix(in srgb,var(--primary) 10%,var(--bg)),var(--surface-muted));display:flex;flex-direction:column;justify-content:space-between">
      <div>
        <span style="display:inline-block;font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;background:var(--primary);color:var(--primary-text);letter-spacing:.04em">NEW · v2.0</span>
        <div style="margin-top:10px;height:76px;border-radius:10px;border:1px solid var(--border);background:var(--bg);padding:8px;display:grid;gap:6px">
          <div style="display:flex;gap:4px"><span style="width:6px;height:6px;border-radius:50%;background:#ef4444"></span><span style="width:6px;height:6px;border-radius:50%;background:#f59e0b"></span><span style="width:6px;height:6px;border-radius:50%;background:#22c55e"></span></div>
          <div style="display:grid;grid-template-columns:1fr 1.6fr;gap:6px;height:44px">
            <div style="border-radius:6px;background:color-mix(in srgb,var(--primary) 18%,var(--surface-muted))"></div>
            <div style="border-radius:6px;background:var(--surface-muted)"></div>
          </div>
        </div>
        <div style="font-size:12.5px;font-weight:700;margin-top:10px">新增液态玻璃动效库</div>
        <div style="font-size:11px;color:var(--muted);margin-top:2px">60fps 微交互即复制即用</div>
      </div>
      <div style="font-size:11.5px;font-weight:600;color:var(--primary);margin-top:10px">查看更新日志 →</div>
    </div>
  </div>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。