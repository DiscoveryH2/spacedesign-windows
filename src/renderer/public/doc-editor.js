// 文档块编辑器运行时：移植 macOS 原生版 DocLiveEditor.editorJS 与 DocBlockEditor.js。
// 和原生版的差别只有通信方式：window.webkit.messageHandlers 换成 parent.postMessage，
// 图片从 sdimg:/// 换成 sd://data/docs/<id>/；其余行为保持一致。
// 由 docEditor.ts 通过 <script src="doc-editor.js"> 加载，避免 srcdoc 内联脚本被应用 CSP 拦掉。
;(function () {
  const root = document.querySelector('main') || document.body
  const assetBase = document.body.getAttribute('data-asset-base') || ''
  root.contentEditable = 'true'
  root.spellcheck = false
  root.style.outline = 'none'
  root.style.caretColor = 'currentColor'
  if (!root.innerText.trim()) root.innerHTML = '<p><br></p>'
  let lastRange = null

  function post(type, payload) {
    parent.postMessage(Object.assign({ source: 'sd-doc', type: type }, payload || {}), '*')
  }
  window.sdPost = post

  document.addEventListener('selectionchange', () => {
    const s = window.getSelection()
    if (s.rangeCount && root.contains(s.anchorNode)) lastRange = s.getRangeAt(0).cloneRange()
  })

  const esc = (t) => t.replace(/\u00a0/g, ' ')
  function inline(node) {
    let out = ''
    node.childNodes.forEach((n) => {
      if (n.nodeType === 3) { out += esc(n.textContent); return }
      if (n.nodeType !== 1) return
      const tag = n.tagName
      const inner = inline(n)
      if (tag === 'STRONG' || tag === 'B') out += inner.trim() ? '**' + inner + '**' : inner
      else if (tag === 'EM' || tag === 'I') out += inner.trim() ? '*' + inner + '*' : inner
      else if (tag === 'CODE') out += '`' + n.textContent + '`'
      else if (tag === 'A') out += '[' + inner + '](' + (n.getAttribute('href') || '') + ')'
      else if (tag === 'IMG') out += img(n)
      else if (tag === 'BR') out += '\n'
      else out += inner
    })
    return out
  }
  // 图片地址：sd://data/docs/<id>/assets/x.png 转回 Markdown 里的相对路径；也兼容原生的 sdimg:///
  function relativeSrc(src) {
    return String(src || '')
      .replace(/^sd:\/\/data\/docs\/[^/]+\//, '')
      .replace(/^sdimg:\/\/\//, '')
  }
  function img(n) {
    return '![' + (n.getAttribute('alt') || '截图') + '](' + relativeSrc(n.getAttribute('src')) + ')'
  }
  function block(n, out) {
    if (n.nodeType === 3) { const t = esc(n.textContent).trim(); if (t) out.push(t); return }
    if (n.nodeType !== 1) return
    const tag = n.tagName
    if (/^H[1-6]$/.test(tag)) { out.push('#'.repeat(+tag[1]) + ' ' + inline(n).trim()); return }
    if (tag === 'UL' || tag === 'OL') {
      let i = 1
      // 一个列表的各项连在一起，中间不空行
      const items = [...n.querySelectorAll(':scope > li')].map((li) => (tag === 'OL' ? (i++) + '. ' : '- ') + inline(li).trim())
      if (items.length) out.push(items.join('\n'))
      return
    }
    if (tag === 'BLOCKQUOTE') { inline(n).trim().split('\n').forEach((l) => out.push('> ' + l)); return }
    if (tag === 'PRE') { out.push('```\n' + n.innerText.replace(/\n$/, '') + '\n```'); return }
    if (tag === 'HR') { out.push('---'); return }
    if (tag === 'IMG') { out.push(img(n)); return }
    if (n.classList && n.classList.contains('sd-ui')) return
    if (tag === 'TABLE') {
      const rows = [...n.querySelectorAll('tr')].map((tr) => [...tr.children].map((td) => inline(td).trim().replace(/\|/g, '\\|')))
      if (!rows.length) return
      const lines = rows.map((r) => '| ' + r.join(' | ') + ' |')
      lines.splice(1, 0, '| ' + rows[0].map(() => '---').join(' | ') + ' |')
      out.push(lines.join('\n'))
      return
    }
    if (tag === 'DIV' && [...n.children].some((c) => /^(P|H[1-6]|UL|OL|TABLE|PRE|BLOCKQUOTE|DIV)$/.test(c.tagName))) {
      n.childNodes.forEach((c) => block(c, out)); return
    }
    const t = inline(n).replace(/\n+$/, '')
    if (t.trim()) out.push(t)
  }
  function toMarkdown() {
    const out = []
    root.childNodes.forEach((n) => block(n, out))
    return out.join('\n\n') + '\n'
  }
  let timer = null
  function emit() {
    clearTimeout(timer)
    timer = setTimeout(() => post('edit', { markdown: toMarkdown() }), 450)
  }
  root.addEventListener('input', emit)
  window.sdRoot = root
  window.sdEmit = emit

  // @2x 截图按一半宽度显示，和截图时看到的大小一样
  function fitRetina(im) {
    const m = (im.getAttribute('src') || '').match(/@(\d)x\.(png|jpe?g)$/i)
    if (!m) return
    const apply = () => { if (im.naturalWidth) im.style.width = Math.round(im.naturalWidth / +m[1]) + 'px' }
    if (im.complete) apply(); else im.addEventListener('load', apply, { once: true })
  }
  document.querySelectorAll('img').forEach(fitRetina)
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => {
    if (n.nodeType !== 1) return
    if (n.tagName === 'IMG') fitRetina(n); else n.querySelectorAll && n.querySelectorAll('img').forEach(fitRetina)
  }))).observe(root, { childList: true, subtree: true })

  function imageNode(md) {
    const m = md.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/)
    if (!m) return null
    const p = document.createElement('p')
    const im = document.createElement('img')
    im.alt = m[1] || '截图'
    im.src = /:\/\//.test(m[2]) ? m[2] : assetBase + m[2]
    p.appendChild(im)
    return p
  }
  function placeBlock(node, range) {
    // 插在光标所在段落的后面
    let anchor = range ? range.startContainer : null
    while (anchor && anchor.parentNode !== root) anchor = anchor.parentNode
    if (anchor && anchor !== root) anchor.after(node); else root.appendChild(node)
    const r = document.createRange(); r.setStartAfter(node); r.collapse(true)
    const s = window.getSelection(); s.removeAllRanges(); s.addRange(r)
    lastRange = r.cloneRange()
    emit()
  }
  window.sdInsertMarkdown = function (md) {
    const node = imageNode(md.trim())
    if (node) { placeBlock(node, lastRange); return }
    root.focus()
    document.execCommand('insertText', false, md)
  }

  // 拖拽或粘贴图片：把图片数据交给外层保存到 assets/，再按光标位置插入相对路径
  const imageRanges = new Map()
  function requestImages(files, range) {
    ;[...files].filter((f) => /^image\//.test(f.type)).slice(0, 4).forEach((file) => {
      const token = 'img-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)
      imageRanges.set(token, range ? range.cloneRange() : null)
      const reader = new FileReader()
      reader.onload = () => post('image-request', { token: token, dataUrl: String(reader.result), name: file.name || '截图' })
      reader.readAsDataURL(file)
    })
  }
  function insertImage(token, md) {
    const range = imageRanges.get(token) || lastRange
    imageRanges.delete(token)
    const node = imageNode(md)
    if (node) { placeBlock(node, range); return true }
    return false
  }
  root.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy' })
  root.addEventListener('drop', (e) => {
    const files = e.dataTransfer && e.dataTransfer.files
    if (files && files.length) {
      e.preventDefault()
      requestImages(files, document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null)
      return
    }
    const text = (e.dataTransfer.getData('text/plain') || '').trim()
    const node = imageNode(text)
    if (!node) return
    e.preventDefault()
    const range = document.caretRangeFromPoint(e.clientX, e.clientY)
    placeBlock(node, range)
  })
  root.addEventListener('paste', (e) => {
    const files = e.clipboardData && e.clipboardData.files
    if (!files || !files.length) return
    const s = window.getSelection()
    const range = s.rangeCount ? s.getRangeAt(0).cloneRange() : null
    e.preventDefault()
    requestImages(files, range)
  })

  addEventListener('message', (e) => {
    const d = e.data || {}
    if (d.source !== 'sd-doc-parent') return
    if (d.type === 'insert' && typeof d.markdown === 'string') window.sdInsertMarkdown(d.markdown)
    if (d.type === 'image-insert' && d.token) insertImage(d.token, String(d.markdown || ''))
  })

  post('ready', {})
})()

