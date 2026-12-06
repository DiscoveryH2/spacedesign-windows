import fs from 'node:fs'
import path from 'node:path'
import type { BrowserWindow } from 'electron'
import type { Platform } from '../shared/types'
import { validateDesignMD, type DesignLintResult } from './designlint'
import { applyToDesignMD, createStyleMix, type MixDesignElement } from './stylemix'

/**
 * 风格提炼：网页 DOM 真实采样、截图像素聚类、本地 HTML 扫描，以及 DESIGN.md 的生成与改写。
 *
 * 和 space-design/Sources/SpaceProto/Services/WebExtractor.swift 对齐的做法：
 * - DOM 取色一律先沿祖先链把半透明背景叠到不透明底色上，再输出 hex，绝不把 rgba(255,255,255,0.1) 当成纯白；
 * - 布局骨架、表面质感、标题性格、背景纹理按原生启发式识别（侧栏、顶部导航、H1、卡片阴影、暗色比例）；
 * - 截图不再用固定四色，改为像素量化加聚类，取真实主色、背景、文字色和 3 到 5 个色板；
 * - 生成的 DESIGN.md 补齐 spacing、components、中文（CJK）字体栈与原生四个章节，落盘前用 designlint 自检。
 *
 * 本文件里除三个开窗口的函数外都是纯函数，Node 里可以直接 import 做自测（不依赖 electron）。
 */

// MARK: 类型

export type StyleLayout =
  | 'sidebar-light'
  | 'sidebar-dark'
  | 'topnav-editorial'
  | 'minimal-dark'
  | 'miniapp-cards'
  | 'app-feed'
  | 'app-media-dark'

export type SurfaceStyle = 'structured' | 'soft-shadow' | 'hairline' | 'filled-dark'

export type HeadingStyle = 'compact-ui' | 'display-bold' | 'editorial-serif'

export type BgPattern = 'none' | 'dots' | 'glow'

/** 一次真实采样得到的视觉基因，字段和原生 ExtractedStyleSample 一致（写到 source/dom-tokens.json） */
export interface ExtractedSample {
  pageTitle: string
  sourceURL?: string
  background: string
  surface: string
  surfaceMuted: string
  sidebarBg: string
  primary: string
  accentSecondary: string
  textPrimary: string
  textSecondary: string
  border: string
  fontFamily: string
  bodyFontSize: string
  radiusMd: string
  radiusLg: string
  buttonRadius: string
  shadowSample: string
  layout: StyleLayout
  surfaceStyle: SurfaceStyle
  headingStyle: HeadingStyle
  bgPattern: BgPattern
  topColors: string[]
  /** 卡片用的色板（3 到 5 个，按重要性排序） */
  palette: string[]
  /** 字体族（第一个是主字体） */
  fonts: string[]
  /** 圆角候选（第一个是主圆角） */
  radii: string[]
  /** 侧栏宽度，识别不到时为 0 */
  sidebarWidth: number
  /** 顶部导航高度，识别不到时为 0 */
  topNavHeight: number
  /** 页面暗色比例（0 到 1，按底色明度判断是否暗色站） */
  darkRatio: number
}

/** 网页采样脚本的返回值 */
export interface PageSample extends ExtractedSample {
  viewportWidth: number
  viewportHeight: number
  html: string
  platform: Platform
}

/**
 * 网页提炼的载荷。
 * 前 14 个字段是原有契约（浏览器插件那条通道由 index.ts 组装，只有这些）；
 * 后面的骨架字段可选，缺失时 store 会退回原生默认值。
 */
export interface ExtractedWebPayload {
  title: string
  url: string
  platform: Platform
  palette: string[]
  fonts: string[]
  radii: string[]
  bg: string
  surface: string
  text: string
  textSecondary: string
  border: string
  primary: string
  html: string
  shotDataUrl: string
  surfaceMuted?: string
  sidebarBg?: string
  accentSecondary?: string
  layout?: StyleLayout
  surfaceStyle?: SurfaceStyle
  headingStyle?: HeadingStyle
  bgPattern?: BgPattern
  buttonRadius?: string
  radiusMd?: string
  radiusLg?: string
  shadowSample?: string
  bodyFontSize?: string
  fontFamily?: string
  topColors?: string[]
  sidebarWidth?: number
  topNavHeight?: number
}

export interface RGBAValue {
  r: number
  g: number
  b: number
  a: number
}

// MARK: 颜色工具（下面这些函数会被 toString() 注入网页上下文，必须自包含）

export function clampByte(value: number): number {
  const rounded = Math.round(value)
  if (rounded < 0) return 0
  if (rounded > 255) return 255
  return rounded
}

export function rgbToHex(r: number, g: number, b: number): string {
  const part = (value: number): string => clampByte(value).toString(16).padStart(2, '0')
  return ('#' + part(r) + part(g) + part(b)).toUpperCase()
}

/** 解析 #rgb / #rrggbb / #rrggbbaa / rgb() / rgba()，计算样式里的颜色都是这几种 */
export function parseCssColor(raw: string): RGBAValue | null {
  const value = String(raw || '').trim().toLowerCase()
  if (!value) return null
  if (value === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }
  if (value === 'white') return { r: 255, g: 255, b: 255, a: 1 }
  if (value === 'black') return { r: 0, g: 0, b: 0, a: 1 }
  if (value.charAt(0) === '#') {
    const hex = value.slice(1)
    if (!/^[0-9a-f]+$/.test(hex)) return null
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex.charAt(0) + hex.charAt(0), 16)
      const g = parseInt(hex.charAt(1) + hex.charAt(1), 16)
      const b = parseInt(hex.charAt(2) + hex.charAt(2), 16)
      const a = hex.length === 4 ? parseInt(hex.charAt(3) + hex.charAt(3), 16) / 255 : 1
      if (isNaN(r) || isNaN(g) || isNaN(b)) return null
      return { r: r, g: g, b: b, a: a }
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16)
      const g = parseInt(hex.slice(2, 4), 16)
      const b = parseInt(hex.slice(4, 6), 16)
      const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1
      if (isNaN(r) || isNaN(g) || isNaN(b)) return null
      return { r: r, g: g, b: b, a: a }
    }
    return null
  }
  if (value.indexOf('rgb') === 0) {
    const left = value.indexOf('(')
    const right = value.lastIndexOf(')')
    if (left < 0 || right < 0) return null
    const parts = value.slice(left + 1, right).split(/[,/\s]+/).filter((part) => part.length > 0)
    if (parts.length < 3) return null
    const channel = (part: string): number => {
      const num = parseFloat(part)
      if (isNaN(num)) return 0
      return part.indexOf('%') >= 0 ? (num * 255) / 100 : num
    }
    let alpha = 1
    if (parts.length >= 4) {
      const rawAlpha = parseFloat(parts[3])
      if (!isNaN(rawAlpha)) alpha = parts[3].indexOf('%') >= 0 ? rawAlpha / 100 : rawAlpha
    }
    return { r: channel(parts[0]), g: channel(parts[1]), b: channel(parts[2]), a: alpha }
  }
  return null
}

/** 半透明色叠到不透明底色上，得到真实可见的颜色。alpha 低于 0.03 视为完全透明。 */
export function blendRgbaOver(rgba: RGBAValue | null, bgHex: string): string | null {
  if (!rgba) return null
  const alpha = rgba.a < 0 ? 0 : rgba.a > 1 ? 1 : rgba.a
  if (alpha < 0.03) return null
  const bg = parseCssColor(bgHex)
  if (!bg) return null
  return rgbToHex(
    rgba.r * alpha + bg.r * (1 - alpha),
    rgba.g * alpha + bg.g * (1 - alpha),
    rgba.b * alpha + bg.b * (1 - alpha)
  )
}

/** 由外到内把多层半透明色叠到不透明底色上：layers 按「元素自身、父级、更外层」排列 */
export function compositeLayers(baseHex: string, layers: RGBAValue[]): string {
  let out = baseHex
  for (let i = layers.length - 1; i >= 0; i -= 1) {
    const next = blendRgbaOver(layers[i], out)
    if (next) out = next
  }
  return out
}

export function relativeLuminance(hex: string): number {
  const rgb = parseCssColor(hex)
  if (!rgb) return 1
  const linear = (channel: number): number => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * linear(rgb.r) + 0.7152 * linear(rgb.g) + 0.0722 * linear(rgb.b)
}

export function contrastOf(a: string, b: string): number {
  const la = relativeLuminance(a)
  const lb = relativeLuminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

export function saturationOf(hex: string): number {
  const rgb = parseCssColor(hex)
  if (!rgb) return 0
  const max = Math.max(rgb.r, rgb.g, rgb.b) / 255
  const min = Math.min(rgb.r, rgb.g, rgb.b) / 255
  if (max === 0) return 0
  return (max - min) / max
}

/** 通道极差（0 到 255）：近黑、近白这种「相对饱和度高但看起来是中性色」的色靠它排掉 */
export function chromaOf(hex: string): number {
  const rgb = parseCssColor(hex)
  if (!rgb) return 0
  return Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b)
}

/** 中性色：低饱和，或者通道极差很小（深色站的 #0B0B0F、纯白的 #F7F5F2 都算中性） */
export function isNeutralColor(hex: string): boolean {
  return saturationOf(hex) < 0.22 || chromaOf(hex) <= 22
}

export function hueOf(hex: string): number {
  const rgb = parseCssColor(hex)
  if (!rgb) return -1
  const r = rgb.r / 255
  const g = rgb.g / 255
  const b = rgb.b / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min
  if (delta === 0) return 0
  let hue = 0
  if (max === r) hue = ((g - b) / delta) % 6
  else if (max === g) hue = (b - r) / delta + 2
  else hue = (r - g) / delta + 4
  return (hue * 60 + 360) % 360
}

export function mixHex(a: string, b: string, ratio: number): string {
  const ca = parseCssColor(a)
  const cb = parseCssColor(b)
  if (!ca || !cb) return a
  const t = ratio < 0 ? 0 : ratio > 1 ? 1 : ratio
  return rgbToHex(
    ca.r * (1 - t) + cb.r * t,
    ca.g * (1 - t) + cb.g * t,
    ca.b * (1 - t) + cb.b * t
  )
}

export function isDarkColor(hex: string): boolean {
  return relativeLuminance(hex) < 0.22
}

/** 主色上应该用白字还是黑字（同原生 ColorUtil.idealTextOn） */
export function idealTextOn(background: string): string {
  return contrastOf('#FFFFFF', background) >= contrastOf('#0A0A0A', background) ? '#FFFFFF' : '#0A0A0A'
}

export function hslToHex(hue: number, sat: number, light: number): string {
  const h = ((hue % 360) + 360) % 360
  const s = sat < 0 ? 0 : sat > 1 ? 1 : sat
  const l = light < 0 ? 0 : light > 1 ? 1 : light
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  let r = 0
  let g = 0
  let b = 0
  if (h < 60) { r = c; g = x; b = 0 }
  else if (h < 120) { r = x; g = c; b = 0 }
  else if (h < 180) { r = 0; g = c; b = x }
  else if (h < 240) { r = 0; g = x; b = c }
  else if (h < 300) { r = x; g = 0; b = c }
  else { r = c; g = 0; b = x }
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255)
}

/** oklch 到 sRGB：本地 HTML 里常见 tailwind / radix 的 oklch 变量 */
export function oklchToHex(light: number, chroma: number, hue: number): string {
  const h = (hue * Math.PI) / 180
  const a = chroma * Math.cos(h)
  const b = chroma * Math.sin(h)
  const l = light + 0.3963377774 * a + 0.2158037573 * b
  const m = light - 0.1055613458 * a - 0.0638541728 * b
  const s = light - 0.0894841775 * a - 1.291485548 * b
  const l3 = l * l * l
  const m3 = m * m * m
  const s3 = s * s * s
  const lr = 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3
  const lg = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3
  const lb = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3
  const gamma = (value: number): number => {
    const clamped = value < 0 ? 0 : value > 1 ? 1 : value
    return clamped <= 0.0031308 ? clamped * 12.92 : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055
  }
  return rgbToHex(gamma(lr) * 255, gamma(lg) * 255, gamma(lb) * 255)
}

