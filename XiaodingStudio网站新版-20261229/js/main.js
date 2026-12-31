/* Xiaoding Studio 页面脚本:主题、语言、导航、reveal、作品弹窗、联系表单。
   主题与首屏语言由 js/boot.js 在 <head> 中先处理,这里负责交互。 */
(function () {
  'use strict';
  var doc = document;
  var root = doc.documentElement;
  var I = window.XD_I18N;
  /* 字典未加载时退化为键名,其余功能照常 */
  var lang = I ? I.detect() : 'zh';

  function $(s, r) { return (r || doc).querySelector(s); }
  function all(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  function tr(k) { return I ? I.t(lang, k) : k; }
  function safeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 存储不可用时静默 */ } }
  function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function safeDel(k) { try { localStorage.removeItem(k); } catch (e) { /* 存储不可用时静默 */ } }
  /* 双花括号占位符(或其 URL 编码形式)视为未配置 */
  function isPlaceholder(v) { return /\{\{|%7B%7B/i.test(v || ''); }

  /* ---------- 状态提示(切换语言时随之重译) ---------- */
  var shown = {}; /* 元素 id -> [key, cls] */
  function say(el, key, cls) {
    if (!el) return;
    shown[el.id] = [key, cls];
    el.textContent = tr(key);
    el.className = 'status ' + cls;
  }
  function resay() {
    Object.keys(shown).forEach(function (id) { var el = doc.getElementById(id); if (el) el.textContent = tr(shown[id][0]); });
  }

  /* ---------- 语言 ---------- */
  function setLang(l) {
    lang = I.set(doc, l);
    refreshModal();
    resay();
    if (typeof syncTheme === 'function') syncTheme();
  }
  if (I) I.apply(doc, lang);
  root.classList.remove('i18n-wait');
  var langBtn = $('#langBtn');
  if (langBtn && I) langBtn.addEventListener('click', function () { setLang(lang === 'zh' ? 'en' : 'zh'); });

  /* ---------- 主题：跟随系统 / 浅色 / 深色 三档 ---------- */
  /* 偏好存 xd-theme：'light' / 'dark' 为手动选择；没有值即跟随系统（旧版只存过 light/dark，直接兼容）。
     按钮依次切换 跟随系统 → 浅色 → 深色，aria-label 与 title 写当前档位；跟随系统时随系统即时切换。 */
  var themeBtn = $('#themeBtn');
  var themeMeta = $('meta[name="theme-color"]');
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var memTheme = null; // 存储不可用时本次会话内记住选择
  function themePref() {
    // 本次会话里点过按钮就以点的为准（存储写不进或删不掉时也能切换）；否则读本地记忆
    var t = memTheme != null ? memTheme : safeGet('xd-theme');
    return t === 'light' || t === 'dark' ? t : 'auto';
  }
  function syncTheme() {
    var pref = themePref();
    var dark = pref === 'auto' ? !!(mq && mq.matches) : pref === 'dark';
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    if (themeMeta) themeMeta.setAttribute('content', dark ? '#0f1013' : '#faf9f6');
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', String(dark));
      themeBtn.setAttribute('data-mode', pref);
      var THEME_KEYS = { auto: 'ctl.theme.auto', light: 'ctl.theme.light', dark: 'ctl.theme.dark' };
      var label = I ? I.t(lang, THEME_KEYS[pref]) : '';
      if (label) { themeBtn.setAttribute('aria-label', label); themeBtn.setAttribute('title', label); }
    }
  }
  syncTheme();
  if (themeBtn) themeBtn.addEventListener('click', function () {
    var next = { auto: 'light', light: 'dark', dark: 'auto' }[themePref()];
    memTheme = next;
    if (next === 'auto') safeDel('xd-theme'); else safeSet('xd-theme', next);
    syncTheme();
  });
  if (mq) { var onSys = function () { if (themePref() === 'auto') syncTheme(); }; if (mq.addEventListener) mq.addEventListener('change', onSys); else if (mq.addListener) mq.addListener(onSys); }

  /* ---------- 移动端菜单 ---------- */
  var menuBtn = $('#menuBtn'), nav = $('#nav');
  function closeMenu(focusBtn) {
    if (!nav.classList.contains('open')) return;
    nav.classList.remove('open');
    menuBtn.setAttribute('aria-expanded', 'false');
    if (focusBtn) menuBtn.focus();
  }
  if (menuBtn && nav) {
    menuBtn.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('a')) closeMenu(false);
    });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !(modal && modal.hasAttribute('open'))) closeMenu(true);
    });
  }

  /* ---------- 滚动 reveal(尊重减少动效) ----------
     只有确认能观察时才开启隐藏(html.reveal-on);首屏内的元素直接显示,避免闪一下。 */
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var items = all('.reveal');
  if (!reduce && 'IntersectionObserver' in window) {
    var vh = window.innerHeight || root.clientHeight || 0;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: 0, rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top < vh && r.bottom > 0) el.classList.add('in'); else io.observe(el);
    });
    root.classList.add('reveal-on');
  } else {
    items.forEach(function (el) { el.classList.add('in'); });
  }

  /* ---------- 作品详情弹窗 ---------- */
  var modal = $('#workModal'), curWork = null, opener = null, restoreFocus = true;
  var native = !!(modal && typeof modal.showModal === 'function');
  function refreshModal() {
    if (!modal || !curWork) return;
    $('#mTitle').textContent = tr('work.' + curWork + '.name');
    $('#mType').textContent = tr('work.' + curWork + '.type');
    $('#mIdea').textContent = tr('work.' + curWork + '.idea');
    $('#mOut').textContent = tr('work.' + curWork + '.out');
  }
  function openWork(n, from) {
    curWork = n;
    opener = from || doc.activeElement;
    restoreFocus = true;
    var svg = $('.work[data-work="' + n + '"] .art svg');
    var art = $('#mArt');
    art.className = 'modal-art w' + n;
    while (art.firstChild) art.removeChild(art.firstChild);
    if (svg) art.appendChild(svg.cloneNode(true));
    refreshModal();
    if (native) modal.showModal();
    else { modal.setAttribute('open', ''); $('#mClose').focus(); }
  }
  function afterClose() {
    if (restoreFocus && opener && opener.focus) opener.focus();
    opener = null;
  }
  function closeModal() {
    if (!modal.hasAttribute('open')) return;
    if (native) modal.close(); /* 原生会触发 close 事件 */
    else { modal.removeAttribute('open'); afterClose(); }
  }
  if (modal) {
    all('.work [data-open]').forEach(function (b) {
      b.addEventListener('click', function () { openWork(b.closest('.work').getAttribute('data-work'), b); });
    });
    modal.addEventListener('close', afterClose);
    $('#mClose').addEventListener('click', closeModal);
    $('#mCta').addEventListener('click', function () {
      /* 要跳到 #contact,关闭后不要把焦点(和滚动)拉回作品卡片 */
      restoreFocus = false;
      closeModal();
      var first = $('#contactForm input');
      if (first) setTimeout(function () { try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); } }, 0);
    });
    /* 点击遮罩关闭:按下和松开都在对话框矩形之外才算,
       避免滚动条点击、在弹窗内拖选文字松手到外面时误关。 */
    var downOutside = false;
    function outside(e) {
      var r = modal.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    }
    modal.addEventListener('pointerdown', function (e) { downOutside = e.target === modal && outside(e); });
    modal.addEventListener('click', function (e) {
      if (e.target === modal && downOutside && outside(e)) closeModal();
      downOutside = false;
    });
    /* 不支持 <dialog> 的浏览器:手动处理 Esc */
    if (!native) doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });
  }

  /* ---------- 未配置的占位链接不跳转 ---------- */
  var formStatus = $('#formStatus'), directStatus = $('#directStatus');
  all('a[href]').forEach(function (a) {
    if (!isPlaceholder(a.getAttribute('href'))) return;
    a.setAttribute('aria-disabled', 'true');
    a.addEventListener('click', function (e) {
      e.preventDefault();
      say(directStatus || formStatus, /^mailto:/i.test(a.getAttribute('href')) ? 'contact.errNoMail' : 'contact.errNoLink', 'err');
    });
  });

  /* ---------- 联系表单:mailto,不假提交,防重复点击 ---------- */
  /* RFC 6068:地址取自站点自己的 mailto 链接,原样使用;主题与正文百分号编码,正文换行用 CRLF */
  function buildMailto(to, subject, body) {
    return 'mailto:' + to + '?subject=' + encodeURIComponent(subject) +
      '&body=' + encodeURIComponent(String(body).replace(/\r?\n/g, '\r\n'));
  }
  window.XD_SITE = { buildMailto: buildMailto };
  var form = $('#contactForm');
  if (form) {
    var busy = false;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      var f = form.elements;
      var name = f.name.value.trim(), email = f.email.value.trim(), msg = f.msg.value.trim();
      if (!name || !msg || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { say(formStatus, 'contact.errRequired', 'err'); return; }
      var mailLink = $('#mailLink');
      var to = ((mailLink && mailLink.getAttribute('href')) || '').replace(/^mailto:/i, '').split('?')[0];
      if (!to || isPlaceholder(to)) { say(formStatus, 'contact.errNoMail', 'err'); return; }
      busy = true;
      var btn = $('#sendBtn');
      btn.disabled = true;
      btn.textContent = tr('contact.sending');
      var url = buildMailto(to, tr('contact.mailSubject') + ' - ' + name, msg + '\n\n' + name + ' <' + email + '>');
      say(formStatus, 'contact.ok', 'ok');
      window.location.href = url;
      setTimeout(function () {
        busy = false; btn.disabled = false; btn.textContent = tr('contact.send');
      }, 2500);
    });
  }
})();