// MARK: 块编辑（移植 DocBlockEditor.swift 的 js）：左侧把手、拖动排序、块菜单、表格工具条、「/」插入菜单、快捷键
;(function () {
  const root = window.sdRoot, emit = window.sdEmit
  if (!root || root === document.body) return
  const rgb = (getComputedStyle(document.body).color.match(/\d+/g) || [0, 0, 0]).map(Number)
  const dark = rgb[0] + rgb[1] + rgb[2] > 380
  const P = dark
    ? { bg: '#2b2a28', bd: 'rgba(255,255,255,.12)', fg: '#ecebe8', sub: '#9b978f', hov: 'rgba(255,255,255,.08)' }
    : { bg: '#ffffff', bd: 'rgba(0,0,0,.10)', fg: '#1f1e1c', sub: '#8d887f', hov: 'rgba(0,0,0,.05)' }
  const st = document.createElement('style')
  st.textContent = `
    .sd-ui{position:absolute;z-index:50;font:12.5px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;-webkit-user-select:none;user-select:none;color:${P.fg}}
    .sd-handle{display:flex;gap:1px;opacity:0;pointer-events:none;transition:opacity .12s}
    .sd-handle.on{opacity:1;pointer-events:auto}
    .sd-btn{width:20px;height:24px;border-radius:5px;display:flex;align-items:center;justify-content:center;color:${P.sub};cursor:pointer}
    .sd-btn:hover{background:${P.hov};color:${P.fg}}
    .sd-grip{cursor:grab}
    .sd-menu{background:${P.bg};border:1px solid ${P.bd};border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.14);padding:5px;min-width:176px;max-height:340px;overflow:auto}
    .sd-item{display:flex;align-items:center;justify-content:space-between;gap:18px;padding:6px 9px;border-radius:6px;cursor:pointer;white-space:nowrap}
    .sd-item:hover,.sd-item.sel{background:${P.hov}}
    .sd-item kbd{font:11px -apple-system;color:${P.sub}}
    .sd-item.danger{color:#d4483b}
    .sd-sep{height:1px;background:${P.bd};margin:4px 3px}
    .sd-label{padding:6px 9px 3px;color:${P.sub};font-size:11px}
    .sd-line{position:absolute;height:3px;border-radius:2px;background:#4f8cff;z-index:49;pointer-events:none}
    .sd-tbar{display:flex;gap:1px;background:${P.bg};border:1px solid ${P.bd};border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.10);padding:3px}
    .sd-tbar .sd-item{padding:3px 8px;gap:0}
    .sd-dragging{opacity:.3}
  `
  document.head.appendChild(st)

  const GRIP = '<svg width="10" height="14" viewBox="0 0 10 14"><g fill="currentColor"><circle cx="3" cy="3" r="1.3"/><circle cx="7" cy="3" r="1.3"/><circle cx="3" cy="7" r="1.3"/><circle cx="7" cy="7" r="1.3"/><circle cx="3" cy="11" r="1.3"/><circle cx="7" cy="11" r="1.3"/></g></svg>'
  const PLUS = '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M6 1.5v9M1.5 6h9" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>'
  function ui(cls, html) {
    const d = document.createElement('div')
    d.className = 'sd-ui ' + cls; d.contentEditable = 'false'
    if (html) d.innerHTML = html
    document.body.appendChild(d)
    return d
  }
  const handle = ui('sd-handle', `<div class="sd-btn" data-a="plus" title="在下方插入">${PLUS}</div><div class="sd-btn sd-grip" data-a="grip" title="拖动移动，点击打开菜单">${GRIP}</div>`)
  const line = ui('sd-line'); line.style.display = 'none'
  let cur = null, menu = null, tbar = null, slash = null, dragging = null

  // ---------- 工具 ----------
  const changed = () => { emit(); if (cur && cur.isConnected) showHandle(cur); refreshTable() }
  function top(n) { while (n && n.parentNode !== root) n = n.parentNode; return n && n !== root && n.nodeType === 1 ? n : null }
  function caretNode() { const s = getSelection(); return s.rangeCount && root.contains(s.anchorNode) ? s.anchorNode : null }
  function caretBlock() { return top(caretNode()) }
  function place(el, x, y) { el.style.left = Math.round(x + scrollX) + 'px'; el.style.top = Math.round(y + scrollY) + 'px' }
  function caretTo(el, end) {
    const r = document.createRange(); r.selectNodeContents(el); r.collapse(!end)
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); root.focus()
  }
  function emptyP() { const p = document.createElement('p'); p.innerHTML = '<br>'; return p }
  const isText = (b) => /^(P|H[1-6]|UL|OL|BLOCKQUOTE|DIV)$/.test(b.tagName) && !b.querySelector('img,table')
  function blockAtY(y) { for (const b of root.children) { const r = b.getBoundingClientRect(); if (y >= r.top - 6 && y <= r.bottom + 6) return b } return null }

  // ---------- 左侧把手 ----------
  function showHandle(b) {
    cur = b
    const r = b.getBoundingClientRect()
    const lh = parseFloat(getComputedStyle(b).lineHeight) || 24
    const y = (b.tagName === 'TABLE' || b.querySelector('img')) ? r.top : r.top + Math.max(0, (Math.min(lh, r.height) - 24) / 2)
    place(handle, r.left - 46, y)
    handle.classList.add('on')
  }
  function hideHandle() { handle.classList.remove('on') }
  document.addEventListener('mousemove', (e) => {
    if (dragging || menu || slash) return
    if (handle.contains(e.target) || (tbar && tbar.contains(e.target))) return
    const rr = root.getBoundingClientRect()
    if (e.clientX < rr.left - 70 || e.clientX > rr.right + 10) { hideHandle(); return }
    const b = blockAtY(e.clientY)
    if (b) showHandle(b); else hideHandle()
    const t = e.target.closest && e.target.closest('table')
    if (t && root.contains(t)) showTable(t, e.target.closest('td,th'))
  })
  addEventListener('scroll', () => { if (cur && handle.classList.contains('on')) showHandle(cur); refreshTable(); closeMenu(); closeSlash() }, { passive: true })

  // 「+」：下方插一个空段落，直接打开插入菜单
  handle.querySelector('[data-a=plus]').addEventListener('mousedown', (e) => {
    e.preventDefault(); if (!cur) return
    const p = emptyP(); cur.after(p); caretTo(p, false)
    p.innerHTML = '/'; caretTo(p, true); openSlash(p); emit()
  })

  // 「⋮⋮」：拖动排序，单击打开菜单
  const grip = handle.querySelector('[data-a=grip]')
  grip.addEventListener('mousedown', (e) => {
    e.preventDefault(); if (!cur) return
    const b = cur, sx = e.clientX, sy = e.clientY; let moved = false, target = null
    function move(ev) {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return
      if (!moved) { moved = true; dragging = b; b.classList.add('sd-dragging'); document.body.style.cursor = 'grabbing' }
      const list = [...root.children].filter((x) => x !== b)
      target = list.find((x) => { const r = x.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2 }) || null
      const rr = root.getBoundingClientRect()
      let y
      if (target) y = target.getBoundingClientRect().top - 5
      else { const last = list[list.length - 1]; y = last ? last.getBoundingClientRect().bottom + 3 : rr.top }
      line.style.display = 'block'; line.style.width = rr.width - 88 + 'px'; place(line, rr.left + 44, y)
    }
    function up() {
      removeEventListener('mousemove', move); removeEventListener('mouseup', up)
      line.style.display = 'none'; document.body.style.cursor = ''
      if (!moved) { openBlockMenu(b); return }
      b.classList.remove('sd-dragging'); dragging = null
      if (target) target.before(b); else root.appendChild(b)
      changed()
    }
    addEventListener('mousemove', move); addEventListener('mouseup', up)
  })

  // ---------- 菜单 ----------
  function closeMenu() { if (menu) { menu.remove(); menu = null } }
  function buildMenu(items, x, y) {
    closeMenu()
    menu = ui('sd-menu')
    items.forEach((it) => {
      if (it === '-') { menu.appendChild(Object.assign(document.createElement('div'), { className: 'sd-sep' })); return }
      if (it.label) { menu.appendChild(Object.assign(document.createElement('div'), { className: 'sd-label', textContent: it.label })); return }
      const d = document.createElement('div')
      d.className = 'sd-item' + (it.danger ? ' danger' : '')
      d.innerHTML = `<span>${it.t}</span>${it.k ? `<kbd>${it.k}</kbd>` : ''}`
      d.addEventListener('mousedown', (e) => { e.preventDefault(); closeMenu(); it.run() })
      menu.appendChild(d)
    })
    place(menu, x, y)
    const r = menu.getBoundingClientRect()
    if (r.bottom > innerHeight - 8) place(menu, x, Math.max(8, y - r.height - 30))
  }
  document.addEventListener('mousedown', (e) => {
    if (menu && !menu.contains(e.target)) closeMenu()
    if (slash && !slash.el.contains(e.target)) closeSlash()
  })
  const TURN = [['正文', 'P', 'Ctrl+Alt+0'], ['标题 1', 'H1', 'Ctrl+Alt+1'], ['标题 2', 'H2', 'Ctrl+Alt+2'], ['标题 3', 'H3', 'Ctrl+Alt+3'], ['无序列表', 'UL', 'Ctrl+Shift+8'], ['有序列表', 'OL', 'Ctrl+Shift+7'], ['引用', 'BLOCKQUOTE', '']]
  function openBlockMenu(b) {
    const r = grip.getBoundingClientRect()
    const items = [
      { t: '删除', k: '⌫', danger: true, run: () => removeBlock(b) },
      { t: '复制一份', k: 'Ctrl+D', run: () => duplicate(b) },
      { t: '上移', k: 'Ctrl+Shift+↑', run: () => shift(b, -1) },
      { t: '下移', k: 'Ctrl+Shift+↓', run: () => shift(b, 1) }
    ]
    if (isText(b)) {
      items.push('-', { label: '转换为' })
      TURN.forEach(([t, tag, k]) => items.push({ t, k, run: () => { const n = turnInto(b, tag); caretTo(n, true); changed() } }))
    }
    buildMenu(items, r.left, r.bottom + 4)
  }

  // ---------- 块操作 ----------
  function removeBlock(b) {
    const next = b.nextElementSibling || b.previousElementSibling
    b.remove(); hideHandle()
    if (!root.children.length) root.appendChild(emptyP())
    if (next && isText(next)) caretTo(next, true)
    changed()
  }
  function duplicate(b) { const c = b.cloneNode(true); b.after(c); showHandle(c); changed() }
  function shift(b, d) {
    if (d < 0 && b.previousElementSibling) b.previousElementSibling.before(b)
    else if (d > 0 && b.nextElementSibling) b.nextElementSibling.after(b)
    b.scrollIntoView({ block: 'nearest' }); changed()
  }
  function turnInto(b, tag) {
    const parts = (b.tagName === 'UL' || b.tagName === 'OL')
      ? [...b.querySelectorAll(':scope > li')].map((li) => li.innerHTML)
      : [b.innerHTML]
    let n
    if (tag === 'UL' || tag === 'OL') {
      n = document.createElement(tag)
      parts.join('<br>').split(/<br\s*\/?>/i).forEach((h) => { const li = document.createElement('li'); li.innerHTML = h || '<br>'; n.appendChild(li) })
    } else {
      n = document.createElement(tag)
      n.innerHTML = parts.join('<br>') || '<br>'
    }
    b.replaceWith(n)
    return n
  }

  // ---------- 表格 ----------
  let tableOf = null, cellOf = null
  function showTable(t, cell) {
    if (cell) cellOf = cell
    if (!tbar) {
      tbar = ui('sd-tbar')
      ;[['+ 行', addRow], ['+ 列', addCol], ['− 行', delRow], ['− 列', delCol], ['删除表格', () => { const t = tableOf; hideTable(); removeBlock(t) }, true]].forEach(([t, fn, danger]) => {
        const d = document.createElement('div')
        d.className = 'sd-item' + (danger ? ' danger' : ''); d.textContent = t
        d.addEventListener('mousedown', (e) => { e.preventDefault(); fn() })
        tbar.appendChild(d)
      })
    }
    tableOf = t
    tbar.style.display = 'flex'
    const r = t.getBoundingClientRect()
    place(tbar, r.right - tbar.offsetWidth, r.top - tbar.offsetHeight - 6)
  }
  function hideTable() { if (tbar) tbar.style.display = 'none'; tableOf = null }
  function refreshTable() {
    const n = caretNode()
    const cell = n && (n.nodeType === 1 ? n : n.parentNode).closest('td,th')
    if (cell && root.contains(cell)) { showTable(cell.closest('table'), cell); return }
    if (tableOf && tableOf.isConnected && tableOf.matches(':hover')) { showTable(tableOf); return }
    if (!(tbar && tbar.matches(':hover'))) hideTable()
  }
  document.addEventListener('selectionchange', refreshTable)
  document.addEventListener('mouseover', (e) => { if (tableOf && !e.target.closest('table') && !(tbar && tbar.contains(e.target))) refreshTable() })
  const rowsOf = (t) => [...t.querySelectorAll('tr')]
  function colIndex() { return cellOf && tableOf && tableOf.contains(cellOf) ? [...cellOf.parentNode.children].indexOf(cellOf) : -1 }
  function newCell(tag) { const c = document.createElement(tag); c.innerHTML = '<br>'; return c }
  function addRow() {
    const t = tableOf; if (!t) return
    const cols = rowsOf(t)[0].children.length
    const tr = document.createElement('tr')
    for (let i = 0; i < cols; i++) tr.appendChild(newCell('td'))
    const row = cellOf && t.contains(cellOf) ? cellOf.parentNode : null
    let body = t.tBodies[0]; if (!body) { body = document.createElement('tbody'); t.appendChild(body) }
    if (row && row.parentNode.tagName === 'TBODY') row.after(tr); else body.insertBefore(tr, body.firstChild)
    caretTo(tr.firstChild, false); changed()
  }
  function addCol() {
    const t = tableOf; if (!t) return
    const ci = colIndex()
    rowsOf(t).forEach((tr) => {
      const c = newCell(tr.parentNode.tagName === 'THEAD' ? 'th' : 'td')
      const ref = ci >= 0 ? tr.children[ci] : null
      if (ref) ref.after(c); else tr.appendChild(c)
    })
    changed()
  }
  function delRow() {
    const t = tableOf; if (!t || !cellOf || !t.contains(cellOf)) return
    const row = cellOf.parentNode
    if (row.parentNode.tagName === 'THEAD') return // 表头留着
    const next = row.nextElementSibling || row.previousElementSibling
    row.remove(); cellOf = next ? next.children[0] : null
    if (cellOf) caretTo(cellOf, true)
    changed()
  }
  function delCol() {
    const t = tableOf; const ci = colIndex(); if (!t || ci < 0) return
    if (rowsOf(t)[0].children.length <= 1) { removeBlock(t); hideTable(); return }
    rowsOf(t).forEach((tr) => tr.children[ci] && tr.children[ci].remove())
    cellOf = null; changed()
  }
  function makeTable() {
    const t = document.createElement('table')
    t.innerHTML = '<thead><tr><th>列 1</th><th>列 2</th><th>列 3</th></tr></thead><tbody><tr><td><br></td><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td><td><br></td></tr></tbody>'
    return t
  }

  // ---------- 「/」插入菜单 ----------
  const SLASH = [
    ['正文', 'text zw p', 'P'], ['标题 1', 'h1 bt heading', 'H1'], ['标题 2', 'h2 bt heading', 'H2'], ['标题 3', 'h3 bt heading', 'H3'],
    ['无序列表', 'ul list lb', 'UL'], ['有序列表', 'ol list lb', 'OL'], ['引用', 'quote yy', 'BLOCKQUOTE'],
    ['代码块', 'code dm pre', 'CODE'], ['分割线', 'hr divider fgx', 'HR'], ['表格', 'table bg', 'TABLE']
  ]
  function closeSlash() { if (slash) { slash.el.remove(); slash = null } }
  function openSlash(b) {
    closeSlash()
    slash = { el: ui('sd-menu'), block: b, sel: 0, list: SLASH }
    renderSlash()
  }
  function renderSlash() {
    const q = (slash.block.textContent || '').replace(/^\//, '').trim().toLowerCase()
    slash.list = SLASH.filter(([t, k]) => !q || t.toLowerCase().includes(q) || k.includes(q))
    if (!slash.list.length) { closeSlash(); return }
    slash.sel = Math.min(slash.sel, slash.list.length - 1)
    slash.el.innerHTML = '<div class="sd-label">插入</div>'
    slash.list.forEach(([t], i) => {
      const d = document.createElement('div')
      d.className = 'sd-item' + (i === slash.sel ? ' sel' : ''); d.textContent = t
      d.addEventListener('mousedown', (e) => { e.preventDefault(); pickSlash(i) })
      slash.el.appendChild(d)
    })
    const r = slash.block.getBoundingClientRect()
    place(slash.el, r.left, r.bottom + 4)
  }
  function pickSlash(i) {
    const kind = slash.list[i][2], b = slash.block
    closeSlash()
    b.innerHTML = '<br>'
    let focus
    if (kind === 'HR') { const hr = document.createElement('hr'); b.replaceWith(hr); focus = emptyP(); hr.after(focus) }
    else if (kind === 'TABLE') { const t = makeTable(); b.replaceWith(t); const p = emptyP(); t.after(p); focus = t.querySelector('td') }
    else if (kind === 'CODE') { const pre = document.createElement('pre'); pre.innerHTML = '<code><br></code>'; b.replaceWith(pre); focus = pre.firstChild }
    else focus = turnInto(b, kind)
    const f = focus.tagName === 'UL' || focus.tagName === 'OL' ? focus.firstChild : focus
    caretTo(f, false); changed()
  }
  root.addEventListener('input', () => {
    const b = caretBlock()
    if (!b) { closeSlash(); return }
    const txt = b.textContent || ''
    if (b.tagName === 'P' && txt.startsWith('/') && txt.length <= 12) { if (!slash || slash.block !== b) openSlash(b); else renderSlash() }
    else closeSlash()
    refreshTable()
  })

  // ---------- 键盘 ----------
  root.addEventListener('keydown', (e) => {
    // 插入菜单打开时：上下选择、回车确认、Esc 关闭
    if (slash) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); slash.sel = (slash.sel + (e.key === 'ArrowDown' ? 1 : -1) + slash.list.length) % slash.list.length; renderSlash(); return }
      if (e.key === 'Enter') { e.preventDefault(); pickSlash(slash.sel); return }
      if (e.key === 'Escape') { e.preventDefault(); closeSlash(); return }
    }
    const b = caretBlock()
    const mod = e.metaKey || e.ctrlKey
    // Markdown 写法：行首「# 」「- 」「1. 」「> 」
    if (e.key === ' ' && !mod && b && b.tagName === 'P') {
      const t = b.textContent
      const map = { '#': 'H1', '##': 'H2', '###': 'H3', '-': 'UL', '*': 'UL', '1.': 'OL', '>': 'BLOCKQUOTE' }
      if (map[t]) { e.preventDefault(); b.innerHTML = '<br>'; const n = turnInto(b, map[t]); caretTo(n.tagName === 'UL' || n.tagName === 'OL' ? n.firstChild : n, false); changed(); return }
    }
    if (e.key === 'Enter' && !mod && !e.shiftKey && b && b.tagName === 'P') {
      const t = b.textContent.trim()
      if (t === '```') { e.preventDefault(); const pre = document.createElement('pre'); pre.innerHTML = '<code><br></code>'; b.replaceWith(pre); caretTo(pre.firstChild, false); changed(); return }
      if (t === '---') { e.preventDefault(); const hr = document.createElement('hr'); b.replaceWith(hr); const p = emptyP(); hr.after(p); caretTo(p, false); changed(); return }
    }
    // 表格里 Tab 跳格
    if (e.key === 'Tab') {
      const n = caretNode(); const cell = n && (n.nodeType === 1 ? n : n.parentNode).closest('td,th')
      if (cell) {
        e.preventDefault()
        const cells = [...cell.closest('table').querySelectorAll('th,td')]
        const i = cells.indexOf(cell) + (e.shiftKey ? -1 : 1)
        if (i >= cells.length) { tableOf = cell.closest('table'); cellOf = cell; addRow(); return }
        if (i >= 0) caretTo(cells[i], true)
        return
      }
    }
    // 光标在只有图片的段落里按删除：整块删掉
    if ((e.key === 'Backspace' || e.key === 'Delete') && b && b.querySelector('img') && !b.textContent.trim()) { e.preventDefault(); removeBlock(b); return }
    if (!mod) return
    const k = e.key.toLowerCase()
    if (!e.shiftKey && !e.altKey) {
      if (k === 'b') { e.preventDefault(); document.execCommand('bold'); return }
      if (k === 'i') { e.preventDefault(); document.execCommand('italic'); return }
      if (k === 'e') {
        e.preventDefault()
        const s = getSelection(); if (!s.rangeCount || s.isCollapsed) return
        const code = document.createElement('code'); code.textContent = s.toString()
        const r = s.getRangeAt(0); r.deleteContents(); r.insertNode(code); emit(); return
      }
      if (k === 'k') {
        e.preventDefault()
        const s = getSelection(); if (!s.rangeCount || s.isCollapsed) return
        const saved = s.getRangeAt(0).cloneRange()
        const url = prompt('链接地址', 'https://')
        if (url) { s.removeAllRanges(); s.addRange(saved); document.execCommand('createLink', false, url); emit() }
        return
      }
      if (k === 'd' && b) { e.preventDefault(); duplicate(b); return }
    }
    if (e.altKey && !e.shiftKey && b && isText(b) && /^Digit[0-3]$/.test(e.code)) {
      e.preventDefault(); const n = turnInto(b, ['P', 'H1', 'H2', 'H3'][+e.code.slice(-1)]); caretTo(n, true); changed(); return
    }
    if (e.shiftKey && b && isText(b) && (e.code === 'Digit7' || e.code === 'Digit8')) {
      e.preventDefault(); const n = turnInto(b, e.code === 'Digit7' ? 'OL' : 'UL'); caretTo(n.lastChild, true); changed(); return
    }
    if (e.shiftKey && b && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); shift(b, e.key === 'ArrowUp' ? -1 : 1) }
  }, true)
})()
