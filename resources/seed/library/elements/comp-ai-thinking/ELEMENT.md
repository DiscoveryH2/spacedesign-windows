# 设计元素：AI 思考链折叠卡（组件）

AI 生成前展示可展开的推理耗时与步骤摘要，参考 The Shape of AI，降低等待焦虑同时不占主屏空间。

来源：参考 The Shape of AI（CC0）：https://www.shapeof.ai

使用规则：
- 思考完成后默认收起，只保留「已思考 X 秒」摘要行
- 生成过程中实时展开最后一步，让用户看到进展
- 思考内容用弱化次级字色，与最终正式回答拉开层级

```html
<details open style="width:min(480px,100%);background:var(--bg);border:1px solid var(--border);border-radius:12px;padding:10px 14px;font-size:13px">
  <summary style="cursor:pointer;font-weight:600;color:var(--text);display:flex;align-items:center;gap:8px;list-style:none">
    <span style="width:7px;height:7px;border-radius:50%;background:var(--primary)"></span>
    <span>已完成深度思考 · 用时 3.4 秒</span>
    <span style="margin-left:auto;font-size:11.5px;color:var(--muted);font-weight:500">收起</span>
  </summary>
  <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border);color:var(--muted);font-size:12.5px;line-height:1.65">
    1. 读取当前风格卡 DESIGN.md 与原页面源码<br>
    2. 校验色值对比度（全部达到 WCAG AA 标准）<br>
    3. 按单文件 HTML 约束组装可点击交互原型
  </div>
</details>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。