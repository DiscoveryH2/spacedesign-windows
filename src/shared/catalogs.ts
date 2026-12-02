// 由 scripts/build-catalogs.mjs 从 mac 版 Swift 源生成，别手改

export type SkillCategory = keyof typeof skillCategories;
export type ToolCategory = keyof typeof toolCategories;

export interface SkillItem { id: string; name: string; category: SkillCategory; author: string; repo: string; summary: string; url: string; seedStars: number }
export interface ToolItem { id: string; name: string; category: ToolCategory; summary: string; url: string }

export const skillCategories = {
  "visual": {
    "title": "审美与风格",
    "note": "先定调性，再把排版、色彩与布局落到实处",
    "symbol": "brush"
  },
  "motion": {
    "title": "动效与特效",
    "note": "该不该动、怎么动，以及怎么做出记得住的效果",
    "symbol": "play"
  },
  "quality": {
    "title": "审查与无障碍",
    "note": "按清单审查，键盘与读屏也能用",
    "symbol": "check"
  }
} as const;
export const toolCategories = {
  "interface": {
    "title": "界面设计",
    "note": "从画布到可发布网站，产品设计的起点",
    "symbol": "window"
  },
  "components": {
    "title": "组件库",
    "note": "复制进项目就能改的界面模块",
    "symbol": "stack"
  },
  "icons": {
    "title": "图标库",
    "note": "统一风格的图标，按需取用",
    "symbol": "star"
  },
  "motion": {
    "title": "动效设计",
    "note": "做能上线的动效，而不是静态稿",
    "symbol": "play"
  },
  "type": {
    "title": "字体排印",
    "note": "找字体，也看字体在真实项目里的样子",
    "symbol": "text"
  },
  "craft": {
    "title": "细节打磨",
    "note": "对比度、缓动、渐变、SVG，细节决定质感",
    "symbol": "palette"
  },
  "visual": {
    "title": "视觉编程",
    "note": "着色器与节点式创作，自己生成画面",
    "symbol": "wave"
  },
  "threeD": {
    "title": "3D 设计",
    "note": "建模、扫描与 Web 端预览",
    "symbol": "cube"
  },
  "build": {
    "title": "开发与构建",
    "note": "把设计写成能跑的产品",
    "symbol": "code"
  },
  "ai": {
    "title": "AI 生成",
    "note": "一句提示词出界面，再交给工程",
    "symbol": "spark"
  },
  "capture": {
    "title": "录屏与剪辑",
    "note": "把成品录成演示，剪成能发的视频",
    "symbol": "record"
  },
  "workspace": {
    "title": "效率与协作",
    "note": "收素材、写笔记、管项目、开会",
    "symbol": "grid"
  },
  "sound": {
    "title": "音频与音效",
    "note": "配音与音效，补上听感",
    "symbol": "sound"
  }
} as const;

