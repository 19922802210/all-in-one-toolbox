/* 界面层：渲染与事件。文本一律 textContent，避免 XSS */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var store, items = [], view = { q: '', category: 'all', sort: 'expire' }, editingId = null, lastDay = Core.today();
  var MEMORY_TIP = '浏览器存储不可用或已写满，最近的修改只保存在本页内存，刷新会丢失。请先导出 JSON 备份。';

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function toast(msg) { var t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(function () { t.hidden = true; }, 3000); }
  // 防重复点击：同一按钮执行期间禁用（只适用于不会被重新渲染的固定按钮）
  function guard(btn, fn) { if (btn.disabled) return; btn.disabled = true; try { fn(); } finally { setTimeout(function () { btn.disabled = false; }, 400); } }
  // 卡片按钮每次渲染都会重建，禁用旧按钮无效；改为按「动作 + 卡片 id」加时间锁
  var locks = {};
  function lock(key, ms) { var now = Date.now(); if (locks[key] && now - locks[key] < (ms || 600)) return false; locks[key] = now; return true; }
  function persist() {
    var ok = store.save(items);
    if (!ok) showBanner(MEMORY_TIP);
    else if ($('banner').textContent === MEMORY_TIP) showBanner('');
  }
  function showBanner(t) { $('banner').textContent = t; $('banner').hidden = !t; }
  function confirmBox(text, cb) {
    $('confirmText').textContent = text; var d = $('dlgConfirm');
    d.onclose = function () { var yes = d.returnValue === 'yes'; d.returnValue = ''; if (yes) cb(); };
    d.showModal();
  }
  var money = Core.fmtMoney;

  function renderStats() {
    var s = Core.stats(items), box = $('stats'); box.textContent = '';
    var p1 = el('div', 'panel'); p1.appendChild(el('h3', '', '月度订阅支出（各币种分开，年付按 1/12）'));
    var cur = Object.keys(s.spend);
    if (!cur.length) p1.appendChild(el('div', 'meta', '暂无付费订阅'));
    cur.forEach(function (c) { p1.appendChild(el('div', 'big', c + ' ' + money(s.spend[c]))); });
    var p2 = el('div', 'panel'); p2.appendChild(el('h3', '', '30 天内到期（' + s.soon.length + '）'));
    var ul = el('ul');
    s.soon.forEach(function (x) {
      var li = el('li'); li.appendChild(el('span', 'nm', x.item.name));
      li.appendChild(el('span', 'cd ' + x.level, x.days === 0 ? '今天到期' : x.days + ' 天')); ul.appendChild(li);
    });
    if (!s.soon.length) p2.appendChild(el('div', 'meta', '没有即将到期的项目')); else p2.appendChild(ul);
    var p3 = el('div', 'panel'); p3.appendChild(el('h3', '', '额度使用率'));
    var any = false;
    items.forEach(function (x) {
      var u = Core.usageInfo(x); if (!u) return; any = true;
      var r = el('div'); r.appendChild(el('div', 'meta', x.name + ' ' + u.pct + '%' + (u.over ? '（已超额）' : ''))); r.appendChild(bar(u)); p3.appendChild(r);
    });
    if (!any) p3.appendChild(el('div', 'meta', '没有设置总量的项目'));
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
      box.appendChild(el('p', '', '没有符合搜索或筛选条件的平台'));
      acts.appendChild(stateBtn('清除搜索和筛选', '', function () { $('q').value = ''; $('cat').value = 'all'; view.q = ''; view.category = 'all'; renderList(); $('q').focus(); }));
    } else {
      box.appendChild(el('p', '', '还没有平台。点「新增平台」或「载入演示数据」开始。'));
      acts.appendChild(stateBtn('+ 新增平台', 'primary', function () { $('btnAdd').click(); }));
      acts.appendChild(stateBtn('载入演示数据', '', function () { $('btnDemo').click(); }));
      acts.appendChild(stateBtn('导入 JSON', '', function () { $('btnImport').click(); }));
    }
    box.appendChild(acts);
  }
  function card(x) {
    var cd = Core.countdown(x.expireDate), c = el('article', 'card lv-' + cd.level);
    c.setAttribute('data-id', x.id);
    var h = el('h2'); h.appendChild(el('span', 'nm', x.name)); h.appendChild(el('span', 'tag', Core.CATEGORIES[x.category])); c.appendChild(h);
    c.appendChild(el('div', 'meta', '套餐：' + (x.plan || '未填')));
    var line = el('div'); line.appendChild(el('span', 'cd ' + cd.level, cd.text));
    if (x.expireDate) line.appendChild(el('span', 'meta', '（' + x.expireDate + '）')); c.appendChild(line);
    var u = Core.usageInfo(x), unit = x.unit ? ' ' + x.unit : '';
    if (u) {
      c.appendChild(el('div', 'meta' + (u.over ? ' over' : ''), '额度：' + x.used + ' / ' + x.total + unit + '（' + u.pct + '%' + (u.over ? '，已超额' : '') + '）'));
      c.appendChild(bar(u));
    } else if (x.used) c.appendChild(el('div', 'meta', '已用：' + x.used + unit + '（未填总量）'));
    if (x.price > 0) c.appendChild(el('div', 'meta', '续费：' + x.currency + ' ' + money(x.price) + ' / ' + (x.cycle === 'year' ? '年' : '月')));
    c.appendChild(el('div', 'meta', '自动续费：' + (x.autoRenew ? '是' : '否') + '（仅记录）'));
    if (x.note) c.appendChild(el('div', 'meta', '备注：' + x.note));
    // 渲染时再校验一次协议，防止绕过导入校验的数据（例如手改 localStorage）
    if (x.url && Core.safeUrl(x.url)) { var a = el('a', 'url', '官网'); a.href = x.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.title = x.url; c.appendChild(a); }
    var row = el('div', 'row');
    [['编辑', 'edit', function () { openForm(x); }],
     ['复制', 'copy', function () { items.push(Core.duplicate(x, items)); persist(); render(); toast('已复制'); }],
     ['删除', 'del', function () { confirmBox('确认删除「' + x.name + '」？', function () { items = items.filter(function (y) { return y.id !== x.id; }); persist(); render(); toast('已删除'); }); }]
    ].forEach(function (p) {
      var b = el('button', '', p[0]); b.type = 'button'; b.setAttribute('data-act', p[1]);
      b.onclick = function () { if (lock(p[1] + ':' + x.id)) p[2](); }; row.appendChild(b);
    });
    c.appendChild(row); return c;
  }
  function render() { lastDay = Core.today(); renderStats(); renderList(); }

  // ---- 表单 ----
  function openForm(x) {
    editingId = x ? x.id : null; var f = $('form'); f.reset();
    $('formTitle').textContent = x ? '编辑平台' : '新增平台'; $('formErr').textContent = '';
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
      var msg = '已保存';
      if (editingId && items.some(function (y) { return y.id === editingId; })) items = items.map(function (y) { return y.id === editingId ? r.item : y; });
      else { if (editingId) msg = '原卡片已在其他标签页被删除，已另存为新卡片'; items.push(r.item); }
      persist(); editingId = null; $('dlgForm').close(); render(); toast(msg);
    });
  });
  $('formCancel').onclick = function () { $('dlgForm').close(); };

  // ---- 导入导出 ----
  $('btnImport').onclick = function () { $('impText').value = ''; $('impMsg').textContent = ''; $('impFile').value = ''; $('dlgImport').showModal(); };
  $('impCancel').onclick = function () { $('dlgImport').close(); };
  $('impFile').onchange = function (e) {
    var file = e.target.files[0]; if (!file) return;
    if (file.size > Core.MAX_IMPORT_CHARS) { $('impMsg').textContent = '文件过大（超过 ' + Math.round(Core.MAX_IMPORT_CHARS / 1e6) + 'MB），请拆分后再导入'; e.target.value = ''; return; }
    var fr = new FileReader(); $('impMsg').textContent = '';
    fr.onload = function () { $('impText').value = String(fr.result); }; fr.onerror = function () { $('impMsg').textContent = '读取文件失败'; };
    fr.readAsText(file);
  };
  $('impForm').addEventListener('submit', function (e) {
    e.preventDefault(); var btn = $('impOk'); if (btn.disabled) return;
    var r = Core.parseImport($('impText').value);
    if (!r.ok) { $('impMsg').textContent = r.error; return; }
    if (!r.items.length) { $('impMsg').textContent = '没有可导入的有效卡片' + skipText(r.skipped); return; }
    var m = Core.mergeImportReport(items, r.items);
    if (!m.added) { $('impMsg').textContent = '没有新卡片：' + m.duplicates + ' 张与现有卡片完全相同，已跳过' + skipText(r.skipped); return; }
    guard(btn, function () {
      items = m.items; persist(); $('dlgImport').close(); render();
      toast('已导入 ' + m.added + ' 张' + (m.duplicates ? '，重复 ' + m.duplicates + ' 张已跳过' : '') + (r.skipped.length ? '，无效 ' + r.skipped.length + ' 张已跳过' : ''));
    });
  });
  function skipText(sk) { return sk.length ? '\n' + sk.slice(0, 5).map(function (s) { return '第 ' + s.index + ' 条：' + s.errors.join('、'); }).join('\n') + (sk.length > 5 ? '\n……共 ' + sk.length + ' 条无效' : '') : ''; }
  $('btnExport').onclick = function () {
    if (!items.length) { toast('还没有数据可导出'); return; }
    guard($('btnExport'), function () {
      var blob = new Blob([Core.exportJson(items)], { type: 'application/json' }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'ai-quota-board-' + Core.today() + '.json'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000); toast('已导出 ' + items.length + ' 张');
    });
  };

  // ---- 演示数据：全是假平台名，到期日相对今天生成；已存在同名的不重复添加 ----
  function addDays(n) { var d = new Date(); d.setDate(d.getDate() + n); return Core.toYmd(d); }
  $('btnDemo').onclick = function () {
    guard($('btnDemo'), function () {
      var demo = [
        { name: '星河对话（演示）', category: 'sub', plan: 'Pro 月付', total: 500, used: 410, unit: '次', expireDate: addDays(2), price: 20, currency: 'USD', autoRenew: true, note: '假数据', url: 'https://example.com/xinghe' },
        { name: '墨云写作（演示）', category: 'sub', plan: '年度会员', total: 100, used: 20, unit: '万字', expireDate: addDays(6), price: 588, cycle: 'year', currency: 'CNY' },
        { name: '青岚绘图（演示）', category: 'free', plan: '免费版', total: 50, used: 12, unit: '张', expireDate: addDays(25) },
        { name: '云帆接口（演示）', category: 'api', plan: '预付费', total: 100, used: 63.5, unit: '美元', expireDate: addDays(120), price: 0, currency: 'USD' },
        { name: '旧版助手（演示）', category: 'sub', plan: '基础', expireDate: addDays(-5), price: 30, currency: 'CNY' }
      ];
      var have = {}; items.forEach(function (x) { have[x.name] = 1; });
      var add = demo.filter(function (d) { return !have[d.name]; });
      if (!add.length) { toast('演示数据已在列表中'); return; }
      items = Core.mergeImport(items, add.map(function (d) { return Core.normalize(d).item; })); persist(); render(); toast('已载入演示数据');
    });
  };

  $('btnAdd').onclick = function () { openForm(null); };
  $('q').oninput = function () { view.q = this.value; renderList(); };
  $('cat').onchange = function () { view.category = this.value; renderList(); };
  $('sort').onchange = function () { view.sort = this.value; renderList(); };

  // ---- 主题：跟随系统 / 浅色 / 深色 三态，按钮显示当前状态 ----
  // 存储沿用旧键 ai-quota-board:theme：'light' / 'dark' 为手动选择，没有值或 'auto' 为跟随系统（旧版只存 light/dark，可直接兼容）
  var THEME_KEY = 'ai-quota-board:theme', THEME_NAMES = { auto: '跟随系统', light: '浅色', dark: '深色' };
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function themePref() { var t = null; try { t = localStorage.getItem(THEME_KEY); } catch (e) {} return t === 'light' || t === 'dark' ? t : 'auto'; }
  function applyTheme() {
    var pref = themePref(), t = pref === 'auto' ? (mq && mq.matches ? 'dark' : 'light') : pref;
    document.documentElement.setAttribute('data-theme', t);
    var b = $('btnTheme'); b.textContent = '主题：' + THEME_NAMES[pref]; b.setAttribute('aria-label', '切换主题，当前：' + THEME_NAMES[pref]);
  }
  $('btnTheme').onclick = function () {
    var next = { auto: 'light', light: 'dark', dark: 'auto' }[themePref()];
    try { if (next === 'auto') localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, next); } catch (e) { toast('无法保存主题设置，本次仅临时生效'); document.documentElement.setAttribute('data-theme', next === 'dark' ? 'dark' : 'light'); return; }
    applyTheme(); toast('主题：' + THEME_NAMES[next]);
  };
  if (mq) { var onSys = function () { if (themePref() === 'auto') applyTheme(); }; if (mq.addEventListener) mq.addEventListener('change', onSys); else if (mq.addListener) mq.addListener(onSys); }
  applyTheme();

  // ---- 读取并规范化（防止手改或旧版数据里有缺字段、错类型、javascript: 链接） ----
  function loadItems(first) {
    var res = Core.sanitizeList(store.load());
    items = res.items;
    if (store.isUnavailable()) showBanner(MEMORY_TIP);
    else if (store.isCorrupt()) showBanner('检测到本地数据损坏，列表显示为空。' + (store.backupOk() ? '原始内容已备份到 localStorage 的 ' + Store.BACKUP_KEY + ' 键。' : '备份失败，请先不要新增，以免覆盖原数据。'));
    else if (res.dropped) { store.backup(); showBanner('本地数据中有 ' + res.dropped + ' 条无效记录，已忽略。' + (store.backupOk() ? '原始内容已备份到 ' + Store.BACKUP_KEY + ' 键。' : '')); }
    else if (!first && $('banner').textContent !== MEMORY_TIP) showBanner('');
  }

  // ---- 多标签页：其他标签页写入后同步，避免旧数据覆盖新数据 ----
  window.addEventListener('storage', function (e) {
    if (e.key !== null && e.key !== Store.KEY) return;
    if (store.isMemory()) return; // 本页处于内存模式时不覆盖内存中的修改
    loadItems(false); render(); toast('其他标签页修改了数据，已同步');
  });

  // ---- 跨午夜：回到页面或每分钟检查一次日期，变了就重新渲染倒计时 ----
  function checkDay() { if (Core.today() !== lastDay) render(); }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) checkDay(); });
  window.addEventListener('focus', checkDay);
  setInterval(checkDay, 60000);

  // ---- 启动 ----
  try {
    var st = null; try { st = window.localStorage; } catch (e) {}
    store = Store.create(st); loadItems(true);
    render();
  } catch (e) {
    // 错误状态：说明原因，并给出可用的重试和导入备份
    var box = $('empty'); $('loading').hidden = true; box.hidden = false; box.className = 'state state-error error'; box.textContent = '';
    box.appendChild(el('p', '', '加载失败：' + e.message));
    var acts = el('div', 'state-actions');
    acts.appendChild(stateBtn('重新加载', 'primary', function () { location.reload(); }));
    acts.appendChild(stateBtn('导入 JSON 备份', '', function () { $('btnImport').click(); }));
    box.appendChild(acts);
  }
})();
