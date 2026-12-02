# 设计元素：改版前后对比卡（组件）

一键切换优化前后的文案或界面卡片，直观展示改进价值，参考 Best Designs on X 与 CTA Gallery。

来源：参考 Best Designs on X / CTA Gallery（CC0）：https://www.cta.gallery

使用规则：
- 默认展示「优化后」，让用户点击「优化前」感受反差
- 对比容器高度尽量稳定，避免切换时页面大幅跳动
- 适合案例页、功能说明与 AI 改写结果展示

```html
<div style="width:min(480px,100%);background:var(--bg);border:1px solid var(--border);border-radius:14px;padding:16px">
  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
    <b style="font-size:13.5px">首屏文案精简对比</b>
    <div style="display:flex;gap:4px;background:var(--surface-muted);padding:3px;border-radius:8px;font-size:11.5px">
      <button onclick="document.getElementById('dfTxt').textContent='把好看的风格和原页面源码存成本地文件，一键复制给任意 Agent。原型照着源码画，文档按模板写，写完推到飞书。';this.style.background='var(--bg)';this.nextElementSibling.style.background='transparent'" style="border:0;padding:3px 9px;border-radius:6px;background:transparent;color:var(--text);font:inherit;cursor:pointer">优化前</button>
      <button onclick="document.getElementById('dfTxt').textContent='一站式产品素材和设计管理工具：素材管理 → 设计风格提炼 → 原型和需求文档编写。';this.style.background='var(--bg)';this.previousElementSibling.style.background='transparent'" style="border:0;padding:3px 9px;border-radius:6px;background:var(--bg);color:var(--text);font:inherit;font-weight:600;cursor:pointer">优化后</button>
    </div>
  </div>
  <p id="dfTxt" style="margin:0;font-size:13.5px;line-height:1.65;color:var(--text)">一站式产品素材和设计管理工具：素材管理 → 设计风格提炼 → 原型和需求文档编写。</p>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。