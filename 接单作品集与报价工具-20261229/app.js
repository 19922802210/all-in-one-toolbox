/* 界面与存储逻辑 */
(function () {
  'use strict';
  var F = window.FK;
  var I18N = window.I18N, t = I18N.t, tn = I18N.tn;
  var $ = function (id) { return document.getElementById(id); };
  var KEY = { works: 'fk_works', prices: 'fk_prices', tpls: 'fk_tpls', orders: 'fk_orders', theme: 'fk_theme' };
  var DATA_KEYS = ['works', 'prices', 'tpls', 'orders'];
  var LOCK_MS = 400; // 防重复点击：操作结束后至少再锁这么久，同步操作的连点也能挡住
  var store = {}; // 内存副本
  var busy = {};  // 防重复点击锁

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  var toastTimer;
  function toast(msg, err) {
    var t = $('toast'); t.textContent = msg; t.className = 'toast show' + (err ? ' err' : '');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.className = 'toast'; }, err ? 4000 : 3000);
  }
  // 防重复点击：同一 key 在 fn 完成（含 Promise）后再过 LOCK_MS 才能再次触发
  function once(key, btn, fn) {
    if (busy[key]) return;
    busy[key] = true; if (btn) btn.disabled = true;
    var done = function () { setTimeout(function () { busy[key] = false; if (btn) btn.disabled = false; }, LOCK_MS); };
    var fail = function (e) { done(); toast(t('toast.opFail', { msg: e && e.message || e }), true); };
    try {
      var r = fn();
      if (r && r.then) {
        // 异步操作期间按钮显示「处理中…」，结束后恢复原文字
        var label = btn ? btn.textContent : null;
        var busyText = t('state.busy');
        if (btn) btn.textContent = busyText;
        var restore = function () { if (btn && btn.textContent === busyText) btn.textContent = label; };
        r.then(function () { restore(); done(); }, function (e) { restore(); fail(e); });
      } else done();
    }
    catch (e) { fail(e); }
  }

  var loadErr = false;
  var loadErrKeys = {}; // 哪类数据读取失败（存储不可用或 JSON 损坏），用于在对应区域显示错误状态
  function load(k, def) {
    try { var s = localStorage.getItem(KEY[k]); return s ? JSON.parse(s) : def; }
    catch (e) { loadErr = true; loadErrKeys[k] = true; return def; }
  }
  // 读取并清洗；本地存储也可能被旧版本或手工改坏，和导入走同一套校验
  function loadClean(k) {
    if (k === 'works') return F.normalizeList(load('works', []), F.normalizeWork, uid).list;
    if (k === 'orders') return F.normalizeList(load('orders', []), F.normalizeOrder, uid).list;
    if (k === 'tpls') return F.normalizeTpls(load('tpls', {}));
    return F.normalizePrices(load('prices', null));
  }
  // 写入；失败返回 false（通常是配额已满或隐私模式）
  function save(k) {
    try { localStorage.setItem(KEY[k], JSON.stringify(store[k])); delete loadErrKeys[k]; return true; }
    catch (e) { return false; }
  }
  function byId(list, id) { return list.filter(function (x) { return x.id === id; })[0]; }

  /* ---------- 主题与标签页 ---------- */
  // 三态：system（跟随系统）/ light / dark。fk_theme 只存 light 或 dark，跟随系统时删除该 key，
  // 与旧版本（只认 light/dark）兼容，无需迁移。
  var themePref = 'system';
  var themeMq = null;
  try { themeMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null; } catch (e) {}
  function sysTheme() { return themeMq && themeMq.matches ? 'dark' : 'light'; }
  function applyTheme() {
    document.documentElement.setAttribute('data-theme', themePref === 'system' ? sysTheme() : themePref);
    var b = $('btnTheme'), name = t('theme.' + themePref);
    b.textContent = t('theme.btn', { name: name }); b.setAttribute('aria-label', t('theme.aria', { name: name }));
  }
  function setThemePref(p, persist) {
    themePref = p === 'light' || p === 'dark' ? p : 'system';
    if (persist) try { if (themePref === 'system') localStorage.removeItem(KEY.theme); else localStorage.setItem(KEY.theme, themePref); } catch (e) {}
    applyTheme();
  }
  // 循环顺序与其他网页工具一致：跟随系统 → 浅色 → 深色 → 跟随系统
  var THEME_NEXT = { system: 'light', light: 'dark', dark: 'system' };
  $('btnTheme').onclick = function () { setThemePref(THEME_NEXT[themePref], true); };
  if (themeMq) {
    var onSys = function () { if (themePref === 'system') applyTheme(); };
    if (themeMq.addEventListener) themeMq.addEventListener('change', onSys); else if (themeMq.addListener) themeMq.addListener(onSys);
  }
  if (window.HScroll) window.HScroll.enable($('tabs'));
  // 切换标签页；其他地方需要跳到某个面板时也调用它（例如「填写第一个订单」要先让订单面板可见，隐藏元素无法获得焦点）
  function showTab(name) {
    var b = null;
    [].forEach.call($('tabs').children, function (x) { var on = x.dataset.tab === name; x.classList.toggle('on', on); if (on) b = x; });
    if (b && window.HScroll) window.HScroll.reveal($('tabs'), b);
    ['works', 'quote', 'tpl', 'orders'].forEach(function (id) { $(id).hidden = id !== name; });
    if (name === 'works') observeImgs();
  }
  $('tabs').onclick = function (e) {
    var b = e.target.closest('button'); if (!b) return;
    showTab(b.dataset.tab);
  };

  /* ---------- 复制 ---------- */
  // 返回 Promise：先用 Clipboard API；不可用或被拒绝时用 textarea + execCommand；再失败弹出手动复制框
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { toast(t('toast.copied')); }, function () { fallbackCopy(text); });
    }
    fallbackCopy(text);
    return Promise.resolve();
  }
  function fallbackCopy(text) {
    var active = document.activeElement;
    // textarea（不是 input）才能保留换行；readonly 防止移动端弹键盘；不能 display:none，否则无法选中
    var ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;';
    document.body.appendChild(ta);
    ta.focus(); ta.select();
    try { ta.setSelectionRange(0, text.length); } catch (e) {} // iOS Safari 需要
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
    if (active && active.focus) try { active.focus(); } catch (e) {}
    if (ok) toast(t('toast.copied')); else showCopyBox(text);
  }
  function showCopyBox(text) {
    $('copyBoxText').value = text; $('copyBox').hidden = false;
    $('copyBoxText').focus(); $('copyBoxText').select();
  }
  $('copyBoxClose').onclick = function () { $('copyBox').hidden = true; };
  $('copyBox').onclick = function (e) { if (e.target === this) this.hidden = true; }; // 点遮罩关闭

  /* ---------- 图片预览弹窗 ---------- */
  var imgBoxReturn = null;
  function openImgBox(w) {
    if (!F.isSafeImg(w.img)) return;
    imgBoxReturn = document.activeElement;
    $('imgBoxImg').src = w.img; $('imgBoxImg').alt = w.title;
    $('imgBoxTitle').textContent = w.title;
    $('imgBox').hidden = false; document.body.classList.add('modal-open');
    $('imgBoxClose').focus();
  }
  function closeImgBox() {
    if ($('imgBox').hidden) return;
    $('imgBox').hidden = true; document.body.classList.remove('modal-open'); $('imgBoxImg').removeAttribute('src');
    if (imgBoxReturn && imgBoxReturn.focus) try { imgBoxReturn.focus(); } catch (e) {}
  }
  $('imgBoxClose').onclick = closeImgBox;
  $('imgBox').onclick = function (e) { if (e.target === this) closeImgBox(); };
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' && e.key !== 'Esc') return;
    if (!$('imgBox').hidden) closeImgBox(); else if (!$('copyBox').hidden) $('copyBox').hidden = true;
  });

  /* ---------- 空 / 加载 / 错误状态 ---------- */
  // 状态图标用内联 SVG（emoji / 特殊字符在部分系统和无头浏览器里显示为空白）
  var SVG_A = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" focusable="false">';
  var ICON = {
    works: SVG_A + '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="M21 16l-5-5-8 8"/></svg>',
    search: SVG_A + '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg>',
    orders: SVG_A + '<path d="M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1z"/><path d="M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><path d="M8 12h8M8 16h5"/></svg>',
    error: SVG_A + '<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.5v.5"/></svg>'
  };
  function stateHtml(kind, icon, text, actions, extra) {
    return '<div class="state state-' + kind + (extra ? ' ' + extra : '') + '"' + (kind === 'error' ? ' role="alert"' : '') + '>' +
      '<span class="state-icon" aria-hidden="true">' + ICON[icon] + '</span><p>' + esc(text) + '</p>' +
      (actions ? '<div class="row">' + actions + '</div>' : '') + '</div>';
  }
  function stateBtn(act, text, pri, k) {
    return '<button type="button" class="btn' + (pri ? ' pri' : '') + '" data-sa="' + act + '"' + (k ? ' data-k="' + k + '"' : '') + '>' + esc(text) + '</button>';
  }
  // tail 是字典 key（err.tailList / err.tailPrices / err.tailTpls）
  function errState(k, tail, inline) {
    return stateHtml('error', 'error', t('err.read', { what: t('err.what.' + k), tail: t(tail) }),
      stateBtn('retry', t('btn.retry'), false, k) + stateBtn('import', t('btn.import')), inline ? 'inline' : '');
  }
  // 状态区里的按钮统一在这里处理（列表自己的点击处理会忽略没有 data-id 的按钮）
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-sa]'); if (!b) return;
    var act = b.dataset.sa;
    if (act === 'addWork') openWorkForm(null);
    if (act === 'clearFilter') { $('wSearch').value = ''; $('wCat').value = ''; renderWorks(); }
    if (act === 'addOrder') { showTab('orders'); resetOrderForm(); $('oName').focus(); }
    if (act === 'import') $('btnImport').click();
    if (act === 'retry') {
      var k = b.dataset.k; delete loadErrKeys[k];
      store[k] = loadClean(k);
      if (k === 'works') renderWorks();
      if (k === 'orders') renderOrders();
      if (k === 'prices') { fillPriceForm(); renderQuote(); }
      if (k === 'tpls') renderTpls();
      toast(loadErrKeys[k] ? t('toast.retryFail') : t('toast.retryOk'), !!loadErrKeys[k]);
    }
  });

  /* ---------- 作品集 ---------- */
  var CATS = F.SERVICES; // Logo/品牌识别/海报/其他
  var pendingImg = null; // 当前表单压缩后的图片 dataURL
  var keepOldImg = true;
  var pickToken = 0;     // 防止旧的压缩结果写进后来打开的表单
  var MAX_FILE = 20 * 1024 * 1024, MAX_PIXELS = 60e6, MAX_SIDE = 1024;

  // 下拉选项：value 是数据里存的值（中文枚举，不改格式），显示文字按当前语言；切换语言时只改文字，选中项不变
  function fillOptions(sel, values, label) {
    values.forEach(function (v) { sel.insertAdjacentHTML('beforeend', '<option value="' + esc(v) + '">' + esc(label(v)) + '</option>'); });
  }
  function relabelOptions(sel, label) {
    [].forEach.call(sel.options, function (o) { if (o.value) o.textContent = label(o.value); });
  }
  function initWorksUi() {
    fillOptions($('wCat'), CATS, F.svcLabel); fillOptions($('wCatSel'), CATS, F.svcLabel);
    $('wSearch').oninput = renderWorks; $('wCat').onchange = renderWorks;
    $('wAdd').onclick = function () { openWorkForm(null); };
    $('wCancel').onclick = function () { pickToken++; $('wForm').hidden = true; $('wSave').disabled = false; };
    $('wFile').onchange = onPickImage;
    $('wForm').onsubmit = function (e) { e.preventDefault(); once('wSave', $('wSave'), saveWork); };
    $('wList').onclick = function (e) {
      var b = e.target.closest('button'); if (!b || !b.dataset.id) return;
      var id = b.dataset.id, w = byId(store.works, id);
      if (!w) { toast(t('works.gone'), true); renderWorks(); return; }
      if (b.dataset.act === 'view') openImgBox(w);
      if (b.dataset.act === 'edit') openWorkForm(w);
      if (b.dataset.act === 'del' && confirm(t('works.confirmDel'))) {
        var prev = store.works;
        store.works = store.works.filter(function (x) { return x.id !== id; });
        if (!save('works')) { store.works = prev; toast(t('toast.delFail'), true); }
        renderWorks();
      }
    };
  }
  function previewHtml(src) { return F.isSafeImg(src) ? '<img alt="' + esc(t('works.previewAlt')) + '" src="' + esc(src) + '">' : ''; }
  function openWorkForm(w) {
    pickToken++;
    $('wForm').hidden = false; pendingImg = null; keepOldImg = true; $('wSave').disabled = false;
    $('wId').value = w ? w.id : ''; $('wTitle').value = w ? w.title : '';
    $('wCatSel').value = w ? w.cat : CATS[0]; $('wNote').value = w ? w.note : '';
    $('wFile').value = '';
    $('wPreview').innerHTML = w && w.img ? previewHtml(w.img) : '';
    $('wTitle').focus();
  }

  /* 图片解码：优先 createImageBitmap（浏览器在后台线程解码，并按 EXIF 方向摆正）；
     不支持时用 objectURL + img.decode()（异步解码）；再不行用 FileReader 读 dataURL。 */
  function decodeImage(file) {
    if (typeof createImageBitmap === 'function') {
      return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () { return decodeViaImg(file); });
    }
    return decodeViaImg(file);
  }
  function decodeViaImg(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image(), url = null;
      var cleanup = function () { if (url) URL.revokeObjectURL(url); };
      var settled = false;
      var ok = function () { if (settled) return; settled = true; clearTimeout(timer); cleanup(); resolve(img); };
      var bad = function () { if (settled) return; settled = true; clearTimeout(timer); cleanup(); reject(new Error(t('img.decodeFail'))); };
      var timer = setTimeout(bad, 30000); // 兜底：极端情况下 load/error 都不触发时不会一直「压缩中」
      img.decoding = 'async';
      var start = function (src) {
        img.src = src;
        if (img.decode) img.decode().then(ok, bad); else { img.onload = ok; img.onerror = bad; }
      };
      if (window.URL && URL.createObjectURL) { url = URL.createObjectURL(file); start(url); }
      else {
        var fr = new FileReader();
        fr.onerror = function () { reject(new Error(t('img.readFail'))); };
        fr.onload = function () { start(fr.result); };
        fr.readAsDataURL(file);
      }
    });
  }
  // canvas 编码：toBlob 异步编码，再用 FileReader 转 dataURL 存入 localStorage
  function canvasToDataUrl(c) {
    return new Promise(function (resolve, reject) {
      if (!c.toBlob) { resolve(c.toDataURL('image/jpeg', 0.7)); return; }
      c.toBlob(function (blob) {
        if (!blob) { reject(new Error(t('img.compressFail'))); return; }
        var fr = new FileReader();
        fr.onerror = function () { reject(new Error(t('img.compressFail'))); };
        fr.onload = function () { resolve(fr.result); };
        fr.readAsDataURL(blob);
      }, 'image/jpeg', 0.7);
    });
  }
  // 压缩：最长边 ≤1024，白底 JPEG 0.7。任何一步抛错（含 canvas 被污染的 SecurityError）都会 reject，不会卡在「压缩中」
  function compressImage(file) {
    return decodeImage(file).then(function (src) {
      var w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
      try {
        if (!w || !h) throw new Error(t('img.noSize'));
        if (w * h > MAX_PIXELS) throw new Error(t('img.tooManyPx'));
        var r = Math.min(1, MAX_SIDE / Math.max(w, h));
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w * r)); c.height = Math.max(1, Math.round(h * r));
        var ctx = c.getContext('2d'); if (!ctx) throw new Error(t('img.noCanvas'));
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(src, 0, 0, c.width, c.height);
      } finally { if (src.close) src.close(); }
      return canvasToDataUrl(c);
    }).then(function (d) {
      if (!F.isSafeImg(d)) throw new Error(t('img.compressFail'));
      return d;
    });
  }
  // 文件类型检查：SVG 直接拒绝（可含脚本/外链，画到 canvas 可能污染画布）；HEIC 尝试解码，失败给出转换提示
  function checkImageFile(f) {
    var name = (f.name || '').toLowerCase(), type = (f.type || '').toLowerCase();
    var heic = /heic|heif/.test(type) || /\.(heic|heif)$/.test(name);
    if (type === 'image/svg+xml' || /\.svg$/.test(name)) return { err: t('img.svg') };
    if (!heic && !/^image\/(jpeg|png|webp|gif|bmp|avif)$/.test(type)) return { err: t('img.notImage') };
    if (f.size > MAX_FILE) return { err: t('img.tooBig', { mb: (f.size / 1048576).toFixed(1) }) };
    return { heic: heic };
  }
  function onPickImage() {
    var f = $('wFile').files[0]; if (!f) return;
    var chk = checkImageFile(f);
    if (chk.err) { toast(chk.err, true); $('wFile').value = ''; return; }
    var token = ++pickToken;
    var before = $('wPreview').innerHTML;
    $('wPreview').innerHTML = '<div class="state state-loading" aria-busy="true"><p>' + esc(t('state.compressing')) + '</p></div>';
    $('wSave').disabled = true;
    compressImage(f).then(function (d) {
      if (token !== pickToken) return;
      pendingImg = d; keepOldImg = false;
      $('wPreview').innerHTML = previewHtml(d);
    }, function (e) {
      if (token !== pickToken) return;
      $('wPreview').innerHTML = before; $('wFile').value = '';
      toast(chk.heic ? t('img.heic') : e.message, true);
    }).then(function () { if (token === pickToken) $('wSave').disabled = false; });
  }
  function saveWork() {
    var title = $('wTitle').value.trim();
    if (!title) { toast(t('works.titleRequired'), true); return; }
    var id = $('wId').value, old = id ? byId(store.works, id) : null;
    if (id && !old) { toast(t('works.gone'), true); $('wForm').hidden = true; renderWorks(); return; }
    var newImg = !keepOldImg && !!pendingImg;
    var w = { id: old ? old.id : uid(), title: title, cat: $('wCatSel').value, note: $('wNote').value.trim(),
      img: keepOldImg ? (old ? old.img : '') : (pendingImg || ''), t: old ? old.t : Date.now() };
    var prev = store.works;
    var put = function (item) { store.works = old ? prev.map(function (x) { return x.id === id ? item : x; }) : [item].concat(prev); };
    put(w);
    if (save('works')) { toast(t('toast.saved')); }
    else if (newImg) {
      // 降级：只有「新选的图片」放不下时才丢图片保存文字；不会删掉已存好的旧图
      var noImg = {}; Object.keys(w).forEach(function (k) { noImg[k] = w[k]; });
      noImg.img = old ? old.img : '';
      put(noImg);
      if (save('works')) toast(t('works.imgDropped'), true);
      else { store.works = prev; toast(t('toast.saveFull'), true); return; }
    } else { store.works = prev; toast(t('toast.saveFull'), true); return; }
    $('wForm').hidden = true; renderWorks();
  }
  function renderWorks() {
    var kw = $('wSearch').value.trim().toLowerCase(), cat = $('wCat').value;
    var list = store.works.filter(function (w) {
      return (!cat || w.cat === cat) && (!kw || (w.title + ' ' + w.note).toLowerCase().indexOf(kw) >= 0);
    });
    if (!list.length) {
      $('wList').innerHTML = store.works.length
        ? stateHtml('empty', 'search', t('works.emptyFiltered'), stateBtn('clearFilter', t('works.clearFilter'), true))
        : loadErrKeys.works
          ? errState('works', 'err.tailList')
          : stateHtml('empty', 'works', t('works.empty'), stateBtn('addWork', t('works.addFirst'), true));
      return;
    }
    // 图片 dataURL 不拼进 HTML（避免几 MB 的字符串反复解析），由 IntersectionObserver 在进入视口时再赋 src
    $('wList').innerHTML = list.map(function (w) {
      return '<div class="card work">' + (w.img
        ? '<button type="button" class="work-img" data-act="view" data-id="' + esc(w.id) + '" aria-label="' + esc(t('works.viewAria', { title: w.title })) + '"><img class="lazy" decoding="async" alt="' + esc(w.title) + '" data-wid="' + esc(w.id) + '"></button>'
        : '<div class="noimg">' + esc(t('works.noImg')) + '</div>') +
        '<h3>' + esc(w.title) + '</h3><div><span class="tag">' + esc(F.svcLabel(w.cat)) + '</span></div>' +
        '<p class="note">' + esc(w.note) + '</p><div class="row">' +
        '<button class="btn sm" data-act="edit" data-id="' + esc(w.id) + '">' + esc(t('btn.edit')) + '</button>' +
        '<button class="btn sm danger" data-act="del" data-id="' + esc(w.id) + '">' + esc(t('btn.delete')) + '</button></div></div>';
    }).join('');
    observeImgs();
  }
  var io = null;
  function loadImg(img) {
    var w = byId(store.works, img.dataset.wid);
    if (w && F.isSafeImg(w.img)) img.src = w.img;
    img.classList.remove('lazy');
  }
  function observeImgs() {
    var imgs = $('wList').querySelectorAll('img.lazy');
    if (!('IntersectionObserver' in window)) { [].forEach.call(imgs, loadImg); return; }
    if (!io) io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { io.unobserve(en.target); loadImg(en.target); } });
    }, { rootMargin: '200px' });
    [].forEach.call(imgs, function (img) { io.observe(img); });
  }

  /* ---------- 报价计算器 ---------- */
  function initQuoteUi() {
    fillOptions($('qService'), F.SERVICES, F.svcLabel);
    ['qQty', 'qRev', 'qDays', 'qRush', 'qName'].forEach(function (id) {
      $(id).oninput = renderQuote; $(id).onchange = renderQuote;
    });
    $('qService').onchange = function () { // 切换服务时带出标准天数
      $('qDays').value = store.prices.items[$('qService').value].stdDays; renderQuote();
    };
    $('qForm').onsubmit = function (e) { e.preventDefault(); };
    $('qCopy').onclick = function () { once('qCopy', $('qCopy'), function () { return copyText($('qText').value); }); };
    $('pForm').onsubmit = function (e) { e.preventDefault(); once('pSave', $('pSave'), savePrices); };
    $('pReset').onclick = function () {
      if (!confirm(t('prices.confirmReset'))) return;
      var prev = store.prices;
      store.prices = F.normalizePrices(null);
      if (!save('prices')) { store.prices = prev; toast(t('toast.resetFail'), true); return; }
      fillPriceForm(); renderQuote(); toast(t('toast.resetDone'));
    };
    $('qDays').value = store.prices.items[CATS[0]].stdDays;
    fillPriceForm(); renderQuote();
  }
  function fillPriceForm() {
    var p = store.prices;
    $('pCur').value = p.currency; $('pInc').value = p.includedRevisions; $('pRevRate').value = p.revisionRate; $('pRush').value = p.rushRate;
    $('pItems').innerHTML = F.SERVICES.map(function (s, i) {
      return '<div class="two"><label><span class="pl">' + esc(priceLabel('unit', i)) + '</span><input type="number" min="0" step="any" data-i="' + i + '" data-f="unit" value="' + esc(p.items[s].unit) + '"></label>' +
        '<label><span class="pl">' + esc(priceLabel('stdDays', i)) + '</span><input type="number" min="1" step="1" data-i="' + i + '" data-f="stdDays" value="' + esc(p.items[s].stdDays) + '"></label></div>';
    }).join('');
    [].forEach.call($('pForm').querySelectorAll('input'), function (x) { x.removeAttribute('aria-invalid'); });
  }
  function priceLabel(f, i) { return t(f === 'unit' ? 'prices.unit' : 'prices.stdDays', { svc: F.svcLabel(F.SERVICES[i]) }); }
  // 切换语言时只改单价表单的标签文字，不动输入框里尚未保存的值
  function relabelPriceForm() {
    [].forEach.call($('pItems').querySelectorAll('input'), function (inp) {
      inp.parentNode.querySelector('.pl').textContent = priceLabel(inp.dataset.f, inp.dataset.i);
    });
  }
  // 校验全部字段，逐个标出错误；任何一项不合法都不保存，已保存的设置保持不变
  function savePrices() {
    var bad = [];
    var mark = function (inp, ok) { if (ok) inp.removeAttribute('aria-invalid'); else { inp.setAttribute('aria-invalid', 'true'); bad.push(inp); } return ok; };
    var read = function (inp, min, int) {
      var n = F.toNum(inp.value);
      return mark(inp, !isNaN(n) && n >= min && (!int || Number.isInteger(n))) ? n : null;
    };
    var cur = $('pCur').value.trim().toUpperCase();
    mark($('pCur'), F.isValidCurrency(cur));
    var p = { currency: cur, includedRevisions: read($('pInc'), 0, true), revisionRate: read($('pRevRate'), 0), rushRate: read($('pRush'), 0), items: {} };
    F.SERVICES.forEach(function (s) { p.items[s] = {}; });
    [].forEach.call($('pItems').querySelectorAll('input'), function (inp) {
      var isDays = inp.dataset.f === 'stdDays';
      p.items[F.SERVICES[inp.dataset.i]][inp.dataset.f] = read(inp, isDays ? 1 : 0, isDays);
    });
    if (bad.length) {
      toast(tn('prices.invalid', bad.length), true);
      bad[0].focus(); return;
    }
    var prev = store.prices; store.prices = F.normalizePrices(p);
    if (!save('prices')) { store.prices = prev; toast(t('toast.saveFail'), true); return; }
    fillPriceForm(); renderQuote(); toast(t('prices.saved'));
  }
  function renderQuote() {
    var q = F.calcQuote({ service: $('qService').value, qty: $('qQty').value, revisions: $('qRev').value,
      days: $('qDays').value, rush: $('qRush').checked }, store.prices);
    var c = esc(store.prices.currency), m = F.fmtMoney;
    // 明细行：基础 300 + 额外修改 60 × 加急 1.3 = 468（英文界面为 Base 300 + extra revisions 60 × rush 1.3 = 468）
    // 等号和总价之间用不换行空格，窄屏断行时总价不会单独落到下一行开头
    var parts = [t('quote.base', { n: m(q.base) })];
    if (q.revisionFee) parts.push(t('quote.extra', { n: m(q.revisionFee) }));
    if (q.rush) parts.push(t('quote.rushX', { x: 1 + store.prices.rushRate / 100 }));
    $('qResult').innerHTML = c + ' ' + m(q.low) + ' - ' + m(q.high) + '<small>' + esc(parts.join(' ') + ' =\u00a0' + m(q.total)) + '</small>';
    $('qWarn').innerHTML = q.warnings.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('');
    $('qWarn').hidden = !q.warnings.length;
    var hint = q.autoRush ? t(q.manualRush ? 'quote.autoRushManual' : 'quote.autoRush', { n: q.stdDays }) : '';
    $('qRushHint').textContent = hint; $('qRushHint').hidden = !hint;
    $('qText').value = F.quoteText(q, store.prices, $('qName').value.trim());
    $('qState').innerHTML = loadErrKeys.prices ? errState('prices', 'err.tailPrices', true) : '';
  }

  /* ---------- 沟通模板 ---------- */
  function tplBody(id) {
    return store.tpls[id] != null ? store.tpls[id] : F.DEFAULT_TEMPLATES.filter(function (t) { return t.id === id; })[0].body;
  }
  function initTplUi() {
    $('tList').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var id = b.dataset.id, ta = $('tb_' + id);
      if (b.dataset.act === 'copy') once('tc' + id, b, function () { return copyText(filled(ta.value)); });
      if (b.dataset.act === 'save') once('ts' + id, b, function () {
        var had = Object.prototype.hasOwnProperty.call(store.tpls, id), prev = store.tpls[id];
        store.tpls[id] = ta.value;
        if (save('tpls')) { ta.dataset.saved = ta.value; toast(t('tpl.saved')); }
        else { if (had) store.tpls[id] = prev; else delete store.tpls[id]; toast(t('toast.saveFail'), true); }
      });
      if (b.dataset.act === 'reset' && confirm(t('tpl.confirmReset'))) {
        var had = Object.prototype.hasOwnProperty.call(store.tpls, id), prev = store.tpls[id];
        delete store.tpls[id];
        if (!save('tpls')) { if (had) store.tpls[id] = prev; toast(t('toast.resetFail'), true); return; }
        ta.value = ta.dataset.saved = tplBody(id); toast(t('toast.resetDone'));
      }
    };
    renderTpls();
  }
  function renderTpls() {
    // 标题和按钮带 data-i18n，切换语言时由 relabelTpls 改文字，编辑区里未保存的内容不动
    $('tList').innerHTML = F.DEFAULT_TEMPLATES.map(function (d) {
      return '<div class="card"><h2 data-i18n="tpl.title.' + d.id + '">' + esc(d.title) + '</h2><textarea id="tb_' + d.id + '" rows="9" aria-label="' + esc(t('tpl.aria', { title: d.title })) + '">' + esc(tplBody(d.id)) + '</textarea>' +
        '<div class="row mt"><button class="btn pri" data-act="copy" data-id="' + d.id + '" data-i18n="tpl.copy">' + esc(t('tpl.copy')) + '</button>' +
        '<button class="btn" data-act="save" data-id="' + d.id + '" data-i18n="tpl.save">' + esc(t('tpl.save')) + '</button>' +
        '<button class="btn" data-act="reset" data-id="' + d.id + '" data-i18n="tpl.reset">' + esc(t('tpl.reset')) + '</button></div></div>';
    }).join('');
    F.DEFAULT_TEMPLATES.forEach(function (d) { var ta = $('tb_' + d.id); ta.dataset.saved = ta.value; });
    renderTplState();
  }
  function renderTplState() { $('tState').innerHTML = loadErrKeys.tpls ? errState('tpls', 'err.tailTpls', true) : ''; }
  function relabelTpls() {
    I18N.apply($('tList'));
    F.DEFAULT_TEMPLATES.forEach(function (d) { $('tb_' + d.id).setAttribute('aria-label', t('tpl.aria', { title: d.title })); });
    renderTplState();
  }
  function filled(text) { return F.fillVars(text, { name: $('tName').value.trim(), project: $('tProject').value.trim() }); }

  /* ---------- 订单 ---------- */
  function initOrderUi() {
    fillOptions($('oStatus'), F.ORDER_STATUS, F.statusLabel);
    $('oForm').onsubmit = function (e) { e.preventDefault(); once('oSave', $('oSave'), saveOrder); };
    $('oCancel').onclick = resetOrderForm;
    $('oList').onclick = function (e) {
      var b = e.target.closest('button'); if (!b || !b.dataset.id) return; var id = b.dataset.id;
      var o = byId(store.orders, id);
      if (!o) { toast(t('order.gone'), true); renderOrders(); return; }
      if (b.dataset.act === 'edit') {
        $('oId').value = o.id; $('oName').value = o.name; $('oProject').value = o.project; $('oAmount').value = o.amount;
        $('oCur').value = o.cur || ''; $('oStatus').value = o.status; $('oDue').value = o.due || ''; window.scrollTo(0, 0);
      }
      if (b.dataset.act === 'del' && confirm(t('order.confirmDel'))) {
        var prev = store.orders;
        store.orders = store.orders.filter(function (x) { return x.id !== id; });
        if (!save('orders')) { store.orders = prev; toast(t('toast.delFail'), true); }
        renderOrders();
      }
    };
    resetOrderForm();
  }
  function resetOrderForm() { $('oForm').reset(); $('oId').value = ''; $('oCur').value = store.prices.currency; }
  function saveOrder() {
    var name = $('oName').value.trim(), project = $('oProject').value.trim(), amount = F.toNum($('oAmount').value);
    var cur = $('oCur').value.trim().toUpperCase();
    if (!name || !project) { toast(t('order.needName'), true); return; }
    if (isNaN(amount) || amount < 0) { toast(t('order.badAmount'), true); return; }
    if (!F.isValidCurrency(cur)) { toast(t('order.badCur'), true); return; }
    var id = $('oId').value, old = id ? byId(store.orders, id) : null;
    if (id && !old) { toast(t('order.gone'), true); resetOrderForm(); renderOrders(); return; }
    var o = F.normalizeOrder({ id: old ? old.id : uid(), name: name, project: project, amount: amount, cur: cur,
      status: $('oStatus').value, due: $('oDue').value, t: old ? old.t : Date.now() }, uid);
    var prev = store.orders;
    store.orders = old ? prev.map(function (x) { return x.id === id ? o : x; }) : [o].concat(prev);
    if (!save('orders')) { store.orders = prev; toast(t('toast.saveFail'), true); return; }
    resetOrderForm(); renderOrders(); toast(t('order.saved'));
  }
  function renderOrders() {
    var today = F.todayStr();
    var over = store.orders.filter(function (o) { return F.isOverdue(o, today); });
    $('alertBar').hidden = !over.length;
    $('alertBar').textContent = over.length ? tn('order.overdueBar', over.length, { list: over.map(function (o) { return o.name + '/' + o.project; }).join(t('list.sep')) }) : '';
    if (!store.orders.length) {
      $('oList').innerHTML = loadErrKeys.orders
        ? errState('orders', 'err.tailList')
        : stateHtml('empty', 'orders', t('order.empty'), stateBtn('addOrder', t('order.addFirst'), true));
      return;
    }
    $('oList').innerHTML = F.sortOrders(store.orders, today).map(function (o) {
      var ov = F.isOverdue(o, today), td = F.isDueToday(o, today);
      var stTag = o.status === '已完成' ? ' tag-success' : '';
      return '<div class="card order' + (ov ? ' over' : '') + '"><div><b>' + esc(o.name) + '</b> · ' + esc(o.project) +
        '<div class="meta"><span class="tag' + stTag + '">' + esc(F.statusLabel(o.status)) + '</span> <span>' + esc(t('order.amountMeta', { v: (o.cur ? o.cur + ' ' : '') + F.fmtMoney(o.amount) })) + '</span> <span>' + esc(t('order.dueMeta', { d: o.due || t('order.noDue') })) + '</span>' +
        (ov ? ' <span class="tag tag-danger over-tag">' + esc(t('order.overdue')) + '</span>' : '') + (td ? ' <span class="tag tag-warn today-tag">' + esc(t('order.dueToday')) + '</span>' : '') + '</div></div><div class="row">' +
        '<button class="btn sm" data-act="edit" data-id="' + esc(o.id) + '">' + esc(t('btn.edit')) + '</button>' +
        '<button class="btn sm danger" data-act="del" data-id="' + esc(o.id) + '">' + esc(t('btn.delete')) + '</button></div></div>';
    }).join('');
  }
  // 页面一直开着跨过零点时，切回页面重新计算逾期
  var lastDay = F.todayStr();
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && F.todayStr() !== lastDay) { lastDay = F.todayStr(); renderOrders(); }
  });

  /* ---------- 备份 ---------- */
  $('btnExport').onclick = function () {
    once('exp', $('btnExport'), function () {
      var data = { app: 'freelance-kit', version: F.BACKUP_VERSION, exportedAt: new Date().toISOString(),
        works: store.works, prices: store.prices, tpls: store.tpls, orders: store.orders };
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
      a.download = 'freelance-kit-backup-' + F.todayStr() + '.json';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    });
  };
  $('btnImport').onclick = function () { if (!busy.imp) $('fileImport').click(); };
  $('fileImport').onchange = function () {
    var inp = this, f = inp.files[0]; if (!f) return;
    once('imp', $('btnImport'), function () {
      return new Promise(function (resolve) {
        var fr = new FileReader();
        var finish = function () { inp.value = ''; resolve(); }; // 总是清空，同一文件可再次选择
        fr.onerror = function () { toast(t('imp.readFail'), true); finish(); };
        fr.onload = function () { importBackup(fr.result); finish(); };
        fr.readAsText(f);
      });
    });
  };
  function importBackup(text) {
    var d;
    try { d = JSON.parse(text); } catch (e) { toast(t('imp.badJson'), true); return; }
    var r = F.normalizeBackup(d, uid);
    if (!r.ok) { toast(t('imp.fail', { msg: r.error }), true); return; }
    var msg = t('imp.confirm', { works: tn('imp.works', r.data.works.length), orders: tn('imp.orders', r.data.orders.length),
      skip: r.dropped ? tn('imp.skip', r.dropped) : '' });
    if (!confirm(msg)) return;
    // 先备份 localStorage 原始字符串；任何一步写入失败都整体还原，不会出现一半新一半旧
    var raw = {}, oldStore = {};
    DATA_KEYS.forEach(function (k) { try { raw[k] = localStorage.getItem(KEY[k]); } catch (e) { raw[k] = null; } oldStore[k] = store[k]; });
    DATA_KEYS.forEach(function (k) { store[k] = r.data[k]; });
    var ok = DATA_KEYS.every(function (k) { return save(k); });
    if (!ok) {
      DATA_KEYS.forEach(function (k) {
        try { if (raw[k] == null) localStorage.removeItem(KEY[k]); else localStorage.setItem(KEY[k], raw[k]); } catch (e) {}
        store[k] = oldStore[k];
      });
      toast(t('imp.full'), true); return;
    }
    renderAll(); toast(r.dropped ? tn('imp.okSkip', r.dropped) : t('imp.ok'));
  }

  /* ---------- 多标签页同步 ---------- */
  // 其他标签页写入后同步内存副本，避免本页用旧数据整体覆盖掉对方的修改
  window.addEventListener('storage', function (e) {
    var k = null;
    DATA_KEYS.forEach(function (x) { if (KEY[x] === e.key) k = x; });
    if (e.key === KEY.theme) { setThemePref(e.newValue, false); return; }
    if (e.key === I18N.LANG_KEY) { if (e.newValue === 'zh' || e.newValue === 'en') { I18N.setLang(e.newValue, false); applyLang(); } return; }
    if (!k && e.key !== null) return;
    (k ? [k] : DATA_KEYS).forEach(function (x) { store[x] = loadClean(x); });
    if (!k || k === 'works') renderWorks();
    if (!k || k === 'orders') renderOrders();
    if (!k || k === 'prices') { fillPriceForm(); renderQuote(); }
    if (!k || k === 'tpls') {
      // 只刷新本页没有未保存修改的模板
      F.DEFAULT_TEMPLATES.forEach(function (t) {
        var ta = $('tb_' + t.id); if (ta.value === ta.dataset.saved) ta.value = ta.dataset.saved = tplBody(t.id);
      });
    }
    toast(t('toast.synced'));
  });

  function renderAll() {
    renderWorks(); renderOrders(); fillPriceForm(); renderQuote(); renderTpls(); resetOrderForm();
  }

  /* ---------- 语言：中文 / English ---------- */
  // 按钮显示目标语言；切换后立即重绘当前页面，不刷新页面。表单里已填的内容、模板编辑区和单价设置里未保存的值都保留
  var bootErr = null;
  function paintLangBtn() {
    var b = $('btnLang'); b.textContent = t('lang.toggle'); b.setAttribute('aria-label', t('lang.toggleAria'));
    b.setAttribute('lang', I18N.getLang() === 'zh' ? 'en' : 'zh-CN'); // 按钮文字是目标语言
  }
  function applyLang() {
    I18N.apply(); applyTheme(); paintLangBtn();
    if (bootErr) { renderBootError(); return; }
    relabelOptions($('wCat'), F.svcLabel); relabelOptions($('wCatSel'), F.svcLabel);
    relabelOptions($('qService'), F.svcLabel); relabelOptions($('oStatus'), F.statusLabel);
    var pv = $('wPreview').querySelector('img'); if (pv) pv.alt = t('works.previewAlt');
    renderWorks(); renderOrders(); relabelPriceForm(); renderQuote(); relabelTpls();
  }
  $('btnLang').onclick = function () {
    I18N.setLang(I18N.getLang() === 'zh' ? 'en' : 'zh'); // 存储失败时本次仍然生效
    applyLang(); toast(t('lang.switched'));
  };
  I18N.apply(); paintLangBtn();

  /* ---------- 启动 ---------- */
  function boot() {
    var saved = null; try { saved = localStorage.getItem(KEY.theme); } catch (e) {}
    setThemePref(saved, false);
    DATA_KEYS.forEach(function (k) { store[k] = loadClean(k); });
    initWorksUi(); initQuoteUi(); initTplUi(); initOrderUi();
    renderWorks(); renderOrders();
    $('loading').hidden = true;
    if (loadErr) { toast(t('boot.partialFail'), true); }
  }
  function renderBootError() {
    var ld = $('loading');
    ld.hidden = false; ld.className = 'state state-error'; ld.removeAttribute('aria-busy'); ld.setAttribute('role', 'alert');
    ld.innerHTML = '<p>' + esc(t('boot.error', { msg: bootErr.message })) + '</p><button type="button" class="btn pri" id="btnReload">' + esc(t('btn.reload')) + '</button>';
    $('btnReload').onclick = function () { location.reload(); };
    [].forEach.call(document.querySelectorAll('.panel'), function (p) { p.hidden = true; });
  }
  try { boot(); } catch (e) { bootErr = e; renderBootError(); }
})();
