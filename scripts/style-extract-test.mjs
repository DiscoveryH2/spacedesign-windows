// Wave B4b 自测：风格提取保真度与 DESIGN.md 校验闭环。
//
// 运行：node scripts/style-extract-test.mjs
// 只跑纯函数（不启动 Electron）：extract.ts 的 Alpha 合成、骨架识别、截图像素聚类、本地 HTML 扫描、
// DESIGN.md 生成与重命名，designlint 校验，以及 65 张 seed 风格卡的全量 lint。
//
// 说明：store.ts 依赖 electron，不能在这里直接 import，所以重命名、套用元素都用同一批纯函数覆盖，
// store 里那几个方法只是薄薄一层文件读写。
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import { validateDesignMD } from '../src/main/designlint.ts'

// extract.ts 里用的是 bundler 风格的无扩展名相对导入（./designlint、./stylemix），
// Node 直接跑要补上 .ts；只在自测里加这一层，不改源码写法。
registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && !/\.[a-z]+$/i.test(specifier)) {
      return nextResolve(`${specifier}.ts`, context)
    }
    return nextResolve(specifier, context)
  }
})

const {
  PAGE_SAMPLER_HELPERS,
  PAGE_SAMPLER_SCRIPT,
  analyzeLocalHTML,
  applyElementToDesignMD,
  bitmapToRgba,
  blendRgbaOver,
  buildExtractedDesignMD,
  buildMinimalDesignMD,
  compositeLayers,
  ensureLintCleanDesignMD,
  guessPlatformFromImage,
  healDesignMD,
  normalizeCssColor,
  parseCssColor,
  parseElementSpec,
  renameDesignMDName,
  sampleFromScreenshot,
  sampleFromWebPayload,
  samplePixels
} = await import('../src/main/extract.ts')

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.join(here, '..')
const seedStyles = path.join(repo, 'resources', 'seed', 'styles')
const seedElements = path.join(repo, 'resources', 'seed', 'library', 'elements')

let checks = 0
const notes = []

function check(name, fn) {
  try {
    fn()
    checks += 1
  } catch (err) {
    if (err instanceof Error) err.message = `${name}：${err.message}`
    throw err
  }
}

function section(title) {
  console.log(`\n[${title}]`)
}

/** 生成纯色 RGBA 像素，painter 返回 [r, g, b, a] */
function makePixels(width, height, painter) {
  const buf = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const pixel = painter(x, y)
      const offset = (y * width + x) * 4
      buf[offset] = pixel[0]
      buf[offset + 1] = pixel[1]
      buf[offset + 2] = pixel[2]
      buf[offset + 3] = pixel[3] ?? 255
    }
  }
  return buf
}

function hexToRgb(hex) {
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16)
  }
}

/** 量化后颜色会有几个色阶误差，按通道容差比较 */
function assertNear(actual, expected, tolerance, label) {
  const a = hexToRgb(actual)
  const b = hexToRgb(expected)
  const delta = Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b))
  assert.ok(delta <= tolerance, `${label}：期望接近 ${expected}，实际 ${actual}（最大通道差 ${delta}）`)
}

function assertLintClean(md, label) {
  const lint = validateDesignMD(md)
  assert.equal(lint.errors.length, 0, `${label} 有 lint 错误：${lint.errors.map((e) => e.code + ' ' + e.message).join(' | ')}`)
  return lint
}

// MARK: 1. 半透明 rgba 的真实 Alpha 合成

section('Alpha 合成')

check('半透明白叠在深色上不会变成纯白', () => {
  const composed = blendRgbaOver({ r: 255, g: 255, b: 255, a: 0.1 }, '#0B0B0F')
  assert.notEqual(composed, '#FFFFFF')
  assertNear(composed, '#232326', 6, '10% 白叠在 #0B0B0F 上')
})