/** 把 hex / rgb() / hsl() / oklch() 统一成 #RRGGBB；认不出就返回 null */
export function normalizeCssColor(raw: string): string | null {
  const value = String(raw || '').trim()
  if (!value) return null
  const lower = value.toLowerCase()
  const custom = /^var\(\s*(--[\w-]+)/.exec(lower)
  if (custom) return null
  const direct = parseCssColor(lower)
  if (direct) return direct.a < 0.03 ? null : rgbToHex(direct.r, direct.g, direct.b)
  const fn = /^(hsla?|oklch)\(([^)]*)\)$/.exec(lower)
  if (!fn) return null
  const body = fn[2]
  const slash = body.indexOf('/')
  const head = slash >= 0 ? body.slice(0, slash) : body
  const parts = head.split(/[\s,]+/).filter((part) => part.length > 0)
  if (fn[1] === 'hsl' || fn[1] === 'hsla') {
    if (parts.length < 3) return null
    const hue = parseFloat(parts[0])
    const sat = parseFloat(parts[1]) / 100
    const light = parseFloat(parts[2]) / 100
    if (isNaN(hue) || isNaN(sat) || isNaN(light)) return null
    return hslToHex(hue, sat, light)
  }
  if (parts.length < 3) return null
  const lightRaw = parseFloat(parts[0])
  const chroma = parseFloat(parts[1])
  const hue = parseFloat(parts[2])
  if (isNaN(lightRaw) || isNaN(chroma) || isNaN(hue)) return null
  const light = parts[0].indexOf('%') >= 0 ? lightRaw / 100 : lightRaw
  return oklchToHex(light, chroma, hue)
}

// MARK: 视觉基因的中文标签（沿用原生 StyleTokens 的说法）

const LAYOUT_LABELS: Record<string, string> = {
  'sidebar-light': '标准侧栏中台',
  'sidebar-dark': '深色侧栏工作台',
  'topnav-editorial': '顶栏大标题画廊',
  'minimal-dark': '极简暗色工具流',
  'miniapp-cards': '小程序卡片流',
  'app-feed': '轻量社区信息流',
  'app-media-dark': '暗夜沉浸影音台'
}

const SURFACE_LABELS: Record<string, string> = {
  structured: '规整表格框线',
  'soft-shadow': '轻阴影悬浮',
  hairline: '1px 极细描边',
  'filled-dark': '深色阶分层'
}

const HEADING_LABELS: Record<string, string> = {
  'compact-ui': '紧凑工具字阶',
  'display-bold': '紧字距大标题',
  'editorial-serif': '人文衬线标题'
}

const PATTERN_LABELS: Record<string, string> = {
  none: '无背景纹理',
  dots: '细点阵纹理',
  glow: '顶部光晕'
}

export function layoutLabel(layout: string): string {
  return LAYOUT_LABELS[layout] ?? '标准侧栏中台'
}

export function surfaceLabel(style: string): string {
  return SURFACE_LABELS[style] ?? '规整表格框线'
}

export function headingLabel(style: string): string {
  return HEADING_LABELS[style] ?? '紧凑工具字阶'
}

export function bgPatternLabel(pattern: string): string {
  return PATTERN_LABELS[pattern] ?? '无背景纹理'
}

const CJK_SANS =
  "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif"
const CJK_SERIF = "'Songti SC', 'Noto Serif SC', 'Source Han Serif SC', 'SimSun', 'PingFang SC', serif"

export function platformViewport(platform: Platform): string {
  if (platform === 'miniapp') return '微信小程序视口（基准宽度 390×844，顶部预留胶囊导航栏安全区，底部安全区留白）'
  if (platform === 'app') return '原生移动 APP 视口（基准宽度 393×852，含顶部状态栏留白与底部 TabBar / Home Indicator 留白）'
  return '桌面响应式网页（推荐基准宽度 1280px，流式自适应）'
}

// MARK: 网页采样脚本（真实 Alpha 合成 + 骨架识别）

const INJECTED_HELPERS = [
  clampByte,
  rgbToHex,
  parseCssColor,
  blendRgbaOver,
  compositeLayers,
  relativeLuminance,
  contrastOf,
  saturationOf,
  chromaOf,
  mixHex
]

/**
 * 注入到网页上下文的颜色函数源码。
 * 单测直接拿这段源码 new Function 求值，保证测试跑的就是页面里跑的那份合成逻辑。
 */
export const PAGE_SAMPLER_HELPERS: string = INJECTED_HELPERS.map(
  (fn) => '  const ' + fn.name + ' = ' + fn.toString() + ';'
).join('\n')

