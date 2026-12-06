(async () => {
const abs = (u, b) => { try { return new URL(u, b).href; } catch (e) { return u; } };
const fixUrls = (css, b) => css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, q, u) => {
  const t = u.trim();
  return /^(data:|#|blob:|about:)/i.test(t) ? m : 'url("' + abs(t, b) + '")';
});
const ruleText = (rules, base) => {
  let out = '';
  for (const r of Array.from(rules)) {
    if (r.type === 3 && r.styleSheet) {
      let inner = null;
      try { inner = ruleText(r.styleSheet.cssRules, r.styleSheet.href || base); } catch (e) {}
      const media = r.media && r.media.mediaText;
      if (inner != null) out += media ? ('@media ' + media + ' {\n' + inner + '}\n') : inner;
      else out += '@import url("' + abs(r.href, base) + '")' + (media ? ' ' + media : '') + ';\n';
    } else {
      out += r.cssText + '\n';
    }
  }
  return out;
};
const blocks = [];
const pushSheet = async (sheet) => {
  if (sheet.disabled) return;
  const base = sheet.href || location.href;
  const media = sheet.media && sheet.media.mediaText;
  let text = null;
  try { text = ruleText(sheet.cssRules, base); } catch (e) {}
  if (text == null && sheet.href) {
    try { const r = await fetch(sheet.href, { credentials: 'include' }); if (r.ok) text = await r.text(); } catch (e) {}
  }
  if (text == null) {
    if (sheet.href) blocks.push('<link rel="stylesheet" href="' + sheet.href.replace(/"/g, '&quot;') + '"' + (media ? ' media="' + media + '"' : '') + '>');
    return;
  }
  text = fixUrls(text, base).replace(/<\/style/gi, '<\\/style');
  blocks.push('<style' + (media ? ' media="' + media + '"' : '') + '>\n' + text + '</style>');
};
for (const s of Array.from(document.styleSheets)) await pushSheet(s);
for (const s of Array.from(document.adoptedStyleSheets || [])) await pushSheet(s);

const root = document.documentElement;
const clone = root.cloneNode(true);
const origAll = [root, ...root.querySelectorAll('*')];
const cloneAll = [clone, ...clone.querySelectorAll('*')];
const sheetsCSS = (sr) => {
  let css = '';
  for (const s of Array.from(sr.adoptedStyleSheets || [])) { try { css += ruleText(s.cssRules, location.href); } catch (e) {} }
  return css;
};
for (let i = 0; i < origAll.length && i < cloneAll.length; i++) {
  const o = origAll[i], c = cloneAll[i];
  if (o.tagName !== c.tagName) continue;
  const tag = o.tagName;
  if (tag === 'INPUT') {
    if (o.type === 'checkbox' || o.type === 'radio') { if (o.checked) c.setAttribute('checked', ''); else c.removeAttribute('checked'); }
    else if (o.type !== 'password' && o.type !== 'file') c.setAttribute('value', o.value);
  } else if (tag === 'TEXTAREA') {
    c.textContent = o.value;
  } else if (tag === 'SELECT') {
    Array.from(c.options).forEach((op, k) => { if (o.options[k] && o.options[k].selected) op.setAttribute('selected', ''); else op.removeAttribute('selected'); });
  } else if (tag === 'CANVAS') {
    try {
      const img = document.createElement('img');
      img.src = o.toDataURL('image/png');
      img.setAttribute('style', (o.getAttribute('style') || '') + ';width:' + o.clientWidth + 'px;height:' + o.clientHeight + 'px');
      if (o.className) img.className = o.className;
      c.replaceWith(img);
    } catch (e) {}
  } else if (tag === 'IMG') {
    const src = o.currentSrc || o.src;
    if (src) c.setAttribute('src', abs(src, location.href));
    c.removeAttribute('srcset'); c.removeAttribute('sizes'); c.setAttribute('loading', 'eager');
  } else if (tag === 'SOURCE' && o.parentElement && o.parentElement.tagName === 'PICTURE') {
    c.remove();
  } else if (tag === 'VIDEO' || tag === 'AUDIO') {
    c.removeAttribute('autoplay');
    if (o.currentSrc) c.setAttribute('src', o.currentSrc);
  }
  if (o.shadowRoot && o.shadowRoot.mode === 'open' && c.isConnected !== undefined) {
    try {
      const t = document.createElement('template');
      t.setAttribute('shadowrootmode', 'open');
      const css = sheetsCSS(o.shadowRoot);
      t.innerHTML = (css ? '<style>' + fixUrls(css, location.href) + '</style>' : '') + o.shadowRoot.innerHTML;
      c.prepend(t);
    } catch (e) {}
  }
}
clone.querySelectorAll('script,noscript,style,link[rel~="stylesheet"],link[rel="preload"],link[rel="modulepreload"],link[rel="prefetch"],link[rel="dns-prefetch"],link[rel="preconnect"],meta[http-equiv],base').forEach(n => n.remove());
clone.querySelectorAll('*').forEach(n => {
  for (const a of Array.from(n.attributes)) { if (/^on/i.test(a.name)) n.removeAttribute(a.name); }
});
clone.querySelectorAll('[style]').forEach(n => n.setAttribute('style', fixUrls(n.getAttribute('style'), location.href)));
let head = clone.querySelector('head');
if (!head) { head = document.createElement('head'); clone.insertBefore(head, clone.firstChild); }
head.insertAdjacentHTML('beforeend', blocks.join('\n'));
const base = document.createElement('base'); base.href = location.href; head.prepend(base);
const meta = document.createElement('meta'); meta.setAttribute('charset', 'utf-8'); head.prepend(meta);
return '<!DOCTYPE html>\n<!-- spacedesign-origin: ' + location.href.replace(/--/g, '%2D%2D') + ' -->\n' + clone.outerHTML;
})()