check('半透明黑叠在白底上得到灰，不是纯白', () => {
  const composed = compositeLayers('#FFFFFF', [{ r: 0, g: 0, b: 0, a: 0.12 }])
  assert.notEqual(composed, '#FFFFFF')
  assertNear(composed, '#E0E0E0', 4, '12% 黑叠在白底上')
})

check('祖先链多层半透明按从外到内合成', () => {
  // 元素自身 rgba(0,0,0,0.5)，父级 rgba(255,255,255,0.5)，画布 #101014
  const composed = compositeLayers('#101014', [
    { r: 0, g: 0, b: 0, a: 0.5 },
    { r: 255, g: 255, b: 255, a: 0.5 }
  ])
  // 先父级叠画布得到 #88888A，再元素叠上去得到 #444445
  assertNear(composed, '#444445', 4, '两层半透明合成')
  assert.notEqual(composed, '#000000')
})

check('页面里跑的注入代码与 TS 里算的一致（不是另一份逻辑）', () => {
  assert.ok(PAGE_SAMPLER_SCRIPT.includes('compositeLayers('), '采样脚本必须调用 compositeLayers 做合成')
  assert.ok(!PAGE_SAMPLER_SCRIPT.includes('parseInt(m[1], 10)'), '采样脚本不能直接解析 rgb 通道')
  const injected = new Function(`${PAGE_SAMPLER_HELPERS}\nreturn { blendRgbaOver: blendRgbaOver, compositeLayers: compositeLayers };`)()
  const cases = [
    ['rgba white 10% over dark', { r: 255, g: 255, b: 255, a: 0.1 }, '#0B0B0F'],
    ['rgba black 12% over white', { r: 0, g: 0, b: 0, a: 0.12 }, '#FFFFFF'],
    ['rgba 50% grey over #123456', { r: 128, g: 128, b: 128, a: 0.5 }, '#123456']
  ]
  for (const [label, rgba, base] of cases) {
    assert.equal(injected.blendRgbaOver(rgba, base), blendRgbaOver(rgba, base), label)
  }
  assert.equal(
    injected.compositeLayers('#101014', [{ r: 0, g: 0, b: 0, a: 0.5 }, { r: 255, g: 255, b: 255, a: 0.5 }]),
    compositeLayers('#101014', [{ r: 0, g: 0, b: 0, a: 0.5 }, { r: 255, g: 255, b: 255, a: 0.5 }]),
    '多层合成一致'
  )
})

check('全透明与接近全透明不会被当成色块', () => {
  assert.equal(blendRgbaOver({ r: 0, g: 0, b: 0, a: 0 }, '#FFFFFF'), null)
  assert.equal(blendRgbaOver({ r: 0, g: 0, b: 0, a: 0.01 }, '#FFFFFF'), null)
  assert.equal(compositeLayers('#FFFFFF', [{ r: 0, g: 0, b: 0, a: 0 }]), '#FFFFFF')
})