export const PAGE_SAMPLER_SCRIPT: string = `(() => {
${PAGE_SAMPLER_HELPERS}
  const docEl = document.documentElement;
  const bodyEl = document.body || docEl;
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 800;
  const styleCache = new Map();
  const styleOf = (el) => {
    const hit = styleCache.get(el);
    if (hit) return hit;
    const next = getComputedStyle(el);
    styleCache.set(el, next);
    return next;
  };
  const bodyStyle = styleOf(bodyEl);

  let pageBg = '#FFFFFF';
  const bodyBg = parseCssColor(bodyStyle.backgroundColor);
  const htmlBg = parseCssColor(styleOf(docEl).backgroundColor);
  if (bodyBg && bodyBg.a > 0.5) pageBg = rgbToHex(bodyBg.r, bodyBg.g, bodyBg.b);
  else if (htmlBg && htmlBg.a > 0.5) pageBg = rgbToHex(htmlBg.r, htmlBg.g, htmlBg.b);

  const all = Array.prototype.slice.call(document.querySelectorAll('body *'), 0, 900);

  // 很多 SPA 把底色写在 #app / main 上，先用占满视口的根容器修正画布色
  for (let i = 0; i < Math.min(all.length, 80); i += 1) {
    const el = all[i];
    const rect = el.getBoundingClientRect();
    if (rect.width >= vw * 0.85 && rect.height >= vh * 0.65 && rect.top <= 120) {
      const candidate = parseCssColor(styleOf(el).backgroundColor);
      if (candidate && candidate.a > 0.85) {
        pageBg = rgbToHex(candidate.r, candidate.g, candidate.b);
        break;
      }
    }
  }

  const dark = relativeLuminance(pageBg) < 0.22;
  const bgCache = new Map();

  // 沿祖先链把半透明背景叠到不透明底色上：子元素自己的颜色叠在父级之上
  function effectiveBg(el) {
    if (!el) return pageBg;
    if (bgCache.has(el)) return bgCache.get(el);
    const layers = [];
    let base = pageBg;
    let node = el;
    while (node && node.nodeType === 1) {
      const style = styleOf(node);
      const own = parseCssColor(style.backgroundColor);
      if (own && own.a >= 0.999) {
        base = rgbToHex(own.r, own.g, own.b);
        break;
      }
      if (own && own.a > 0.004) layers.push(own);
      node = node.parentElement;
    }
    const hex = compositeLayers(base, layers);
    bgCache.set(el, hex);
    return hex;
  }

  const cardBgMap = {};
  const accentMap = {};
  const secondAccentMap = {};
  const txtPrimaryMap = {};
  const txtSecondaryMap = {};
  const borderMap = {};
  const cardRadMap = {};
  const btnRadMap = {};
  const shadowList = [];
  const add = (map, key, weight) => {
    if (!key) return;
    map[key] = (map[key] || 0) + (weight === undefined ? 1 : weight);
  };

  let hasLeftSidebar = false;
  let sidebarBg = null;
  let sidebarWidth = 0;
  let topNavHeight = 0;
  let maxH1Size = 0;
  let h1Tracking = 0;
  let h1Serif = false;
  let bgPattern = 'none';
  let shadowLayers = 0;

  const bodyBgImage = String(bodyStyle.backgroundImage || '');
  if (bodyBgImage.indexOf('radial-gradient') >= 0) bgPattern = 'glow';

  for (let i = 0; i < all.length; i += 1) {
    const el = all[i];
    const rect = el.getBoundingClientRect();
    if (rect.width < 6 || rect.height < 6 || rect.bottom < 0 || rect.top > vh * 1.4) continue;
    const cs = styleOf(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.15) continue;

    const ownBg = parseCssColor(cs.backgroundColor);
    const ownBgHex = blendRgbaOver(ownBg, pageBg);

    // 跳过顶部促销横幅（双 11 倒计时条之类）
    const promoStrip = rect.top < 64 && rect.height < 64 && rect.width > vw * 0.85 &&
      (cs.backgroundImage.indexOf('gradient') >= 0 ||
        (saturationOf(ownBgHex || pageBg) > 0.45 && chromaOf(ownBgHex || pageBg) > 60));
    if (promoStrip) continue;

    if (bgPattern === 'none' && cs.backgroundImage && cs.backgroundImage.indexOf('radial-gradient') >= 0 &&
      rect.width > vw * 0.5 && rect.height > 200) {
      const size = parseInt(cs.backgroundSize, 10);
      bgPattern = !isNaN(size) && size <= 36 ? 'dots' : 'glow';
    }

    // 左侧边栏：贴左边、宽度 150 到 310、高度过半视口
    if (!hasLeftSidebar && rect.left <= 30 && rect.width >= 150 && rect.width <= 310 && rect.height >= vh * 0.55) {
      const cls = String(el.className || '').toLowerCase();
      const looksLikeSidebar = el.tagName === 'ASIDE' || el.tagName === 'NAV' ||
        cls.indexOf('side') >= 0 || cls.indexOf('menu') >= 0 || cls.indexOf('nav') >= 0;
      if (looksLikeSidebar) {
        hasLeftSidebar = true;
        sidebarBg = effectiveBg(el);
        sidebarWidth = Math.round(rect.width);
      }
    }

    // 顶部导航高度：贴顶、够宽、高度合理的 header / nav
    if (topNavHeight === 0 && (el.tagName === 'HEADER' || el.tagName === 'NAV' || el.getAttribute('role') === 'banner')) {
      if (rect.top <= 8 && rect.width >= vw * 0.55 && rect.height >= 36 && rect.height <= 160) {
        topNavHeight = Math.round(rect.height);
      }
    }

    // H1 标题字号、字距与是否衬线
    if (el.tagName === 'H1' || (el.tagName === 'H2' && parseFloat(cs.fontSize) >= 28)) {
      const size = parseFloat(cs.fontSize) || 0;
      if (size > maxH1Size) {
        maxH1Size = size;
        const tracking = parseFloat(cs.letterSpacing);
        h1Tracking = isNaN(tracking) ? 0 : tracking / Math.max(1, size);
        const family = String(cs.fontFamily || '').toLowerCase();
        h1Serif = family.indexOf('serif') >= 0 && family.indexOf('sans-serif') < 0;
      }
    }

    // 关键：所有前景、边框、表面色都先做真实 Alpha 合成
    const bgHex = effectiveBg(el);
    const fgHex = blendRgbaOver(parseCssColor(cs.color), bgHex) || bgHex;
    const bdHex = blendRgbaOver(parseCssColor(cs.borderTopColor), bgHex);
    const bdW = parseFloat(cs.borderTopWidth) || 0;
    const rad = parseFloat(cs.borderTopLeftRadius) || 0;
    const isBtn = el.tagName === 'BUTTON' || el.getAttribute('role') === 'button' ||
      (el.tagName === 'A' && bgHex !== pageBg && rect.height >= 26 && rect.height <= 56 && rect.width <= 260);
    const isInput = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.getAttribute('role') === 'searchbox';

    if (isBtn && rect.width >= 44 && rect.height >= 24 && rect.height <= 64) {
      if (rad >= 20) add(btnRadMap, '999px', 3);
      else if (rad > 0) add(btnRadMap, Math.round(rad) + 'px', 3);
      if (bgHex && bgHex !== pageBg) {
        if (saturationOf(bgHex) > 0.22 && chromaOf(bgHex) > 26) add(accentMap, bgHex, 120);
        else if (contrastOf(bgHex, pageBg) > 3.5) add(accentMap, bgHex, 40);
      }
      if (fgHex && saturationOf(fgHex) > 0.3 && chromaOf(fgHex) > 30) add(secondAccentMap, fgHex, 45);
    }

    if (!isBtn && !isInput && rect.width >= 140 && rect.width < vw * 0.78 && rect.height >= 64 && rect.height < vh * 0.82) {
      if (bgHex && bgHex !== pageBg && (saturationOf(bgHex) < 0.25 || chromaOf(bgHex) <= 24)) {
        const delta = relativeLuminance(bgHex) - relativeLuminance(pageBg);
        const bonus = (dark && delta > 0.004) || (!dark && delta >= 0) ? 3 : 0.8;
        add(cardBgMap, bgHex, Math.sqrt(rect.width * rect.height) * bonus);
      }
      if (rad >= 2 && rad <= 28) add(cardRadMap, Math.round(rad) + 'px', 2);
      const shadow = String(cs.boxShadow || '');
      if (shadow && shadow !== 'none') {
        shadowLayers += 1;
        if (shadowList.length < 6) shadowList.push(shadow);
      }
    }

    if (fgHex && saturationOf(fgHex) > 0.35 && chromaOf(fgHex) > 34 && contrastOf(fgHex, pageBg) > 1.8) {
      add(secondAccentMap, fgHex, el.tagName === 'A' ? 25 : 15);
    }

    const singleText = el.childNodes.length === 1 && el.firstChild && el.firstChild.nodeType === 3;
    const textLength = singleText ? String(el.textContent || '').trim().length : 0;
    if (fgHex && textLength >= 2 && (saturationOf(fgHex) < 0.25 || chromaOf(fgHex) <= 22)) {
      const ratio = contrastOf(fgHex, bgHex || pageBg);
      if (ratio >= 6.5) add(txtPrimaryMap, fgHex, textLength * 2);
      else if (ratio >= 2.2) add(txtSecondaryMap, fgHex, textLength * 2);
    }

    if (bdHex && bdW >= 0.5 && bdW <= 2.5 && bdHex !== pageBg) {
      const ratio = contrastOf(bdHex, pageBg);
      if (ratio >= 1.06 && ratio <= 3.2) add(borderMap, bdHex, 6);
    }
  }

  const sortKeys = (map) => Object.keys(map).sort((a, b) => map[b] - map[a]);
  const cardBgs = sortKeys(cardBgMap);
  const accents = sortKeys(accentMap);
  const secAccents = sortKeys(secondAccentMap);
  const txtPrimary = sortKeys(txtPrimaryMap);
  const txtSecondary = sortKeys(txtSecondaryMap);
  const borders = sortKeys(borderMap);
  const cardRads = sortKeys(cardRadMap);
  const btnRads = sortKeys(btnRadMap);

  let surface = cardBgs.find((color) => (dark ? relativeLuminance(color) > relativeLuminance(pageBg) + 0.004 : color !== pageBg));
  if (!surface) surface = dark ? mixHex(pageBg, '#FFFFFF', 0.06) : '#FFFFFF';
  const surfaceMuted = dark ? mixHex(surface, '#FFFFFF', 0.06) : mixHex(pageBg, '#000000', 0.04);

  const saturatedPrimary = accents.find((color) => saturationOf(color) > 0.22 && chromaOf(color) > 26) ||
    secAccents.find((color) => saturationOf(color) > 0.3 && chromaOf(color) > 30);
  const primary = saturatedPrimary || accents[0] || (dark ? '#F5F5F5' : '#111827');
  const accentSecondary = secAccents.find((color) => color !== primary && saturationOf(color) > 0.25 && chromaOf(color) > 26) ||
    (dark ? '#22D3EE' : '#10B981');

  const textPrimary = txtPrimary[0] || (dark ? '#F4F4F6' : '#0A0A0A');
  const textSecondary = txtSecondary.find((color) => color !== textPrimary) ||
    (dark ? mixHex(pageBg, '#FFFFFF', 0.55) : '#6B6B6B');
  const border = borders[0] || (dark ? mixHex(pageBg, '#FFFFFF', 0.12) : '#E5E7EB');

  const rMd = cardRads[0] || '10px';
  const rMdNum = parseInt(rMd, 10) || 10;
  const rLg = Math.min(24, Math.max(rMdNum + 2, Math.round(rMdNum * 1.4))) + 'px';
  const buttonRadius = btnRads[0] || rMd;

  let layout = 'sidebar-light';
  if (dark) layout = hasLeftSidebar ? 'sidebar-dark' : 'minimal-dark';
  else if (!hasLeftSidebar) layout = 'topnav-editorial';

  let headingStyle = 'compact-ui';
  if (h1Serif) headingStyle = 'editorial-serif';
  else if (maxH1Size >= 34 || h1Tracking <= -0.02) headingStyle = 'display-bold';

  let surfaceStyle = dark ? 'filled-dark' : (shadowLayers >= 2 ? 'soft-shadow' : 'hairline');
  if (!dark && hasLeftSidebar && rMdNum <= 6) surfaceStyle = 'structured';

  const cleanShadow = shadowList.find((shadow) => shadow.indexOf('rgba(0, 0, 0, 0) 0px 0px 0px 0px') !== 0) ||
    (dark ? '0 8px 24px rgba(0,0,0,0.36)' : '0 1px 3px rgba(0,0,0,0.05)');

  const topColors = [primary, accentSecondary, pageBg, surface, border, textPrimary].filter(
    (color, index, list) => color && list.indexOf(color) === index
  ).slice(0, 6);
  const palette = [primary, pageBg, surface, textPrimary, accentSecondary].filter(
    (color, index, list) => color && list.indexOf(color) === index
  );
  const bodyFontSize = Math.min(16, Math.max(13, parseInt(bodyStyle.fontSize, 10) || 14)) + 'px';
  const darkRatio = dark ? 1 : 0;

  return {
    pageTitle: String(document.title || location.hostname || '网页风格').slice(0, 42),
    sourceURL: location.href,
    background: pageBg,
    surface: surface,
    surfaceMuted: surfaceMuted,
    sidebarBg: sidebarBg || (dark ? mixHex(pageBg, '#000000', 0.25) : surface),
    primary: primary,
    accentSecondary: accentSecondary,
    textPrimary: textPrimary,
    textSecondary: textSecondary,
    border: border,
    fontFamily: bodyStyle.fontFamily || ${JSON.stringify(CJK_SANS)},
    bodyFontSize: bodyFontSize,
    radiusMd: rMd,
    radiusLg: rLg,
    buttonRadius: buttonRadius,
    shadowSample: cleanShadow,
    layout: layout,
    surfaceStyle: surfaceStyle,
    headingStyle: headingStyle,
    bgPattern: bgPattern,
    topColors: topColors,
    palette: palette,
    fonts: [bodyStyle.fontFamily || ${JSON.stringify(CJK_SANS)}].filter((font) => Boolean(font)),
    radii: [rMd, rLg, buttonRadius].filter((value, index, list) => list.indexOf(value) === index),
    sidebarWidth: sidebarWidth,
    topNavHeight: topNavHeight,
    darkRatio: darkRatio,
    viewportWidth: vw,
    viewportHeight: vh,
    platform: vw < 560 ? 'app' : 'web',
    html: document.documentElement ? document.documentElement.outerHTML : ''
  };
})()`

// MARK: 本地 HTML 扫描（hex / rgb() / hsl() / oklch() / :root 自定义属性）

const COLOR_TOKEN_RE = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\)/g
const VAR_RE = /(--[\w-]+)\s*:\s*([^;}{]+)/g
const FONT_FAMILY_RE = /font-family\s*:\s*([^;}]+)/gi
const RADIUS_RE = /border-radius\s*:\s*([^;}]+)/gi
const BG_DECL_RE = /(?:^|[;{}])\s*(background(?:-color)?)\s*:\s*([^;}]+)/gi
const FG_DECL_RE = /(?:^|[;{}])\s*color\s*:\s*([^;}]+)/gi
const SHADOW_RE = /box-shadow\s*:\s*([^;}]+)/gi

function firstColorToken(value: string): string | null {
  const tokens = value.match(COLOR_TOKEN_RE)
  if (!tokens) return null
  for (const token of tokens) {
    const hex = normalizeCssColor(token)
    if (hex) return hex
  }
  return null
}

function allColorTokens(value: string): string[] {
  const tokens = value.match(COLOR_TOKEN_RE) ?? []
  const out: string[] = []
  for (const token of tokens) {
    const hex = normalizeCssColor(token)
    if (hex && !out.includes(hex)) out.push(hex)
  }
  return out
}

export interface LocalHTMLAnalysis {
  title: string
  css: string
  /** 归一化后的颜色，按出现顺序去重 */
  colors: string[]
  /** :root 与 html/body 上声明的自定义属性 */
  vars: Record<string, string>
  fonts: string[]
  radii: string[]
  shadows: string[]
  sample: ExtractedSample
}

