/* 界面:三个标签页(域名/云资源/汇总),依赖 Core 与 Store */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var C = Core, t = I18N.t, tn = I18N.tn;
  var store, items = [], tab = 'domain', editing = null, lastDay = C.today(), storageWarn = false;
  var STORAGE_MSG = function () { return t('banner.storage'); };

  // 演示数据:全部为假域名/假平台。域名、日期、金额两种语言相同；注册商、平台名、规格等文字按当前语言取自 I18N.demo
  function demoNums() {
    var d = function (n) { var x = new Date(); x.setDate(x.getDate() + n); return C.toYmd(x); };
    return [
      { kind: 'domain', name: 'demo.example.com', regDate: d(-700), expireDate: d(12), autoRenew: true, price: 68 },
      { kind: 'domain', name: 'blog.example.org', regDate: d(-1000), expireDate: d(2), autoRenew: false, price: 88 },
      { kind: 'domain', name: 'old.example.net', regDate: d(-2000), expireDate: d(-5), autoRenew: false, dns: '', price: 55 },
      { kind: 'domain', name: 'long.example.com', regDate: d(-30), expireDate: d(335), autoRenew: true, price: 70 },
      { kind: 'cloud', type: 'vps', expireDate: d(25), price: 30, cycle: 'month', autoRenew: false },
      { kind: 'cloud', type: 'desktop', expireDate: d(70), price: 600, cycle: 'year', autoRenew: true },
      { kind: 'cloud', type: 'free', expireDate: d(6), price: 0, cycle: 'month', autoRenew: false }
    ];
  }
  function demo() {
    var texts = I18N.demo[I18N.getLang()];
    return demoNums().map(function (r, i) { return C.normalize(Object.assign({}, r, texts[i])).item; });
  }
  // 演示条目是否已在台账里：域名按域名判重；云资源在同一位置的中文名或英文名任一已存在都算，避免切换语言后重复载入
  function demoExists(x, i) {
    if (x.kind === 'domain') return !!C.findDomain(items, x.name);
    var names = [I18N.demo.zh[i].name, I18N.demo.en[i].name];
    return items.some(function (it) { return it.kind === 'cloud' && names.indexOf(it.name) >= 0; });
  }

  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Number(n).toFixed(2); }
  function money(m) { var k = Object.keys(m); return k.length ? k.map(function (c) { return c + ' ' + fmt(m[c]); }).join(' / ') : '0.00'; }
  function typeLabel(x) { return x.kind === 'domain' ? t('kind.domain') : (C.CLOUD_TYPES.hasOwnProperty(x.type) ? C.label(C.CLOUD_TYPES, x.type) : '-'); }
  function yesNo(v) { return t(v ? 'common.yes' : 'common.no'); }

  // 提示条：传入返回文字的函数，切换语言时重新调用，提示随语言重绘
  var bannerFn = null;
  function banner(fn, isErr) { bannerFn = fn || null; $('banner').className = 'banner' + (isErr ? ' error' : ''); paintBanner(); storageWarn = false; }
  function paintBanner() { var b = $('banner'), msg = bannerFn ? bannerFn() : ''; b.hidden = !msg; b.textContent = msg || ''; }
  function persist() {
    var ok = store.save(items);
    if (!ok) { banner(STORAGE_MSG, true); storageWarn = true; }
    else if (storageWarn) banner(null);
    return ok;
  }
  // 无效记录的原因：每次按当前语言重新生成
  function reasons(skipped) {
    return skipped.slice(0, 3).map(function (s) { return t('reason.item', { i: s.index, errors: C.errorsOf(s).join(t('list.errSep')) }); }).join(t('list.sep')) + (skipped.length > 3 ? t('list.more') : '');
  }

  function card(x) {
    var c = C.countdown(x.expireDate), lines = [];
    if (x.kind === 'domain') {
      var d = C.domainInfo(x.name);
      if (!d.ok) lines.push(t('card.badDomain'));
      else if (d.ascii !== x.name) lines.push(t('card.punycode', { v: d.ascii }));
      lines.push(t('card.registrarDns', { registrar: x.registrar || '-', dns: x.dns || '-' }));
      lines.push(t('card.purposeReg', { purpose: x.purpose || '-', reg: x.regDate || '-' }));
      lines.push(t('card.annualFee', { v: x.price > 0 ? x.currency + ' ' + fmt(x.price) : t('card.notSet') }));
    } else {
      lines.push(typeLabel(x) + ' · ' + (x.spec || '-'));
      var amt = x.currency + ' ' + fmt(x.price);
      lines.push(t('card.cost', { v: x.price > 0 ? t(x.cycle === 'year' ? 'card.perYear' : 'card.perMonth', { v: amt }) : x.type === 'free' ? t('card.free') : t('card.notSet') }));
    }
    lines.push(t('card.expireRenew', { date: x.expireDate || t('card.dateUnset'), renew: yesNo(x.autoRenew) }));
    if (x.note) lines.push(t('card.note', { v: x.note }));
    return '<article class="card ' + c.level + '" data-id="' + esc(x.id) + '"><h3>' + esc(x.name) + '</h3><div class="cd ' + c.level + '">' + esc(c.text) + '</div>' +
      lines.map(function (l) { return '<div class="meta">' + esc(l).replace(/\d{4}-\d{2}-\d{2}/g, '<span class="nw">$&</span>') + '</div>'; }).join('') +
      '<div class="row"><button type="button" data-act="edit">' + esc(t('btn.edit')) + '</button><button type="button" data-act="del">' + esc(t('btn.delete')) + '</button></div></article>';
  }

  function summaryTable(rows, title, emptyText) {
    if (!rows.length) return '<h3>' + esc(title) + '</h3><div class="state state-empty state-sm">' + esc(emptyText) + '</div>';
    return '<h3>' + esc(title) + '</h3><div class="tbl" data-scroll-x tabindex="0" role="region" aria-label="' + esc(title) + '"><table><tr>' + ['th.name', 'th.type', 'th.expire', 'th.countdown', 'th.autoRenew'].map(function (k) { return '<th>' + esc(t(k)) + '</th>'; }).join('') + '</tr>' + rows.map(function (r) {
      var x = r.item;
      return '<tr><td>' + esc(x.name) + '</td><td>' + esc(typeLabel(x)) + '</td><td>' + esc(x.expireDate) + '</td><td><span class="cd ' + r.level + '">' + esc(C.countdown(x.expireDate).text) + '</span></td><td>' + esc(yesNo(x.autoRenew)) + '</td></tr>';
    }).join('') + '</table></div>';
  }

  function renderSummary() {
    if (!items.length) { renderEmpty($('summary'), 'sum'); return; }
    $('summary').className = '';
    var s = C.summary(items), noRenew = Object.keys(s.annualNoRenew).length ? money(s.annualNoRenew) : t('sum.none');
    var stat = function (k, v) { return '<div class="stat">' + esc(t(k)) + '<b>' + v + '</b></div>'; };
    $('summary').innerHTML = '<div class="stats">' + stat('sum.within30', s.within30.length) + stat('sum.within90', s.within90.length) +
      stat('sum.expired', s.expired) + stat('sum.noDate', s.noDate) +
      '<div class="stat wide">' + esc(t('sum.annual')) + '<b id="annual">' + esc(money(s.annual)) + '</b><span class="meta">' + esc(t('sum.noRenew')) + '<span id="annualNoRenew">' + esc(noRenew) + '</span></span></div></div>' +
      '<p class="meta" id="sumRule">' + esc(t('sum.rule', { counted: s.counted, expired: s.expired, zero: s.zeroPrice, free: s.free })) + '</p>' +
      '<p class="meta">' + esc(t('sum.listRule')) + '</p>' +
      summaryTable(s.within30, t('sum.t30'), t('sum.e30')) + summaryTable(s.within90, t('sum.t90'), t('sum.e90'));
  }

  // 三种状态：空状态带可用的操作按钮，错误状态说明原因并给出补救操作
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function stateBtn(text, cls, fn) { var b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }
  // 状态图标用内联 SVG（不依赖系统 emoji 字体）
  var ICONS = {
    empty: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg>',
    error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.5v.5"/></svg>'
  };
  function icon(name) { var d = el('div', 'state-icon'); d.setAttribute('aria-hidden', 'true'); d.innerHTML = ICONS[name]; return d; }
  function renderEmpty(box, kind, filtered) {
    box.textContent = ''; box.className = 'state state-empty';
    box.appendChild(icon(filtered ? 'search' : 'empty'));
    var acts = el('div', 'state-actions');
    if (filtered) {
      box.appendChild(el('p', '', t('state.noMatch')));
      acts.appendChild(stateBtn(t('btn.clearSearch'), '', function () { $('q').value = ''; render(); $('q').focus(); }));
    } else {
      box.appendChild(el('p', '', kind === 'sum' ? t('state.emptySum') : t('state.empty.' + kind)));
      acts.appendChild(stateBtn(t('btn.addKind.' + (kind === 'sum' ? 'domain' : kind)), 'primary', function () { $('btnAdd').click(); }));
      acts.appendChild(stateBtn(t('btn.demo'), '', function () { $('btnDemo').click(); }));
      acts.appendChild(stateBtn(t('btn.import'), '', function () { $('btnImport').click(); }));
    }
    box.appendChild(acts);
  }
  var renderErr = null;
  function renderError(e) {
    renderErr = e;
    $('loading').hidden = true; $('list').hidden = true; $('summary').hidden = true;
    var box = $('empty'); box.hidden = false; box.textContent = ''; box.className = 'state state-error'; box.setAttribute('role', 'alert');
    box.appendChild(icon('error'));
    box.appendChild(el('p', '', t('state.error', { msg: e && e.message })));
    var acts = el('div', 'state-actions');
    acts.appendChild(stateBtn(t('btn.exportBackup'), 'primary', function () { $('btnExport').click(); }));
    acts.appendChild(stateBtn(t('btn.reload'), '', function () { location.reload(); }));
    box.appendChild(acts);
  }

  function render() {
    try {
      renderErr = null;
      $('loading').hidden = true;
      document.querySelectorAll('.tabs button').forEach(function (b) { var on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); if (on && window.HScroll) window.HScroll.reveal(document.querySelector('.tabs'), b); });
      var isSum = tab === 'sum';
      $('toolbar').hidden = isSum; $('list').hidden = true; $('empty').hidden = true; $('summary').hidden = !isSum;
      if (isSum) { renderSummary(); return; }
      var list = C.filterSort(items, { kind: tab, q: $('q').value, sort: $('sort').value });
      if (!list.length) {
        var has = items.some(function (x) { return x.kind === tab; });
        $('empty').hidden = false; $('empty').removeAttribute('role');
        renderEmpty($('empty'), tab, has);
        return;
      }
      $('list').hidden = false; $('list').innerHTML = list.map(card).join('');
    } catch (e) { renderError(e); }
  }

  // 表单字段。label 为字典 key，文字放在带 data-i18n 的 span 里：表单打开时切换语言只换文字，不丢已填内容
  function field(name, label, val, type, opts) {
    var v = val === undefined || val === null ? '' : val;
    var lab = '<span data-i18n="' + esc(label) + '">' + esc(t(label)) + '</span>';
    if (type === 'checkbox') return '<label class="chk"><input type="checkbox" name="' + name + '"' + (v ? ' checked' : '') + '>' + lab + '</label>';
    if (type === 'select') return '<label>' + lab + '<select name="' + name + '">' + Object.keys(opts).map(function (k) { return '<option value="' + esc(k) + '"' + (k === v ? ' selected' : '') + ' data-i18n="' + esc(opts[k]) + '">' + esc(t(opts[k])) + '</option>'; }).join('') + '</select></label>';
    var max = typeof opts === 'number' ? ' maxlength="' + opts + '"' : '';
    return '<label>' + lab + '<input name="' + name + '" type="' + (type || 'text') + '" value="' + esc(v) + '"' + max + (type === 'number' ? ' min="0" step="0.01"' : '') + '></label>';
  }
  function openForm(x) {
    editing = x || null;
    var kind = x ? x.kind : tab === 'cloud' ? 'cloud' : 'domain', r = x || {};
    var price = r.price > 0 ? r.price : '';
    $('formTitle').setAttribute('data-i18n', 'form.' + (x ? 'edit' : 'add') + '.' + kind); $('formTitle').textContent = t('form.' + (x ? 'edit' : 'add') + '.' + kind);
    $('form').dataset.kind = kind;
    $('fields').innerHTML = kind === 'domain'
      ? field('name', 'form.domainName', r.name, 'text', 253) + field('registrar', 'field.registrar', r.registrar, 'text', 40) + field('regDate', 'field.regDate', r.regDate, 'date') + field('expireDate', 'field.expire', r.expireDate, 'date') +
        field('dns', 'field.dns', r.dns, 'text', 40) + field('purpose', 'field.purpose', r.purpose, 'text', 60) + field('price', 'form.annualFee', price, 'number') + field('currency', 'form.currency', r.currency || 'CNY', 'text', 3) + field('autoRenew', 'field.autoRenew', r.autoRenew, 'checkbox') + field('note', 'field.note', r.note, 'text', 200)
      : field('name', 'form.platform', r.name, 'text', 40) + field('type', 'field.type', r.type || 'vps', 'select', C.CLOUD_TYPES) + field('spec', 'field.spec', r.spec, 'text', 60) + field('expireDate', 'field.expire', r.expireDate, 'date') +
        field('price', 'form.cost', price, 'number') + field('cycle', 'field.cycle', r.cycle || 'month', 'select', C.CYCLES) + field('currency', 'form.currency', r.currency || 'CNY', 'text', 3) + field('autoRenew', 'field.autoRenew', r.autoRenew, 'checkbox') + field('note', 'field.note', r.note, 'text', 200);
    formErrFn = null; $('formErr').hidden = true; $('formSave').disabled = false; formDirty = false; $('dlgForm').showModal();
  }
  function readForm() {
    var o = { kind: $('form').dataset.kind, id: editing ? editing.id : undefined };
    Array.prototype.forEach.call($('fields').querySelectorAll('[name]'), function (el) { o[el.name] = el.type === 'checkbox' ? el.checked : el.value; });
    return o;
  }
  // 表单和导入的错误信息同样用函数保存，切换语言时重绘
  var formErrFn = null, importErrFn = null;
  function formError(fn) { formErrFn = fn; $('formErr').hidden = false; $('formErr').textContent = fn(); }

  function download(text, name) {
    var a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function setTab(k) { tab = k; render(); }
  function importError(fn) { importErrFn = fn; $('importErr').hidden = false; $('importErr').textContent = fn(); }

  // 跨午夜(或电脑睡眠后)回到页面时刷新倒计时与清单
  function checkDay() { var d = C.today(); if (d !== lastDay) { lastDay = d; render(); } }

  // 其他标签页写入了台账:重新读取,避免用旧数组覆盖对方的修改
  function onStorage(e) {
    if (e.key !== Store.KEY && e.key !== null) return;
    if (store.isMemory() || store.isFailing()) return; // 本页有未写入的修改时不接受同步,避免丢本页数据
    items = C.sanitizeList(store.load()).items; render();
    banner(function () { return t('banner.synced'); });
  }

  // 主题三态：跟随系统 / 浅色 / 深色。沿用旧键 domain-cloud-ledger:theme（旧版只存 light/dark，直接兼容）；
  // 跟随系统时删除该键。index.html 头部脚本在样式表之前按同样规则设置 data-theme，避免闪烁。
  var THEME_KEY = 'domain-cloud-ledger:theme', themeMem = null;
  function themeName(p) { return t('theme.' + p); }
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function themePref() {
    if (themeMem) return themeMem;
    var v = null; try { v = localStorage.getItem(THEME_KEY); } catch (e) {}
    return v === 'light' || v === 'dark' ? v : 'auto';
  }
  function applyTheme() {
    var pref = themePref(), v = pref === 'auto' ? (mq && mq.matches ? 'dark' : 'light') : pref;
    document.documentElement.setAttribute('data-theme', v);
    var b = $('btnTheme'); b.textContent = t('theme.btn', { name: themeName(pref) }); b.setAttribute('aria-label', t('theme.aria', { name: themeName(pref) }));
  }

  // 语言：中文 / English。按钮显示目标语言；切换后立即重绘，不刷新页面，打开的弹窗里已填内容保留
  function paintLangBtn() {
    var b = $('btnLang'); b.textContent = t('lang.toggle'); b.setAttribute('aria-label', t('lang.toggleAria'));
    b.setAttribute('lang', I18N.getLang() === 'zh' ? 'en' : 'zh-CN'); // 按钮文字是目标语言
  }
  function applyLang() {
    I18N.apply(); applyTheme(); paintLangBtn(); paintBanner();
    if (formErrFn && !$('formErr').hidden) $('formErr').textContent = formErrFn();
    if (importErrFn && !$('importErr').hidden) $('importErr').textContent = importErrFn();
    $('exportCopy').textContent = t($('exportCopy').getAttribute('data-copied') || 'btn.copy');
    if (renderErr) renderError(renderErr); else render();
  }

  // 弹窗：点遮罩关闭；新增/编辑表单有未保存内容时，Esc 或点遮罩先确认
  var formDirty = false;
  function guardDialog(dlg, isDirty) {
    dlg.addEventListener('click', function (e) {
      if (e.target !== dlg) return;
      var r = dlg.getBoundingClientRect();
      var inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (inside) return; // 点在弹窗内边距上，不是遮罩
      if (isDirty && isDirty() && !confirm(t('confirm.discard'))) return;
      dlg.close();
    });
    dlg.addEventListener('cancel', function (e) { if (isDirty && isDirty() && !confirm(t('confirm.discard'))) e.preventDefault(); });
  }

  function bind() {
    document.querySelectorAll('.tabs button').forEach(function (b) { b.onclick = function () { setTab(b.dataset.tab); }; });
    if (window.HScroll) window.HScroll.enable(document.querySelector('.tabs'));
    $('q').oninput = render; $('sort').onchange = render;
    $('btnAdd').onclick = function () { if (tab === 'sum') { tab = 'domain'; render(); } openForm(null); };
    $('btnTheme').onclick = function () {
      var next = { auto: 'light', light: 'dark', dark: 'auto' }[themePref()];
      try { if (next === 'auto') localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, next); }
      catch (e) { themeMem = next; banner(function () { return t('theme.saveFail'); }); }
      applyTheme();
    };
    $('btnLang').onclick = function () { I18N.setLang(I18N.getLang() === 'zh' ? 'en' : 'zh'); applyLang(); }; // 存储失败时本次仍然生效
    if (mq) { var onSys = function () { if (themePref() === 'auto') applyTheme(); }; if (mq.addEventListener) mq.addEventListener('change', onSys); else if (mq.addListener) mq.addListener(onSys); }
    // 演示数据:已存在同名条目的跳过,重复点击、切换语言后再点都不会翻倍
    $('btnDemo').onclick = function () {
      var add = demo().filter(function (x, i) { return !demoExists(x, i); });
      if (!add.length) { banner(function () { return t('demo.exists'); }); return; }
      var n = add.length;
      items = items.concat(add); if (persist()) banner(function () { return tn('demo.loaded', n); }); render();
    };
    $('list').onclick = function (e) {
      var btn = e.target.closest('button[data-act]'); if (!btn) return;
      var id = btn.closest('.card').dataset.id, x = items.filter(function (i) { return i.id === id; })[0];
      if (!x) return;
      if (btn.dataset.act === 'edit') openForm(x);
      else if (confirm(t('confirm.delete', { name: x.name }))) { items = items.filter(function (i) { return i.id !== id; }); persist(); render(); }
    };
    $('formCancel').onclick = function () { $('dlgForm').close(); };
    $('form').onsubmit = function (e) {
      e.preventDefault();
      if (!$('dlgForm').hasAttribute('open')) return; // 对话框已关闭(连按回车/连点保存)时忽略
      var raw = readForm(), res = C.normalize(raw);
      if (!res.ok) { formError(function () { return C.normalize(raw).errors.join(t('list.sep')); }); return; }
      var x = res.item;
      if (x.kind === 'domain') {
        var dup = C.findDomain(items, x.name, x.id);
        if (dup) { formError(function () { return t('form.dupDomain', { name: dup.name }); }); return; }
      }
      var note = null;
      if (editing && items.some(function (i) { return i.id === x.id; })) items = items.map(function (i) { return i.id === x.id ? x : i; });
      else {
        if (editing) note = function () { return t('banner.savedAsNew'); };
        items = items.concat([x]);
      }
      $('dlgForm').close(); editing = null;
      if (persist() && note) banner(note);
      render();
    };
    // 导入
    $('btnImport').onclick = function () { $('importText').value = ''; $('file').value = ''; importErrFn = null; $('importErr').hidden = true; $('importOk').disabled = false; $('dlgImport').showModal(); };
    $('importCancel').onclick = function () { $('dlgImport').close(); };
    $('file').onchange = function () {
      var f = $('file').files[0]; if (!f) return;
      $('importErr').hidden = true;
      if (f.size > C.MAX_IMPORT_CHARS) { importError(function () { return t('imp.fileTooBig'); }); $('file').value = ''; return; }
      $('importOk').disabled = true; // 读取完成前不能点导入,避免导入空内容
      var rd = new FileReader();
      rd.onload = function () { $('importText').value = String(rd.result); };
      rd.onerror = function () { importError(function () { return t('imp.readFail'); }); };
      rd.onloadend = function () { $('importOk').disabled = false; };
      rd.readAsText(f);
    };
    $('importOk').onclick = function () {
      if ($('importOk').disabled) return;
      var txt = $('importText').value, res = C.parseImport(txt);
      if (!res.ok) { importError(function () { return C.parseImport(txt).error; }); return; }
      var sk = res.skipped;
      if (!res.items.length) { importError(function () { return sk.length ? t('imp.noValidReasons', { n: sk.length, reasons: reasons(sk) }) : t('imp.noValid', { n: 0 }); }); return; }
      var m = C.mergeImport(items, res.items);
      var parts = function () {
        var p = [];
        if (m.same) p.push(t('imp.same', { n: m.same }));
        if (m.conflict) p.push(t('imp.conflict', { n: m.conflict }));
        if (sk.length) p.push(t('imp.invalid', { n: sk.length, reasons: reasons(sk) }));
        return p.join(t('list.sep'));
      };
      if (!m.added) { importError(function () { return t('imp.nothingNew', { parts: parts() }); }); return; }
      items = m.items; var ok = persist(); $('dlgImport').close(); render();
      var added = m.added;
      if (ok) banner(function () { var p = parts(); return p ? tn('imp.doneWith', added, { parts: p }) : tn('imp.done', added); }, sk.length > 0);
    };
    // 导出
    $('btnExport').onclick = function () { $('exportText').value = C.exportJson(items); $('dlgExport').showModal(); };
    $('exportClose').onclick = function () { $('dlgExport').close(); };
    $('exportDl').onclick = function () { download($('exportText').value, 'domain-cloud-ledger-' + C.today() + '.json'); };
    $('exportCopy').onclick = function () {
      var ta = $('exportText'), mark = function (k) { var b = $('exportCopy'); b.textContent = t(k); b.setAttribute('data-copied', k); };
      var done = function () { mark('exp.copied'); }, fail = function () { mark('exp.copyFail'); };
      ta.select();
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta.value).then(done, fail);
        else if (document.execCommand('copy')) done(); else fail();
      } catch (e) { fail(); }
    };
    guardDialog($('dlgForm'), function () { return formDirty; });
    guardDialog($('dlgImport'), function () { return !!$('importText').value.trim(); });
    guardDialog($('dlgExport'));
    $('fields').addEventListener('input', function () { formDirty = true; });
    $('fields').addEventListener('change', function () { formDirty = true; });
    $('dlgExport').addEventListener('close', function () { $('exportCopy').removeAttribute('data-copied'); $('exportCopy').textContent = t('btn.copy'); });
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) checkDay(); });
    window.addEventListener('focus', checkDay);
    setInterval(checkDay, 60000);
  }

  function init() {
    I18N.apply(); paintLangBtn(); applyTheme();
    var st; try { st = window.localStorage; } catch (e) { st = null; }
    store = Store.create(st);
    var s = C.sanitizeList(store.load()), msgs = [], err = false;
    items = s.items;
    if (store.isMemory()) { msgs.push(STORAGE_MSG); err = true; }
    else if (store.isCorrupt()) {
      var bk = store.isBackedUp();
      msgs.push(function () { return bk ? t('banner.corrupt', { key: Store.BACKUP_KEY }) : t('banner.corruptNoBackup'); });
      err = true;
    }
    if (s.dropped.length) {
      var ok = store.backup(), dropped = s.dropped;
      msgs.push(function () {
        return tn('banner.dropped', dropped.length, { reasons: reasons(dropped) }) + (ok ? t('banner.droppedBackup', { key: Store.BACKUP_KEY }) : t('banner.droppedNoBackup'));
      });
      err = true;
    }
    var warned = s.warned;
    if (warned.length) msgs.push(function () { return tn('banner.warned', warned.length, { name: warned[0].name }); });
    var dup = C.duplicateDomains(items);
    if (dup.length) msgs.push(function () { return t('banner.dupDomains', { names: dup.slice(0, 3).join(t('list.errSep')), more: dup.length > 3 ? t('list.more') : '' }); });
    banner(msgs.length ? function () { return msgs.map(function (f) { return f(); }).join(' '); } : null, err);
    if (store.isMemory()) storageWarn = true;
    bind(); render();
  }
  init();
})();
