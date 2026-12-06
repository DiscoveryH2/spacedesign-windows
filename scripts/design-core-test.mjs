// P1 设计内核自测：直接 import 两个 TypeScript 模块（Node 24 类型剥离），不依赖 electron。
//
// 运行：node scripts/design-core-test.mjs
import assert from 'node:assert/strict'
import { validateDesignMD } from '../src/main/designlint.ts'
import {
  applyToDesignMD,
  buildPromptSnippet,
  colorMap,
  createStyleMix,
  elementSpecBody,
  fontStacks,
  partFromName,
  resolve,
  setPart,
  summary,
  togglePart
} from '../src/main/stylemix.ts'

let checks = 0

function check(name, fn) {
  try {
    fn()
    checks += 1
  } catch (err) {
    if (err instanceof Error) err.message = `${name}：${err.message}`
    throw err
  }
}

// MARK: 测试数据

const validDesignMD = `---
version: alpha
name: "测试风格"
description: "设计核心测试用风格卡。"
colors:
  primary: "#1D4ED8"
  primaryText: "#FFFFFF"
  secondary: "#0EA5E9"
  background: "#FFFFFF"
  surface: "#F8FAFC"
  text: "#111827"
  textSecondary: "#4B5563"
  border: "#E5E7EB"
typography:
  h1:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif"
    fontSize: "24px"
    fontWeight: "600"
    lineHeight: "1.3"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif"
    fontSize: "14px"
    fontWeight: "400"
    lineHeight: "1.6"
rounded:
  sm: "4px"
  md: "8px"
  lg: "12px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primaryText}"
    borderRadius: "{rounded.md}"
---

## 1. 视觉气质与布局骨架

正文说明保持简洁。

## 2. 色彩角色与层级规则

主色用于主按钮。

## 3. 中文（CJK）排版与数字规范

正文 14px，行高 1.6。

## 4. 反 AI 味约束清单

不使用 emoji，不使用破折号。
`

const linearDesignMD = `---
name: "Linear"
colors:
  primary: "#5E6AD2"
  primaryText: "#FFFFFF"
  background: "#0B0B0F"
  surface: "#15151C"
  text: "#F7F8F8"
  border: "#26262E"
typography:
  h1:
    fontFamily: "'Inter', sans-serif"
  body:
    fontFamily: "'Inter', 'PingFang SC', sans-serif"
---

## 1. 视觉气质与布局骨架

深色工具感。
`

const warmDesignMD = `---
name: "暖纸"
colors:
  primary: "#B45309"
  primaryText: "#FFFFFF"
  background: "#FFFBF2"
  surface: "#FFFFFF"
  text: "#1F1B16"
  border: "#EADFCC"
typography:
  h1:
    fontFamily: "Georgia, serif"
  body:
    fontFamily: "Georgia, 'Songti SC', serif"
---

## 1. 视觉气质与布局骨架

纸张质感。
`

const styles = [
  {
    meta: { slug: 'linear', name: 'Linear' },
    designMD: linearDesignMD,
    designPath: '/styles/linear/DESIGN.md',
    referenceHTML: '/styles/linear/preview.html'
  },
  {
    meta: { slug: 'warm', name: '暖纸' },
    designMD: warmDesignMD,
    designPath: { path: '/styles/warm/DESIGN.md' },
    referenceHTML: { path: '/styles/warm/preview.html' }
  }
]

const iconElement = {
  slug: 'lucide',
  kind: 'icon',
  name: 'Lucide 线性图标',
  summary: '一套 24px 线性图标。',
  sourceName: 'Lucide',
  license: 'ISC',
  sourceURL: 'https://lucide.dev',
  guide: ['线宽 1.5px', '尺寸用 16px 或 20px'],
  snippet: '<svg viewBox="0 0 24 24"><path d="M4 4h16" /></svg>'
}

const paperElement = {
  slug: 'paper',
  kind: 'palette',
  name: '暖纸配色',
  summary: '纸张质感配色。',
  sourceName: 'SpaceDesign',
  license: 'CC0',
  guide: ['不要用纯白做大面积底色'],
  palette: {
    primary: '#B45309',
    secondary: '#0EA5E9',
    background: '#FFFBF2',
    surface: '#FFFFFF',
    text: '#1F1B16'
  },
  snippet: '<div class="paper"></div>'
}

const elements = [iconElement, paperElement]

// MARK: 校验器：合法与必填

check('合法 DESIGN.md 零错误', () => {
  const report = validateDesignMD(validDesignMD)
  assert.deepEqual(report.errors, [])
  assert.equal(report.isValid, true)
})

check('合法 DESIGN.md 零警告', () => {
  const report = validateDesignMD(validDesignMD)
  assert.deepEqual(report.warnings, [])
  assert.equal(report.infos.length, 1)
})