/** 扫描本地 HTML：:root 自定义属性、rgb()/hsl()/oklch()、字体栈、圆角，并推断骨架 */
export function analyzeLocalHTML(html: string, fallbackTitle = '本地 HTML'): LocalHTMLAnalysis {
  const source = String(html || '')
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(source)
  const title = (titleMatch?.[1] ?? '').replace(/\s+/g, ' ').trim() || fallbackTitle
  const styleBlocks: string[] = []
  for (const match of source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) styleBlocks.push(match[1])
  for (const match of source.matchAll(/style\s*=\s*"([^"]*)"/gi)) styleBlocks.push(match[1])
  for (const match of source.matchAll(/style\s*=\s*'([^']*)'/gi)) styleBlocks.push(match[1])
  const css = styleBlocks.join('\n')

  const vars: Record<string, string> = {}
  const colors: string[] = []
  const fonts: string[] = []
  const radii: string[] = []
  const shadows: string[] = []

  const pushColor = (hex: string | null): void => {
    if (hex && !colors.includes(hex)) colors.push(hex)
  }

  // 1. 自定义属性（:root 里定义的设计 Token 是最可信的来源）
  for (const match of css.matchAll(VAR_RE)) {
    const name = match[1]
    const value = match[2].trim()
    const color = normalizeCssColor(value)
    if (color) {
      vars[name] = color
      pushColor(color)
      continue
    }
    if (/^['"]?[a-zA-Z\u4e00-\u9fa5]/.test(value) && /sans|serif|mono|Inter|PingFang|YaHei|Roboto|SF/i.test(value)) {
      const stack = value.replace(/["']/g, '').split(',').map((part) => part.trim()).filter(Boolean)
      if (stack.length > 0) {
        vars[name] = stack.join(', ')
        for (const font of stack) if (!fonts.includes(font)) fonts.push(font)
      }
    }
  }

  // 2. 常规声明里的颜色
  for (const match of css.matchAll(BG_DECL_RE)) {
    for (const hex of allColorTokens(match[2])) pushColor(hex)
  }
  for (const match of css.matchAll(FG_DECL_RE)) {
    const hex = firstColorToken(match[1])
    pushColor(hex)
  }
  for (const match of css.matchAll(/border(?:-[\w]+)*-color\s*:\s*([^;}]+)/gi)) {
    for (const hex of allColorTokens(match[1])) pushColor(hex)
  }
  for (const match of css.matchAll(/(?:fill|stroke)\s*:\s*([^;}]+)/gi)) {
    const hex = firstColorToken(match[1])
    pushColor(hex)
  }
  for (const match of css.matchAll(/box-shadow\s*:\s*([^;}]+)/gi)) {
    const value = match[1].trim()
    if (value && value !== 'none' && !shadows.includes(value)) shadows.push(value)
    for (const hex of allColorTokens(value)) pushColor(hex)
  }
  if (colors.length === 0) {
    for (const token of source.matchAll(COLOR_TOKEN_RE)) {
      pushColor(normalizeCssColor(token[0]))
    }
  }

  // 3. 字体栈与圆角
  for (const match of css.matchAll(FONT_FAMILY_RE)) {
    const stack = match[1].replace(/!important/i, '').replace(/["']/g, '').split(',')
    for (const raw of stack) {
      const font = raw.trim()
      if (!font) continue
      if (fonts.includes(font)) continue
      fonts.push(font)
      if (fonts.length >= 8) break
    }
    if (fonts.length >= 8) break
  }
  for (const match of css.matchAll(RADIUS_RE)) {
    for (const raw of match[1].split(/[\s/]+/)) {
      const value = raw.trim()
      if (!/^\d+(?:\.\d+)?(?:px|rem)$/.test(value)) continue
      if (!radii.includes(value)) radii.push(value)
    }
    if (radii.length >= 6) break
  }
  for (const match of source.matchAll(SHADOW_RE)) {
    const value = match[1].trim()
    if (value && value !== 'none' && !shadows.includes(value)) shadows.push(value)
  }
  const fontFamilies = (css.match(FONT_FAMILY_RE) ?? []).length > 0
  if (!fontFamilies && fonts.length === 0) {
    // 没有声明字体时退回中文字体栈，避免 DESIGN.md 缺 CJK 字体被 lint 警告
    fonts.push(...CJK_SANS.replace(/["']/g, '').split(',').map((part) => part.trim()))
  }

  // 变量名常带前缀（--color-primary、--ds-bg），按「等于、以 -名字 结尾」两种方式匹配
  const varColor = (...names: string[]): string | null => {
    const keys = Object.keys(vars)
    for (const name of names) {
      const target = name.toLowerCase()
      const direct = vars['--' + target]
      if (direct) return direct
      const found = keys.find((key) => {
        const clean = key.toLowerCase().replace(/^--/, '')
        return clean === target || clean.endsWith('-' + target)
      })
      if (found) return vars[found]
    }
    return null
  }

  // 4. body 上的底色与文字色最权威，其次才是颜色出现频率
  const bodyBlock = /(?:^|[},])\s*(?:body|html)\s*\{([^}]*)\}/i.exec(css)?.[1] ?? ''
  const bodyBg = firstColorToken(/(?:^|;)\s*background(?:-color)?\s*:\s*([^;}]+)/i.exec(bodyBlock)?.[1] ?? '')
  const bodyFg = firstColorToken(/(?:^|;)\s*color\s*:\s*([^;}]+)/i.exec(bodyBlock)?.[1] ?? '')

  const background =
    varColor('background', 'bg', 'canvas', 'base', 'surface-page') ??
    bodyBg ??
    colors.find((color) => relativeLuminance(color) > 0.65) ??
    colors[0] ??
    '#FFFFFF'
  const dark = isDarkColor(background)
  const surface =
    varColor('surface', 'card', 'panel', 'elevated', 'surface-raised') ??
    colors.find((color) => color !== background && isNeutralColor(color) && Math.abs(relativeLuminance(color) - relativeLuminance(background)) > 0.02) ??
    (dark ? mixHex(background, '#FFFFFF', 0.07) : '#FFFFFF')
  const surfaceMuted = varColor('surface-muted', 'surfaceMuted', 'muted-surface') ??
    (dark ? mixHex(surface, '#FFFFFF', 0.06) : mixHex(background, '#000000', 0.04))

  const accents = colors
    .filter((color) => saturationOf(color) >= 0.25 && chromaOf(color) > 26 && Math.abs(relativeLuminance(color) - relativeLuminance(background)) > 0.1)
    .sort((a, b) => saturationOf(b) - saturationOf(a))
  const primary = varColor('primary', 'accent', 'brand', 'tint') ?? accents[0] ?? (dark ? '#F5F5F5' : '#111827')
  const accentSecondary = varColor('secondary', 'accent-2', 'accent-secondary') ??
    accents.find((color) => color !== primary) ?? (dark ? '#22D3EE' : '#10B981')

  const textPrimary = varColor('text', 'foreground', 'fg', 'ink', 'text-primary') ??
    bodyFg ?? (dark ? '#F4F4F6' : '#0A0A0A')
  const textSecondary = varColor('text-secondary', 'textSecondary', 'muted', 'text-muted') ??
    colors.find((color) => color !== textPrimary && (saturationOf(color) < 0.25 || chromaOf(color) <= 22) && contrastOf(color, background) >= 2.2) ??
    (dark ? mixHex(background, '#FFFFFF', 0.55) : '#6B6B6B')
  const border = varColor('border', 'line', 'divider', 'stroke') ??
    colors.find((color) => {
      const ratio = contrastOf(color, background)
      return ratio >= 1.06 && ratio <= 3.2 && saturationOf(color) < 0.4
    }) ??
    (dark ? mixHex(background, '#FFFFFF', 0.12) : '#E5E7EB')

  const hasSidebarCue = /(?:^|[^\w-])(?:sidebar|aside)\b|--sidebar/i.test(css) || /<aside[\s>]/i.test(source)
  const layout: StyleLayout = dark
    ? hasSidebarCue ? 'sidebar-dark' : 'minimal-dark'
    : hasSidebarCue ? 'sidebar-light' : 'topnav-editorial'

  const radiusValues = radii.map((value) => parseFloat(value)).filter((value) => Number.isFinite(value) && value > 0)
  const radiusMdValue = radiusValues.length > 0 ? Math.max(...radiusValues) : dark ? 12 : 10
  const radiusMd = Math.round(radiusMdValue) + 'px'
  const radiusLg = Math.min(24, Math.max(Math.round(radiusMdValue) + 2, Math.round(radiusMdValue * 1.4))) + 'px'
  const buttonRadiusMatch = /(?:^|[},])\s*(?:button|\.btn|\.button)[^{}]*\{[^}]*?border-radius\s*:\s*(\d+)px/i.exec(css)
  const buttonRadius = buttonRadiusMatch?.[1] ? `${buttonRadiusMatch[1]}px` : radiusMd

  const h1FontSize = /(?:^|[},])\s*(?:h1|\.hero-title|\.display)\s*\{([^}]*)\}/i.exec(css)?.[1] ?? ''
  const h1SizeValue = parseFloat(/font-size\s*:\s*(\d+(?:\.\d+)?)px/i.exec(h1FontSize)?.[1] ?? '0') || 0
  const serifHeading = /h1|h2|display|heading/i.test(css) && /(?:font-family[^;}]*(?:serif|Songti|Playfair|Georgia|Times))/i.test(css)
  const headingStyle: HeadingStyle = serifHeading ? 'editorial-serif' : h1SizeValue >= 30 ? 'display-bold' : 'compact-ui'

  const shadowCount = shadows.length
  let surfaceStyle: SurfaceStyle = dark ? 'filled-dark' : shadowCount >= 2 ? 'soft-shadow' : 'hairline'
  if (!dark && hasSidebarCue && radiusMdValue <= 6) surfaceStyle = 'structured'

  let bgPattern: BgPattern = 'none'
  if (/radial-gradient/i.test(css)) {
    const size = parseInt(/background-size\s*:\s*(\d+)px/i.exec(css)?.[1] ?? '', 10)
    bgPattern = !isNaN(size) && size <= 36 ? 'dots' : 'glow'
  }

  const palette = [primary, background, surface, textPrimary, accentSecondary]
    .filter((color, index, list) => Boolean(color) && list.indexOf(color) === index)
    .slice(0, 5)
  const fontFamily = fonts.includes('PingFang SC') || /PingFang|YaHei|Noto Sans SC|system-ui/i.test(fonts.join(','))
    ? fonts.join(', ')
    : `${fonts.join(', ')}, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`

  const sample: ExtractedSample = {
    pageTitle: title.slice(0, 42),
    background,
    surface,
    surfaceMuted,
    sidebarBg: varColor('sidebar') ?? surface,
    primary,
    accentSecondary,
    textPrimary,
    textSecondary,
    border,
    fontFamily,
    bodyFontSize: '14px',
    radiusMd,
    radiusLg,
    buttonRadius,
    shadowSample: shadows[0] ?? (dark ? '0 8px 24px rgba(0,0,0,0.36)' : '0 1px 3px rgba(0,0,0,0.05)'),
    layout,
    surfaceStyle,
    headingStyle,
    bgPattern,
    topColors: [primary, accentSecondary, background, surface, border, textPrimary].filter(
      (color, index, list) => Boolean(color) && list.indexOf(color) === index
    ).slice(0, 6),
    palette,
    fonts: fonts.slice(0, 6),
    radii: [radiusMd, radiusLg, buttonRadius].filter((value, index, list) => list.indexOf(value) === index),
    sidebarWidth: hasSidebarCue ? 248 : 0,
    topNavHeight: 0,
    darkRatio: dark ? 1 : 0
  }
  return { title, css, colors, vars, fonts, radii, shadows, sample }
}

// MARK: 截图像素采样（量化 + 聚类）

export interface PixelSampleInput {
  width: number
  height: number
  /** RGBA 像素，8 位，非预乘 */
  pixels: Uint8Array
}

export interface PixelCluster {
  hex: string
  share: number
  count: number
}

export interface ScreenshotSample {
  background: string
  surface: string
  surfaceMuted: string
  primary: string
  accentSecondary: string
  textPrimary: string
  textSecondary: string
  border: string
  dark: boolean
  palette: string[]
  clusters: PixelCluster[]
  /** 采样到的像素数 */
  sampled: number
}

const MAX_SAMPLES = 16000
/**
 * 聚类合并阈值：16 级量化（每个通道取高 4 位）后同桶内差异已经不大，这里只合并抗锯齿边缘这类近邻色。
 * 阈值不能大过「纯白与米白」的距离（约 18），否则卡片表面会被并进页面底色。
 */
const CLUSTER_DISTANCE = 14

function distanceSq(a: RGBAValue, b: RGBAValue): number {
  const dr = a.r - b.r
  const dg = a.g - b.g
  const db = a.b - b.b
  return dr * dr + dg * dg + db * db
}

/**
 * 截图像素采样：先把颜色量化到 16 级一档，再按出现次数聚类合并相近色，
 * 得到真实背景、表面、主色、次强调色与文字色。不凭模型记忆猜色。
 */
