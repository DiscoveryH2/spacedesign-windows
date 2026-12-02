# 设计元素：AI 输入框（组件）

AI 产品的主输入区：可附加上下文、显示当前模型、给出示例提示，降低不知道问什么的门槛。

来源：参考 The Shape of AI（CC0）：https://www.shapeof.ai

使用规则：
- 占位文字写一个具体例子，而不是「请输入」
- 附件、模型等上下文要可见可移除
- 下方给 3 个示例提示，点击即填入
- 发送按钮在输入为空时置灰

```html
<div style="width:min(620px,100%)">
  <div style="border:1px solid var(--border);border-radius:16px;background:var(--bg);padding:14px 14px 10px;box-shadow:0 4px 20px -8px rgba(0,0,0,.12)">
    <textarea placeholder="描述你想要的页面，比如：一个会员中心，展示等级、积分和权益" style="width:100%;border:0;outline:0;resize:none;height:56px;font:inherit;background:transparent;color:var(--text)"></textarea>
    <div style="display:flex;align-items:center;gap:8px">
      <span style="border:1px solid var(--border);border-radius:8px;padding:4px 10px;font-size:12px;color:var(--muted)">+ 添加附件</span>
      <span style="background:var(--surface-muted);border-radius:8px;padding:4px 10px;font-size:12px;color:var(--muted)">需求文档.pdf</span>
      <span style="margin-left:auto;font-size:12px;color:var(--muted)">模型：标准</span>
      <span style="width:32px;height:32px;border-radius:10px;background:var(--primary);display:flex;align-items:center;justify-content:center"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--primary-text)" stroke-width="2" stroke-linecap="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg></span>
    </div>
  </div>
  <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
    <span style="border:1px solid var(--border);border-radius:99px;padding:5px 12px;font-size:12px;color:var(--muted)">生成登录注册流程</span>
    <span style="border:1px solid var(--border);border-radius:99px;padding:5px 12px;font-size:12px;color:var(--muted)">做一个数据看板</span>
    <span style="border:1px solid var(--border);border-radius:99px;padding:5px 12px;font-size:12px;color:var(--muted)">把这张截图变成页面</span>
  </div>
</div>
```

请在接下来生成或修改的界面里使用这套组件。项目里已有风格卡或 DESIGN.md 时，只替换和组件相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。