check('CRLF 换行也能正常解析', () => {
  const report = validateDesignMD(validDesignMD.replace(/\n/g, '\r\n'))
  assert.deepEqual(report.errors, [])
})

check('缺 token 报 colors.primary', () => {
  const report = validateDesignMD(validDesignMD.replace('  primary: "#1D4ED8"\n', ''))
  assert.ok(report.errors.some((item) => item.code === 'token.missing' && item.path === 'colors.primary'))
  assert.equal(report.isValid, false)
})

check('缺顶层分组报 spacing', () => {
  const report = validateDesignMD(
    validDesignMD.replace('spacing:\n  sm: "8px"\n  md: "16px"\n  lg: "24px"\n', '')
  )
  assert.ok(report.errors.some((item) => item.code === 'tokenGroup.missing' && item.path === 'spacing'))
})

check('缺 name 报 name.missing', () => {
  const report = validateDesignMD(validDesignMD.replace('name: "测试风格"\n', ''))
  assert.ok(report.errors.some((item) => item.code === 'name.missing' && item.path === 'name'))
})

check('空文档报 document.empty', () => {
  const report = validateDesignMD('   \n\n')
  assert.equal(report.errors.length, 1)
  assert.equal(report.errors[0].code, 'document.empty')
})

check('没有 YAML 报 yaml.missing', () => {
  const report = validateDesignMD('## 1. 视觉气质与布局骨架\n\n只有正文。\n')
  assert.equal(report.errors.length, 1)
  assert.equal(report.errors[0].code, 'yaml.missing')
})

check('多个 YAML 块重复顶层键报错', () => {
  const report = validateDesignMD(`${validDesignMD}\n\`\`\`yaml\ncolors:\n  primary: "#000000"\n\`\`\`\n`)
  assert.ok(report.errors.some((item) => item.code === 'yaml.duplicateKey' && item.path === 'colors'))
  assert.ok(report.errors.some((item) => typeof item.line === 'number' && item.line > 0))
})

check('断链 Token 引用报错', () => {
  const report = validateDesignMD(
    validDesignMD.replace('components:\n', 'components:\n  card:\n    borderColor: "{colors.outline}"\n')
  )
  assert.ok(
    report.errors.some(
      (item) => item.code === 'token.brokenReference' && item.path === 'components.card.borderColor'
    )
  )
})

// MARK: 校验器：对比度、中文排版、章节

check('正文对比度不足报警告', () => {
  const report = validateDesignMD(validDesignMD.replace('  text: "#111827"', '  text: "#9CA3AF"'))
  assert.ok(report.warnings.some((item) => item.code === 'contrast.body'))
  assert.deepEqual(report.errors, [])
})

check('大字号对比度不足报警告', () => {
  const report = validateDesignMD(
    validDesignMD.replace('  text: "#111827"', '  text: "#111827"\n  heading: "#9CA3AF"')
  )
  assert.ok(report.warnings.some((item) => item.code === 'contrast.largeText'))
})

check('中文正文行高过小报警告', () => {
  const report = validateDesignMD(validDesignMD.replace('lineHeight: "1.6"', 'lineHeight: "1.3"'))
  assert.ok(
    report.warnings.some(
      (item) => item.code === 'typography.lineHeight' && item.path === 'typography.body.lineHeight'
    )
  )
})

check('中文正文字号过小报警告', () => {
  const report = validateDesignMD(validDesignMD.replace('fontSize: "14px"', 'fontSize: "12px"'))
  assert.ok(report.warnings.some((item) => item.code === 'typography.bodySize'))
})

check('缺必填章节报 section.missing', () => {
  const report = validateDesignMD(validDesignMD.replace('## 4. 反 AI 味约束清单', '## 4. 其他说明'))
  assert.ok(report.errors.some((item) => item.code === 'section.missing' && item.path === 'section.antiAi'))
})

check('颜色格式不合法报警告', () => {
  const report = validateDesignMD(validDesignMD.replace('  primary: "#1D4ED8"', '  primary: "#12GG34"'))
  assert.ok(report.warnings.some((item) => item.code === 'color.format' && item.path === 'colors.primary'))
})

// MARK: 校验器：断链、文案规则

const linkedDesignMD = `${validDesignMD}参考 [页面源码](source/page.html) 和 [在线地址](https://example.com)。\n`

check('本地断链报错', () => {
  const report = validateDesignMD(linkedDesignMD, {
    resolvePath: (target) => target !== 'source/page.html'
  })
  const broken = report.errors.filter((item) => item.code === 'link.broken')
  assert.equal(broken.length, 1)
  assert.equal(broken[0].path, 'source/page.html')
  assert.equal(typeof broken[0].line, 'number')
})