export function samplePixels(input: PixelSampleInput): ScreenshotSample {
  const width = Math.max(1, Math.round(input.width))
  const height = Math.max(1, Math.round(input.height))
  const pixels = input.pixels
  const total = Math.min(pixels.length / 4, width * height)
  const step = Math.max(1, Math.floor(Math.sqrt((width * height) / MAX_SAMPLES)))

  interface Bucket { key: string; count: number; r: number; g: number; b: number }
  const buckets = new Map<string, Bucket>()
  let sampled = 0
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const offset = (y * width + x) * 4
      if (offset + 3 >= pixels.length) continue
      const alpha = pixels[offset + 3]
      if (alpha < 180) continue
      const r = pixels[offset]
      const g = pixels[offset + 1]
      const b = pixels[offset + 2]
      const key = `${r >> 4}-${g >> 4}-${b >> 4}`
      const bucket = buckets.get(key)
      if (bucket) {
        bucket.count += 1
        bucket.r += r
        bucket.g += g
        bucket.b += b
      } else {
        buckets.set(key, { key, count: 1, r, g, b })
      }
      sampled += 1
    }
  }
  if (sampled === 0) {
    return {
      background: '#F7F8FA',
      surface: '#FFFFFF',
      surfaceMuted: '#F1F2F4',
      primary: '#6366F1',
      accentSecondary: '#10B981',
      textPrimary: '#111827',
      textSecondary: '#646A73',
      border: '#E5E7EB',
      dark: false,
      palette: ['#6366F1', '#F7F8FA', '#FFFFFF', '#111827', '#10B981'],
      clusters: [],
      sampled: 0
    }
  }

  const raw = [...buckets.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 36)
    .map((bucket) => ({
      rgba: { r: bucket.r / bucket.count, g: bucket.g / bucket.count, b: bucket.b / bucket.count, a: 1 },
      count: bucket.count
    }))

  // 聚类：按出现次数从高到低，把相近色并进已有的簇（加权平均）
  const clusters: Array<{ rgba: RGBAValue; count: number }> = []
  for (const entry of raw) {
    const target = clusters.find((cluster) => distanceSq(cluster.rgba, entry.rgba) <= CLUSTER_DISTANCE * CLUSTER_DISTANCE)
    if (!target) {
      clusters.push({ rgba: { ...entry.rgba }, count: entry.count })
      continue
    }
    const nextCount = target.count + entry.count
    target.rgba = {
      r: (target.rgba.r * target.count + entry.rgba.r * entry.count) / nextCount,
      g: (target.rgba.g * target.count + entry.rgba.g * entry.count) / nextCount,
      b: (target.rgba.b * target.count + entry.rgba.b * entry.count) / nextCount,
      a: 1
    }
    target.count = nextCount
  }
  clusters.sort((a, b) => b.count - a.count)

  const entries = clusters.map((cluster) => {
    const hex = rgbToHex(cluster.rgba.r, cluster.rgba.g, cluster.rgba.b)
    return { hex, rgba: cluster.rgba, count: cluster.count, share: cluster.count / sampled }
  })
  const visible = entries.filter((entry) => entry.share >= 0.0008)
  const usable = visible.length > 0 ? visible : entries

  const bgEntry =
    usable.find((entry) => isNeutralColor(entry.hex) && entry.share >= 0.005) ??
    usable.find((entry) => isNeutralColor(entry.hex)) ??
    usable[0]
  const background = bgEntry?.hex ?? '#F7F8FA'
  const dark = isDarkColor(background)
  const bgLum = relativeLuminance(background)

  const surfaceEntry = usable.find((entry) => {
    if (entry.hex === background) return false
    if (!isNeutralColor(entry.hex)) return false
    const lum = relativeLuminance(entry.hex)
    if (Math.abs(lum - bgLum) > 0.35) return false
    return dark ? lum > bgLum + 0.012 : Math.abs(lum - bgLum) > 0.018
  })
  const surface = surfaceEntry?.hex ?? (dark ? mixHex(background, '#FFFFFF', 0.07) : '#FFFFFF')
  const surfaceMuted = dark ? mixHex(surface, '#FFFFFF', 0.07) : mixHex(background, '#000000', 0.04)

  const accents = usable
    .filter((entry) => saturationOf(entry.hex) >= 0.28 && chromaOf(entry.hex) >= 30 && Math.abs(relativeLuminance(entry.hex) - bgLum) > 0.1)
    .sort((a, b) => b.count - a.count)
  const primary = accents[0]?.hex ?? (dark ? '#6366F1' : '#1677FF')
  const primaryHue = hueOf(primary)
  const accentSecondary =
    accents.slice(1).find((entry) => {
      const distance = Math.abs(hueOf(entry.hex) - primaryHue)
      return Math.min(distance, 360 - distance) > 24
    })?.hex ??
    accents[1]?.hex ??
    (dark ? '#22D3EE' : '#10B981')

  const textEntry = usable
    .filter((entry) => entry.hex !== background && (saturationOf(entry.hex) < 0.2 || chromaOf(entry.hex) <= 20) && contrastOf(entry.hex, background) >= 4.5)
    .sort((a, b) => b.count - a.count)[0]
  const textPrimary = textEntry?.hex ?? (dark ? '#F4F5F8' : '#111827')
  const textSecondaryEntry = usable
    .filter((entry) => entry.hex !== background && entry.hex !== textPrimary && (saturationOf(entry.hex) < 0.25 || chromaOf(entry.hex) <= 24))
    .filter((entry) => contrastOf(entry.hex, background) >= 2.2)
    .sort((a, b) => b.count - a.count)[0]
  const textSecondary = textSecondaryEntry?.hex ?? (dark ? mixHex(background, '#FFFFFF', 0.5) : '#646A73')

  const borderEntry = usable.find((entry) => {
    if (entry.hex === background || entry.hex === surface) return false
    if (saturationOf(entry.hex) >= 0.3 && chromaOf(entry.hex) > 30) return false
    const ratio = contrastOf(entry.hex, background)
    return ratio >= 1.06 && ratio <= 2.4
  })
  const border = borderEntry?.hex ?? (dark ? mixHex(background, '#FFFFFF', 0.13) : '#E5E7EB')

  const palette = [primary, background, surface, textPrimary, accentSecondary]
    .filter((color, index, list) => Boolean(color) && list.indexOf(color) === index)
    .slice(0, 5)

  return {
    background,
    surface,
    surfaceMuted,
    primary,
    accentSecondary,
    textPrimary,
    textSecondary,
    border,
    dark,
    palette,
    clusters: usable.slice(0, 12).map((entry) => ({ hex: entry.hex, share: entry.share, count: entry.count })),
    sampled
  }
}

/** 按截图宽高比猜平台：宽小于 560 或高宽比大于 1.5 判 APP */
export function guessPlatformFromImage(width: number, height: number): Platform {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  if (w < 560) return 'app'
  if (h / w > 1.5) return 'app'
  return 'web'
}

/**
 * nativeImage.toBitmap() 的原始位图转成 RGBA。
 * 通道顺序由调用方实测（macOS 与 Windows 上是 BGRA，Linux 可能是 RGBA），
 * 像素为预乘 alpha，这里按 alpha 还原成直通色。
 */
export function bitmapToRgba(
  bitmap: Uint8Array,
  pixelCount: number,
  channelOrder: 'rgba' | 'bgra',
  premultiplied = true
): Uint8Array {
  const out = new Uint8Array(Math.max(0, pixelCount) * 4)
  for (let i = 0; i < pixelCount; i += 1) {
    const offset = i * 4
    if (offset + 3 >= bitmap.length) break
    const first = bitmap[offset]
    const second = bitmap[offset + 1]
    const third = bitmap[offset + 2]
    const alpha = bitmap[offset + 3]
    let r = channelOrder === 'rgba' ? first : third
    let g = second
    let b = channelOrder === 'rgba' ? third : first
    if (premultiplied && alpha > 0 && alpha < 255) {
      const scale = 255 / alpha
      r = Math.min(255, Math.round(r * scale))
      g = Math.min(255, Math.round(g * scale))
      b = Math.min(255, Math.round(b * scale))
    }
    out[offset] = r
    out[offset + 1] = g
    out[offset + 2] = b
    out[offset + 3] = alpha
  }
  return out
}

/** 把截图像素聚类结果拼成和网页采样同构的视觉基因（对齐原生 WebExtractor.sampleImages） */
export function sampleFromScreenshot(input: {
  pixel: ScreenshotSample
  title: string
  platform: Platform
  sourceURL?: string
  width?: number
  height?: number
}): ExtractedSample {
  const { pixel, platform } = input
  const dark = pixel.dark
  const layout: StyleLayout =
    platform === 'miniapp' ? 'miniapp-cards' : platform === 'app' ? (dark ? 'app-media-dark' : 'app-feed') : dark ? 'sidebar-dark' : 'topnav-editorial'
  const radiusMd = platform === 'web' ? '8px' : '10px'
  const radiusLg = platform === 'web' ? '12px' : '14px'
  const buttonRadius = platform === 'web' ? '8px' : '999px'
  return {
    pageTitle: input.title || '截图提炼风格',
    ...(input.sourceURL ? { sourceURL: input.sourceURL } : {}),
    background: pixel.background,
    surface: pixel.surface,
    surfaceMuted: pixel.surfaceMuted,
    sidebarBg: dark ? mixHex(pixel.background, '#000000', 0.18) : pixel.surface,
    primary: pixel.primary,
    accentSecondary: pixel.accentSecondary,
    textPrimary: pixel.textPrimary,
    textSecondary: pixel.textSecondary,
    border: pixel.border,
    fontFamily: CJK_SANS,
    bodyFontSize: '14px',
    radiusMd,
    radiusLg,
    buttonRadius,
    shadowSample: dark ? '0 8px 24px rgba(0,0,0,0.38)' : '0 2px 10px rgba(15,23,42,0.05)',
    layout,
    surfaceStyle: dark ? 'filled-dark' : 'soft-shadow',
    headingStyle: dark ? 'display-bold' : 'compact-ui',
    bgPattern: 'none',
    topColors: [pixel.primary, pixel.accentSecondary, pixel.background, pixel.surface, pixel.border, pixel.textPrimary].filter(
      (color, index, list) => Boolean(color) && list.indexOf(color) === index
    ).slice(0, 6),
    palette: pixel.palette,
    fonts: [CJK_SANS],
    radii: [radiusMd, radiusLg, buttonRadius],
    sidebarWidth: 0,
    topNavHeight: 0,
    darkRatio: dark ? 1 : 0
  }
}

// MARK: 从载荷还原视觉基因

function firstUsableColor(candidates: Array<string | undefined>, fallback: string): string {
  for (const candidate of candidates) {
    const hex = candidate ? normalizeCssColor(candidate) : null
    if (hex) return hex
  }
  return fallback
}

