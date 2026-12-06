(() => {
  const doc = document.documentElement.cloneNode(true);
  doc.querySelectorAll('script,noscript,iframe,template,link[rel="stylesheet"],link[rel="preload"],link[rel="modulepreload"],link[rel="prefetch"],style').forEach(n => n.remove());
  // 超过 8 个的同类元素（长列表、卡片流）只留前 6 个；导航这类短列表不动
  const collapse = (root) => {
    for (const el of Array.from(root.children)) collapse(el);
    const groups = new Map();
    for (const el of Array.from(root.children)) {
      const key = el.tagName + '|' + (el.getAttribute('class') || '');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(el);
    }
    for (const list of groups.values()) {
      if (list.length > 8) {
        list.slice(6).forEach(n => n.remove());
        list[5].after(document.createComment(' 省略 ' + (list.length - 6) + ' 个同类元素 '));
      }
    }
  };
  collapse(doc);
  // 图标只留外框尺寸，去掉路径细节
  doc.querySelectorAll('svg').forEach(n => { if (n.innerHTML.length > 300) n.innerHTML = ''; });
  doc.querySelectorAll('*').forEach(n => {
    for (const a of Array.from(n.attributes)) {
      if (a.name.startsWith('on') || a.name.startsWith('data-v-') || a.name === 'data-reactid') n.removeAttribute(a.name);
    }
  });
  doc.querySelectorAll('[src]').forEach(n => { try { n.setAttribute('src', new URL(n.getAttribute('src'), location.href).href); } catch (e) {} });
  doc.querySelectorAll('a[href]').forEach(n => { try { n.setAttribute('href', new URL(n.getAttribute('href'), location.href).href); } catch (e) {} });
  doc.querySelectorAll('[srcset]').forEach(n => n.removeAttribute('srcset'));
  doc.querySelectorAll('img[src^="data:"]').forEach(n => { if (n.getAttribute('src').length > 4000) n.setAttribute('src', ''); });
  // 只保留瘦身后页面还用得到的 CSS 规则
  const used = (sel) => {
    const s = sel.replace(/::?[a-zA-Z-]+(\([^)]*\))?/g, '').trim();
    if (!s || s === '*') return true;
    return s.split(',').some(p => {
      const q = p.trim();
      if (!q) return false;
      if (/^(html|body|:root)\b/.test(q)) return true;
      try { return !!doc.querySelector(q); } catch (e) { return true; }
    });
  };
  const walk = (rules) => {
    let out = '';
    for (const r of rules) {
      if (r.type === 1) { if (used(r.selectorText)) out += r.cssText.replace(/url\(["']?data:[^)]{2000,}\)/g, 'none') + '\n'; }
      else if (r.type === 5) { if (r.cssText.length < 2000) out += r.cssText + '\n'; }
      else if (r.cssRules) { const inner = walk(r.cssRules); if (inner) out += (r.cssText.split('{')[0]) + '{\n' + inner + '}\n'; }
      else out += r.cssText + '\n';
    }
    return out;
  };
  let css = '';
  for (const sheet of document.styleSheets) {
    try { css += walk(sheet.cssRules); }
    catch (e) { if (sheet.href) css += '@import url("' + sheet.href + '");\n'; }
  }
  // 去掉没被任何地方用到的 CSS 变量（组件库常定义上百个）
  const usedVars = new Set();
  const scan = css + ' ' + Array.from(doc.querySelectorAll('[style]')).map(n => n.getAttribute('style')).join(' ');
  for (const m of scan.matchAll(/var\(\s*(--[\w-]+)/g)) usedVars.add(m[1]);
  css = css.replace(/(^|[;{\s])(--[\w-]+)\s*:[^;{}]*;/g, (all, pre, name) => usedVars.has(name) ? all : pre);
  let head = doc.querySelector('head');
  if (!head) { head = document.createElement('head'); doc.insertBefore(head, doc.firstChild); }
  const style = document.createElement('style'); style.textContent = css; head.appendChild(style);
  const base = document.createElement('base'); base.href = location.href; head.prepend(base);
  const meta = document.createElement('meta'); meta.setAttribute('charset', 'utf-8'); head.prepend(meta);
  return '<!DOCTYPE html>\n<!-- SpaceDesign 页面源码快照：' + location.href + '（脚本已去掉，重复元素已省略，只保留用到的 CSS） -->\n' + doc.outerHTML;
})()