check('链接存在时不报断链', () => {
  const report = validateDesignMD(linkedDesignMD, { resolvePath: () => true })
  assert.deepEqual(report.errors, [])
})

check('不传 resolvePath 时跳过断链检查', () => {
  const report = validateDesignMD(linkedDesignMD)
  assert.deepEqual(report.errors, [])
})

check('破折号报警告并带行号', () => {
  const withDash = `${validDesignMD}这一段用了—破折号。\n`
  const report = validateDesignMD(withDash)
  const finding = report.warnings.find((item) => item.code === 'copy.dash')
  assert.ok(finding)
  assert.equal(finding.line, withDash.split('\n').length - 1)
})

check('emoji 报警告', () => {
  const report = validateDesignMD(`${validDesignMD}图标用 🎨 装饰。\n`)
  assert.ok(report.warnings.some((item) => item.code === 'copy.emoji'))
})

check('不是 X 是 Y 句式报警告', () => {
  const report = validateDesignMD(`${validDesignMD}这不是页面，是体验。\n`)
  assert.ok(report.warnings.some((item) => item.code === 'copy.aiPhrase'))
})

check('代码块里的破折号和 emoji 不算文案', () => {
  const report = validateDesignMD(`${validDesignMD}\n\`\`\`css\n.a { content: "—"; }\n\`\`\`\n`)
  assert.deepEqual(report.warnings.filter((item) => item.code === 'copy.dash'), [])
})

// MARK: 混搭：解析与摘要

check('单风格解析', () => {
  const source = resolve('style:linear', styles)
  assert.ok(source)
  assert.equal(source.kind, 'style')
  assert.equal(source.name, 'Linear')
})

check('元素解析', () => {
  const source = resolve('element:lucide', styles, elements)
  assert.ok(source)
  assert.equal(source.kind, 'element')
  assert.equal(source.name, 'Lucide 线性图标')
})

check('找不到来源返回 null', () => {
  assert.equal(resolve('style:missing', styles), null)
  assert.equal(resolve('element:missing', styles, elements), null)
  assert.equal(resolve('linear', styles), null)
})

check('part 名称兼容 typography / icons / 局部', () => {
  assert.equal(partFromName('typography'), 'font')
  assert.equal(partFromName('icons'), 'icon')
  assert.equal(partFromName('components'), 'component')
  assert.equal(partFromName('局部'), 'local')
  assert.equal(partFromName('unknown'), null)
})

check('单风格摘要', () => {
  assert.equal(summary(createStyleMix({ palette: 'style:linear' }), styles), '配色用「Linear」')
})

check('多风格摘要', () => {
  const mix = createStyleMix({
    palette: 'style:linear',
    font: 'style:warm',
    icons: ['style:linear', 'element:lucide'],
    components: ['style:warm'],
    motions: ['style:linear'],
    localStyle: 'warm',
    localArea: '侧边栏'
  })
  assert.equal(
    summary(mix, styles, elements),
    '配色用「Linear」，字体用「暖纸」，图标加上「Linear」、「Lucide 线性图标」，组件加上「暖纸」，动效加上「Linear」，侧边栏用「暖纸」风格'
  )
})

check('setPart 单选只保留最后一个', () => {
  const mix = setPart(createStyleMix(), 'palette', ['style:warm', 'style:linear'])
  assert.equal(mix.palette, 'style:linear')
})

check('togglePart 可加可删', () => {
  let mix = togglePart(createStyleMix(), 'icon', 'style:linear')
  assert.deepEqual(mix.icons, ['style:linear'])
  mix = togglePart(mix, 'icon', 'style:linear')
  assert.deepEqual(mix.icons, [])
  mix = togglePart(mix, 'font', 'style:warm')
  assert.equal(mix.font, 'style:warm')
  mix = togglePart(mix, 'font', 'style:warm')
  assert.equal(mix.font, null)
})

// MARK: 混搭：提示词

check('空混搭提示词为空', () => {
  assert.equal(buildPromptSnippet(createStyleMix(), styles), '')
})