/** 网页载荷（含浏览器插件那条通道）转成完整视觉基因，缺字段时退回原生默认值 */
export function sampleFromWebPayload(payload: ExtractedWebPayload): ExtractedSample {
  const background = firstUsableColor([payload.bg], '#FFFFFF')
  const dark = isDarkColor(background)
  const surface = firstUsableColor([payload.surface], dark ? mixHex(background, '#FFFFFF', 0.06) : '#FFFFFF')
  const primary = firstUsableColor([payload.primary], dark ? '#F5F5F5' : '#111827')
  const textPrimary = firstUsableColor([payload.text], dark ? '#F4F4F6' : '#0A0A0A')
  const textSecondary = firstUsableColor([payload.textSecondary], dark ? mixHex(background, '#FFFFFF', 0.55) : '#6B6B6B')
  const border = firstUsableColor([payload.border], dark ? mixHex(background, '#FFFFFF', 0.12) : '#E5E7EB')
  const accentSecondary = firstUsableColor([payload.accentSecondary], dark ? '#22D3EE' : '#10B981')
  const surfaceMuted = firstUsableColor(
    [payload.surfaceMuted],
    dark ? mixHex(surface, '#FFFFFF', 0.06) : mixHex(background, '#000000', 0.04)
  )
  const sidebarBg = firstUsableColor(
    [payload.sidebarBg],
    dark ? mixHex(background, '#000000', 0.25) : surface
  )
  const radiusMd = payload.radiusMd ?? payload.radii[0] ?? (dark ? '12px' : '10px')
  const radiusLg = payload.radiusLg ?? payload.radii[1] ?? `${Math.min(24, Math.max(parseInt(radiusMd, 10) + 2, Math.round((parseInt(radiusMd, 10) || 10) * 1.4)))}px`
  const buttonRadius = payload.buttonRadius ?? payload.radii[2] ?? radiusMd
  const fonts = (payload.fonts.length > 0 ? payload.fonts : [payload.fontFamily ?? CJK_SANS]).filter(Boolean)
  const palette = (payload.palette.length > 0 ? payload.palette : [primary, background, surface, textPrimary, accentSecondary])
    .map((color) => normalizeCssColor(color))
    .filter((color): color is string => Boolean(color))
    .filter((color, index, list) => list.indexOf(color) === index)
    .slice(0, 5)
  const topColors = (payload.topColors && payload.topColors.length > 0 ? payload.topColors : [primary, accentSecondary, background, surface, border, textPrimary])
    .map((color) => normalizeCssColor(color))
    .filter((color): color is string => Boolean(color))
    .filter((color, index, list) => list.indexOf(color) === index)
    .slice(0, 6)
  const layout: StyleLayout = payload.layout ?? (dark ? 'sidebar-dark' : 'sidebar-light')
  const surfaceStyle: SurfaceStyle = payload.surfaceStyle ?? (dark ? 'filled-dark' : 'structured')
  const headingStyle: HeadingStyle = payload.headingStyle ?? 'compact-ui'
  const bgPattern: BgPattern = payload.bgPattern ?? 'none'
  return {
    pageTitle: payload.title || '网页风格',
    ...(payload.url ? { sourceURL: payload.url } : {}),
    background,
    surface,
    surfaceMuted,
    sidebarBg,
    primary,
    accentSecondary,
    textPrimary,
    textSecondary,
    border,
    fontFamily: payload.fontFamily ?? fonts[0] ?? CJK_SANS,
    bodyFontSize: payload.bodyFontSize ?? '14px',
    radiusMd,
    radiusLg,
    buttonRadius,
    shadowSample: payload.shadowSample ?? (dark ? '0 8px 24px rgba(0,0,0,0.36)' : '0 1px 3px rgba(0,0,0,0.05)'),
    layout,
    surfaceStyle,
    headingStyle,
    bgPattern,
    topColors: topColors.length > 0 ? topColors : [primary, background, surface],
    palette: palette.length >= 3 ? palette : [primary, background, surface, textPrimary, accentSecondary],
    fonts: fonts.length > 0 ? fonts.slice(0, 6) : [CJK_SANS],
    radii: [radiusMd, radiusLg, buttonRadius].filter((value, index, list) => list.indexOf(value) === index),
    sidebarWidth: payload.sidebarWidth ?? 0,
    topNavHeight: payload.topNavHeight ?? 0,
    darkRatio: dark ? 1 : 0
  }
}

// MARK: DESIGN.md 生成（补齐 spacing、components、CJK 字体栈与原生四个章节）

export interface DesignMDBuildInput {
  name: string
  sample: ExtractedSample
  platform: Platform
  sourceUrl?: string
  sourceName?: string
  license?: string
  note?: string
}

function yamlQuote(value: string): string {
  return `"${value.replace(/"/g, "'")}"`
}

