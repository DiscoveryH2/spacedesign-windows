// 文档编辑器：把 Markdown 渲染成和 macOS 原生版 MarkdownHTML.page 一样的排版，
// 再加载 public/doc-editor.js（移植过来的块编辑器），放在 iframe 里。
// 通信方式：iframe 里 parent.postMessage，外层监听 message。
import { marked } from 'marked'

/** 比较 Markdown 时忽略首尾空白和换行写法，避免光标跳动 */
export function normalizeMarkdown(value: string): string {
  return String(value ?? '').replace(/\r\n/g, '\n').trim()
}

/** 文档图片的绝对地址：相对路径 assets/x.png 换成 sd://data/docs/<id>/assets/x.png */
export function docAssetBase(docId: string): string {
  return `sd://data/docs/${encodeURIComponent(docId)}/`
}

export function docAssetUrl(docId: string, rel: string): string {
  return docAssetBase(docId) + rel.split('/').filter(Boolean).map((s) => encodeURIComponent(s)).join('/')
}

/** 和渲染层其它地方一样，只保留安全标签和属性；文档里的脚本不执行 */
function sanitizeBodyHtml(raw: string): string {
  const doc = new DOMParser().parseFromString(String(raw ?? ''), 'text/html')
  doc.querySelectorAll('script, iframe, object, embed, style, link, meta, base, form').forEach((el) => el.remove())
  for (const el of doc.body.querySelectorAll('*')) {
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase()
      const value = attr.value.trim()
      if (name.startsWith('on') || name === 'srcdoc') el.removeAttribute(attr.name)
      else if ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(value)) el.removeAttribute(attr.name)
    }
  }
  return doc.body.innerHTML
}