check('提示词包含关键中文文案', () => {
  const prompt = buildPromptSnippet(createStyleMix({ palette: 'style:linear' }), styles)
  assert.match(prompt, /## 混搭（在主风格基础上只替换下面这些部分，其余全部按主风格）/)
  assert.match(prompt, /### 配色：用风格 Skill「Linear」的配色/)
  assert.match(prompt, /只取它的配色（YAML 里的 colors 色值），不要连带改掉主风格的其他部分/)
  assert.match(prompt, /参考页面代码：\`\/styles\/linear\/preview\.html\`/)
})

check('fullText 提示词带 colors YAML', () => {
  const prompt = buildPromptSnippet(createStyleMix({ palette: 'style:linear' }), styles, { fullText: true })
  assert.match(prompt, /```yaml/)
  assert.match(prompt, /colors:/)
  assert.match(prompt, /#5E6AD2/)
})

check('多风格提示词含元素与局部区域', () => {
  const mix = createStyleMix({
    palette: 'style:linear',
    font: 'style:warm',
    icons: ['element:lucide'],
    localStyle: 'warm',
    localArea: '侧边栏'
  })
  const prompt = buildPromptSnippet(mix, styles, { elements })
  assert.match(prompt, /### 图标：元素库「Lucide 线性图标」/)
  assert.match(prompt, /线宽 1.5px/)
  assert.match(prompt, /### 局部：侧边栏/)
  assert.match(prompt, /两种风格交界处用主风格的背景和分隔线过渡，不要出现割裂的拼贴感/)
})

check('解析不到的引用不进提示词', () => {
  const prompt = buildPromptSnippet(createStyleMix({ palette: 'style:missing' }), styles)
  assert.ok(prompt.startsWith('## 混搭'))
  assert.ok(!prompt.includes('### 配色'))
})

// MARK: 混搭：合并回 DESIGN.md

check('配色改写 YAML Token 并写标记章节', () => {
  const applied = applyToDesignMD(validDesignMD, createStyleMix({ palette: 'style:linear' }), styles)
  assert.ok(applied.includes('  primary: "#5E6AD2"'))
  assert.ok(!applied.includes('  primary: "#1D4ED8"'))
  assert.ok(applied.includes('<!-- spaceproto:mix-palette-linear -->'))
  assert.ok(applied.includes('## 混搭 · 配色：来自「Linear」'))
})

check('字体改写 typography 的 fontFamily', () => {
  const applied = applyToDesignMD(validDesignMD, createStyleMix({ font: 'style:linear' }), styles)
  assert.ok(applied.includes(`fontFamily: "'Inter', 'PingFang SC', sans-serif"`))
  assert.ok(applied.includes('<!-- spaceproto:mix-font-linear -->'))
})

check('局部区域写成 mix-local 章节', () => {
  const mix = createStyleMix({ localStyle: 'warm', localArea: '侧边栏' })
  const applied = applyToDesignMD(validDesignMD, mix, styles)
  assert.ok(applied.includes('<!-- spaceproto:mix-local -->'))
  assert.ok(applied.includes('## 混搭 · 局部：侧边栏'))
  assert.ok(applied.includes('这一块改用风格 Skill「暖纸」'))
})

check('元素套用写设计元素章节与配色', () => {
  const iconApplied = applyToDesignMD(
    validDesignMD,
    createStyleMix({ icons: ['element:lucide'] }),
    styles,
    elements
  )
  assert.ok(iconApplied.includes('<!-- spaceproto:icon -->'))
  assert.ok(iconApplied.includes('## 设计元素 · 图标：Lucide 线性图标'))
  assert.ok(iconApplied.includes('线宽 1.5px'))

  const paletteApplied = applyToDesignMD(
    validDesignMD,
    createStyleMix({ palette: 'element:paper' }),
    styles,
    elements
  )
  assert.ok(paletteApplied.includes('  primary: "#B45309"'))
  assert.ok(paletteApplied.includes('<!-- spaceproto:palette -->'))
})

check('重复套用是幂等的', () => {
  const mix = createStyleMix({ palette: 'style:linear', localStyle: 'warm', localArea: '侧边栏' })
  const once = applyToDesignMD(validDesignMD, mix, styles)
  const twice = applyToDesignMD(once, mix, styles)
  assert.equal(twice, once)
})

check('解析不到的混搭不改 DESIGN.md', () => {
  const applied = applyToDesignMD(validDesignMD, createStyleMix({ palette: 'style:missing' }), styles)
  assert.equal(applied, validDesignMD)
})

// MARK: 解析辅助函数

check('colorMap 只取 colors 块的 Hex', () => {
  const map = colorMap(linearDesignMD)
  assert.equal(map.primary, '#5E6AD2')
  assert.equal(map.border, '#26262E')
})

check('fontStacks 取标题和正文字体栈', () => {
  assert.deepEqual(fontStacks(linearDesignMD), {
    heading: "'Inter', sans-serif",
    body: "'Inter', 'PingFang SC', sans-serif"
  })
})

check('elementSpecBody 生成色板表格', () => {
  const body = elementSpecBody(paperElement)
  assert.ok(body.includes('| 主色 primary | `#B45309` |'))
  assert.ok(body.includes('```html'))
})

console.log(`design core: ${checks} 个断言通过`)
console.log('DESIGN CORE OK')