/** 保证中文字体栈里有可用的 CJK 回退，同原生 synthesizeDesignMD */
function withCjkFallback(stack: string): string {
  const clean = stack.replace(/"/g, "'").trim()
  if (/pingfang|hiragino|microsoft yahei|noto sans sc|system-ui|songti|simsun/i.test(clean)) return clean
  return `${clean}, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif`
}

/** 正文色对比度不够时抬到 4.5:1 以上，避免生成的卡自带 WCAG 警告 */
function safeTextColor(candidate: string, background: string): string {
  if (contrastOf(candidate, background) >= 4.5) return candidate
  return isDarkColor(background) ? '#F4F5F8' : '#0A0A0A'
}

function safeSecondaryColor(candidate: string, background: string, primary: string): string {
  if (candidate !== primary && contrastOf(candidate, background) >= 2.5) return candidate
  return isDarkColor(background) ? mixHex(background, '#FFFFFF', 0.56) : '#6B6B6B'
}

function safeBorderColor(candidate: string, background: string): string {
  const ratio = contrastOf(candidate, background)
  if (ratio >= 1.06 && ratio <= 3.5) return candidate
  return isDarkColor(background) ? mixHex(background, '#FFFFFF', 0.13) : '#E5E7EB'
}

/** 由真实采样合成 DESIGN.md（结构与原生 BuiltInStyles.buildDesignMD 一致） */
export function buildExtractedDesignMD(input: DesignMDBuildInput): string {
  const sample = input.sample
  const dark = isDarkColor(sample.background)
  const fontSans = withCjkFallback(sample.fontFamily)
  const primaryText = idealTextOn(sample.primary)
  const textPrimary = safeTextColor(sample.textPrimary, sample.background)
  const textSecondary = safeSecondaryColor(sample.textSecondary, sample.background, textPrimary)
  const border = safeBorderColor(sample.border, sample.background)
  const headingFont = sample.headingStyle === 'editorial-serif' ? withCjkFallback(CJK_SERIF) : fontSans
  const bodySize = (() => {
    const size = parseInt(sample.bodyFontSize, 10)
    if (Number.isNaN(size)) return '14px'
    return `${Math.min(16, Math.max(13, size))}px`
  })()
  const spacingMd = input.platform === 'web' ? '16px' : '12px'
  const spacingLg = input.platform === 'web' ? '24px' : '16px'
  const layout = layoutLabel(sample.layout)
  const surfaceStyle = surfaceLabel(sample.surfaceStyle)
  const heading = headingLabel(sample.headingStyle)
  const pattern = bgPatternLabel(sample.bgPattern)
  const sourceLine = input.sourceUrl
    ? `[${sample.pageTitle || input.name}](${input.sourceUrl})（${input.license ?? '自有提炼'}）`
    : `${input.sourceName ?? sample.pageTitle ?? '真实截图采样'}（${input.license ?? '自有提炼'}）`
  const sidebarLine = sample.sidebarWidth > 0 ? `左侧边栏宽度约 \`${sample.sidebarWidth}px\`，` : ''
  const navLine = sample.topNavHeight > 0 ? `顶部导航高度约 \`${sample.topNavHeight}px\`，` : ''
  const atmosphere = dark
    ? `深色创作工作台（${layout}）：底色 \`${sample.background}\` 叠加 \`${sample.surface}\` 容器与低对比描边 \`${border}\`，主按钮采用 \`${sample.primary}\` 配 \`${sample.buttonRadius}\` 圆角。`
    : `清爽现代界面（${layout}）：画布 \`${sample.background}\` 配 \`${sample.surface}\` 卡片与 \`${surfaceStyle}\` 层次，主交互色为 \`${sample.primary}\`，按钮圆角 \`${sample.buttonRadius}\`。`
  const layoutNote = `${layout} · ${surfaceStyle} · ${heading}`
  const doNotRules = [
    `严格使用采样自真实页面的色值（底色 \`${sample.background}\`、容器 \`${sample.surface}\`、边框 \`${border}\`、主色 \`${sample.primary}\`）`,
    `保持原站的布局骨架（${layout}）与按钮圆角（\`${sample.buttonRadius}\`），不要退回通用默认表格模板`
  ]
  if (sample.bgPattern !== 'none') doNotRules.push(`背景纹理保持原站的${pattern}，不要换成纯色或大面积渐变`)
  const rules = doNotRules.map((rule) => `- ${rule}`).join('\n')

  return `---
version: alpha
name: ${yamlQuote(input.name)}
description: ${yamlQuote(
    input.sourceUrl
      ? `从真实页面 ${input.sourceUrl} 提取的设计规范与版式特征。`
      : '从上传截图真实像素与结构提炼的设计规范。'
  )}
colors:
  primary: ${yamlQuote(sample.primary)}
  primaryText: ${yamlQuote(primaryText)}
  secondary: ${yamlQuote(sample.accentSecondary)}
  background: ${yamlQuote(sample.background)}
  surface: ${yamlQuote(sample.surface)}
  surfaceMuted: ${yamlQuote(sample.surfaceMuted)}
  sidebar: ${yamlQuote(sample.sidebarBg)}
  text: ${yamlQuote(textPrimary)}
  textSecondary: ${yamlQuote(textSecondary)}
  border: ${yamlQuote(border)}
  success: ${yamlQuote(dark ? '#22C55E' : '#10B981')}
  warning: ${yamlQuote(dark ? '#F59E0B' : '#D97706')}
  danger: ${yamlQuote(dark ? '#EF4444' : '#DC2626')}
typography:
  h1:
    fontFamily: ${yamlQuote(headingFont)}
    fontSize: ${yamlQuote(sample.headingStyle === 'compact-ui' ? '20px' : '30px')}
    fontWeight: ${yamlQuote(sample.headingStyle === 'display-bold' ? '700' : '600')}
    lineHeight: "1.25"
  h2:
    fontFamily: ${yamlQuote(fontSans)}
    fontSize: "16px"
    fontWeight: ${yamlQuote(sample.headingStyle === 'display-bold' ? '700' : '600')}
    lineHeight: "1.4"
  body:
    fontFamily: ${yamlQuote(fontSans)}
    fontSize: ${yamlQuote(bodySize)}
    fontWeight: "400"
    lineHeight: "1.6"
  caption:
    fontFamily: ${yamlQuote(fontSans)}
    fontSize: "12px"
    fontWeight: "400"
    lineHeight: "1.5"
rounded:
  sm: "4px"
  md: ${yamlQuote(sample.radiusMd)}
  lg: ${yamlQuote(sample.radiusLg)}
spacing:
  sm: "8px"
  md: ${yamlQuote(spacingMd)}
  lg: ${yamlQuote(spacingLg)}
components:
  page:
    layout: ${yamlQuote(sample.layout)}
    headingStyle: ${yamlQuote(sample.headingStyle)}
    bgPattern: ${yamlQuote(sample.bgPattern)}
    sidebarBg: ${yamlQuote(sample.sidebarBg)}
    accentSecondary: ${yamlQuote(sample.accentSecondary)}
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primaryText}"
    borderRadius: ${yamlQuote(sample.buttonRadius)}
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    borderRadius: "{rounded.lg}"
    shadow: ${yamlQuote(sample.shadowSample)}
    style: ${yamlQuote(sample.surfaceStyle)}
---

# ${input.name}

- 目标平台：${platformViewport(input.platform)}
- 设计来源：${sourceLine}
- 主色板：${sample.palette.join(' / ')}
- 字体族：${sample.fonts.join(', ')}
- 圆角：${sample.radii.join(', ')}
${input.note ? `\n## 补充说明\n\n${input.note}\n` : ''}
## 1. 视觉气质与布局骨架

- **目标平台**：${platformViewport(input.platform)}
- **设计来源**：${sourceLine}
- **布局骨架**：${layout}（\`layout: ${sample.layout}\`），${sidebarLine}${navLine}背景纹理为${pattern}
- **表面质感**：${surfaceStyle}（\`style: ${sample.surfaceStyle}\`），按钮圆角 \`${sample.buttonRadius}\`，卡片圆角 \`${sample.radiusLg}\`
- **整体气质**：${atmosphere}
- **版式要点**：${layoutNote}

## 2. 色彩角色与层级规则

- **主色（Primary \`${sample.primary}\`）**：用于主行动按钮、激活状态与核心焦点，按钮文字固定使用 \`${primaryText}\`。次强调色 \`${sample.accentSecondary}\` 用于点缀徽标或次级指标。
- **画布、侧栏与容器**：页面底色 \`${sample.background}\`，侧栏底色 \`${sample.sidebarBg}\`，卡片表面 \`${sample.surface}\`，填充浅层 \`${sample.surfaceMuted}\`，边框使用 \`1px solid ${border}\`。
- **文字与语义色**：主文字 \`${textPrimary}\`，辅助文字 \`${textSecondary}\`，成功 \`${dark ? '#22C55E' : '#10B981'}\`、提醒 \`${dark ? '#F59E0B' : '#D97706'}\`、危险 \`${dark ? '#EF4444' : '#DC2626'}\`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：\`${fontSans}\`，标题性格为「${heading}」。
- **字号与行高**：正文基准 \`${bodySize}\`，多行中文行高保持 \`1.6\`（不少于 1.5）。
- **数字对齐**：所有指标数字、金额、编号、时间列统一启用 \`font-variant-numeric: tabular-nums\`。

## 4. 反 AI 味约束清单（Agent 生成原型必读）

${rules}
- 严禁使用任何 Emoji 充当导航图标、KPI 图标或状态标记，一律使用 \`1.5px\` 线性内联 \`<svg>\`。
- 严格遵循上方 YAML 的精确色值、布局骨架（\`${sample.layout}\`）与按钮圆角（\`${sample.buttonRadius}\`）。
`
}

/** 生成结果自检用：DESIGN.md 的 lint 结果 */
export function lintDesignMD(designMD: string): DesignLintResult {
  return validateDesignMD(designMD)
}

/**
 * 保底模板：生成器出问题时也要写出一份能通过 designlint 的 DESIGN.md。
 * 色值取中性安全值，保证正文对比度与主按钮对比度都不触发警告。
 */
export function buildMinimalDesignMD(name: string): string {
  const safeName = (name || '提炼风格').replace(/"/g, "'")
  return `---
version: alpha
name: "${safeName}"
description: "从真实页面采样得到的基础设计规范。"
colors:
  primary: "#1677FF"
  primaryText: "#FFFFFF"
  secondary: "#10B981"
  background: "#FFFFFF"
  surface: "#FFFFFF"
  surfaceMuted: "#F5F6F8"
  sidebar: "#FFFFFF"
  text: "#1F2329"
  textSecondary: "#646A73"
  border: "#E5E7EB"
  success: "#10B981"
  warning: "#D97706"
  danger: "#DC2626"
typography:
  h1:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif"
    fontSize: "24px"
    fontWeight: "600"
    lineHeight: "1.25"
  body:
    fontFamily: "system-ui, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif"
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
  page:
    layout: "sidebar-light"
    headingStyle: "compact-ui"
    bgPattern: "none"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primaryText}"
    borderRadius: "8px"
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    borderRadius: "{rounded.lg}"
    shadow: "0 1px 3px rgba(15,23,42,0.06)"
    style: "hairline"
---

## 1. 视觉气质与布局骨架

- **布局骨架**：标准侧栏中台（\`layout: sidebar-light\`）
- **表面质感**：1px 极细描边（\`style: hairline\`）

## 2. 色彩角色与层级规则

- **主色**：\`#1677FF\` 用于主行动按钮，容器使用 \`#FFFFFF\`，分隔使用 \`#E5E7EB\`。

## 3. 中文（CJK）排版与数字规范

- **中文字体栈**：系统字体加苹方与微软雅黑回退，正文行高 1.6。

## 4. 反 AI 味约束清单

- 不使用 Emoji 充当图标，不使用紫色渐变堆砌。
`
}

const REQUIRED_SECTION_COPY: Record<string, string> = {
  'section.visual': `## 视觉气质与布局骨架

- 画布、容器与描边按上方 YAML Token 执行，保持原站的布局骨架与留白节奏。
`,
  'section.color': `## 色彩角色与层级规则

- 主色用于主行动按钮与激活状态，容器用 surface，分隔用 border，文字按 text 与 textSecondary 分级。
`,
  'section.cjk': `## 中文（CJK）排版与数字规范

- 中文字体栈回退到 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif，正文行高不少于 1.5。
`,
  'section.antiAi': `## 反 AI 味约束清单

- 不使用 Emoji 充当图标，不使用紫色渐变堆砌，不使用「不是 X，是 Y」句式。
`
}

const FALLBACK_YAML_GROUPS: Record<string, string> = {
  spacing: `spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"`
}

/** 缺什么补什么：章节缺就追加，Token 分组缺就补到 Front Matter 后面 */
export function healDesignMD(designMD: string, findings: Array<{ code?: string; path?: string }>): string {
  let out = designMD
  const codes = new Set(findings.map((finding) => finding.code ?? ''))
  const missingSections = new Set(
    findings.filter((finding) => finding.code === 'section.missing' && finding.path).map((finding) => finding.path as string)
  )

  if (missingSections.size > 0) {
    const block = [...missingSections].map((path) => REQUIRED_SECTION_COPY[path]).filter(Boolean).join('\n')
    if (block) out = `${out.replace(/\s*$/, '')}\n\n${block}`
  }

  for (const group of Object.keys(FALLBACK_YAML_GROUPS)) {
    if (!codes.has('tokenGroup.missing') && !String(out).includes(`\n${group}:`)) continue
    if (new RegExp(`^${group}:`, 'm').test(out)) continue
    const frontEnd = out.indexOf('\n---', 4)
    if (frontEnd > 0) {
      out = out.slice(0, frontEnd) + '\n' + FALLBACK_YAML_GROUPS[group] + out.slice(frontEnd)
    } else {
      out = `${FALLBACK_YAML_GROUPS[group]}\n\n${out}`
    }
  }
  return out
}

/**
 * 落盘前的最后一道关：先用 designlint 自检，errors 不为 0 就把缺失章节补上再查一遍。
 * 仍然不通过时返回保底模板（颜色沿用采样值），保证写出去的卡一定能被校验器读。
 */
export function ensureLintCleanDesignMD(
  designMD: string,
  name: string,
  fallback?: () => string
): { designMD: string; lint: DesignLintResult } {
  let current = designMD
  let lint = validateDesignMD(current)
  for (let i = 0; i < 3 && lint.errors.length > 0; i += 1) {
    const healed = healDesignMD(current, [...lint.errors, ...lint.warnings])
    if (healed === current) break
    current = healed
    lint = validateDesignMD(current)
  }
  if (lint.errors.length > 0 && fallback) {
    const alternate = fallback()
    const alternateLint = validateDesignMD(alternate)
    if (alternateLint.errors.length < lint.errors.length) {
      current = alternate
      lint = alternateLint
    }
  }
  return { designMD: current, lint }
}

// MARK: DESIGN.md 文本改写（重命名、套用元素）

/** 同步修改 DESIGN.md 里的 name 字段与一级标题，其余内容保持原样 */
export function renameDesignMDName(designMD: string, name: string): string {
  const safe = String(name || '').trim().replace(/"/g, "'")
  if (!safe) return designMD
  const lines = String(designMD || '').split('\n')
  let inFront = false
  let frontClosed = false
  let inFence = false
  let nameDone = false
  let h1Done = false
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const trimmed = line.trim()
    // 代码块里的 # 是注释或示例，不能当成标题改
    if (trimmed.startsWith('```')) {
      inFence = !inFence
      continue
    }
    if (inFence) continue
    if (!frontClosed && trimmed === '---') {
      if (!inFront) {
        inFront = true
      } else {
        inFront = false
        frontClosed = true
      }
      continue
    }
    if (inFront && !nameDone && /^name\s*:/.test(trimmed)) {
      lines[i] = `name: "${safe}"`
      nameDone = true
      continue
    }
    if (!h1Done && /^#\s+\S/.test(line)) {
      lines[i] = `# ${safe}`
      h1Done = true
    }
  }
  return lines.join('\n')
}

const ELEMENT_KIND_ALIASES: Record<string, string> = {
  comp: 'component',
  component: 'component',
  palette: 'palette',
  color: 'palette',
  colors: 'palette',
  font: 'font',
  typography: 'font',
  icon: 'icon',
  icons: 'icon',
  motion: 'motion',
  animation: 'motion'
}

export interface ElementSpecInput {
  slug: string
  kind: string
  name: string
  elementMD: string
  summary?: string
}

/** 解析元素表格里的色值角色（主色、辅助色、页面背景、卡片、主文字、次级文字、描边、主色上的文字） */
export function parseElementPalette(markdown: string): MixDesignElement['palette'] {
  const roles: Record<string, string> = {}
  for (const line of String(markdown || '').split('\n')) {
    if (!line.trim().startsWith('|')) continue
    const cells = line.split('|').map((cell) => cell.trim())
    if (cells.length < 4) continue
    const label = cells[1]
    const color = normalizeCssColor((cells[2].match(COLOR_TOKEN_RE) ?? [])[0] ?? '')
    if (!label || !color) continue
    if (/主色/.test(label) && /primary|主色/i.test(label) && !roles.primary) roles.primary = color
    else if (/辅助色|secondary/i.test(label) && !roles.secondary) roles.secondary = color
    else if (/页面背景|background/i.test(label) && !roles.background) roles.background = color
    else if (/卡片|surface/i.test(label) && !roles.surface) roles.surface = color
    else if (/主文字|^text$|text\b/i.test(label) && !roles.text) roles.text = color
    else if (/次级文字|text-secondary|textSecondary/i.test(label) && !roles.textSecondary) roles.textSecondary = color
    else if (/描边|border/i.test(label) && !roles.border) roles.border = color
    else if (/主色上的文字|primaryText/i.test(label) && !roles.primaryText) roles.primaryText = color
  }
  if (!roles.primary || !roles.background || !roles.surface || !roles.text) return null
  return {
    primary: roles.primary,
    secondary: roles.secondary ?? roles.primary,
    background: roles.background,
    surface: roles.surface,
    text: roles.text,
    ...(roles.primaryText ? { primaryText: roles.primaryText } : {}),
    ...(roles.textSecondary ? { textSecondary: roles.textSecondary } : {}),
    ...(roles.border ? { border: roles.border } : {})
  }
}

/** 解析元素字体栈（标题、正文、引入代码） */
export function parseElementFont(markdown: string): MixDesignElement['font'] {
  const heading = /- 标题字体栈[：:]\s*`([^`]+)`/.exec(markdown)?.[1]
  const body = /- 正文字体栈[：:]\s*`([^`]+)`/.exec(markdown)?.[1]
  const importHTML = /- 在 HTML `?<head>`? 中引入[：:]\s*`([^`]+)`/.exec(markdown)?.[1]
  if (!heading && !body) return null
  return {
    heading: heading ?? body ?? '',
    body: body ?? heading ?? '',
    ...(importHTML ? { importHTML } : {})
  }
}

/** ELEMENT.md 转成 stylemix 需要的元素结构 */
export function parseElementSpec(input: ElementSpecInput): MixDesignElement {
  const raw = String(input.elementMD || '')
  const headingMatch = /^#\s+设计元素[：:](.+?)（(配色|字体|图标|动效|组件)）\s*$/m.exec(raw)
  const headingLine = headingMatch?.[0] ?? ''
  const body = headingLine ? raw.slice(raw.indexOf(headingLine) + headingLine.length).trim() : raw.trim()
  const palette = parseElementPalette(raw)
  const font = parseElementFont(raw)
  return {
    slug: input.slug,
    kind: ELEMENT_KIND_ALIASES[input.kind] ?? input.kind,
    name: headingMatch?.[1]?.trim() ?? input.name,
    summary: input.summary ?? '',
    specBody: body,
    palette,
    font
  }
}

/**
 * 把元素写进 DESIGN.md：配色与字体改写 YAML Token，其余写带 spaceproto 标记的章节。
 * 直接复用 stylemix 的 applyToDesignMD，保证与风格混搭同一套写法。
 */
export function applyElementToDesignMD(designMD: string, element: MixDesignElement): string {
  const ref = `element:${element.slug}`
  const init: { palette?: string; font?: string; icons?: string[]; components?: string[]; motions?: string[] } = {}
  if (element.kind === 'palette' || element.palette) init.palette = ref
  if (element.kind === 'font' || element.font) init.font = ref
  if (element.kind === 'icon') init.icons = [ref]
  if (element.kind === 'component') init.components = [ref]
  if (element.kind === 'motion') init.motions = [ref]
  return applyToDesignMD(designMD, createStyleMix(init), [], [element])
}

/** 写给原生版读的 source/dom-tokens.json（字段名与 Swift ExtractedStyleSample 一致） */
export function domTokensJSON(sample: ExtractedSample): string {
  const payload: Record<string, unknown> = {
    pageTitle: sample.pageTitle,
    background: sample.background,
    surface: sample.surface,
    surfaceMuted: sample.surfaceMuted,
    sidebarBg: sample.sidebarBg,
    primary: sample.primary,
    accentSecondary: sample.accentSecondary,
    textPrimary: sample.textPrimary,
    textSecondary: sample.textSecondary,
    border: sample.border,
    fontFamily: sample.fontFamily,
    bodyFontSize: sample.bodyFontSize,
    radiusMd: sample.radiusMd,
    radiusLg: sample.radiusLg,
    buttonRadius: sample.buttonRadius,
    shadowSample: sample.shadowSample,
    layout: sample.layout,
    surfaceStyle: sample.surfaceStyle,
    headingStyle: sample.headingStyle,
    bgPattern: sample.bgPattern,
    topColors: sample.topColors
  }
  if (sample.sourceURL) payload.sourceURL = sample.sourceURL
  return JSON.stringify(payload, null, 2)
}

// MARK: 本地文件提取（同步、只读文件）

export interface LocalFileExtraction {
  kind: 'image' | 'html'
  title: string
  html?: string
  shotDataUrl?: string
  palette: string[]
  fonts: string[]
  /** HTML 已经扫好的视觉基因，store 直接用，不用再解析一遍 */
  sample?: ExtractedSample
  /** 按截图比例猜的平台，接线后可作为默认值（当前调用方传入的 platform 优先） */
  platformGuess?: Platform
}

export function extractFromLocalFile(filePath: string): LocalFileExtraction {
  const ext = path.extname(filePath).toLowerCase()
  const base = path.basename(filePath, ext)
  if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg'
    const b64 = fs.readFileSync(filePath).toString('base64')
    // 真实的像素采样在 store 里用 nativeImage 做（需要主进程），这里只把图带过去
    return { kind: 'image', title: base, shotDataUrl: `data:${mime};base64,${b64}`, palette: [], fonts: [CJK_SANS] }
  }
  const html = fs.readFileSync(filePath, 'utf8')
  const analysis = analyzeLocalHTML(html, base)
  return {
    kind: 'html',
    title: analysis.title,
    html,
    palette: analysis.sample.palette,
    fonts: analysis.sample.fonts,
    sample: analysis.sample
  }
}

// MARK: 网页提取窗口（唯一需要 electron 的部分，用动态 import 保持模块可在 Node 里 import）

interface ElectronApi {
  BrowserWindow: typeof import('electron').BrowserWindow
  WebContentsView: typeof import('electron').WebContentsView
  dialog: typeof import('electron').dialog
  ipcMain: typeof import('electron').ipcMain
}

async function electronApi(): Promise<ElectronApi> {
  return import('electron') as unknown as Promise<ElectronApi>
}

let extractWin: BrowserWindow | null = null
let toolbarView: import('electron').WebContentsView | null = null
let pageView: import('electron').WebContentsView | null = null
let activeCallback: ((payload: ExtractedWebPayload) => void) | null = null
let extractIpcPromise: Promise<void> | null = null

function normalizeUrl(raw: string): string {
  const s = String(raw || '').trim()
  if (!s) return 'https://linear.app/'
  if (/^https?:\/\//i.test(s)) return s
  return 'https://' + s
}

function toolbarHtml(initialUrl: string): string {
  const escaped = initialUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { height: 48px; padding: 0 12px; display: flex; align-items: center; gap: 8px; background: #f9f8f6; border-bottom: 1px solid #e6e3dd; font: 500 12.5px/1 "Segoe UI","Microsoft YaHei","PingFang SC",sans-serif; color: #1f1e1d; user-select: none; }
button { appearance: none; height: 30px; border-radius: 8px; border: 1px solid #e6e3dd; background: #fff; color: #1f1e1d; font: 500 12px/1 inherit; padding: 0 10px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; }
button:hover { background: #f1efeb; }
button:disabled { opacity: 0.4; cursor: default; }
button.primary { background: #1f1e1d; border-color: #1f1e1d; color: #fff; padding: 0 14px; font-weight: 600; }
input { flex: 1; min-width: 120px; height: 30px; border-radius: 8px; border: 1px solid #e6e3dd; background: #fff; padding: 0 10px; font: 400 12px/1 Consolas,"SF Mono",monospace; color: #1f1e1d; outline: none; }
.status { font-size: 11.5px; color: #10a37f; white-space: nowrap; }
</style></head>
<body>
  <button id="back" title="后退">←</button>
  <button id="fwd" title="前进">→</button>
  <button id="reload" title="刷新">↻</button>
  <input id="url" value="${escaped}" placeholder="输入网址后回车..." />
  <button id="go">前往</button>
  <button id="extract" class="primary">提取这一页风格</button>
  <span id="status" class="status"></span>
  <script>
    const { ipcRenderer } = require('electron');
    const urlInput = document.getElementById('url');
    const statusEl = document.getElementById('status');
    const btn = document.getElementById('extract');
    document.getElementById('back').onclick = () => ipcRenderer.send('extract-win:nav', 'back');
    document.getElementById('fwd').onclick = () => ipcRenderer.send('extract-win:nav', 'forward');
    document.getElementById('reload').onclick = () => ipcRenderer.send('extract-win:nav', 'reload');
    const go = () => ipcRenderer.send('extract-win:go', urlInput.value);
    document.getElementById('go').onclick = go;
    urlInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    btn.onclick = async () => {
      btn.disabled = true;
      statusEl.textContent = '采样中…';
      try {
        const ok = await ipcRenderer.invoke('extract-win:run');
        statusEl.textContent = ok ? '已提取风格卡' : '提取失败';
      } catch {
        statusEl.textContent = '提取失败';
      } finally {
        btn.disabled = false;
        setTimeout(() => { statusEl.textContent = ''; }, 2000);
      }
    };
    ipcRenderer.on('extract-win:url', (_e, nextUrl) => {
      if (document.activeElement !== urlInput) urlInput.value = nextUrl;
    });
  </script>
</body></html>`
}

