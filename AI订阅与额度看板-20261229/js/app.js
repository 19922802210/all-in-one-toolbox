/* 界面层：渲染与事件。文本一律 textContent，避免 XSS */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var store, items = [], view = { q: '', category: 'all', sort: 'expire' }, editingId = null, lastDay = Core.today();
  var t = I18N.t, tn = I18N.tn;
  // 提示条按「种类 + 生成函数」保存，切换语言时重新生成文字；memory 为存储降级提示
  var bannerKind = '', bannerFn = null, bootError = null;
  var MEMORY_TIP = function () { return t('banner.memory'); };

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function toast(msg) { var t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(function () { t.hidden = true; }, 3000); }
  // 防重复点击：同一按钮执行期间禁用（只适用于不会被重新渲染的固定按钮）
  function guard(btn, fn) { if (btn.disabled) return; btn.disabled = true; try { fn(); } finally { setTimeout(function () { btn.disabled = false; }, 400); } }
  // 卡片按钮每次渲染都会重建，禁用旧按钮无效；改为按「动作 + 卡片 id」加时间锁
  var locks = {};
  function lock(key, ms) { var now = Date.now(); if (locks[key] && now - locks[key] < (ms || 600)) return false; locks[key] = now; return true; }
  function persist() {
    var ok = store.save(items);
    if (!ok) showBanner('memory', MEMORY_TIP);
    else if (bannerKind === 'memory') showBanner('', null);
  }
  function showBanner(kind, fn) { bannerKind = fn ? kind : ''; bannerFn = fn; paintBanner(); }
  function paintBanner() { var s = bannerFn ? bannerFn() : ''; $('banner').textContent = s; $('banner').hidden = !s; }
  function confirmBox(text, cb) {
    $('confirmText').textContent = text; var d = $('dlgConfirm');
    d.onclose = function () { var yes = d.returnValue === 'yes'; d.returnValue = ''; if (yes) cb(); };
    d.showModal();
  }
  var money = Core.fmtMoney;

  function renderStats() {
    var s = Core.stats(items), box = $('stats'); box.textContent = '';
    var p1 = el('div', 'panel'); p1.appendChild(el('h3', '', t('stats.spend')));
    var cur = Object.keys(s.spend);
    if (!cur.length) p1.appendChild(el('div', 'meta', t('stats.noSpend')));
    cur.forEach(function (c) { p1.appendChild(el('div', 'big', c + ' ' + money(s.spend[c]))); });
    var p2 = el('div', 'panel'); p2.appendChild(el('h3', '', t('stats.soon', { n: s.soon.length })));
    var ul = el('ul');
    s.soon.forEach(function (x) {
      var li = el('li'); li.appendChild(el('span', 'nm', x.item.name));
      li.appendChild(el('span', 'cd ' + x.level, x.days === 0 ? t('stats.soonToday') : tn('stats.soonDays', x.days))); ul.appendChild(li);
    });
    if (!s.soon.length) p2.appendChild(el('div', 'meta', t('stats.noSoon'))); else p2.appendChild(ul);
    var p3 = el('div', 'panel'); p3.appendChild(el('h3', '', t('stats.usage')));
    var any = false;
    items.forEach(function (x) {
      var u = Core.usageInfo(x); if (!u) return; any = true;
      var r = el('div'); r.appendChild(el('div', 'meta', t(u.over ? 'stats.usageRowOver' : 'stats.usageRow', { name: x.name, pct: u.pct }))); r.appendChild(bar(u)); p3.appendChild(r);
    });
    if (!any) p3.appendChild(el('div', 'meta', t('stats.noUsage')));
    box.appendChild(p1); box.appendChild(p2); box.appendChild(p3);
  }
  function bar(u) { var b = el('div', 'bar'), i = el('i', u.bar >= 100 ? 'full' : u.bar >= 80 ? 'warn' : ''); i.style.width = u.bar + '%'; b.appendChild(i); return b; }

  function renderList() {
    var list = $('list'), empty = $('empty'); list.textContent = '';
    var shown = Core.filterSort(items, view);
    $('loading').hidden = true;
    if (!shown.length) {
      list.hidden = true; empty.hidden = false;
      renderEmpty(empty, !!items.length);
      return;
    }
    empty.hidden = true; list.hidden = false;
    shown.forEach(function (x) { list.appendChild(card(x)); });
  }
  // 空状态：图标 + 说明 + 可用的操作按钮（按钮直接复用顶栏按钮的处理函数）
  function stateBtn(text, cls, fn) { var b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }
  function renderEmpty(box, filtered) {
    box.textContent = ''; box.className = 'state state-empty';
    box.appendChild(el('div', 'state-icon', filtered ? '🔍' : '🗂')).setAttribute('aria-hidden', 'true');
    var acts = el('div', 'state-actions');
    if (filtered) {
      box.appendChild(el('p', '', t('state.emptyFiltered')));
      acts.appendChild(stateBtn(t('btn.clearFilter'), '', function () { $('q').value = ''; $('cat').value = 'all'; view.q = ''; view.category = 'all'; renderList(); $('q').focus(); }));
    } else {
      box.appendChild(el('p', '', t('state.empty')));
      acts.appendChild(stateBtn(t('btn.add'), 'primary', function () { $('btnAdd').click(); }));
      acts.appendChild(stateBtn(t('btn.demo'), '', function () { $('btnDemo').click(); }));
      acts.appendChild(stateBtn(t('btn.import'), '', function () { $('btnImport').click(); }));
    }
    box.appendChild(acts);
  }
  function card(x) {
    var cd = Core.countdown(x.expireDate), c = el('article', 'card lv-' + cd.level);
    c.setAttribute('data-id', x.id);
    var h = el('h2'); h.appendChild(el('span', 'nm', x.name)); h.appendChild(el('span', 'tag', Core.catLabel(x.category))); c.appendChild(h);
    c.appendChild(el('div', 'meta', t('card.plan', { plan: x.plan || t('card.unset') })));
    var line = el('div'); line.appendChild(el('span', 'cd ' + cd.level, cd.text));
    if (x.expireDate) line.appendChild(el('span', 'meta', t('card.date', { date: x.expireDate }))); c.appendChild(line);
    var u = Core.usageInfo(x), unit = x.unit ? ' ' + x.unit : '';
    if (u) {
      c.appendChild(el('div', 'meta' + (u.over ? ' over' : ''), t(u.over ? 'card.quotaOver' : 'card.quota', { used: x.used, total: x.total, unit: unit, pct: u.pct })));
      c.appendChild(bar(u));
    } else if (x.used) c.appendChild(el('div', 'meta', t('card.usedOnly', { used: x.used, unit: unit })));
    if (x.price > 0) c.appendChild(el('div', 'meta', t(x.cycle === 'year' ? 'card.priceYear' : 'card.priceMonth', { cur: x.currency, price: money(x.price) })));
    c.appendChild(el('div', 'meta', t(x.autoRenew ? 'card.autoOn' : 'card.autoOff')));
    if (x.note) c.appendChild(el('div', 'meta', t('card.note', { note: x.note })));
    // 渲染时再校验一次协议，防止绕过导入校验的数据（例如手改 localStorage）
    if (x.url && Core.safeUrl(x.url)) { var a = el('a', 'url', t('card.site')); a.href = x.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.title = x.url; c.appendChild(a); }
    var row = el('div', 'row');
    [[t('btn.edit'), 'edit', function () { openForm(x); }],
     [t('btn.copy'), 'copy', function () { items.push(Core.duplicate(x, items)); persist(); render(); toast(t('toast.copied')); }],
     [t('btn.delete'), 'del', function () { confirmBox(t('confirm.delete', { name: x.name }), function () { items = items.filter(function (y) { return y.id !== x.id; }); persist(); render(); toast(t('toast.deleted')); }); }]
    ].forEach(function (p) {
      var b = el('button', '', p[0]); b.type = 'button'; b.setAttribute('data-act', p[1]);
      b.onclick = function () { if (lock(p[1] + ':' + x.id)) p[2](); }; row.appendChild(b);
    });
    c.appendChild(row); return c;
  }
  function render() { lastDay = Core.today(); if (bootError) { renderError(); return; } renderStats(); renderList(); }

  // ---- 表单 ----
  function openForm(x) {
    editingId = x ? x.id : null; var f = $('form'); f.reset();
    $('formTitle').setAttribute('data-i18n', x ? 'form.edit' : 'form.add'); $('formTitle').textContent = t(x ? 'form.edit' : 'form.add'); $('formErr').textContent = '';
    if (x) Object.keys(x).forEach(function (k) { var i = f.elements[k]; if (!i) return; if (i.type === 'checkbox') i.checked = !!x[k]; else i.value = x[k]; });
    else f.elements.currency.value = 'CNY';
    $('dlgForm').showModal();
  }
  $('form').addEventListener('submit', function (e) {
    e.preventDefault(); var f = e.target, btn = $('formOk'); if (btn.disabled) return;
    var raw = {}; ['name', 'category', 'plan', 'unit', 'total', 'used', 'expireDate', 'price', 'cycle', 'currency', 'url', 'note'].forEach(function (k) { raw[k] = f.elements[k].value; });
    raw.autoRenew = f.elements.autoRenew.checked; if (editingId) raw.id = editingId;
    var r = Core.normalize(raw);
    if (!r.ok) { $('formErr').textContent = r.errors.join('\n'); return; }
    guard(btn, function () {
      var msg = t('toast.saved');
      if (editingId && items.some(function (y) { return y.id === editingId; })) items = items.map(function (y) { return y.id === editingId ? r.item : y; });
      else { if (editingId) msg = t('toast.savedAsNew'); items.push(r.item); }
      persist(); editingId = null; $('dlgForm').close(); render(); toast(msg);
    });
  });
  $('formCancel').onclick = function () { $('dlgForm').close(); };

  // ---- 导入导出 ----
  $('btnImport').onclick = function () { $('impText').value = ''; $('impMsg').textContent = ''; $('impFile').value = ''; $('dlgImport').showModal(); };
  $('impCancel').onclick = function () { $('dlgImport').close(); };
  $('impFile').onchange = function (e) {
    var file = e.target.files[0]; if (!file) return;
    if (file.size > Core.MAX_IMPORT_CHARS) { $('impMsg').textContent = t('imp.fileTooBig', { mb: Math.round(Core.MAX_IMPORT_CHARS / 1e6) }); e.target.value = ''; return; }
    var fr = new FileReader(); $('impMsg').textContent = '';
    fr.onload = function () { $('impText').value = String(fr.result); }; fr.onerror = function () { $('impMsg').textContent = t('imp.readFail'); };
    fr.readAsText(file);
  };
  $('impForm').addEventListener('submit', function (e) {
    e.preventDefault(); var btn = $('impOk'); if (btn.disabled) return;
    var r = Core.parseImport($('impText').value);
    if (!r.ok) { $('impMsg').textContent = r.error; return; }
    if (!r.items.length) { $('impMsg').textContent = t('imp.noValid') + skipText(r.skipped); return; }
    var m = Core.mergeImportReport(items, r.items);
    if (!m.added) { $('impMsg').textContent = tn('imp.allDup', m.duplicates) + skipText(r.skipped); return; }
    guard(btn, function () {
      items = m.items; persist(); $('dlgImport').close(); render();
      toast(tn('imp.done', m.added) + (m.duplicates ? tn('imp.dupSkipped', m.duplicates) : '') + (r.skipped.length ? t('imp.invalidSkipped', { n: r.skipped.length }) : ''));
    });
  });
  function skipText(sk) { return sk.length ? '\n' + sk.slice(0, 5).map(function (s) { return t('imp.skipLine', { n: s.index, errors: s.errors.join(t('list.sep')) }); }).join('\n') + (sk.length > 5 ? '\n' + t('imp.skipMore', { n: sk.length }) : '') : ''; }
  $('btnExport').onclick = function () {
    if (!items.length) { toast(t('toast.nothingToExport')); return; }
    guard($('btnExport'), function () {
      var blob = new Blob([Core.exportJson(items)], { type: 'application/json' }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'ai-quota-board-' + Core.today() + '.json'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000); toast(tn('toast.exported', items.length));
    });
  };

  // ---- 演示数据：全是假平台名，到期日相对今天生成；已存在同名的不重复添加 ----
  // 名称、套餐、单位、备注按当前语言取自 I18N.demo；同一位置的中文或英文名任一已存在都算已有，避免切换语言后重复载入
  function addDays(n) { var d = new Date(); d.setDate(d.getDate() + n); return Core.toYmd(d); }
  $('btnDemo').onclick = function () {
    guard($('btnDemo'), function () {
      var nums = [
        { category: 'sub', total: 500, used: 410, expireDate: addDays(2), price: 20, currency: 'USD', autoRenew: true, url: 'https://example.com/xinghe' },
        { category: 'sub', total: 100, used: 20, expireDate: addDays(6), price: 588, cycle: 'year', currency: 'CNY' },
        { category: 'free', total: 50, used: 12, expireDate: addDays(25) },
        { category: 'api', total: 100, used: 63.5, expireDate: addDays(120), price: 0, currency: 'USD' },
        { category: 'sub', expireDate: addDays(-5), price: 30, currency: 'CNY' }
      ];
      var texts = I18N.demo[I18N.getLang()];
      var have = {}; items.forEach(function (x) { have[x.name] = 1; });
      var add = [];
      nums.forEach(function (d, i) {
        if (have[I18N.demo.zh[i].name] || have[I18N.demo.en[i].name]) return;
        add.push(Object.assign({}, d, texts[i]));
      });
      if (!add.length) { toast(t('toast.demoExists')); return; }
      items = Core.mergeImport(items, add.map(function (d) { return Core.normalize(d).item; })); persist(); render(); toast(t('toast.demoLoaded'));
    });
  };

  $('btnAdd').onclick = function () { openForm(null); };
  $('q').oninput = function () { view.q = this.value; renderList(); };
  $('cat').onchange = function () { view.category = this.value; renderList(); };
  $('sort').onchange = function () { view.sort = this.value; renderList(); };

  // ---- 主题：跟随系统 / 浅色 / 深色 三态，按钮显示当前状态 ----
  // 存储沿用旧键 ai-quota-board:theme：'light' / 'dark' 为手动选择，没有值或 'auto' 为跟随系统（旧版只存 light/dark，可直接兼容）
  var THEME_KEY = 'ai-quota-board:theme';
  function themeName(p) { return t('theme.' + p); }
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function themePref() { var v = null; try { v = localStorage.getItem(THEME_KEY); } catch (e) {} return v === 'light' || v === 'dark' ? v : 'auto'; }
  function applyTheme() {
    var pref = themePref(), v = pref === 'auto' ? (mq && mq.matches ? 'dark' : 'light') : pref;
    document.documentElement.setAttribute('data-theme', v);
    var b = $('btnTheme'); b.textContent = t('theme.btn', { name: themeName(pref) }); b.setAttribute('aria-label', t('theme.aria', { name: themeName(pref) }));
  }
  $('btnTheme').onclick = function () {
    var next = { auto: 'light', light: 'dark', dark: 'auto' }[themePref()];
    try { if (next === 'auto') localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, next); } catch (e) { toast(t('theme.saveFail')); document.documentElement.setAttribute('data-theme', next === 'dark' ? 'dark' : 'light'); return; }
    applyTheme(); toast(t('theme.toast', { name: themeName(next) }));
  };
  if (mq) { var onSys = function () { if (themePref() === 'auto') applyTheme(); }; if (mq.addEventListener) mq.addEventListener('change', onSys); else if (mq.addListener) mq.addListener(onSys); }
  applyTheme();

  // ---- 语言：中文 / English。按钮显示目标语言；切换后立即重绘，不刷新页面，输入框和打开的弹窗内容保留 ----
  function paintLangBtn() {
    var b = $('btnLang'); b.textContent = t('lang.toggle'); b.setAttribute('aria-label', t('lang.toggleAria'));
    b.setAttribute('lang', I18N.getLang() === 'zh' ? 'en' : 'zh-CN'); // 按钮文字是目标语言
  }
  function applyLang() { I18N.apply(); applyTheme(); paintLangBtn(); paintBanner(); if (store || bootError) render(); }
  $('btnLang').onclick = function () {
    I18N.setLang(I18N.getLang() === 'zh' ? 'en' : 'zh'); // 存储失败时本次仍然生效
    applyLang(); toast(t('lang.switched'));
  };
  I18N.apply(); paintLangBtn();

  // ---- 读取并规范化（防止手改或旧版数据里有缺字段、错类型、javascript: 链接） ----
  function loadItems(first) {
    var res = Core.sanitizeList(store.load());
    items = res.items;
    if (store.isUnavailable()) showBanner('memory', MEMORY_TIP);
    else if (store.isCorrupt()) {
      var bk = store.backupOk();
      showBanner('corrupt', function () { return t('banner.corrupt') + (bk ? t('banner.corruptBackup', { key: Store.BACKUP_KEY }) : t('banner.corruptNoBackup')); });
    } else if (res.dropped) {
      store.backup(); var ok = store.backupOk(), n = res.dropped;
      showBanner('dropped', function () { return tn('banner.dropped', n) + (ok ? t('banner.droppedBackup', { key: Store.BACKUP_KEY }) : ''); });
    } else if (!first && bannerKind !== 'memory') showBanner('', null);
  }

  // ---- 多标签页：其他标签页写入后同步，避免旧数据覆盖新数据 ----
  window.addEventListener('storage', function (e) {
    if (e.key !== null && e.key !== Store.KEY) return;
    if (store.isMemory()) return; // 本页处于内存模式时不覆盖内存中的修改
    loadItems(false); render(); toast(t('toast.synced'));
  });

  // ---- 跨午夜：回到页面或每分钟检查一次日期，变了就重新渲染倒计时 ----
  function checkDay() { if (Core.today() !== lastDay) render(); }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) checkDay(); });
  window.addEventListener('focus', checkDay);
  setInterval(checkDay, 60000);

  // 错误状态：说明原因，并给出可用的重试和导入备份
  function renderError() {
    var box = $('empty'); $('loading').hidden = true; $('list').hidden = true; box.hidden = false; box.className = 'state state-error error'; box.textContent = '';
    box.appendChild(el('p', '', t('state.loadFail', { msg: bootError.message })));
    var acts = el('div', 'state-actions');
    acts.appendChild(stateBtn(t('btn.reload'), 'primary', function () { location.reload(); }));
    acts.appendChild(stateBtn(t('btn.importBackup'), '', function () { $('btnImport').click(); }));
    box.appendChild(acts);
  }

  // ---- 启动 ----
  try {
    var st = null; try { st = window.localStorage; } catch (e) {}
    store = Store.create(st); loadItems(true);
    render();
  } catch (e) {
    bootError = e; renderError();
  }
})();
