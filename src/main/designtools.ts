// 设计预览上的两个工具，规则与 macOS 原生版 TextEditing.swift / DesignComments.swift 一致：
// - 改文字：只让纯文字元素可编辑，按「原文 → 新文」写回源文件；同一原文按出现顺序定位；脚本生成的文字找不到就跳过
// - 评论：点元素写评论，存在设计目录的 comments.json（{ "index.html": [评论…] }），复制给 Agent 改，文件改了就清除
// 页面脚本通过 parent.postMessage 把消息发给预览所在的界面（预览是 sd:// 下的 iframe，跨源只能这样通信）。
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import type { DesignComment, TextEdit } from '../shared/types'

function escapeHTML(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function allIndexes(hay: string, needle: string): number[] {
  const out: number[] = []
  if (!needle) return out
  let from = 0
  for (;;) {
    const i = hay.indexOf(needle, from)
    if (i < 0) break
    out.push(i)
    from = i + needle.length
  }
  return out
}

/** 把改动写回源码。从后往前替换，避免前面的替换影响后面的定位 */
export function applyTextEdits(html: string, edits: TextEdit[]): { html: string; applied: number; missed: TextEdit[] } {
  let out = html
  let applied = 0
  const missed: TextEdit[] = []
  const ordered = [...edits].sort((a, b) => a.orig === b.orig ? b.k - a.k : (a.orig < b.orig ? -1 : 1))
  for (const e of ordered) {
    const to = e.orig.trim()
    const tn = e.now.trim()
    const tries: Array<[string, string]> = [
      [e.orig, e.now],
      [escapeHTML(e.orig), escapeHTML(e.now)],
      [to, tn],
      [escapeHTML(to), escapeHTML(tn)]
    ]
    let done = false
    for (const [needle, replacement] of tries) {
      if (!needle) continue
      const found = allIndexes(out, needle)
      if (!found.length) continue
      const at = found[Math.min(e.k, found.length - 1)]
      out = out.slice(0, at) + replacement + out.slice(at + needle.length)
      done = true
      break
    }
    if (done) applied++
    else missed.push(e)
  }
  return { html: out, applied, missed }
}

export function textEditLog(edits: TextEdit[], missed: TextEdit[]): string {
  return edits
    .filter((e) => !missed.includes(e))
    .map((e) => `- 「${e.orig.trim()}」改为「${e.now.trim()}」`)
    .join('\n')
}

// MARK: 评论存储

function commentsFile(dir: string): string { return path.join(dir, 'comments.json') }

function readAllComments(dir: string): Record<string, DesignComment[]> {
  try { return JSON.parse(fs.readFileSync(commentsFile(dir), 'utf8')) ?? {} } catch { return {} }
}

function writeAllComments(dir: string, all: Record<string, DesignComment[]>): void {
  for (const k of Object.keys(all)) if (!all[k]?.length) delete all[k]
  if (!Object.keys(all).length) { fs.rmSync(commentsFile(dir), { force: true }); return }
  fs.writeFileSync(commentsFile(dir), JSON.stringify(all, null, 2))
}

export function listComments(dir: string, page: string): DesignComment[] {
  return readAllComments(dir)[page] ?? []
}

export function addComment(dir: string, page: string, c: Omit<DesignComment, 'id' | 'created'>): DesignComment[] {
  const all = readAllComments(dir)
  const list = all[page] ?? []
  list.push({ ...c, id: crypto.randomUUID().toUpperCase(), created: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z') })
  all[page] = list
  writeAllComments(dir, all)
  return list
}

export function deleteComment(dir: string, page: string, id: string): DesignComment[] {
  const all = readAllComments(dir)
  all[page] = (all[page] ?? []).filter((c) => c.id !== id)
  writeAllComments(dir, all)
  return all[page]
}

export function clearComments(dir: string, page: string): void {
  const all = readAllComments(dir)
  delete all[page]
  writeAllComments(dir, all)
}

export function commentPrompt(title: string, file: string, comments: DesignComment[]): string {
  const lines = comments.map((c, i) => {
    const what = c.snippet ? `<${c.tag}>「${c.snippet}」` : `<${c.tag}>`
    return `${i + 1}. 元素 \`${c.selector}\`（${what}）：${c.text}`
  }).join('\n')
  return `请按下面的评论修改 SpaceDesign 设计「${title}」的这个页面：\`${file}\`

## 评论（共 ${comments.length} 条）
${lines}

要求：
- 直接修改并保存上面这个文件，只改评论提到的地方，其他部分保持不变。
- 选择器找不到时，按括号里的标签和文字找到对应元素。
- 不要改用其他设计 Skill，也不要另存到别的目录。保存后 SpaceDesign 会自动刷新，并清除这些评论。`
}

// MARK: 注入预览的脚本

/** 打开改字模式，返回页面上可改的文字数量；改动通过 { __sd: 'edit', edits } 发回 */
export const EDIT_JS = String.raw`(() => {
  if (window.__sd) return window.__sd.els.length;
  const S = window.__sd = { els: [] };
  const st = document.createElement('style');
  st.textContent = '[data-sd]{outline:1.5px dashed rgba(124,92,255,.45);outline-offset:2px;border-radius:3px;cursor:text;transition:outline-color .12s ease-out,background-color .12s ease-out}' +
    '[data-sd]:hover{outline-color:rgba(124,92,255,.9)}' +
    '[data-sd]:focus{outline:2px solid #7C5CFF;background-color:rgba(124,92,255,.10)}' +
    '[data-sd-changed]{background-color:rgba(255,190,60,.20)}';
  document.head.appendChild(st);
  const skip = new Set(['SCRIPT','STYLE','NOSCRIPT','TEXTAREA','INPUT','SELECT','OPTION','CODE','PRE','TITLE']);
  const counter = new Map();
  document.body.querySelectorAll('*').forEach(el => {
    if (skip.has(el.tagName) || el.closest('svg')) return;
    const kids = Array.from(el.childNodes);
    const hasText = kids.some(n => n.nodeType === 3 && n.textContent.trim());
    const onlyText = kids.every(n => n.nodeType === 3 || (n.nodeType === 1 && n.tagName === 'BR'));
    if (!hasText || !onlyText) return;
    const orig = el.textContent;
    const k = counter.get(orig) || 0;
    counter.set(orig, k + 1);
    el.setAttribute('data-sd', '');
    el.setAttribute('contenteditable', 'plaintext-only');
    el.setAttribute('spellcheck', 'false');
    el.__sdOrig = orig; el.__sdK = k;
    S.els.push(el);
  });
  const report = () => {
    const edits = [];
    S.els.forEach(e => {
      const changed = e.textContent !== e.__sdOrig;
      e.toggleAttribute('data-sd-changed', changed);
      if (changed) edits.push({ orig: e.__sdOrig, now: e.textContent, k: e.__sdK });
    });
    parent.postMessage({ __sd: 'edit', edits }, '*');
  };
  let t;
  document.addEventListener('input', () => { clearTimeout(t); t = setTimeout(report, 120); }, true);
  const block = e => { e.preventDefault(); e.stopPropagation(); };
  ['click', 'submit', 'dblclick', 'change'].forEach(ev => document.addEventListener(ev, block, true));
  document.addEventListener('keydown', e => {
    const inField = e.target.closest && e.target.closest('[data-sd]');
    if (inField && e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
    if (inField && e.key === 'Escape') { e.target.textContent = e.target.__sdOrig; e.target.blur(); report(); }
  }, true);
  return S.els.length;
})()`

/** 评论脚本：注入一次，之后用 window.sdc.render(list, on) 刷新；消息以 { __sd: 'comment', ... } 发回 */
export const COMMENT_JS = String.raw`(function(){
  if (window.sdc) return true;
  const post = m => { try { parent.postMessage(Object.assign({ __sd: 'comment' }, m), '*'); } catch (_) {} };
  const st = document.createElement('style');
  st.textContent = ` + '`' + String.raw`
    .sdc-layer{position:absolute;left:0;top:0;width:0;height:0;z-index:2147483646}
    .sdc-pin{position:absolute;width:24px;height:24px;margin:-12px 0 0 -12px;border-radius:12px 12px 12px 3px;background:#2f6bff;color:#fff;
      font:600 12px/24px -apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;text-align:center;box-shadow:0 3px 10px rgba(0,0,0,.25);cursor:pointer;transition:transform .12s}
    .sdc-pin:hover{transform:scale(1.12)}
    .sdc-hover{position:absolute;pointer-events:none;border:2px solid #2f6bff;border-radius:4px;background:rgba(47,107,255,.06);z-index:2147483645;display:none}
    .sdc-pop{position:absolute;z-index:2147483647;width:260px;background:#fff;color:#1f1e1c;border:1px solid rgba(0,0,0,.1);border-radius:12px;
      box-shadow:0 12px 32px rgba(0,0,0,.18);padding:10px;font:13px/1.5 -apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}
    .sdc-pop textarea{width:100%;box-sizing:border-box;height:72px;border:1px solid rgba(0,0,0,.12);border-radius:8px;padding:7px 8px;font:inherit;resize:none;outline:none}
    .sdc-pop textarea:focus{border-color:#2f6bff}
    .sdc-row{display:flex;justify-content:flex-end;gap:6px;margin-top:8px}
    .sdc-btn{border:0;border-radius:7px;padding:5px 11px;font:500 12px -apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;cursor:pointer;background:rgba(0,0,0,.06);color:#1f1e1c}
    .sdc-btn.main{background:#1f1e1c;color:#fff}
    .sdc-btn.del{background:none;color:#d4483b;margin-right:auto;padding-left:2px}
    .sdc-text{white-space:pre-wrap;word-break:break-word;padding:2px 2px 0}
    html.sdc-on, html.sdc-on *{cursor:crosshair !important}
    html.sdc-on .sdc-pop, html.sdc-on .sdc-pop *{cursor:auto !important}
    html.sdc-on .sdc-pin{cursor:pointer !important}
  ` + '`' + String.raw`;
  document.head.appendChild(st);
  let on = false, list = [], layer = null, hover = null, pop = null;
  const isMac = /Mac/.test(navigator.platform);
  const isOurs = n => n && n.closest && n.closest('.sdc-layer,.sdc-pop,.sdc-hover');
  function ensure() {
    if (layer && layer.isConnected) return;
    layer = document.createElement('div'); layer.className = 'sdc-layer'; document.body.appendChild(layer);
    hover = document.createElement('div'); hover.className = 'sdc-hover'; document.body.appendChild(hover);
  }
  function selectorOf(el) {
    if (el.id && document.querySelectorAll('#' + CSS.escape(el.id)).length === 1) return '#' + CSS.escape(el.id);
    const parts = [];
    while (el && el.nodeType === 1 && el !== document.body && el !== document.documentElement) {
      let i = 1, s = el;
      while ((s = s.previousElementSibling)) if (s.tagName === el.tagName) i++;
      parts.unshift(el.tagName.toLowerCase() + ':nth-of-type(' + i + ')');
      if (el.id && document.querySelectorAll('#' + CSS.escape(el.id)).length === 1) { parts[0] = '#' + CSS.escape(el.id); break; }
      el = el.parentElement;
    }
    return (parts[0] && parts[0][0] === '#' ? '' : 'body > ') + parts.join(' > ');
  }
  function where(c) {
    let el = null; try { el = document.querySelector(c.selector); } catch (_) {}
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + scrollX + r.width * c.rx, y: r.top + scrollY + r.height * c.ry };
  }
  function closePop() { if (pop) { pop.remove(); pop = null; } }
  function popAt(x, y) {
    closePop();
    pop = document.createElement('div'); pop.className = 'sdc-pop';
    document.body.appendChild(pop);
    const maxX = scrollX + document.documentElement.clientWidth - 276;
    pop.style.left = Math.max(scrollX + 8, Math.min(x + 14, maxX)) + 'px';
    pop.style.top = (y + 14) + 'px';
    return pop;
  }
  function render() {
    ensure();
    layer.innerHTML = '';
    list.forEach((c, i) => {
      const p = where(c); if (!p) return;
      const d = document.createElement('div');
      d.className = 'sdc-pin'; d.textContent = i + 1; d.title = c.text;
      d.style.left = p.x + 'px'; d.style.top = p.y + 'px';
      d.addEventListener('click', e => {
        e.preventDefault(); e.stopPropagation();
        const box = popAt(p.x, p.y);
        box.innerHTML = '<div class="sdc-text"></div><div class="sdc-row"><button class="sdc-btn del">删除</button><button class="sdc-btn">关闭</button></div>';
        box.querySelector('.sdc-text').textContent = c.text;
        box.querySelector('.del').onclick = () => { closePop(); post({ type: 'delete', id: c.id }); };
        box.querySelectorAll('.sdc-btn')[1].onclick = closePop;
      });
      layer.appendChild(d);
    });
    document.documentElement.classList.toggle('sdc-on', on);
    if (!on && hover) hover.style.display = 'none';
  }
  function compose(el, e) {
    const r = el.getBoundingClientRect();
    const rx = r.width ? Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) : 0.5;
    const ry = r.height ? Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) : 0.5;
    const box = popAt(e.clientX + scrollX, e.clientY + scrollY);
    box.innerHTML = '<textarea placeholder="写下要怎么改，' + (isMac ? '⌘↩' : 'Ctrl+Enter') + ' 发布"></textarea><div class="sdc-row"><button class="sdc-btn">取消</button><button class="sdc-btn main">评论</button></div>';
    const ta = box.querySelector('textarea');
    const submit = () => {
      const text = ta.value.trim(); if (!text) return;
      const snippet = (el.innerText || el.getAttribute('alt') || el.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      post({ type: 'add', selector: selectorOf(el), tag: el.tagName.toLowerCase(), snippet, rx, ry, text });
      closePop();
    };
    box.querySelector('.main').onclick = submit;
    box.querySelector('.sdc-btn').onclick = closePop;
    ta.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); submit(); }
      if (ev.key === 'Escape') closePop();
    });
    setTimeout(() => ta.focus(), 0);
  }
  ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup'].forEach(t => document.addEventListener(t, e => {
    if (!on || isOurs(e.target)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (t === 'click') { closePop(); compose(e.target, e); }
  }, true));
  document.addEventListener('mousemove', e => {
    if (!on || !hover || pop) return;
    if (isOurs(e.target)) { hover.style.display = 'none'; return; }
    const r = e.target.getBoundingClientRect();
    Object.assign(hover.style, { display: 'block', left: r.left + scrollX + 'px', top: r.top + scrollY + 'px', width: r.width + 'px', height: r.height + 'px' });
  }, true);
  addEventListener('resize', render);
  window.sdc = { render: (l, o) => { list = l || []; on = !!o; if (!on) closePop(); render(); } };
  post({ type: 'ready' });
  return true;
})()`