function ensureExtractIpc(): Promise<void> {
  if (extractIpcPromise) return extractIpcPromise
  extractIpcPromise = registerExtractIpc()
  return extractIpcPromise
}

async function registerExtractIpc(): Promise<void> {
  const { ipcMain } = await electronApi()

  ipcMain.on('extract-win:nav', (_e, action: string) => {
    if (!pageView) return
    const wc = pageView.webContents
    if (action === 'back' && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack()
    else if (action === 'forward' && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward()
    else if (action === 'reload') wc.reload()
  })

  ipcMain.on('extract-win:go', (_e, rawUrl: string) => {
    if (!pageView) return
    void pageView.webContents.loadURL(normalizeUrl(rawUrl))
  })

  ipcMain.handle('extract-win:run', async () => {
    if (!pageView || !activeCallback) return false
    const wc = pageView.webContents
    const url = wc.getURL()
    const title = wc.getTitle() || (() => { try { return new URL(url).hostname } catch { return '提取风格' } })()
    const [shotDataUrl, rawSample] = await Promise.all([
      wc.capturePage().then((img) => img.toDataURL()).catch(() => ''),
      wc.executeJavaScript(PAGE_SAMPLER_SCRIPT, true).catch(() => null)
    ])
    if (!rawSample || typeof rawSample !== 'object') return false
    const sample = rawSample as PageSample
    activeCallback({
      title,
      url,
      platform: sample.platform === 'app' ? 'app' : 'web',
      palette: Array.isArray(sample.palette) && sample.palette.length > 0 ? sample.palette : ['#1F1E1D', '#FFFFFF'],
      fonts: Array.isArray(sample.fonts) && sample.fonts.length > 0 ? sample.fonts : ['system-ui'],
      radii: Array.isArray(sample.radii) && sample.radii.length > 0 ? sample.radii : ['8px'],
      bg: sample.background || '#FFFFFF',
      surface: sample.surface || '#FFFFFF',
      text: sample.textPrimary || '#1F1E1D',
      textSecondary: sample.textSecondary || '#6E6C66',
      border: sample.border || '#E6E3DD',
      primary: sample.primary || '#1F1E1D',
      html: typeof sample.html === 'string' ? sample.html : '',
      shotDataUrl,
      surfaceMuted: sample.surfaceMuted,
      sidebarBg: sample.sidebarBg,
      accentSecondary: sample.accentSecondary,
      layout: sample.layout,
      surfaceStyle: sample.surfaceStyle,
      headingStyle: sample.headingStyle,
      bgPattern: sample.bgPattern,
      buttonRadius: sample.buttonRadius,
      radiusMd: sample.radiusMd,
      radiusLg: sample.radiusLg,
      shadowSample: sample.shadowSample,
      bodyFontSize: sample.bodyFontSize,
      fontFamily: sample.fontFamily,
      topColors: sample.topColors,
      sidebarWidth: sample.sidebarWidth,
      topNavHeight: sample.topNavHeight
    })
    return true
  })
}

export async function openStyleExtractBrowser(
  parent: BrowserWindow | null,
  initialUrl: string,
  onExtracted: (payload: ExtractedWebPayload) => void
): Promise<void> {
  const { BrowserWindow, WebContentsView } = await electronApi()
  await ensureExtractIpc()
  activeCallback = onExtracted
  const targetUrl = normalizeUrl(initialUrl)

  if (extractWin && !extractWin.isDestroyed() && pageView) {
    extractWin.focus()
    void pageView.webContents.loadURL(targetUrl)
    return
  }

  extractWin = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 840,
    minHeight: 560,
    parent: parent ?? undefined,
    title: 'SpaceDesign 网页风格提取',
    backgroundColor: '#F9F8F6'
  })

  toolbarView = new WebContentsView({
    webPreferences: { nodeIntegration: true, contextIsolation: false }
  })
  pageView = new WebContentsView({
    webPreferences: { partition: 'persist:fork-browser', sandbox: true, contextIsolation: true }
  })

  extractWin.contentView.addChildView(toolbarView)
  extractWin.contentView.addChildView(pageView)

  const layout = () => {
    if (!extractWin || extractWin.isDestroyed() || !toolbarView || !pageView) return
    const [w, h] = extractWin.getContentSize()
    toolbarView.setBounds({ x: 0, y: 0, width: w, height: 48 })
    pageView.setBounds({ x: 0, y: 48, width: w, height: Math.max(0, h - 48) })
  }
  layout()
  extractWin.on('resize', layout)

  const syncUrl = () => {
    if (!toolbarView || !pageView) return
    toolbarView.webContents.send('extract-win:url', pageView.webContents.getURL())
  }
  pageView.webContents.on('did-navigate', syncUrl)
  pageView.webContents.on('did-navigate-in-page', syncUrl)
  pageView.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) void pageView?.webContents.loadURL(url)
    return { action: 'deny' }
  })

  extractWin.on('closed', () => {
    extractWin = null
    toolbarView = null
    pageView = null
  })

  void toolbarView.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(toolbarHtml(targetUrl)))
  void pageView.webContents.loadURL(targetUrl)
}

export async function pickExtractFile(parent: BrowserWindow | null, kind: 'image' | 'html'): Promise<string | null> {
  const { dialog } = await electronApi()
  const filters = kind === 'image'
    ? [{ name: '截图', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]
    : [{ name: 'HTML 文件', extensions: ['html', 'htm'] }]
  const res = await dialog.showOpenDialog(parent ?? (undefined as unknown as BrowserWindow), {
    title: kind === 'image' ? '选择参考截图提取风格' : '选择本地 HTML 提取风格',
    properties: ['openFile'],
    filters
  })
  if (res.canceled || res.filePaths.length === 0) return null
  return res.filePaths[0]
}