check('颜色解析覆盖 #rgb / #rrggbbaa / rgb() / 百分比', () => {
  assert.deepEqual(parseCssColor('#5E81AC'), { r: 94, g: 129, b: 172, a: 1 })
  assert.deepEqual(parseCssColor('#fff'), { r: 255, g: 255, b: 255, a: 1 })
  assert.equal(parseCssColor('rgba(255, 255, 255, 0.1)').a, 0.1)
  assert.equal(parseCssColor('rgb(100% 0% 0%)').r, 255)
  assert.equal(normalizeCssColor('hsl(210 40% 98%)'), '#F8FAFC')
  const oklch = normalizeCssColor('oklch(0.62 0.19 259)')
  assert.match(oklch, /^#[0-9A-F]{6}$/)
  assert.ok(hexToRgb(oklch).b > hexToRgb(oklch).r, 'oklch 蓝紫色相的蓝色通道应更高')
})

// MARK: 2. DESIGN.md 生成与 designlint 闭环

section('DESIGN.md 生成')

const webPayload = {
  title: 'Linear 深色工具流',
  url: 'https://linear.app/',
  platform: 'web',
  palette: ['#5E6AD2', '#0B0B0F', '#15151C', '#F7F8F8', '#26262E'],
  fonts: ["'Inter', -apple-system, 'PingFang SC', sans-serif"],
  radii: ['12px', '16px', '8px'],
  bg: '#0B0B0F',
  surface: '#15151C',
  text: '#F7F8F8',
  textSecondary: '#9499A6',
  border: '#26262E',
  primary: '#5E6AD2',
  html: '<html></html>',
  shotDataUrl: '',
  surfaceMuted: '#1B1B22',
  sidebarBg: '#0F0F14',
  accentSecondary: '#22D3EE',
  layout: 'sidebar-dark',
  surfaceStyle: 'filled-dark',
  headingStyle: 'display-bold',
  bgPattern: 'glow',
  buttonRadius: '8px',
  radiusMd: '12px',
  radiusLg: '16px',
  shadowSample: '0 8px 24px rgba(0,0,0,0.36)',
  bodyFontSize: '14px',
  fontFamily: "'Inter', -apple-system, 'PingFang SC', sans-serif",
  topColors: ['#5E6AD2', '#22D3EE', '#0B0B0F', '#15151C', '#26262E', '#F7F8F8'],
  sidebarWidth: 248,
  topNavHeight: 64
}

check('网页采样生成的 DESIGN.md 零 lint 错误且章节齐全', () => {
  const sample = sampleFromWebPayload(webPayload)
  const md = buildExtractedDesignMD({ name: 'Linear 深色工具流', sample, platform: 'web', sourceUrl: webPayload.url })
  const lint = assertLintClean(md, '网页提取 DESIGN.md')
  assert.equal(lint.warnings.length, 0, '自采样的卡不应自带警告')
  for (const required of ['spacing:', 'components:', 'PingFang SC', '## 1. 视觉气质与布局骨架', '## 2. 色彩角色与层级规则', '## 3. 中文（CJK）排版与数字规范', '## 4. 反 AI 味约束清单']) {
    assert.ok(md.includes(required), `缺内容：${required}`)
  }
  assert.ok(md.includes('background: "#0B0B0F"'), '画布底色必须是真实采样值')
  assert.ok(md.includes('layout: "sidebar-dark"'), '骨架要写进 components.page.layout')
  assert.ok(md.includes('style: "filled-dark"'), '表面质感要写进 components.card.style')
  assert.ok(md.includes('headingStyle: "display-bold"'), '标题性格要写进 components.page.headingStyle')
  assert.ok(md.includes('bgPattern: "glow"'), '背景纹理要写进 components.page.bgPattern')
  assert.ok(md.includes('sidebar: "#0F0F14"'), '侧栏底色要落成 Token')
  assert.ok(md.includes('secondary: "#22D3EE"'), '次强调色要落成 Token')
  assert.ok(md.includes('左侧边栏宽度约 `248px`'), '侧栏宽度要写进气质量')
  assert.ok(md.includes('顶部导航高度约 `64px`'), '顶部导航高度要写进气质量')
})

check('生成的正文色会自动抬到 4.5:1 以上，不制造假警告', () => {
  const lowContrast = sampleFromWebPayload({
    ...webPayload,
    bg: '#FFFFFF',
    surface: '#FFFFFF',
    text: '#EEEEEE',
    textSecondary: '#F2F2F2',
    border: '#FDFDFD',
    primary: '#F5F5F5'
  })
  const md = buildExtractedDesignMD({ name: '低对比测试', sample: lowContrast, platform: 'web' })
  const lint = assertLintClean(md, '低对比 DESIGN.md')
  assert.equal(lint.warnings.length, 0, '对比度要自动修正而不是留下警告')
})

check('插件那条通道的旧字段（没有骨架信息）也能生成合规卡', () => {
  const minimal = {
    title: '插件采样',
    url: 'https://example.com',
    platform: 'web',
    palette: ['#1F1E1D', '#F9F8F6', '#FFFFFF', '#E6E3DD'],
    fonts: ['system-ui'],
    radii: ['8px'],
    bg: '#F9F8F6',
    surface: '#FFFFFF',
    text: '#1F1E1D',
    textSecondary: '#6E6C66',
    border: '#E6E3DD',
    primary: '#1F1E1D',
    html: '',
    shotDataUrl: ''
  }
  const sample = sampleFromWebPayload(minimal)
  assert.equal(sample.layout, 'sidebar-light', '没有骨架信息时退回原生默认 sidebar-light')
  const md = buildExtractedDesignMD({ name: '插件采样', sample, platform: 'web', sourceUrl: minimal.url })
  assertLintClean(md, '插件载荷 DESIGN.md')
})

check('保底模板本身通过校验', () => {
  const md = buildMinimalDesignMD('保底风格')
  assertLintClean(md, '保底模板')
})

check('缺章节 / 缺 spacing 时自愈到零错误', () => {
  const sample = sampleFromWebPayload(webPayload)
  const full = buildExtractedDesignMD({ name: '自愈测试', sample, platform: 'web' })
  const broken = full
    .replace(/spacing:\n(?: {2}.*\n)+/, '')
    .replace(/## 3\. 中文（CJK）排版与数字规范[\s\S]*?(?=## 4\.)/, '')
  assert.ok(validateDesignMD(broken).errors.length > 0, '测试样本本身要是不合规的')
  const { designMD, lint } = ensureLintCleanDesignMD(broken, '自愈测试', () => buildMinimalDesignMD('自愈测试'))
  assert.equal(lint.errors.length, 0)
  assert.ok(designMD.includes('spacing:'), '补齐 spacing 分组')
  assert.ok(/##\s*.*中文/.test(designMD), '补齐中文章节')
})

check('healDesignMD 只补缺，不动已有内容', () => {
  const sample = sampleFromWebPayload(webPayload)
  const full = buildExtractedDesignMD({ name: '自愈测试', sample, platform: 'web' })
  const healed = healDesignMD(full, [])
  assert.equal(healed, full)
})

// MARK: 3. 截图像素聚类

section('截图聚类')

check('浅色截图取到真实底色、卡片、主色与文字色', () => {
  const width = 720
  const height = 480
  const pixels = makePixels(width, height, (x, y) => {
    if (x >= 60 && x < 660 && y >= 80 && y < 320) {
      if (x >= 90 && x < 250 && y >= 110 && y < 170) return [225, 29, 72, 255] // 主按钮 #E11D48
      if (y >= 220 && y < 240 && x >= 90 && x < 500) return [26, 26, 26, 255] // 正文色块
      return [255, 255, 255, 255] // 卡片
    }
    if (x >= 600 && y >= 400) return [0, 0, 0, 0] // 全透明区域会被跳过
    return [247, 245, 242, 255] // 页面底色 #F7F5F2
  })
  const sample = samplePixels({ width, height, pixels })
  assert.ok(sample.sampled > 0)
  assertNear(sample.background, '#F7F5F2', 6, '底色')
  assertNear(sample.surface, '#FFFFFF', 6, '卡片表面')
  assertNear(sample.primary, '#E11D48', 12, '主色')
  assertNear(sample.textPrimary, '#1A1A1A', 12, '正文色')
  assert.equal(sample.dark, false)
  assert.ok(sample.palette.length >= 3 && sample.palette.length <= 5, `色板应为 3 到 5 个，实际 ${sample.palette.length}`)
  assert.ok(sample.clusters.length > 0 && sample.clusters[0].share > 0.2, '聚类占比应当是真实统计')
})

check('深色截图不会被当成浅色，主色仍是彩色簇', () => {
  const width = 600
  const height = 900
  const pixels = makePixels(width, height, (x, y) => {
    if (x >= 40 && x < 560 && y >= 200 && y < 500) {
      if (x >= 80 && x < 240 && y >= 240 && y < 300) return [94, 106, 210, 255] // #5E6AD2
      return [21, 21, 28, 255] // 卡片 #15151C
    }
    if (y >= 600 && y < 640) return [247, 248, 248, 255] // 浅色文字
    return [11, 11, 15, 255] // 底色 #0B0B0F
  })
  const sample = samplePixels({ width, height, pixels })
  assert.equal(sample.dark, true)
  assertNear(sample.background, '#0B0B0F', 8, '深色底色')
  assertNear(sample.primary, '#5E6AD2', 14, '深色截图主色')
  assertNear(sample.textPrimary, '#F7F8F8', 14, '深色截图文字色')
})

check('采样密度有上限，大图也不会逐像素跑', () => {
  const width = 4000
  const height = 3000
  const pixels = makePixels(width, height, () => [12, 12, 12, 255])
  const sample = samplePixels({ width, height, pixels })
  assert.ok(sample.sampled <= 17000, `采样数应受控，实际 ${sample.sampled}`)
})

check('按截图比例猜平台', () => {
  assert.equal(guessPlatformFromImage(390, 844), 'app')
  assert.equal(guessPlatformFromImage(1280, 800), 'web')
  assert.equal(guessPlatformFromImage(720, 1200), 'app', '高宽比大于 1.5 判 APP')
  assert.equal(guessPlatformFromImage(559, 900), 'app')
})

check('截图采样拼出的 DESIGN.md 合规，骨架按平台走', () => {
  const pixels = makePixels(390, 844, (x, y) => {
    if (y < 120) return [94, 106, 210, 255]
    if (y < 700) return [255, 255, 255, 255]
    return [17, 17, 17, 255]
  })
  const pixel = samplePixels({ width: 390, height: 844, pixels })
  const appSample = sampleFromScreenshot({ pixel, title: '手机截图', platform: 'app', width: 390, height: 844 })
  assert.equal(appSample.layout, 'app-feed')
  const appMD = buildExtractedDesignMD({ name: '手机截图', sample: appSample, platform: 'app' })
  assertLintClean(appMD, 'APP 截图 DESIGN.md')
  const webSample = sampleFromScreenshot({ pixel, title: '桌面截图', platform: 'web' })
  assert.equal(webSample.layout, 'topnav-editorial', '浅色截图的网页骨架是顶栏大标题')
  assertLintClean(buildExtractedDesignMD({ name: '桌面截图', sample: webSample, platform: 'web' }), 'WEB 截图 DESIGN.md')
})

check('nativeImage 位图转 RGBA：BGRA 通道与预乘 alpha', () => {
  // BGRA 顺序：[B, G, R, A]
  const bgra = new Uint8Array([10, 20, 30, 255, 0, 0, 255, 255])
  const rgba = bitmapToRgba(bgra, 2, 'bgra')
  assert.deepEqual([...rgba.slice(0, 4)], [30, 20, 10, 255], 'B 与 R 要换回来')
  assert.deepEqual([...rgba.slice(4, 8)], [255, 0, 0, 255], '第二个像素是纯红')
  // 预乘：alpha 128 的 (200,100,50) 实际记录约为预乘后的值，转回直通色
  const premultiplied = new Uint8Array([50, 25, 12, 128])
  const straight = bitmapToRgba(premultiplied, 1, 'rgba', true)
  assert.equal(straight[0], Math.min(255, Math.round(50 * (255 / 128))))
  assert.equal(straight[3], 128)
  const raw = bitmapToRgba(premultiplied, 1, 'rgba', false)
  assert.equal(raw[0], 50, '不还原时保持原位图值')
})

// MARK: 4. 本地 HTML 扫描

section('本地 HTML')

const localHTML = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>Nord 后台</title>
<style>
:root {
  --color-bg: #ECEFF4;
  --color-surface: #F8F9FB;
  --color-text: #2E3440;
  --color-primary: #5E81AC;
  --color-border: #D7DAE0;
  --accent-warm: hsl(24 90% 55%);
  --brand-oklch: oklch(0.72 0.14 180);
  --font-sans: Inter, 'PingFang SC', 'Microsoft YaHei', sans-serif;
}
body { background: var(--color-bg); color: var(--color-text); font-family: var(--font-sans); font-size: 14px; }
.sidebar { width: 240px; background: #F8F9FB; border-right: 1px solid #D7DAE0; }
.card { border-radius: 12px; box-shadow: 0 1px 3px rgba(15,23,42,0.06), 0 4px 12px rgba(15,23,42,0.04); }
button.primary { background: rgb(94, 129, 172); border-radius: 8px; }
</style></head>
<body><aside class="sidebar">导航</aside><main><div class="card">内容</div><button class="primary">保存</button></main></body></html>`

check('本地 HTML 能扫到 :root 变量、rgb()、hsl()、oklch() 与字体栈', () => {
  const analysis = analyzeLocalHTML(localHTML, '本地样式')
  assert.equal(analysis.title, 'Nord 后台')
  assert.equal(analysis.vars['--color-primary'], '#5E81AC')
  assert.equal(analysis.vars['--font-sans'], "Inter, PingFang SC, Microsoft YaHei, sans-serif")
  assert.ok(analysis.colors.includes('#5E81AC'), 'CSS 变量里的主色要进色板')
  assert.ok(analysis.colors.includes('#ECEFF4'), 'CSS 变量里的底色要进色板')
  assert.ok(analysis.colors.includes('#F47825'), 'hsl() 要转成 hex（hsl(24 90% 55%)）')
  assert.ok(analysis.colors.length > 6, 'oklch() 也要能被识别')
  assert.ok(analysis.fonts.includes('Inter'), '字体族要能识别')
  assert.ok(analysis.fonts.includes('PingFang SC'))
  assert.equal(analysis.sample.primary, '#5E81AC')
  assert.equal(analysis.sample.background, '#ECEFF4')
  assert.equal(analysis.sample.layout, 'sidebar-light', '有 sidebar 线索时判侧栏骨架')
  assert.ok(analysis.sample.fontFamily.includes('PingFang SC'), '字体栈要带中文回退')
})

check('本地 HTML 生成的 DESIGN.md 合规', () => {
  const analysis = analyzeLocalHTML(localHTML, '本地样式')
  const md = buildExtractedDesignMD({ name: 'Nord 后台', sample: analysis.sample, platform: 'web' })
  const lint = assertLintClean(md, '本地 HTML DESIGN.md')
  assert.ok(md.includes('spacing:'))
  assert.ok(md.includes('components:'))
  assert.equal(lint.warnings.length, 0)
})

check('暗色 HTML 判定为暗色骨架', () => {
  const darkHTML = `<style>:root { --bg: #0B0B0F; --surface: #15151C; --text: #F7F8F8; --primary: #5E6AD2 } body { background: var(--bg); color: var(--text) }</style>`
  const analysis = analyzeLocalHTML(darkHTML, '暗色')
  assert.equal(analysis.sample.background, '#0B0B0F')
  assert.equal(analysis.sample.layout, 'minimal-dark')
  assertLintClean(buildExtractedDesignMD({ name: '暗色', sample: analysis.sample, platform: 'web' }), '暗色 HTML DESIGN.md')
})

// MARK: 5. 重命名同步 DESIGN.md

section('重命名')

check('重命名同步 front matter 的 name 与一级标题，正文不动', () => {
  const sample = sampleFromWebPayload(webPayload)
  const md = buildExtractedDesignMD({ name: '旧名字', sample, platform: 'web' })
  const renamed = renameDesignMDName(md, '新名字')
  assert.ok(renamed.includes('name: "新名字"'), 'front matter 的 name 要改')
  assert.ok(renamed.includes('\n# 新名字\n'), '一级标题要改')
  assert.ok(!renamed.includes('name: "旧名字"'))
  assert.ok(!renamed.includes('\n# 旧名字\n'))
  // 其余 Token 不变
  const before = md.split('\n').filter((line) => !line.startsWith('name:') && !line.startsWith('# '))
  const after = renamed.split('\n').filter((line) => !line.startsWith('name:') && !line.startsWith('# '))
  assert.deepEqual(after, before)
  assertLintClean(renamed, '重命名后的 DESIGN.md')
})

check('名称里的双引号不会破坏 YAML', () => {
  const renamed = renameDesignMDName('# 旧\n\n正文', '带"引号"的名字')
  assert.ok(renamed.includes('# 带\'引号\'的名字'))
  assert.ok(!renamed.includes('"引号"'))
})

check('没有 front matter 时只改一级标题', () => {
  const renamed = renameDesignMDName('# 只有标题\n\n正文', '新标题')
  assert.equal(renamed, '# 新标题\n\n正文')
})

check('没有一级标题时也能改名（只改 name 字段）', () => {
  const renamed = renameDesignMDName('---\nname: "旧"\n---\n\n正文', '新')
  assert.ok(renamed.includes('name: "新"'))
})

check('代码块里的井号不会被当成标题', () => {
  const md = '---\nname: "旧"\n---\n\n# 旧标题\n\n```css\n# 这不是标题\n```\n\n## 章节\n'
  const renamed = renameDesignMDName(md, '新标题')
  assert.ok(renamed.includes('\n# 新标题\n'))
  assert.ok(renamed.includes('# 这不是标题'), '代码块内容必须原样保留')
})

// MARK: 6. 元素套用到风格卡

section('套用元素')

function readElement(slug) {
  const file = path.join(seedElements, slug, 'ELEMENT.md')
  const elementMD = fs.readFileSync(file, 'utf8')
  const heading = /^# 设计元素[：:](.+?)（(配色|字体|图标|动效|组件)）$/m.exec(elementMD)
  const kindTitle = heading?.[2] ?? ''
  const kind = kindTitle === '配色' ? 'palette' : kindTitle === '字体' ? 'font' : kindTitle === '图标' ? 'icon' : kindTitle === '动效' ? 'motion' : 'comp'
  return { slug, kind, name: heading?.[1] ?? slug, elementMD, summary: '' }
}

check('配色元素套用后改写 YAML Token 并写出带标记的章节', () => {
  const sample = sampleFromWebPayload(webPayload)
  const md = buildExtractedDesignMD({ name: '套用配色', sample, platform: 'web' })
  const spec = parseElementSpec(readElement('palette-nord'))
  assert.ok(spec.palette, '配色元素的表格要能解析出角色色值')
  assert.equal(spec.palette.primary, '#5E81AC')
  assert.equal(spec.kind, 'palette')
  const next = applyElementToDesignMD(md, spec)
  assert.ok(next.includes('primary: "#5E81AC"'), '主色要写回 Token')
  assert.ok(next.includes('background: "#ECEFF4"'), '背景色要写回 Token')
  assert.ok(next.includes('border: "#D7DAE0"'), '描边要写回 Token')
  assert.ok(next.includes('<!-- spaceproto:palette -->'), '要写带标记的章节')
  assert.ok(next.includes('## 设计元素 · 配色：Nord 北欧'), '章节标题要和原生一致')
  assertLintClean(next, '套用配色后的 DESIGN.md')
})

check('字体元素套用后改写 typography 字体栈', () => {
  const sample = sampleFromWebPayload(webPayload)
  const md = buildExtractedDesignMD({ name: '套用字体', sample, platform: 'web' })
  const spec = parseElementSpec(readElement('font-inter'))
  assert.ok(spec.font, '字体元素要解析出字体栈')
  const next = applyElementToDesignMD(md, spec)
  assert.ok(next.includes("fontFamily: \"'Inter'"), '字体栈要写回 typography')
  assert.ok(next.includes('<!-- spaceproto:font -->'))
  assertLintClean(next, '套用字体后的 DESIGN.md')
})

check('组件元素不改色板和字体，只追加说明章节', () => {
  const sample = sampleFromWebPayload(webPayload)
  const md = buildExtractedDesignMD({ name: '套用组件', sample, platform: 'web' })
  const spec = parseElementSpec(readElement('comp-bento-grid'))
  const next = applyElementToDesignMD(md, spec)
  assert.ok(next.includes('<!-- spaceproto:component-comp-bento-grid -->'), '组件元素按 slug 分别记，互不覆盖')
  assert.ok(next.includes('## 设计元素 · 组件：'))
  assert.ok(next.includes('background: "#0B0B0F"'), '配色不应被组件元素改动')
  assert.equal(next.match(/fontFamily:/g)?.length, md.match(/fontFamily:/g)?.length, '字体不应被组件元素改动')
  assertLintClean(next, '套用组件后的 DESIGN.md')
})

check('同一元素重复套用只保留一个章节', () => {
  const sample = sampleFromWebPayload(webPayload)
  const md = buildExtractedDesignMD({ name: '重复套用', sample, platform: 'web' })
  const spec = parseElementSpec(readElement('motion-aurora-border'))
  const once = applyElementToDesignMD(md, spec)
  const twice = applyElementToDesignMD(once, spec)
  assert.equal(twice.match(/<!-- spaceproto:motion -->/g)?.length, 1)
  assert.equal(once, twice, '重复套用应当幂等')
})

check('全部 seed 元素都能解析并生成合规 DESIGN.md', () => {
  const sample = sampleFromWebPayload(webPayload)
  const md = buildExtractedDesignMD({ name: '全元素', sample, platform: 'web' })
  const slugs = fs.readdirSync(seedElements).filter((name) => fs.existsSync(path.join(seedElements, name, 'ELEMENT.md')))
  assert.ok(slugs.length >= 90, `元素库应有 90 个以上，实际 ${slugs.length}`)
  let applied = 0
  for (const slug of slugs) {
    const spec = parseElementSpec(readElement(slug))
    const next = applyElementToDesignMD(md, spec)
    const lint = validateDesignMD(next)
    assert.equal(lint.errors.length, 0, `${slug} 套用后出现 lint 错误：${lint.errors.map((e) => e.code).join(',')}`)
    applied += 1
  }
  notes.push(`逐张套用 ${applied} 个元素，生成的 DESIGN.md 全部零错误`)
})

// MARK: 7. 65 张 seed 风格卡全量 lint

section('Seed 风格卡')

check('65 张 seed 风格卡 lint 全绿（只允许原生同款 duolingo 警告）', () => {
  const slugs = fs.readdirSync(seedStyles).filter((name) => fs.existsSync(path.join(seedStyles, name, 'DESIGN.md')))
  assert.equal(slugs.length, 65, `seed 风格卡应为 65 张，实际 ${slugs.length}`)
  const failures = []
  const warned = []
  for (const slug of slugs) {
    const md = fs.readFileSync(path.join(seedStyles, slug, 'DESIGN.md'), 'utf8')
    const lint = validateDesignMD(md)
    if (lint.errors.length > 0) failures.push(`${slug}: ${lint.errors.map((e) => e.code).join(',')}`)
    if (lint.warnings.length > 0) warned.push({ slug, warnings: lint.warnings.map((w) => w.code) })
  }
  assert.deepEqual(failures, [], 'seed 风格卡不允许有 lint 错误')
  const allowed = new Set(['duolingo-learn-app'])
  for (const entry of warned) {
    assert.ok(allowed.has(entry.slug), `${entry.slug} 出现了计划外警告：${entry.warnings.join(',')}`)
    assert.deepEqual(entry.warnings, ['contrast.primaryButton'], 'duolingo 的警告与原生一致，是主按钮对比度')
  }
  notes.push(`65 张 seed 卡零错误，警告仅 duolingo 的主按钮对比度（原生同款）`)
})

// 收尾

console.log(`\nSTYLE EXTRACT TEST OK：${checks} 项检查通过`)
for (const note of notes) console.log(`- ${note}`)
