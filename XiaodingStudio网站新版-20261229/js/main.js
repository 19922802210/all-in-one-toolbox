/* Xiaoding Studio 页面脚本:主题、语言、导航、reveal、作品弹窗、联系表单。 */
(function () {
  'use strict';
  var doc = document;
  var I = window.XD_I18N;
  var lang = I.detect();

  function $(s, r) { return (r || doc).querySelector(s); }
  function all(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  function tr(k) { return I.t(lang, k); }
  function safeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 存储不可用时静默 */ } }

  /* ---------- 语言 ---------- */
  function setLang(l) {
    lang = I.set(doc, l);
    refreshModal();
  }
  I.apply(doc, lang);
  var langBtn = $('#langBtn');
  if (langBtn) langBtn.addEventListener('click', function () { setLang(lang === 'zh' ? 'en' : 'zh'); });

  /* ---------- 主题 ---------- */
  var themeBtn = $('#themeBtn');
  if (themeBtn) themeBtn.addEventListener('click', function () {
    var root = doc.documentElement;
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    safeSet('xd-theme', next);
  });

  /* ---------- 移动端菜单 ---------- */
  var menuBtn = $('#menuBtn'), nav = $('#nav');
  if (menuBtn && nav) {
    menuBtn.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
    nav.addEventListener('click', function (e) {
      if (e.target.tagName === 'A') { nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); }
    });
  }

  /* ---------- 滚动 reveal(尊重减少动效) ---------- */
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var items = all('.reveal');
  if (reduce || !('IntersectionObserver' in window)) {
    items.forEach(function (el) { el.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: 0.12 });
    items.forEach(function (el) { io.observe(el); });
  }

  /* ---------- 作品详情弹窗 ---------- */
  var modal = $('#workModal'), curWork = null;
  function refreshModal() {
    if (!modal || !curWork) return;
    $('#mTitle').textContent = tr('work.' + curWork + '.name');
    $('#mType').textContent = tr('work.' + curWork + '.type');
    $('#mIdea').textContent = tr('work.' + curWork + '.idea');
    $('#mOut').textContent = tr('work.' + curWork + '.out');
  }
  function openWork(n) {
    curWork = n;
    var card = $('.work[data-work="' + n + '"] .art');
    var art = $('#mArt');
    art.className = 'modal-art ' + 'w' + n;
    art.innerHTML = card ? card.querySelector('svg').outerHTML : '';
    refreshModal();
    if (typeof modal.showModal === 'function') modal.showModal(); else modal.setAttribute('open', '');
  }
  function closeModal() {
    if (typeof modal.close === 'function') modal.close(); else modal.removeAttribute('open');
  }
  if (modal) {
    all('.work').forEach(function (b) {
      b.addEventListener('click', function () { openWork(b.getAttribute('data-work')); });
    });
    $('#mClose').addEventListener('click', closeModal);
    $('#mCta').addEventListener('click', closeModal);
    /* 点击遮罩(dialog 自身)关闭 */
    modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
  }

  /* ---------- 未配置的占位链接不跳转 ---------- */
  var status = $('#formStatus');
  function say(key, cls) {
    if (!status) return;
    status.textContent = tr(key);
    status.className = 'status ' + cls;
  }
  all('a[data-ext]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (/\{\{|%7B%7B/i.test(a.getAttribute('href') || '')) { e.preventDefault(); say('contact.errNoLink', 'err'); }
    });
  });

  /* ---------- 联系表单:mailto,不假提交,防重复点击 ---------- */
  var form = $('#contactForm');
  if (form) {
    var busy = false;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      var f = form.elements;
      var name = f.name.value.trim(), email = f.email.value.trim(), msg = f.msg.value.trim();
      if (!name || !msg || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { say('contact.errRequired', 'err'); return; }
      var to = ($('#mailLink').getAttribute('href') || '').replace(/^mailto:/, '');
      if (!to || /\{\{|%7B%7B/i.test(to)) { say('contact.errNoMail', 'err'); return; }
      busy = true;
      var btn = $('#sendBtn');
      btn.disabled = true;
      btn.textContent = tr('contact.sending');
      var body = msg + '\n\n' + name + ' <' + email + '>';
      var url = 'mailto:' + to + '?subject=' + encodeURIComponent(tr('contact.mailSubject') + ' - ' + name) + '&body=' + encodeURIComponent(body);
      say('contact.ok', 'ok');
      window.location.href = url;
      setTimeout(function () {
        busy = false; btn.disabled = false; btn.textContent = tr('contact.send');
      }, 2500);
    });
  }
})();
