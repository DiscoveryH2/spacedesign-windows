(() => {
  function parseRgba(str) {
    if (!str) return null;
    const m = str.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\/\s]+([\d.]+))?\s*\)/i);
    if (!m) return null;
    return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
  }
  function toHex(r, g, b) {
    const h = n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    return ('#' + h(r) + h(g) + h(b)).toUpperCase();
  }
  function hexToRgb(hex) {
    return { r: parseInt(hex.slice(1,3),16), g: parseInt(hex.slice(3,5),16), b: parseInt(hex.slice(5,7),16) };
  }
  function blendOver(rgba, bgHex) {
    if (!rgba || rgba.a < 0.03) return null;
    const bg = hexToRgb(bgHex);
    const a = Math.min(1, Math.max(0, rgba.a));
    return toHex(rgba.r * a + bg.r * (1 - a), rgba.g * a + bg.g * (1 - a), rgba.b * a + bg.b * (1 - a));
  }
  function lum(hex) {
    const {r,g,b} = hexToRgb(hex);
    const f = c => { c /= 255; return c <= 0.03928 ? c/12.92 : Math.pow((c+0.055)/1.055, 2.4); };
    return 0.2126*f(r) + 0.7152*f(g) + 0.0722*f(b);
  }
  function contrast(a, b) {
    const l1 = lum(a), l2 = lum(b);
    return (Math.max(l1,l2) + 0.05) / (Math.min(l1,l2) + 0.05);
  }
  function sat(hex) {
    const {r,g,b} = hexToRgb(hex);
    const mx = Math.max(r,g,b)/255, mn = Math.min(r,g,b)/255;
    return mx === 0 ? 0 : (mx - mn) / mx;
  }

  // 1. 真实画布底色：依次看 body、html、以及占据视口最大面积的根容器
  const htmlBg = parseRgba(getComputedStyle(document.documentElement).backgroundColor);
  const bodyCS = getComputedStyle(document.body);
  const bodyBg = parseRgba(bodyCS.backgroundColor);
  let pageBg = (bodyBg && bodyBg.a > 0.5) ? toHex(bodyBg.r, bodyBg.g, bodyBg.b)
             : (htmlBg && htmlBg.a > 0.5) ? toHex(htmlBg.r, htmlBg.g, htmlBg.b) : '#FFFFFF';

  const vw = window.innerWidth || 1280, vh = window.innerHeight || 800;
  const all = Array.from(document.querySelectorAll('body *')).slice(0, 900);

  // 寻找大容器覆盖层修正 pageBg（很多 SPA 把底色写在 #app / main 上）
  for (const el of all.slice(0, 80)) {
    const rect = el.getBoundingClientRect();
    if (rect.width >= vw * 0.85 && rect.height >= vh * 0.65 && rect.top <= 120) {
      const c = parseRgba(getComputedStyle(el).backgroundColor);
      if (c && c.a > 0.85) { pageBg = toHex(c.r, c.g, c.b); break; }
    }
  }
  const dark = lum(pageBg) < 0.22;

  const cardBgMap = {}, accentMap = {}, secondAccentMap = {}, txtPrimaryMap = {}, txtSecondaryMap = {};
  const borderMap = {}, cardRadMap = {}, btnRadMap = {}, shadowList = [];
  const add = (m, k, w=1) => { if (k) m[k] = (m[k] || 0) + w; };

  // 2. 侦测左侧边栏与顶部导航、H1 大标题、背景点阵/光晕
  let hasLeftSidebar = false;
  let sidebarBg = null;
  let maxH1Size = 0;
  let h1Tracking = 0;
  let h1Serif = false;
  let bgPattern = 'none';

  const bodyBgImg = bodyCS.backgroundImage || '';
  if (bodyBgImg.includes('radial-gradient')) bgPattern = 'glow';

  for (const el of all) {
    const rect = el.getBoundingClientRect();
    if (rect.width < 6 || rect.height < 6 || rect.bottom < 0 || rect.top > vh * 1.4) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.15) continue;

    // 跳过全宽顶部促销横幅（如双 11 倒计时条）
    const isPromoStrip = rect.top < 64 && rect.height < 64 && rect.width > vw * 0.85 && (cs.backgroundImage.includes('gradient') || sat(blendOver(parseRgba(cs.backgroundColor), pageBg) || pageBg) > 0.45);
    if (isPromoStrip) continue;

    if (bgPattern === 'none' && cs.backgroundImage && cs.backgroundImage.includes('radial-gradient') && rect.width > vw * 0.5 && rect.height > 200) {
      bgPattern = cs.backgroundSize && parseInt(cs.backgroundSize, 10) <= 36 ? 'dots' : 'glow';
    }

    // 左侧边栏检测
    if (!hasLeftSidebar && rect.left <= 30 && rect.width >= 150 && rect.width <= 310 && rect.height >= vh * 0.55) {
      const tag = el.tagName;
      const cls = (el.className || '').toString().toLowerCase();
      if (tag === 'ASIDE' || tag === 'NAV' || cls.includes('side') || cls.includes('menu') || cls.includes('nav')) {
        hasLeftSidebar = true;
        const sbg = blendOver(parseRgba(cs.backgroundColor), pageBg);
        if (sbg) sidebarBg = sbg;
      }
    }

    // H1 标题字号与字距
    if (el.tagName === 'H1' || (el.tagName === 'H2' && parseFloat(cs.fontSize) >= 28)) {
      const fs = parseFloat(cs.fontSize) || 0;
      if (fs > maxH1Size) {
        maxH1Size = fs;
        const ls = parseFloat(cs.letterSpacing);
        h1Tracking = isNaN(ls) ? 0 : ls / Math.max(1, fs);
        const ff = (cs.fontFamily || '').toLowerCase();
        h1Serif = ff.includes('serif') && !ff.includes('sans-serif');
      }
    }

    const bgRGBA = parseRgba(cs.backgroundColor);
    const bgHex = blendOver(bgRGBA, pageBg);
    const fgRGBA = parseRgba(cs.color);
    const fgHex = blendOver(fgRGBA, bgHex || pageBg);
    const bdRGBA = parseRgba(cs.borderTopColor);
    const bdHex = blendOver(bdRGBA, bgHex || pageBg);
    const bdW = parseFloat(cs.borderTopWidth) || 0;
    const rad = parseFloat(cs.borderTopLeftRadius) || 0;
    const tag = el.tagName;
    const isBtn = tag === 'BUTTON' || el.getAttribute('role') === 'button' || (tag === 'A' && bgHex && bgHex !== pageBg && rect.height >= 26 && rect.height <= 56 && rect.width <= 260);
    const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || el.getAttribute('role') === 'searchbox';

    // 按钮圆角 & 按钮主色
    if (isBtn && rect.width >= 44 && rect.height >= 24 && rect.height <= 64) {
      if (rad >= 20) add(btnRadMap, '999px', 3);
      else if (rad > 0) add(btnRadMap, Math.round(rad) + 'px', 3);
      if (bgHex && bgHex !== pageBg) {
        if (sat(bgHex) > 0.22) add(accentMap, bgHex, 120);
        else if (contrast(bgHex, pageBg) > 3.5) add(accentMap, bgHex, 40);
      }
      if (fgHex && sat(fgHex) > 0.30) add(secondAccentMap, fgHex, 45);
    }

    // 卡片容器表面与圆角（排除整页外框）
    if (!isBtn && !isInput && rect.width >= 140 && rect.width < vw * 0.78 && rect.height >= 64 && rect.height < vh * 0.82) {
      if (bgHex && bgHex !== pageBg && sat(bgHex) < 0.25) {
        // 暗色页卡片应比底色略亮，浅色页卡片通常为纯白或与底色明度有差
        const dl = lum(bgHex) - lum(pageBg);
        const bonus = (dark && dl > 0.004) || (!dark && dl >= 0) ? 3.0 : 0.8;
        add(cardBgMap, bgHex, Math.sqrt(rect.width * rect.height) * bonus);
      }
      if (rad >= 2 && rad <= 28) add(cardRadMap, Math.round(rad) + 'px', 2);
      if (cs.boxShadow && cs.boxShadow !== 'none' && !cs.boxShadow.includes('rgba(0, 0, 0, 0) 0px 0px 0px 0px,')) {
        if (shadowList.length < 6) shadowList.push(cs.boxShadow);
      }
    }

    // SVG / 徽标里的彩色点缀（捕捉 LibTV 的青蓝图标或 designmd.ai 的绿框）
    if (fgHex && sat(fgHex) > 0.35 && contrast(fgHex, pageBg) > 1.8) {
      add(secondAccentMap, fgHex, tag === 'A' ? 25 : 15);
    }

    // 文字主色 / 次色（带真实 Alpha 合成！）
    const textLen = (el.childNodes.length === 1 && el.firstChild.nodeType === 3) ? el.textContent.trim().length : 0;
    if (fgHex && textLen >= 2 && sat(fgHex) < 0.25) {
      const cr = contrast(fgHex, bgHex || pageBg);
      if (cr >= 6.5) add(txtPrimaryMap, fgHex, textLen * 2);
      else if (cr >= 2.2) add(txtSecondaryMap, fgHex, textLen * 2);
    }

    // 真实可见边框色（必须经过 Alpha 合成，拒绝把 rgba(255,255,255,0.1) 算成 #FFFFFF）
    if (bdHex && bdW >= 0.5 && bdW <= 2.5 && bdHex !== pageBg) {
      const cr = contrast(bdHex, pageBg);
      if (cr >= 1.06 && cr <= 3.2) add(borderMap, bdHex, 6);
    }
  }

  const sortKeys = m => Object.entries(m).sort((a,b) => b[1] - a[1]).map(e => e[0]);
  const cardBgs = sortKeys(cardBgMap);
  const accents = sortKeys(accentMap);
  const secAccents = sortKeys(secondAccentMap);
  const txtPs = sortKeys(txtPrimaryMap);
  const txtSs = sortKeys(txtSecondaryMap);
  const borders = sortKeys(borderMap);
  const cardRads = sortKeys(cardRadMap);
  const btnRads = sortKeys(btnRadMap);

  // 挑选最真实的卡片表面色
  let surface = cardBgs.find(c => dark ? lum(c) > lum(pageBg) + 0.004 : c !== pageBg) || (dark ? blendOver({r:255,g:255,b:255,a:0.06}, pageBg) : '#FFFFFF');
  const surfaceMuted = dark ? blendOver({r:255,g:255,b:255,a:0.10}, pageBg) : blendOver({r:0,g:0,b:0,a:0.04}, pageBg);

  // 主色与次强调色
  const saturatedPrimary = accents.find(c => sat(c) > 0.22) || secAccents.find(c => sat(c) > 0.30);
  const primary = saturatedPrimary || accents[0] || (dark ? '#F5F5F5' : '#111827');
  const accentSecondary = secAccents.find(c => c !== primary && sat(c) > 0.25) || (dark ? '#22D3EE' : '#10B981');

  const textPrimary = txtPs[0] || (dark ? '#F4F4F6' : '#0A0A0A');
  const textSecondary = txtSs.find(c => c !== textPrimary) || (dark ? blendOver({r:255,g:255,b:255,a:0.55}, pageBg) : '#6B6B6B');
  const border = borders[0] || (dark ? blendOver({r:255,g:255,b:255,a:0.12}, pageBg) : '#E5E7EB');

  const rMd = cardRads[0] || '10px';
  const rMdNum = parseInt(rMd, 10) || 10;
  const rLg = Math.min(24, Math.max(rMdNum + 2, Math.round(rMdNum * 1.4))) + 'px';
  const buttonRadius = btnRads[0] || rMd;

  // 推断真实布局骨架与表面风格
  let layout = 'sidebar-light';
  if (dark) layout = hasLeftSidebar ? 'sidebar-dark' : 'minimal-dark';
  else if (!hasLeftSidebar && maxH1Size >= 32) layout = 'topnav-editorial';
  else if (!hasLeftSidebar) layout = 'topnav-editorial';

  let headingStyle = 'compact-ui';
  if (h1Serif) headingStyle = 'editorial-serif';
  else if (maxH1Size >= 34 || h1Tracking <= -0.02) headingStyle = 'display-bold';

  let surfaceStyle = dark ? 'filled-dark' : (shadowList.length >= 2 ? 'soft-shadow' : 'hairline');
  if (!dark && hasLeftSidebar && rMdNum <= 6) surfaceStyle = 'structured';

  // 清洗阴影：取有效阴影或给干净默认值
  const cleanShadow = shadowList.find(s => !s.startsWith('rgba(0, 0, 0, 0)')) || (dark ? '0 8px 24px rgba(0,0,0,0.36)' : '0 1px 3px rgba(0,0,0,0.05)');

  const topColors = [primary, accentSecondary, pageBg, surface, border, textPrimary].filter((v, i, a) => v && a.indexOf(v) === i).slice(0, 6);

  return JSON.stringify({
    pageTitle: (document.title || location.hostname || '网页风格').slice(0, 42),
    sourceURL: location.href,
    background: pageBg,
    surface: surface,
    surfaceMuted: surfaceMuted,
    sidebarBg: sidebarBg || (dark ? blendOver({r:0,g:0,b:0,a:0.25}, pageBg) : surface),
    primary: primary,
    accentSecondary: accentSecondary,
    textPrimary: textPrimary,
    textSecondary: textSecondary,
    border: border,
    fontFamily: bodyCS.fontFamily || "-apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif",
    bodyFontSize: Math.min(16, Math.max(13, parseInt(bodyCS.fontSize, 10) || 14)) + 'px',
    radiusMd: rMd,
    radiusLg: rLg,
    buttonRadius: buttonRadius,
    shadowSample: cleanShadow,
    layout: layout,
    surfaceStyle: surfaceStyle,
    headingStyle: headingStyle,
    bgPattern: bgPattern,
    topColors: topColors
  });
})();