/** Markdown 转 HTML，并把相对路径的图片换成 sd:// 地址 */
function bodyHtml(markdown: string, docId?: string | null): string {
  const html = marked.parse(String(markdown ?? ''), { gfm: true, breaks: false }) as string
  if (!docId) return sanitizeBodyHtml(html)
  const doc = new DOMParser().parseFromString(sanitizeBodyHtml(html), 'text/html')
  for (const im of doc.body.querySelectorAll('img')) {
    const src = (im.getAttribute('src') || '').trim()
    if (!src || /^(https?:|data:|sd:|blob:)/i.test(src)) continue
    const rel = src.replace(/^\.?\//, '').replace(/^\/+/, '')
    if (!rel) continue
    im.setAttribute('src', docAssetBase(docId) + rel.split('/').filter(Boolean).map((s) => encodeURIComponent(s)).join('/'))
  }
  return doc.body.innerHTML
}

function pageCss(dark: boolean): string {
  // 排版照搬原生版 MarkdownHTML.page，字体补 Windows 的回退
  const fg = dark ? '#F5F4EF' : '#1F1E1D'
  const sub = dark ? '#B4B2AA' : '#6E6C66'
  const line = dark ? 'rgba(255,255,255,.10)' : '#E6E3DD'
  const well = dark ? 'rgba(255,255,255,.05)' : '#F4F2EE'
  const bg = dark ? '#2B2A28' : '#FFFFFF'
  const mark = dark ? '#ECEAE5' : '#1F1E1D'
  return `
:root{color-scheme:${dark ? 'dark' : 'light'}}
*{box-sizing:border-box}
html,body{margin:0;min-height:100%}
body{background:${bg};color:${fg};font:14px/1.75 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;-webkit-font-smoothing:antialiased}
main{max-width:760px;margin:0 auto;padding:36px 44px 120px;min-height:100vh;outline:none}
main:focus{outline:none}
::selection{background:rgba(99,102,241,.22)}
img{max-width:100%;height:auto;display:block;margin:12px 0;border-radius:8px;border:1px solid rgba(127,127,127,.22)}
h1{font-size:26px;line-height:1.3;margin:0 0 20px;letter-spacing:-.3px}
h2{font-size:19px;margin:34px 0 10px;padding-top:6px}
h3{font-size:15.5px;margin:24px 0 8px}
h4,h5,h6{font-size:14px;margin:18px 0 6px}
p{margin:8px 0}
ul,ol{padding-left:22px;margin:8px 0}
li{margin:3px 0}
li.sub{margin-left:20px}
li.task{list-style:none;margin-left:-20px}
li.task::before{content:"";display:inline-block;width:12px;height:12px;border:1.5px solid ${sub};border-radius:3px;margin-right:8px;vertical-align:-1px}
li.task.done::before{background:${mark};border-color:${mark}}
li input[type=checkbox]{margin-right:6px}
table{border-collapse:collapse;width:100%;margin:12px 0;font-size:13px}
th,td{border:1px solid ${line};padding:7px 10px;text-align:left;vertical-align:top}
th{background:${well};font-weight:600}
blockquote{margin:10px 0;padding:8px 14px;border-left:3px solid ${line};background:${well};color:${sub};border-radius:0 6px 6px 0}
code{font:12.5px ui-monospace,Menlo,Consolas,monospace;background:${well};padding:1px 5px;border-radius:4px}
pre{background:${well};padding:12px 14px;border-radius:8px;overflow:auto}
pre code{background:none;padding:0}
hr{border:0;border-top:1px solid ${line};margin:24px 0}
a{color:${fg};text-decoration:underline;text-decoration-color:${sub}}
.ph{color:#B7791F;background:rgba(245,194,62,.16);border-radius:4px;padding:0 3px}
`
}

export interface DocEditorPageOptions {
  docId: string
  dark: boolean
}

/** 完整编辑页：srcdoc 直接用这个字符串。脚本走 public/doc-editor.js，避开 CSP 对内联脚本的限制 */
export function buildDocEditorHtml(markdown: string, opts: DocEditorPageOptions): string {
  const base = docAssetBase(opts.docId).replace(/&/g, '&amp;').replace(/"/g, '&quot;')
  return `<!doctype html><html><head><meta charset="utf-8"><style>${pageCss(opts.dark)}</style></head><body data-asset-base="${base}"><main>${bodyHtml(markdown, opts.docId)}</main><script src="doc-editor.js"></script></body></html>`
}

/** 只读预览用的 HTML 片段（模板预览、文档预览），docId 为空时保留相对图片 */
export function renderMarkdownHtml(markdown: string, docId?: string | null): string {
  return bodyHtml(markdown, docId)
}

/** 新建文档自动起名：照搬原生版 ProtoStore.summarizeTitle 规则 */
export function autoDocTitle(scope: string, protoTitle?: string, templateName?: string): string {
  const firstLine = scope.split(/\r?\n/).find((line) => line.trim().length > 0) ?? ''
  let trimmed = firstLine.replace(/#/g, '').trim()
  for (const prefix of ['请帮我', '帮我', '我想要', '我想', '我要', '需要', '做一个', '做个', '设计一个', '设计个', '画一个', '画个', '生成一个', '一个']) {
    if (trimmed.startsWith(prefix)) trimmed = trimmed.slice(prefix.length).trim()
  }
  const chars = [...trimmed]
  const cut = chars.findIndex((ch) => /[\uFF1A:,\uFF0C\u3002.;\uFF1B\uFF08(]/.test(ch))
  if (cut >= 2) trimmed = chars.slice(0, cut).join('')
  const short = [...trimmed].slice(0, 16).join('').replace(/[\uFF1A:,\uFF0C\u3002.;\uFF1B\u3001 ]+$/g, '')
  if (short) return short
  if (protoTitle) return `${protoTitle} ${templateName ?? ''}`.trim()
  return templateName?.trim() || '新文档'
}

/** 从 iframe 发回来的消息 */
export type DocEditorMessage =
  | { source: 'sd-doc'; type: 'edit'; markdown: string }
  | { source: 'sd-doc'; type: 'ready' }
  | { source: 'sd-doc'; type: 'image-request'; token: string; dataUrl: string; name?: string }