export const skills: SkillItem[] = [
  {
    "id": "frontend-design",
    "name": "frontend-design",
    "category": "visual",
    "author": "Anthropic",
    "repo": "anthropics/skills",
    "summary": "在写代码前先确立清晰的视觉风格，让界面彻底摆脱模板感。",
    "url": "https://github.com/anthropics/skills/tree/main/skills/frontend-design",
    "seedStars": 201566
  },
  {
    "id": "ui-ux-pro-max",
    "name": "ui-ux-pro-max",
    "category": "visual",
    "author": "Next Level Builder",
    "repo": "nextlevelbuilder/ui-ux-pro-max-skill",
    "summary": "提供庞大的设计风格、配色方案与字体搭配库作为起点。",
    "url": "https://github.com/nextlevelbuilder/ui-ux-pro-max-skill",
    "seedStars": 155199
  },
  {
    "id": "design-taste-frontend",
    "name": "design-taste-frontend",
    "category": "visual",
    "author": "Leon Lin",
    "repo": "Leonxlnx/taste-skill",
    "summary": "从文案到间距全面把关，让网站远离千篇一律的 AI 味。",
    "url": "https://github.com/Leonxlnx/taste-skill",
    "seedStars": 122375
  },
  {
    "id": "impeccable",
    "name": "impeccable",
    "category": "visual",
    "author": "Paul Bakaus",
    "repo": "pbakaus/impeccable",
    "summary": "一站式负责界面的塑形、评审、打磨与动效设计。",
    "url": "https://github.com/pbakaus/impeccable",
    "seedStars": 118120
  },
  {
    "id": "emil-design-eng",
    "name": "emil-design-eng",
    "category": "visual",
    "author": "Emil Kowalski",
    "repo": "emilkowalski/skills",
    "summary": "以 Emil Kowalski 的标准审视打磨度，覆盖组件细节到动效表现。",
    "url": "https://github.com/emilkowalski/skills/tree/main/skills/emil-design-eng",
    "seedStars": 60618
  },
  {
    "id": "hallmark",
    "name": "hallmark",
    "category": "visual",
    "author": "Hassan El Mghari",
    "repo": "Nutlope/hallmark",
    "summary": "赋予新页面克制而有章法的视觉呈现，一眼看出经过精心设计。",
    "url": "https://github.com/Nutlope/hallmark",
    "seedStars": 62140
  },
  {
    "id": "baseline-ui",
    "name": "baseline-ui",
    "category": "visual",
    "author": "Julien Thibeaut",
    "repo": "ibelick/ui-skills",
    "summary": "针对粗糙的 UI 代码进行快速清理，优化间距、层级与排版。",
    "url": "https://github.com/ibelick/ui-skills/tree/main/skills/baseline-ui",
    "seedStars": 11476
  },
  {
    "id": "antislop-ui",
    "name": "antislop-ui",
    "category": "visual",
    "author": "Miqdad Badjuber",
    "repo": "miqdadbadjuber/anti-slop",
    "summary": "在色彩、布局、组件和动效上避开常见的 AI 生成套路。",
    "url": "https://github.com/miqdadbadjuber/anti-slop/tree/main/skills/antislop-ui",
    "seedStars": 10299
  },
  {
    "id": "no-ai-design-slop",
    "name": "no-ai-design-slop",
    "category": "visual",
    "author": "Meng To",
    "repo": "MengTo/Skills",
    "summary": "识别并剔除那些让设计看起来像机器生成的默认选项。",
    "url": "https://github.com/MengTo/Skills/tree/main/agent-skills/ui/no-ai-design-slop",
    "seedStars": 8502
  },
  {
    "id": "interface-design",
    "name": "interface-design",
    "category": "visual",
    "author": "Oyindamola Akinleye",
    "repo": "Dammyjay93/interface-design",
    "summary": "专为仪表盘、设置页等高密度产品界面打造的精细化设计指南。",
    "url": "https://github.com/Dammyjay93/interface-design",
    "seedStars": 6049
  },
  {
    "id": "make-interfaces-feel-better",
    "name": "make-interfaces-feel-better",
    "category": "visual",
    "author": "Jakub Krehel",
    "repo": "jakubkrehel/make-interfaces-feel-better",
    "summary": "通过细微的工程实现细节，让界面拥有完整的精致感。",
    "url": "https://github.com/jakubkrehel/make-interfaces-feel-better",
    "seedStars": 4345
  },
  {
    "id": "animate",
    "name": "animate",
    "category": "motion",
    "author": "Emil Kowalski",
    "repo": "emilkowalski/skills",
    "summary": "先判断元素是否该动，再选择合适的缓动曲线并编写实现代码。",
    "url": "https://github.com/emilkowalski/skills/tree/main/skills/animate",
    "seedStars": 60618
  },
  {
    "id": "apple-design",
    "name": "apple-design",
    "category": "motion",
    "author": "Emil Kowalski",
    "repo": "emilkowalski/skills",
    "summary": "将 Apple 流畅、符合物理直觉的动效与手势理念引入 Web 端。",
    "url": "https://github.com/emilkowalski/skills/tree/main/skills/apple-design",
    "seedStars": 60618
  },
  {
    "id": "gestures",
    "name": "gestures",
    "category": "motion",
    "author": "Emil Kowalski",
    "repo": "emilkowalski/skills",
    "summary": "打造跟手、贴合指尖反馈的拖拽与滑动交互。",
    "url": "https://github.com/emilkowalski/skills/tree/main/skills/gestures",
    "seedStars": 60618
  },
  {
    "id": "interaction-design",
    "name": "interaction-design",
    "category": "motion",
    "author": "Seth Hobson",
    "repo": "wshobson/agents",
    "summary": "用微交互、过渡效果与状态反馈提升界面的精致度。",
    "url": "https://github.com/wshobson/agents/tree/main/plugins/ui-design/skills/interaction-design",
    "seedStars": 42994
  },
  {
    "id": "react-view-transitions",
    "name": "vercel-react-view-transitions",
    "category": "motion",
    "author": "Vercel Labs",
    "repo": "vercel-labs/agent-skills",
    "summary": "借助 View Transition API，在 React 中实现原生质感的页面过渡。",
    "url": "https://github.com/vercel-labs/agent-skills/tree/main/skills/react-view-transitions",
    "seedStars": 35044
  },
  {
    "id": "gsap-scrolltrigger",
    "name": "gsap-scrolltrigger",
    "category": "motion",
    "author": "GreenSock",
    "repo": "greensock/gsap-skills",
    "summary": "滚动联动动效、元素固定（pinning）与进度擦洗（scrubbing）官方指南。",
    "url": "https://github.com/greensock/gsap-skills/tree/main/skills/gsap-scrolltrigger",
    "seedStars": 19194
  },
  {
    "id": "gsap-core",
    "name": "gsap-core",
    "category": "motion",
    "author": "GreenSock",
    "repo": "greensock/gsap-skills",
    "summary": "补间动画、缓动曲线、交错动画及减弱动态效果的官方核心指南。",
    "url": "https://github.com/greensock/gsap-skills/tree/main/skills/gsap-core",
    "seedStars": 19194
  },
  {
    "id": "gsap-plugins",
    "name": "gsap-plugins",
    "category": "motion",
    "author": "GreenSock",
    "repo": "greensock/gsap-skills",
    "summary": "Flip、Draggable、SplitText 等 GSAP 官方插件使用指南。",
    "url": "https://github.com/greensock/gsap-skills/tree/main/skills/gsap-plugins",
    "seedStars": 19194
  },
  {
    "id": "fixing-motion-performance",
    "name": "fixing-motion-performance",
    "category": "motion",
    "author": "Julien Thibeaut",
    "repo": "ibelick/ui-skills",
    "summary": "定位并修复动画卡顿问题，涵盖布局抖动到重度模糊开销。",
    "url": "https://github.com/ibelick/ui-skills/tree/main/skills/fixing-motion-performance",
    "seedStars": 11476
  },
  {
    "id": "scroll-craft",
    "name": "scroll-craft",
    "category": "motion",
    "author": "Nate Herk",
    "repo": "nateherkai/scroll-craft",
    "summary": "围绕一个高光时刻，构建以滚动驱动的落地页体验。",
    "url": "https://github.com/nateherkai/scroll-craft",
    "seedStars": 5537
  },
  {
    "id": "motion-design",
    "name": "motion-design",
    "category": "motion",
    "author": "LottieFiles",
    "repo": "LottieFiles/motion-design-skill",
    "summary": "提供时机、缓动与编排法则，做出富有情感的动画。",
    "url": "https://github.com/LottieFiles/motion-design-skill",
    "seedStars": 3794
  },
  {
    "id": "algorithmic-art",
    "name": "algorithmic-art",
    "category": "motion",
    "author": "Anthropic",
    "repo": "anthropics/skills",
    "summary": "用代码生成艺术作品，支持调整参数并用相同随机种子复现。",
    "url": "https://github.com/anthropics/skills/tree/main/skills/algorithmic-art",
    "seedStars": 201566
  },
  {
    "id": "canvas-design",
    "name": "canvas-design",
    "category": "motion",
    "author": "Anthropic",
    "repo": "anthropics/skills",
    "summary": "以设计理念为驱动，创作可导出为 PNG 或 PDF 的海报与视觉作品。",
    "url": "https://github.com/anthropics/skills/tree/main/skills/canvas-design",
    "seedStars": 201566
  },
  {
    "id": "anatomy",
    "name": "anatomy",
    "category": "motion",
    "author": "Ryan",
    "repo": "wheresryan22/anatomy",
    "summary": "将技术概念绘制成精细的等距视角（Isometric）SVG 拆解图。",
    "url": "https://github.com/wheresryan22/anatomy",
    "seedStars": 29555
  },
  {
    "id": "shader-dev",
    "name": "shader-dev",
    "category": "motion",
    "author": "MiniMax",
    "repo": "MiniMax-AI/skills",
    "summary": "涵盖光线步进（Ray Marching）、流体到粒子系统的着色器技术。",
    "url": "https://github.com/MiniMax-AI/skills/tree/main/skills/shader-dev",
    "seedStars": 13923
  },
  {
    "id": "add-shader-cursor-trail",
    "name": "add-shader-cursor-trail",
    "category": "motion",
    "author": "Meng To",
    "repo": "MengTo/Skills",
    "summary": "在首屏（Hero）区域实现跟随光标闪烁的半色调拖尾特效。",
    "url": "https://github.com/MengTo/Skills/tree/main/agent-skills/web-design/add-shader-cursor-trail",
    "seedStars": 8502
  },
  {
    "id": "build-threejs-scroll-worlds",
    "name": "build-threejs-scroll-worlds",
    "category": "motion",
    "author": "Meng To",
    "repo": "MengTo/Skills",
    "summary": "打造随页面滚动而穿梭其中的沉浸式 3D 场景。",
    "url": "https://github.com/MengTo/Skills/tree/main/agent-skills/web-design/build-threejs-scroll-worlds",
    "seedStars": 8502
  },
  {
    "id": "shaders-cursor-ripples",
    "name": "shaders-cursor-ripples",
    "category": "motion",
    "author": "Meng To",
    "repo": "MengTo/Skills",
    "summary": "在图片上生成跟随鼠标移动的流体涟漪效果。",
    "url": "https://github.com/MengTo/Skills/tree/main/agent-skills/web-design/shaders-cursor-ripples",
    "seedStars": 8502
  },
  {
    "id": "ambient-section-particles",
    "name": "ambient-section-particles",
    "category": "motion",
    "author": "Meng To",
    "repo": "MengTo/Skills",
    "summary": "为页面区块叠加一层轻盈飘落的花瓣、雪花或星火粒子。",
    "url": "https://github.com/MengTo/Skills/tree/main/agent-skills/web-design/ambient-section-particles",
    "seedStars": 8502
  },
  {
    "id": "threejs-shaders",
    "name": "threejs-shaders",
    "category": "motion",
    "author": "CloudAI-X",
    "repo": "CloudAI-X/threejs-skills",
    "summary": "面向 Three.js 的自定义 GLSL 着色器开发，从 uniform 变量到材质扩展。",
    "url": "https://github.com/CloudAI-X/threejs-skills/tree/main/skills/threejs-shaders",
    "seedStars": 4497
  },
  {
    "id": "threejs-postprocessing",
    "name": "threejs-postprocessing",
    "category": "motion",
    "author": "CloudAI-X",
    "repo": "CloudAI-X/threejs-skills",
    "summary": "为 Three.js 场景添加泛光、模糊等后期屏幕特效。",
    "url": "https://github.com/CloudAI-X/threejs-skills/tree/main/skills/threejs-postprocessing",
    "seedStars": 4497
  },
  {
    "id": "break-ui",
    "name": "break-ui",
    "category": "quality",
    "author": "Emil Kowalski",
    "repo": "emilkowalski/skills",
    "summary": "向组件注入极端边界数据（如超长名称、空列表）进行压力测试。",
    "url": "https://github.com/emilkowalski/skills/tree/main/skills/break-ui",
    "seedStars": 60618
  },
  {
    "id": "web-design-guidelines",
    "name": "web-design-guidelines",
    "category": "quality",
    "author": "Vercel Labs",
    "repo": "vercel-labs/agent-skills",
    "summary": "对照详尽的界面规范清单，逐行检查 UI 代码。",
    "url": "https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines",
    "seedStars": 35044
  },
  {
    "id": "interface-review",
    "name": "interface-review",
    "category": "quality",
    "author": "Jakub Krehel",
    "repo": "jakubkrehel/skills",
    "summary": "在代码合并前，揪出改动悄悄引入的 UI 回归问题。",
    "url": "https://github.com/jakubkrehel/skills/tree/main/skills/interface-review",
    "seedStars": 12935
  },
  {
    "id": "improve-ui",
    "name": "improve-ui",
    "category": "quality",
    "author": "Julien Thibeaut",
    "repo": "ibelick/ui-skills",
    "summary": "审查线上产品界面，并在保留原有风格的前提下输出修复方案。",
    "url": "https://github.com/ibelick/ui-skills/tree/main/skills/improve-ui",
    "seedStars": 11476
  },
  {
    "id": "audit-ai-design-slop",
    "name": "audit-ai-design-slop",
    "category": "quality",
    "author": "Meng To",
    "repo": "MengTo/Skills",
    "summary": "审查网站或设计稿中的 AI 生成陈词滥调与常见 UI 缺陷。",
    "url": "https://github.com/MengTo/Skills/tree/main/agent-skills/ui/audit-ai-design-slop",
    "seedStars": 8502
  },
  {
    "id": "web-quality-audit",
    "name": "web-quality-audit",
    "category": "quality",
    "author": "Addy Osmani",
    "repo": "addyosmani/web-quality-skills",
    "summary": "从性能速度、无障碍、SEO 等维度全面审计网站质量。",
    "url": "https://github.com/addyosmani/web-quality-skills/tree/main/skills/web-quality-audit",
    "seedStars": 3142
  },
  {
    "id": "responsive-design",
    "name": "responsive-design",
    "category": "visual",
    "author": "Seth Hobson",
    "repo": "wshobson/agents",
    "summary": "让组件从手机到宽屏桌面都能顺滑重排，适配各种屏幕尺寸。",
    "url": "https://github.com/wshobson/agents/tree/main/plugins/ui-design/skills/responsive-design",
    "seedStars": 42994
  },
  {
    "id": "visual-design-foundations",
    "name": "visual-design-foundations",
    "category": "visual",
    "author": "Seth Hobson",
    "repo": "wshobson/agents",
    "summary": "夯实字体、色彩、间距与图标基础，搭建稳固的视觉系统。",
    "url": "https://github.com/wshobson/agents/tree/main/plugins/ui-design/skills/visual-design-foundations",
    "seedStars": 42994
  },
  {
    "id": "better-layout",
    "name": "better-layout",
    "category": "visual",
    "author": "Jakub Krehel",
    "repo": "jakubkrehel/skills",
    "summary": "在布局缩放调整时，始终保持元素分组与对齐关系的严谨。",
    "url": "https://github.com/jakubkrehel/skills/tree/main/skills/better-layout",
    "seedStars": 12935
  },
  {
    "id": "antislop-layoutmobile",
    "name": "antislop-layoutmobile",
    "category": "visual",
    "author": "Miqdad Badjuber",
    "repo": "miqdadbadjuber/anti-slop",
    "summary": "确保从移动端到桌面端的网格、溢出控制与点击热区都合理可靠。",
    "url": "https://github.com/miqdadbadjuber/anti-slop/tree/main/skills/antislop-layoutmobile",
    "seedStars": 10299
  },
  {
    "id": "agency-grid-layout-minimal",
    "name": "agency-grid-layout-minimal",
    "category": "visual",
    "author": "Meng To",
    "repo": "MengTo/Skills",
    "summary": "工作室风格的严谨编辑网格，搭配大号字体与克制的小标签。",
    "url": "https://github.com/MengTo/Skills/tree/main/agent-skills/web-design/agency-grid-layout-minimal",
    "seedStars": 8502
  },
  {
    "id": "accessibility-compliance",
    "name": "accessibility-compliance",
    "category": "quality",
    "author": "Seth Hobson",
    "repo": "wshobson/agents",
    "summary": "构建符合 WCAG 2.2 标准、兼容辅助技术的无障碍界面。",
    "url": "https://github.com/wshobson/agents/tree/main/plugins/ui-design/skills/accessibility-compliance",
    "seedStars": 42994
  },
  {
    "id": "wcag-audit-patterns",
    "name": "wcag-audit-patterns",
    "category": "quality",
    "author": "Seth Hobson",
    "repo": "wshobson/agents",
    "summary": "结合自动化与人工检测的 WCAG 2.2 审计方案，并附带修复建议。",
    "url": "https://github.com/wshobson/agents/tree/main/plugins/accessibility-compliance/skills/wcag-audit-patterns",
    "seedStars": 42994
  },
  {
    "id": "fixing-accessibility",
    "name": "fixing-accessibility",
    "category": "quality",
    "author": "Julien Thibeaut",
    "repo": "ibelick/ui-skills",
    "summary": "修补阻碍键盘导航与屏幕阅读器使用的 HTML 语义缺口。",
    "url": "https://github.com/ibelick/ui-skills/tree/main/skills/fixing-accessibility",
    "seedStars": 11476
  },
  {
    "id": "accessibility",
    "name": "accessibility",
    "category": "quality",
    "author": "Addy Osmani",
    "repo": "addyosmani/web-quality-skills",
    "summary": "对照 WCAG 2.2 标准审计页面，并直接修复发现的问题。",
    "url": "https://github.com/addyosmani/web-quality-skills/tree/main/skills/accessibility",
    "seedStars": 3142
  },
  {
    "id": "theme-factory",
    "name": "theme-factory",
    "category": "visual",
    "author": "Anthropic",
    "repo": "anthropics/skills",
    "summary": "内置 10 套现成主题，让幻灯片、文档与网页保持统一的视觉风格。",
    "url": "https://github.com/anthropics/skills/tree/main/skills/theme-factory",
    "seedStars": 201566
  },
  {
    "id": "better-colors",
    "name": "better-colors",
    "category": "visual",
    "author": "Jakub Krehel",
    "repo": "jakubkrehel/skills",
    "summary": "完整的色彩工作流：生成调色板、命名 Design Token 并测试对比度。",
    "url": "https://github.com/jakubkrehel/skills/tree/main/skills/better-colors",
    "seedStars": 12935
  },
  {
    "id": "better-typography",
    "name": "better-typography",
    "category": "visual",
    "author": "Jakub Krehel",
    "repo": "jakubkrehel/skills",
    "summary": "精准拿捏从换行断句到引号样式的每一处文字排版细节。",
    "url": "https://github.com/jakubkrehel/skills/tree/main/skills/better-typography",
    "seedStars": 12935
  }
];

