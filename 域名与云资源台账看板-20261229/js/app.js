/* 界面:三个标签页(域名/云资源/汇总),依赖 Core 与 Store */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var C = Core;
  var store, items = [], tab = 'domain', editing = null, lastDay = C.today(), storageWarn = false;
  var STORAGE_MSG = '浏览器存储不可用或已写满,数据暂存在本页内存中,刷新会丢失。请导出 JSON 备份,或清理空间后再保存一次。';

  // 演示数据:全部为假域名/假平台
  function demo() {
    var d = function (n) { var x = new Date(); x.setDate(x.getDate() + n); return C.toYmd(x); };
    return [
      { kind: 'domain', name: 'demo.example.com', registrar: '示例注册商', regDate: d(-700), expireDate: d(12), autoRenew: true, dns: '示例DNS', purpose: '演示站点', price: 68, note: '演示数据' },
      { kind: 'domain', name: 'blog.example.org', registrar: '示例注册商', regDate: d(-1000), expireDate: d(2), autoRenew: false, dns: '示例DNS', purpose: '博客', price: 88 },
      { kind: 'domain', name: 'old.example.net', registrar: '示例注册商B', regDate: d(-2000), expireDate: d(-5), autoRenew: false, dns: '', purpose: '已弃用', price: 55 },
      { kind: 'domain', name: 'long.example.com', registrar: '示例注册商B', regDate: d(-30), expireDate: d(335), autoRenew: true, dns: '示例DNS', purpose: '备用', price: 70 },
      { kind: 'cloud', name: '示例云A', type: 'vps', spec: '2核2G 40G', expireDate: d(25), price: 30, cycle: 'month', autoRenew: false, note: '演示数据' },
      { kind: 'cloud', name: '示例云B', type: 'desktop', spec: '4核8G', expireDate: d(70), price: 600, cycle: 'year', autoRenew: true },
      { kind: 'cloud', name: '示例云C', type: 'free', spec: '免费额度 1年', expireDate: d(6), price: 0, cycle: 'month', autoRenew: false }
    ].map(function (r) { return C.normalize(r).item; });
  }

  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Number(n).toFixed(2); }
  function money(m) { var k = Object.keys(m); return k.length ? k.map(function (c) { return c + ' ' + fmt(m[c]); }).join(' / ') : '0.00'; }
  function typeLabel(x) { return x.kind === 'domain' ? '域名' : (C.CLOUD_TYPES.hasOwnProperty(x.type) ? C.CLOUD_TYPES[x.type] : '-'); }

  function banner(msg, isErr) { var b = $('banner'); b.hidden = !msg; b.textContent = msg || ''; b.className = 'banner' + (isErr ? ' error' : ''); storageWarn = false; }
  function persist() {
    var ok = store.save(items);
    if (!ok) { banner(STORAGE_MSG, true); storageWarn = true; }
    else if (storageWarn) banner('');
    return ok;
  }
  function reasons(skipped) {
    return skipped.slice(0, 3).map(function (s) { return '第 ' + s.index + ' 条:' + s.errors.join('、'); }).join(';') + (skipped.length > 3 ? ' 等' : '');
  }

  function card(x) {
    var c = C.countdown(x.expireDate), lines = [];
    if (x.kind === 'domain') {
      var d = C.domainInfo(x.name);
      if (!d.ok) lines.push('注意:域名格式不规范,请编辑修正');
      else if (d.ascii !== x.name) lines.push('Punycode:' + d.ascii);
      lines.push('注册商:' + (x.registrar || '-') + ' · DNS:' + (x.dns || '-'));
      lines.push('用途:' + (x.purpose || '-') + ' · 注册日:' + (x.regDate || '-'));
      lines.push('年费:' + (x.price > 0 ? x.currency + ' ' + fmt(x.price) : '未填(不计入估算)'));
    } else {
      lines.push(typeLabel(x) + ' · ' + (x.spec || '-'));
      lines.push('费用:' + (x.price > 0 ? x.currency + ' ' + fmt(x.price) + '/' + (x.cycle === 'year' ? '年' : '月') : x.type === 'free' ? '免费(不计入估算)' : '未填(不计入估算)'));
    }
    lines.push('到期日:' + (x.expireDate || '未设置') + ' · 自动续费:' + (x.autoRenew ? '是' : '否'));
    if (x.note) lines.push('备注:' + x.note);
    return '<article class="card ' + c.level + '" data-id="' + esc(x.id) + '"><h3>' + esc(x.name) + '</h3><div class="cd ' + c.level + '">' + esc(c.text) + '</div>' +
      lines.map(function (l) { return '<div class="meta">' + esc(l) + '</div>'; }).join('') +
      '<div class="row"><button type="button" data-act="edit">编辑</button><button type="button" data-act="del">删除</button></div></article>';
  }

  function summaryTable(rows, title) {
    if (!rows.length) return '<h3>' + esc(title) + '</h3><div class="state">暂无</div>';
    return '<h3>' + esc(title) + '</h3><div class="tbl"><table><tr><th>名称</th><th>类型</th><th>到期日</th><th>倒计时</th><th>自动续费</th></tr>' + rows.map(function (r) {
      var x = r.item;
      return '<tr><td>' + esc(x.name) + '</td><td>' + esc(typeLabel(x)) + '</td><td>' + esc(x.expireDate) + '</td><td class="cd ' + r.level + '">' + esc(C.countdown(x.expireDate).text) + '</td><td>' + (x.autoRenew ? '是' : '否') + '</td></tr>';
    }).join('') + '</table></div>';
  }

  function renderSummary() {
    var s = C.summary(items), noRenew = Object.keys(s.annualNoRenew).length ? money(s.annualNoRenew) : '无';
    $('summary').innerHTML = '<div class="stats"><div class="stat">30 天内到期<b>' + s.within30.length + '</b></div><div class="stat">90 天内到期<b>' + s.within90.length + '</b></div>' +
      '<div class="stat">已过期<b>' + s.expired + '</b></div><div class="stat">未设到期日<b>' + s.noDate + '</b></div>' +
      '<div class="stat">年度费用估算(年化)<b id="annual">' + esc(money(s.annual)) + '</b><span class="meta">其中未开自动续费:<span id="annualNoRenew">' + esc(noRenew) + '</span></span></div></div>' +
      '<p class="meta" id="sumRule">估算口径:按当前在用条目折算一年的费用,不是某个日历年的账单。计入未过期(含今天到期)且费用大于 0 的条目,月付×12、年付×1,域名按年费,不同币种分开计;未设到期日的条目也计入。' +
      '已计入 ' + s.counted + ' 条;未计入:已过期 ' + s.expired + ' 条(如已续费请更新到期日),费用为 0 或未填 ' + s.zeroPrice + ' 条(其中免费额度 ' + s.free + ' 条)。</p>' +
      '<p class="meta">到期清单按剩余天数统计,含今天到期和正好第 30/90 天的条目,不含已过期和未设到期日的条目。</p>' +
      summaryTable(s.within30, '30 天内到期(0–30 天)') + summaryTable(s.within90, '90 天内到期(0–90 天,含 30 天内)');
  }

  function render() {
    try {
      $('loading').hidden = true;
      document.querySelectorAll('.tabs button').forEach(function (b) { var on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
      var isSum = tab === 'sum';
      $('toolbar').hidden = isSum; $('list').hidden = true; $('empty').hidden = true; $('summary').hidden = !isSum;
      if (isSum) { renderSummary(); return; }
      var list = C.filterSort(items, { kind: tab, q: $('q').value, sort: $('sort').value });
      if (!list.length) {
        var has = items.some(function (x) { return x.kind === tab; });
        $('empty').hidden = false;
        $('empty').textContent = has ? '没有匹配的记录' : '还没有' + C.KINDS[tab] + '记录。点“新增”添加,或“载入演示数据”体验。';
        return;
      }
      $('list').hidden = false; $('list').innerHTML = list.map(card).join('');
    } catch (e) {
      $('list').hidden = true; $('summary').hidden = true; $('empty').hidden = false;
      $('empty').textContent = '页面显示出错:' + (e && e.message) + '。请先导出 JSON 备份。';
    }
  }

  // 表单字段
  function field(name, label, val, type, opts) {
    var v = val === undefined || val === null ? '' : val;
    if (type === 'checkbox') return '<label class="chk"><input type="checkbox" name="' + name + '"' + (v ? ' checked' : '') + '>' + esc(label) + '</label>';
    if (type === 'select') return '<label>' + esc(label) + '<select name="' + name + '">' + Object.keys(opts).map(function (k) { return '<option value="' + esc(k) + '"' + (k === v ? ' selected' : '') + '>' + esc(opts[k]) + '</option>'; }).join('') + '</select></label>';
    var max = typeof opts === 'number' ? ' maxlength="' + opts + '"' : '';
    return '<label>' + esc(label) + '<input name="' + name + '" type="' + (type || 'text') + '" value="' + esc(v) + '"' + max + (type === 'number' ? ' min="0" step="0.01"' : '') + '></label>';
  }
  function openForm(x) {
    editing = x || null;
    var kind = x ? x.kind : tab === 'cloud' ? 'cloud' : 'domain', r = x || {};
    var price = r.price > 0 ? r.price : '';
    $('formTitle').textContent = (x ? '编辑' : '新增') + C.KINDS[kind];
    $('form').dataset.kind = kind;
    $('fields').innerHTML = kind === 'domain'
      ? field('name', '域名 *(如 example.com,支持中文域名)', r.name, 'text', 253) + field('registrar', '注册商', r.registrar, 'text', 40) + field('regDate', '注册日', r.regDate, 'date') + field('expireDate', '到期日', r.expireDate, 'date') +
        field('dns', 'DNS 托管', r.dns, 'text', 40) + field('purpose', '用途', r.purpose, 'text', 60) + field('price', '年费(可选,汇总用)', price, 'number') + field('currency', '币种(3 个字母,如 CNY、USD)', r.currency || 'CNY', 'text', 3) + field('autoRenew', '自动续费', r.autoRenew, 'checkbox') + field('note', '备注', r.note, 'text', 200)
      : field('name', '平台 *', r.name, 'text', 40) + field('type', '类型', r.type || 'vps', 'select', C.CLOUD_TYPES) + field('spec', '规格', r.spec, 'text', 60) + field('expireDate', '到期日', r.expireDate, 'date') +
        field('price', '费用(免费额度填 0 或留空)', price, 'number') + field('cycle', '计费周期', r.cycle || 'month', 'select', C.CYCLES) + field('currency', '币种(3 个字母,如 CNY、USD)', r.currency || 'CNY', 'text', 3) + field('autoRenew', '自动续费', r.autoRenew, 'checkbox') + field('note', '备注', r.note, 'text', 200);
    $('formErr').hidden = true; $('formSave').disabled = false; $('dlgForm').showModal();
  }
  function readForm() {
    var o = { kind: $('form').dataset.kind, id: editing ? editing.id : undefined };
    Array.prototype.forEach.call($('fields').querySelectorAll('[name]'), function (el) { o[el.name] = el.type === 'checkbox' ? el.checked : el.value; });
    return o;
  }
  function formError(msg) { $('formErr').hidden = false; $('formErr').textContent = msg; }

  function download(text, name) {
    var a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function setTab(t) { tab = t; render(); }
  function importError(msg) { $('importErr').hidden = false; $('importErr').textContent = msg; }

  // 跨午夜(或电脑睡眠后)回到页面时刷新倒计时与清单
  function checkDay() { var t = C.today(); if (t !== lastDay) { lastDay = t; render(); } }

  // 其他标签页写入了台账:重新读取,避免用旧数组覆盖对方的修改
  function onStorage(e) {
    if (e.key !== Store.KEY && e.key !== null) return;
    if (store.isMemory() || store.isFailing()) return; // 本页有未写入的修改时不接受同步,避免丢本页数据
    items = C.sanitizeList(store.load()).items; render();
    banner('其他标签页修改了台账,已同步最新数据。');
  }

  function bind() {
    document.querySelectorAll('.tabs button').forEach(function (b) { b.onclick = function () { setTab(b.dataset.tab); }; });
    $('q').oninput = render; $('sort').onchange = render;
    $('btnAdd').onclick = function () { if (tab === 'sum') { tab = 'domain'; render(); } openForm(null); };
    $('btnTheme').onclick = function () {
      var n = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = n; try { localStorage.setItem('domain-cloud-ledger:theme', n); } catch (e) {}
    };
    // 演示数据:已存在同名条目的跳过,重复点击不会翻倍
    $('btnDemo').onclick = function () {
      var add = demo().filter(function (x) {
        return x.kind === 'domain' ? !C.findDomain(items, x.name) : !items.some(function (i) { return i.kind === 'cloud' && i.name === x.name; });
      });
      if (!add.length) { banner('演示数据已存在,未重复添加。'); return; }
      items = items.concat(add); if (persist()) banner('已载入 ' + add.length + ' 条演示数据。'); render();
    };
    $('list').onclick = function (e) {
      var btn = e.target.closest('button[data-act]'); if (!btn) return;
      var id = btn.closest('.card').dataset.id, x = items.filter(function (i) { return i.id === id; })[0];
      if (!x) return;
      if (btn.dataset.act === 'edit') openForm(x);
      else if (confirm('确定删除「' + x.name + '」?此操作不可撤销。')) { items = items.filter(function (i) { return i.id !== id; }); persist(); render(); }
    };
    $('formCancel').onclick = function () { $('dlgForm').close(); };
    $('form').onsubmit = function (e) {
      e.preventDefault();
      if (!$('dlgForm').hasAttribute('open')) return; // 对话框已关闭(连按回车/连点保存)时忽略
      var res = C.normalize(readForm());
      if (!res.ok) { formError(res.errors.join(';')); return; }
      var x = res.item;
      if (x.kind === 'domain') {
        var dup = C.findDomain(items, x.name, x.id);
        if (dup) { formError('域名已存在:' + dup.name + '(同一域名不区分大小写,中文域名与 punycode 视为同一个)'); return; }
      }
      var note = '';
      if (editing && items.some(function (i) { return i.id === x.id; })) items = items.map(function (i) { return i.id === x.id ? x : i; });
      else {
        if (editing) note = '该条目已在其他标签页被删除,已另存为新条目。';
        items = items.concat([x]);
      }
      $('dlgForm').close(); editing = null;
      if (persist() && note) banner(note);
      render();
    };
    // 导入
    $('btnImport').onclick = function () { $('importText').value = ''; $('file').value = ''; $('importErr').hidden = true; $('importOk').disabled = false; $('dlgImport').showModal(); };
    $('importCancel').onclick = function () { $('dlgImport').close(); };
    $('file').onchange = function () {
      var f = $('file').files[0]; if (!f) return;
      $('importErr').hidden = true;
      if (f.size > C.MAX_IMPORT_CHARS) { importError('文件超过 2MB 上限,请拆分后分批导入。'); $('file').value = ''; return; }
      $('importOk').disabled = true; // 读取完成前不能点导入,避免导入空内容
      var rd = new FileReader();
      rd.onload = function () { $('importText').value = String(rd.result); };
      rd.onerror = function () { importError('读取文件失败'); };
      rd.onloadend = function () { $('importOk').disabled = false; };
      rd.readAsText(f);
    };
    $('importOk').onclick = function () {
      if ($('importOk').disabled) return;
      var res = C.parseImport($('importText').value);
      if (!res.ok) { importError(res.error); return; }
      if (!res.items.length) { importError('没有可导入的有效记录(跳过 ' + res.skipped.length + ' 条)' + (res.skipped.length ? ':' + reasons(res.skipped) : '')); return; }
      var m = C.mergeImport(items, res.items), parts = [];
      if (m.same) parts.push('与现有完全相同已跳过 ' + m.same + ' 条');
      if (m.conflict) parts.push('同名域名已存在已跳过 ' + m.conflict + ' 条(未覆盖现有数据)');
      if (res.skipped.length) parts.push('无效已跳过 ' + res.skipped.length + ' 条(' + reasons(res.skipped) + ')');
      if (!m.added) { importError('没有新记录可导入:' + parts.join(';') + '。'); return; }
      items = m.items; var ok = persist(); $('dlgImport').close(); render();
      if (ok) banner('已导入 ' + m.added + ' 条' + (parts.length ? ';' + parts.join(';') : '') + '。', res.skipped.length > 0);
    };
    // 导出
    $('btnExport').onclick = function () { $('exportText').value = C.exportJson(items); $('dlgExport').showModal(); };
    $('exportClose').onclick = function () { $('dlgExport').close(); };
    $('exportDl').onclick = function () { download($('exportText').value, 'domain-cloud-ledger-' + C.today() + '.json'); };
    $('exportCopy').onclick = function () {
      var t = $('exportText'), done = function () { $('exportCopy').textContent = '已复制'; }, fail = function () { $('exportCopy').textContent = '复制失败,请手动全选复制'; };
      t.select();
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t.value).then(done, fail);
        else if (document.execCommand('copy')) done(); else fail();
      } catch (e) { fail(); }
    };
    $('dlgExport').addEventListener('close', function () { $('exportCopy').textContent = '复制'; });
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) checkDay(); });
    window.addEventListener('focus', checkDay);
    setInterval(checkDay, 60000);
  }

  function init() {
    try { var th = localStorage.getItem('domain-cloud-ledger:theme'); if (th === 'dark' || th === 'light') document.documentElement.dataset.theme = th; else if (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) document.documentElement.dataset.theme = 'dark'; } catch (e) {}
    var st; try { st = window.localStorage; } catch (e) { st = null; }
    store = Store.create(st);
    var s = C.sanitizeList(store.load()), msgs = [], err = false;
    items = s.items;
    if (store.isMemory()) { msgs.push(STORAGE_MSG); err = true; }
    else if (store.isCorrupt()) {
      msgs.push(store.isBackedUp() ? '本地数据损坏,原文已备份到 ' + Store.BACKUP_KEY + ' 键,以空台账启动。' : '本地数据损坏且备份失败,请先不要新增,以免覆盖原数据。');
      err = true;
    }
    if (s.dropped.length) {
      var ok = store.backup();
      msgs.push('本地数据中有 ' + s.dropped.length + ' 条无效记录未显示(' + reasons(s.dropped) + ')。' +
        (ok ? '原文已备份到 ' + Store.BACKUP_KEY + ' 键。' : '备份失败,请先不要新增或修改,以免覆盖原数据。'));
      err = true;
    }
    if (s.warned.length) msgs.push('有 ' + s.warned.length + ' 个域名格式不规范(如 ' + s.warned[0].name + '),请编辑修正。');
    var dup = C.duplicateDomains(items);
    if (dup.length) msgs.push('台账中有重复域名:' + dup.slice(0, 3).join('、') + (dup.length > 3 ? ' 等' : '') + ',请删除多余条目。');
    banner(msgs.join(' '), err);
    if (store.isMemory()) storageWarn = true;
    bind(); render();
  }
  init();
})();
