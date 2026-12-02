# 设计元素：深海石板（配色）

科技深蓝配冰白画布与深海墨蓝正文，适合支付金融、SaaS 计费与企业专业台。

来源：参考 Stripe 色彩体系（CC0）：https://stripe.com

| 角色 | 色值 |
|---|---|
| 主色 primary | `#0052D9` |
| 辅助色 secondary | `#0284C7` |
| 页面背景 background | `#F6F9FC` |
| 卡片 surface | `#FFFFFF` |
| 主文字 text | `#0A2540` |
| 次级文字 | `#6D7E8F` |
| 描边 | `#DCE2E7` |
| 主色上的文字 | `#FFFFFF` |

使用规则：
- 深海墨蓝 `#0A2540` 比纯黑更有金融专业质感
- 浅冰蓝画布托起纯白轻投影卡片，数字更通透
- 主色蓝只给主行动按钮与关键趋势高亮

```css
:root {
  --primary: #0052D9;
  --primary-text: #FFFFFF;
  --secondary: #0284C7;
  --bg: #F6F9FC;
  --surface: #FFFFFF;
  --surface-muted: #EEF2F5;
  --text: #0A2540;
  --muted: #6D7E8F;
  --border: #DCE2E7;
}
```

请在接下来生成或修改的界面里使用这套配色。项目里已有风格卡或 DESIGN.md 时，只替换和配色相关的部分，其余照旧；代码里的 CSS 变量名请映射到项目已有的变量。界面不使用 Emoji。