export const tools: ToolItem[] = [
  {
    "id": "figma",
    "name": "Figma",
    "category": "design",
    "summary": "产品设计的默认画布。",
    "url": "https://figma.com/"
  },
  {
    "id": "framer",
    "name": "Framer",
    "category": "design",
    "summary": "直接设计并发布真实网站。",
    "url": "https://www.framer.com/"
  },
  {
    "id": "rive",
    "name": "Rive",
    "category": "design",
    "summary": "可直接上线到产品中的交互动效工具。",
    "url": "https://rive.app/"
  },
  {
    "id": "paper",
    "name": "Paper",
    "category": "design",
    "summary": "更纯粹、安静的界面设计画布。",
    "url": "https://paper.design/"
  },
  {
    "id": "penpot",
    "name": "Penpot",
    "category": "design",
    "summary": "贴近代码的开源设计工具。",
    "url": "https://penpot.app/"
  },
  {
    "id": "stitch",
    "name": "Stitch",
    "category": "design",
    "summary": "Google 推出的 AI UI 生成器。",
    "url": "https://stitch.google.com/"
  },
  {
    "id": "lucide",
    "name": "Lucide",
    "category": "design",
    "summary": "现代 Web 产品和 AI 编程默认的开源 SVG 图标库，风格极简克制。",
    "url": "https://lucide.dev/"
  },
  {
    "id": "phosphor",
    "name": "Phosphor Icons",
    "category": "design",
    "summary": "9,000+ 图标，每个图标提供 6 种字重与风格。",
    "url": "https://phosphoricons.com/"
  },
  {
    "id": "remix-icon",
    "name": "Remix Icon",
    "category": "design",
    "summary": "3,200+ 中性克制的开源图标，线性与填充双风格配对完整。",
    "url": "https://remixicon.com/"
  },
  {
    "id": "radix-icons",
    "name": "Radix Icons",
    "category": "design",
    "summary": "Radix 团队打造的 15px 极简图标，适合高信息密度界面。",
    "url": "https://www.radix-ui.com/icons"
  },
  {
    "id": "lordicon",
    "name": "Lordicon",
    "category": "design",
    "summary": "2,000+ 基于 Lottie 的动态图标，可自定义触发交互与配色。",
    "url": "https://lordicon.com/"
  },
  {
    "id": "mosso",
    "name": "Mosso",
    "category": "design",
    "summary": "免费的可交互动态图标库，支持悬停与点击触发，可导出 Lottie 或视频。",
    "url": "https://mosso.app/"
  },
  {
    "id": "fontshare",
    "name": "Fontshare",
    "category": "design",
    "summary": "来自 Indian Type Foundry 的高质量免费字体库。",
    "url": "https://www.fontshare.com/"
  },
  {
    "id": "fonts-in-use",
    "name": "Fonts In Use",
    "category": "design",
    "summary": "展示字体在真实项目中的应用案例。",
    "url": "https://fontsinuse.com/"
  },
  {
    "id": "free-faces",
    "name": "Free Faces",
    "category": "design",
    "summary": "精选有品味的免费字体画廊。",
    "url": "https://www.freefaces.gallery/"
  },
  {
    "id": "uncut",
    "name": "UNCUT",
    "category": "design",
    "summary": "独立字体库，通常提供免费试用。",
    "url": "https://uncut.wtf/"
  },
  {
    "id": "oklch",
    "name": "OKLCH Color Picker",
    "category": "design",
    "summary": "符合人眼感知的色彩选择器。",
    "url": "https://oklch.com/"
  },
  {
    "id": "color-review",
    "name": "Color.review",
    "category": "design",
    "summary": "无需表格即可快速检查色彩对比度。",
    "url": "https://color.review/"
  },
  {
    "id": "easings-net",
    "name": "Easing Functions",
    "category": "design",
    "summary": "设计师和开发者必备的缓动曲线速查表。",
    "url": "https://easings.net/"
  },
  {
    "id": "easing-editor",
    "name": "Easing Editor",
    "category": "design",
    "summary": "可视化调整缓动曲线并复制 CSS 代码。",
    "url": "https://animejs.com/easing-editor"
  },
  {
    "id": "easing-gradients",
    "name": "Easing Gradients",
    "category": "design",
    "summary": "避免色带断层与灰暗过渡的平滑渐变工具。",
    "url": "https://larsenwork.com/easing-gradients/"
  },
  {
    "id": "svgomg",
    "name": "SVGOMG",
    "category": "design",
    "summary": "上线前清理和压缩 SVG 文件。",
    "url": "https://jakearchibald.github.io/svgomg/"
  },
  {
    "id": "ray-so",
    "name": "Ray.so",
    "category": "design",
    "summary": "一键生成精美的代码截图。",
    "url": "https://ray.so/"
  },
  {
    "id": "ui-camera",
    "name": "ui.camera",
    "category": "design",
    "summary": "录制看起来像原生一样丝滑的界面演示视频。",
    "url": "https://ui.camera/"
  },
  {
    "id": "shadcn-ui",
    "name": "shadcn/ui",
    "category": "components",
    "summary": "复制粘贴即可完全掌控的组件库。",
    "url": "https://ui.shadcn.com/"
  },
  {
    "id": "21st",
    "name": "21st.dev",
    "category": "components",
    "summary": "持续更新的现代 UI 模块目录。",
    "url": "https://21st.dev/"
  },
  {
    "id": "component-gallery",
    "name": "Component Gallery",
    "category": "components",
    "summary": "展示真实设计系统如何命名和构建 UI 组件。",
    "url": "https://component.gallery/"
  },
  {
    "id": "motion-primitives",
    "name": "Motion Primitives",
    "category": "components",
    "summary": "富有质感的网页动效模式。",
    "url": "https://motion-primitives.com/"
  },
  {
    "id": "react-bits",
    "name": "React Bits",
    "category": "components",
    "summary": "附带源码的 React 动效组件。",
    "url": "https://www.reactbits.dev/"
  },
  {
    "id": "fancy-components",
    "name": "Fancy Components",
    "category": "components",
    "summary": "更炫酷、开箱即改（fork）的 UI 组件。",
    "url": "https://www.fancycomponents.dev/"
  },
  {
    "id": "number-flow",
    "name": "NumberFlow",
    "category": "components",
    "summary": "让数字拥有丝滑、有表现力的动态过渡效果。",
    "url": "https://number-flow.barvian.me/"
  },
  {
    "id": "framer-university",
    "name": "Framer University",
    "category": "components",
    "summary": "面向 Framer 的组件资源与教程。",
    "url": "https://framer.university/resources"
  },
  {
    "id": "base-ui",
    "name": "Base UI",
    "category": "components",
    "summary": "由 Radix、Floating UI 和 MUI 核心作者联合打造的无样式底层原语库，shadcn/ui 新项目的默认底层。",
    "url": "https://base-ui.com/"
  },
  {
    "id": "magic-ui",
    "name": "Magic UI",
    "category": "components",
    "summary": "150+ 免费开源动效组件库，直接叠加在 shadcn/ui 之上，支持 MCP。",
    "url": "https://magicui.design/"
  },
  {
    "id": "aceternity-ui",
    "name": "Aceternity UI",
    "category": "components",
    "summary": "基于 Tailwind CSS 和 Motion 的 200+ 复制即用组件与落地页区块。",
    "url": "https://ui.aceternity.com/"
  },
  {
    "id": "coss-ui",
    "name": "coss ui",
    "category": "components",
    "summary": "由 Origin UI 合并演进而来，基于 Base UI 加 Tailwind 的界面微件。",
    "url": "https://coss.com/ui"
  },
  {
    "id": "kibo-ui",
    "name": "Kibo UI",
    "category": "components",
    "summary": "专门填补 shadcn/ui 空白的细分场景组件库。",
    "url": "https://www.kibo-ui.com/"
  },
  {
    "id": "heroui",
    "name": "HeroUI",
    "category": "components",
    "summary": "原 NextUI，基于 React Aria 和 Tailwind CSS v4，支持 Web、React Native 与 MCP。",
    "url": "https://www.heroui.com/"
  },
  {
    "id": "untitled-ui-react",
    "name": "Untitled UI React",
    "category": "components",
    "summary": "知名 Figma 设计系统 Untitled UI 的官方 React 代码库，基于 Tailwind v4 与 React Aria，支持 CLI 复制源码。",
    "url": "https://www.untitledui.com/react"
  },
  {
    "id": "tweakcn",
    "name": "TweakCN",
    "category": "components",
    "summary": "面向 Tailwind 和 shadcn 生态的可视化主题样式微调工具。",
    "url": "https://tweakcn.com/"
  },
  {
    "id": "jitter",
    "name": "Jitter",
    "category": "motion3d",
    "summary": "浏览器端的动效设计工具。",
    "url": "https://jitter.video/"
  },
  {
    "id": "lottie-creator",
    "name": "Lottie Creator",
    "category": "motion3d",
    "summary": "用于产品 UI 的轻量级动画制作工具。",
    "url": "https://lottiefiles.com/lottie-creator"
  },
  {
    "id": "lottielab",
    "name": "Lottielab",
    "category": "motion3d",
    "summary": "现代化的 Lottie 动画编辑器。",
    "url": "https://www.lottielab.com/"
  },
  {
    "id": "cavalry",
    "name": "Cavalry",
    "category": "motion3d",
    "summary": "面向专业需求的程序化动效工具。",
    "url": "https://cavalry.studio/"
  },
  {
    "id": "theatre-js",
    "name": "Theatre.js",
    "category": "motion3d",
    "summary": "用于制作交互动效的时间轴工具。",
    "url": "https://www.theatrejs.com/"
  },
  {
    "id": "unicorn-studio",
    "name": "Unicorn Studio",
    "category": "motion3d",
    "summary": "无需图形学背景也能制作 WebGL 场景。",
    "url": "https://www.unicorn.studio/"
  },
  {
    "id": "shadertoy",
    "name": "Shadertoy",
    "category": "motion3d",
    "summary": "片元着色器（Fragment Shader）的在线实验场。",
    "url": "https://www.shadertoy.com/"
  },
  {
    "id": "touchdesigner",
    "name": "TouchDesigner",
    "category": "motion3d",
    "summary": "用于互动装置艺术的节点式视觉编程工具。",
    "url": "https://derivative.ca/"
  },
  {
    "id": "cables",
    "name": "cables",
    "category": "motion3d",
    "summary": "浏览器端的节点式 WebGL 创作工具。",
    "url": "https://cables.gl/"
  },
  {
    "id": "nodes-io",
    "name": "Nodes",
    "category": "motion3d",
    "summary": "面向创意工具开发的节点式编程环境。",
    "url": "https://nodes.io/"
  },
  {
    "id": "spline",
    "name": "Spline",
    "category": "motion3d",
    "summary": "足够友好、适合产品设计的 3D 工具。",
    "url": "https://spline.design/"
  },
  {
    "id": "blender",
    "name": "Blender",
    "category": "motion3d",
    "summary": "依然无可匹敌的开源 3D 创作套件。",
    "url": "https://www.blender.org/"
  },
  {
    "id": "bezi",
    "name": "Bezi",
    "category": "motion3d",
    "summary": "面向产品团队的协作式 3D 设计工具。",
    "url": "https://www.bezi.com/"
  },
  {
    "id": "womp",
    "name": "Womp",
    "category": "motion3d",
    "summary": "在浏览器中进行 3D 雕刻建模。",
    "url": "https://womp.com/"
  },
  {
    "id": "houdini",
    "name": "Houdini",
    "category": "motion3d",
    "summary": "满足硬核专业需求的程序化 3D 软件。",
    "url": "https://www.sidefx.com/"
  },
  {
    "id": "luma-ai",
    "name": "Luma AI",
    "category": "motion3d",
    "summary": "拍摄现实空间即可生成 3D 场景。",
    "url": "https://lumalabs.ai/interactive-scenes"
  },
  {
    "id": "polycam",
    "name": "Polycam",
    "category": "motion3d",
    "summary": "手机端的 LiDAR 与摄影测量扫描工具。",
    "url": "https://poly.cam/"
  },
  {
    "id": "supersplat",
    "name": "SuperSplat",
    "category": "motion3d",
    "summary": "在浏览器中编辑高斯泼溅（Gaussian Splat）3D 模型。",
    "url": "https://superspl.at/editor"
  },
  {
    "id": "needle-viewer",
    "name": "Needle Viewer",
    "category": "motion3d",
    "summary": "拖入 glTF 文件即可即时预览。",
    "url": "https://viewer.needle.tools/"
  },
  {
    "id": "gltfjsx",
    "name": "gltfjsx",
    "category": "motion3d",
    "summary": "将 glTF 模型转换为 React Three Fiber 代码。",
    "url": "https://github.com/pmndrs/gltfjsx"
  },
  {
    "id": "cursor",
    "name": "Cursor",
    "category": "aiDev",
    "summary": "大多数设计工程师都在用的代码编辑器。",
    "url": "https://www.cursor.com/"
  },
  {
    "id": "v0",
    "name": "v0",
    "category": "aiDev",
    "summary": "通过提示词生成可直接上线的 React UI 代码。",
    "url": "https://v0.app/"
  },
  {
    "id": "claude-code",
    "name": "Claude Code",
    "category": "aiDev",
    "summary": "终端里的 Agentic 编程工具。",
    "url": "https://claude.com/product/claude-code"
  },
  {
    "id": "cline",
    "name": "Cline",
    "category": "aiDev",
    "summary": "集成在 IDE 中的自主编程智能体。",
    "url": "https://cline.bot/"
  },
  {
    "id": "codex",
    "name": "OpenAI Codex",
    "category": "aiDev",
    "summary": "OpenAI 推出的编程智能体。",
    "url": "https://openai.com/codex/"
  },
  {
    "id": "devin-desktop",
    "name": "Devin Desktop",
    "category": "aiDev",
    "summary": "智能体 IDE，前身为 Windsurf。",
    "url": "https://devin.ai/desktop"
  },
  {
    "id": "zed",
    "name": "Zed",
    "category": "aiDev",
    "summary": "内置 AI 智能体的极速代码编辑器。",
    "url": "https://zed.dev/agentic"
  },
  {
    "id": "skills-sh",
    "name": "Skills",
    "category": "aiDev",
    "summary": "可复用、可分享的智能体技能库。",
    "url": "https://skills.sh/"
  },
  {
    "id": "flowstep",
    "name": "Flowstep",
    "category": "aiDev",
    "summary": "面向设计工程师的 AI 工具，单条提示词生成多屏 UI 与基于真实组件库的代码。",
    "url": "https://flowstep.ai/"
  },
  {
    "id": "lovable",
    "name": "Lovable",
    "category": "aiDev",
    "summary": "浏览器端的全栈原型与 UI 生成工具。",
    "url": "https://lovable.dev/"
  },
  {
    "id": "bolt",
    "name": "Bolt.new",
    "category": "aiDev",
    "summary": "浏览器端的全栈原型与 UI 生成工具。",
    "url": "https://bolt.new/"
  },
  {
    "id": "screen-studio",
    "name": "Screen Studio",
    "category": "mediaWork",
    "summary": "几乎无需折腾时间轴就能做出精致产品演示视频。",
    "url": "https://screen.studio/"
  },
  {
    "id": "recordly",
    "name": "Recordly",
    "category": "mediaWork",
    "summary": "快速录制产品发布演示的录屏工具。",
    "url": "https://recordly.dev/"
  },
  {
    "id": "obs",
    "name": "OBS Studio",
    "category": "mediaWork",
    "summary": "大家仍在使用的开源录屏与推流软件。",
    "url": "https://obsproject.com/"
  },
  {
    "id": "sharex",
    "name": "ShareX",
    "category": "mediaWork",
    "summary": "集截图、录 GIF 和一键上传于一身的工具。",
    "url": "https://getsharex.com/"
  },
  {
    "id": "davinci-resolve",
    "name": "DaVinci Resolve",
    "category": "mediaWork",
    "summary": "免费且专业的调色与视频剪辑软件。",
    "url": "https://www.blackmagicdesign.com/products/davinciresolve"
  },
  {
    "id": "opencut",
    "name": "OpenCut",
    "category": "mediaWork",
    "summary": "简洁的开源视频编辑器。",
    "url": "https://opencut.app/"
  },
  {
    "id": "losslesscut",
    "name": "LosslessCut",
    "category": "mediaWork",
    "summary": "无需重新编码即可无损裁剪视频。",
    "url": "https://losslesscut.app/"
  },
  {
    "id": "parsec",
    "name": "Parsec",
    "category": "mediaWork",
    "summary": "低延迟的远程桌面串流工具。",
    "url": "https://parsec.app/"
  },
  {
    "id": "elevenlabs",
    "name": "ElevenLabs",
    "category": "mediaWork",
    "summary": "听起来完全不像机械 Demo 的逼真 AI 语音合成。",
    "url": "https://elevenlabs.io/"
  },
  {
    "id": "splice",
    "name": "Splice",
    "category": "mediaWork",
    "summary": "为产品注入灵动反馈的音效素材库。",
    "url": "https://splice.com/features/sounds"
  },
  {
    "id": "raycast",
    "name": "Raycast",
    "category": "mediaWork",
    "summary": "能替代你一半效率工具箱的快捷启动器。",
    "url": "https://www.raycast.com/"
  },
  {
    "id": "linear",
    "name": "Linear",
    "category": "mediaWork",
    "summary": "极具产品质感的问题追踪与项目管理工具。",
    "url": "https://linear.app/"
  },
  {
    "id": "eagle",
    "name": "Eagle",
    "category": "mediaWork",
    "summary": "专门用于管理截图与设计灵感的素材库。",
    "url": "https://en.eagle.cool/"
  },
  {
    "id": "arena",
    "name": "Are.na",
    "category": "mediaWork",
    "summary": "慢节奏、注重深度思考的视觉灵感收集平台。",
    "url": "https://www.are.na/"
  },
  {
    "id": "obsidian",
    "name": "Obsidian",
    "category": "mediaWork",
    "summary": "能产生复利效应的本地化笔记软件。",
    "url": "https://obsidian.md/"
  },
  {
    "id": "affine",
    "name": "AFFiNE",
    "category": "mediaWork",
    "summary": "集文档与白板画布于一体的协作工具。",
    "url": "https://affine.pro/"
  },
  {
    "id": "excalidraw",
    "name": "Excalidraw",
    "category": "mediaWork",
    "summary": "不喧宾夺主的手绘风图表绘制工具。",
    "url": "https://excalidraw.com/"
  },
  {
    "id": "tldraw",
    "name": "tldraw",
    "category": "mediaWork",
    "summary": "在网页端体验宛如原生的画布 SDK。",
    "url": "https://www.tldraw.com/"
  },
  {
    "id": "figjam",
    "name": "FigJam",
    "category": "mediaWork",
    "summary": "紧邻设计稿的在线协作白板。",
    "url": "https://www.figma.com/figjam/"
  },
  {
    "id": "miro",
    "name": "Miro",
    "category": "mediaWork",
    "summary": "团队早已熟知的工作坊协作白板。",
    "url": "https://miro.com/"
  },
  {
    "id": "allume",
    "name": "Allume",
    "category": "mediaWork",
    "summary": "iPad 上用于发散思考的空间笔记工具。",
    "url": "https://allume.com/"
  },
  {
    "id": "claude-cowork",
    "name": "Claude Cowork",
    "category": "mediaWork",
    "summary": "直接基于你本地文件协作的 Claude 工具。",
    "url": "https://claude.com/product/cowork"
  },
  {
    "id": "granola",
    "name": "Granola",
    "category": "mediaWork",
    "summary": "顺手不折腾的会议纪要工具。",
    "url": "https://www.granola.ai/"
  },
  {
    "id": "warp",
    "name": "Warp",
    "category": "mediaWork",
    "summary": "拥有现代编辑器体验的终端工具。",
    "url": "https://www.warp.dev/"
  },
  {
    "id": "wispr-flow",
    "name": "Wispr Flow",
    "category": "mediaWork",
    "summary": "能保留你原本语气的语音转文字工具。",
    "url": "https://wisprflow.ai/"
  },
  {
    "id": "localsend",
    "name": "LocalSend",
    "category": "mediaWork",
    "summary": "全平台通用的隔空投送。",
    "url": "https://localsend.org/"
  }
];

export function skillOwner(skill: SkillItem): string {
  return skill.repo.split('/')[0] || skill.author;
}

export function hostOf(url: string): string {
  try { return new URL(url).host.replace(/^www\./, '') } catch { return url }
}
