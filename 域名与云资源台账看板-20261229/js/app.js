/* 界面:三个标签页(域名/云资源/汇总),依赖 Core 与 Store */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var C = Core;
  var store, items = [], tab = 'domain', editing = null, busy = false;

  // 演示数据:全部为假域名/假平台
  function demo() {
    var t = C.today(), d = function (n) { var x = new Date(); x.setDate(x.getDate() + n); return C.toYmd(x); };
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
  function money(m) { var k = Object.keys(m); return k.length ? k.map(function (c) { return c + ' ' + m[c].toFixed(2); }).join(' / ') : '0'; }

  function banner(msg, isErr) { var b = $('banner'); b.hidden = !msg; b.textContent = msg || ''; b.className = 'banner' + (isErr ? ' error' : ''); }
  function persist() {
    var ok = store.save(items);
    if (!ok) banner('浏览器存储不可用,数据只在本次页面内有效,请及时导出 JSON 备份。', true);
  }

  function card(x) {
    var c = C.countdown(x.expireDate), lines = [];
    if (x.kind === 'domain') {
      lines.push('注册商:' + (x.registrar || '-') + ' · DNS:' + (x.dns || '-'));
      lines.push('用途:' + (x.purpose || '-') + ' · 注册日:' + (x.regDate || '-'));
      lines.push('年费:' + (x.price ? x.currency + ' ' + x.price : '-'));
    } else {
      lines.push(C.CLOUD_TYPES[x.type] + ' · ' + (x.spec || '-'));
      lines.push('费用:' + (x.price ? x.currency + ' ' + x.price + '/' + (x.cycle === 'year' ? '年' : '月') : '0'));
    }
    lines.push('到期日:' + (x.expireDate || '-') + ' · 自动续费:' + (x.autoRenew ? '是' : '否'));
    if (x.note) lines.push('备注:' + x.note);
    return '<article class="card ' + c.level + '" data-id="' + esc(x.id) + '"><h3>' + esc(x.name) + '</h3><div class="cd ' + c.level + '">' + c.text + '</div>' +
      lines.map(function (l) { return '<div class="meta">' + esc(l) + '</div>'; }).join('') +
      '<div class="row"><button data-act="edit">编辑</button><button data-act="del">删除</button></div></article>';
  }

  function summaryTable(rows, title) {
    if (!rows.length) return '<h3>' + title + '</h3><div class="state">暂无</div>';
    return '<h3>' + title + '</h3><table><tr><th>名称</th><th>类型</th><th>到期日</th><th>倒计时</th></tr>' + rows.map(function (r) {
      var x = r.item;
      return '<tr><td>' + esc(x.name) + '</td><td>' + (x.kind === 'domain' ? '域名' : C.CLOUD_TYPES[x.type]) + '</td><td>' + x.expireDate + '</td><td class="cd ' + r.level + '">' + C.countdown(x.expireDate).text + '</td></tr>';
    }).join('') + '</table>';
  }

  function render() {
    $('loading').hidden = true;
    document.querySelectorAll('.tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === tab); });
    var isSum = tab === 'sum';
    $('toolbar').hidden = isSum; $('list').hidden = true; $('empty').hidden = true; $('summary').hidden = !isSum;
    if (isSum) {
      var s = C.summary(items);
      $('summary').innerHTML = '<div class="stats"><div class="stat">30 天内到期<b>' + s.within30.length + '</b></div><div class="stat">90 天内到期<b>' + s.within90.length + '</b></div>' +
        '<div class="stat">已过期<b>' + s.expired + '</b></div><div class="stat">年度费用估算<b>' + esc(money(s.annual)) + '</b></div></div>' +
        '<p class="meta">估算规则:未过期条目,月付×12、年付×1,域名按年费;不同币种分开计。</p>' +
        summaryTable(s.within30, '30 天内到期') + summaryTable(s.within90, '90 天内到期(含 30 天内)');
      return;
    }
    var list = C.filterSort(items, { kind: tab, q: $('q').value, sort: $('sort').value });
    if (!list.length) {
      var has = items.some(function (x) { return x.kind === tab; });
      $('empty').hidden = false;
      $('empty').textContent = has ? '没有匹配的记录' : '还没有' + C.KINDS[tab] + '记录。点"新增"添加,或"载入演示数据"体验。';
      return;
    }
    $('list').hidden = false; $('list').innerHTML = list.map(card).join('');
  }

  // 表单字段
  function field(name, label, val, type, opts) {
    var v = val === undefined || val === null ? '' : val;
    if (type === 'checkbox') return '<label class="chk"><input type="checkbox" name="' + name + '"' + (v ? ' checked' : '') + '>' + label + '</label>';
    if (type === 'select') return '<label>' + label + '<select name="' + name + '">' + Object.keys(opts).map(function (k) { return '<option value="' + k + '"' + (k === v ? ' selected' : '') + '>' + opts[k] + '</option>'; }).join('') + '</select></label>';
    return '<label>' + label + '<input name="' + name + '" type="' + (type || 'text') + '" value="' + esc(v) + '"' + (type === 'number' ? ' min="0" step="any"' : '') + '></label>';
  }
  function openForm(x) {
    editing = x || null;
    var kind = x ? x.kind : tab === 'cloud' ? 'cloud' : 'domain', r = x || {};
    $('formTitle').textContent = (x ? '编辑' : '新增') + C.KINDS[kind];
    $('form').dataset.kind = kind;
    $('fields').innerHTML = kind === 'domain'
      ? field('name', '域名 *', r.name) + field('registrar', '注册商', r.registrar) + field('regDate', '注册日', r.regDate, 'date') + field('expireDate', '到期日', r.expireDate, 'date') +
        field('dns', 'DNS 托管', r.dns) + field('purpose', '用途', r.purpose) + field('price', '年费(可选,汇总用)', r.price, 'number') + field('currency', '币种', r.currency || 'CNY') + field('autoRenew', '自动续费', r.autoRenew, 'checkbox') + field('note', '备注', r.note)
      : field('name', '平台 *', r.name) + field('type', '类型', r.type || 'vps', 'select', C.CLOUD_TYPES) + field('spec', '规格', r.spec) + field('expireDate', '到期日', r.expireDate, 'date') +
        field('price', '费用', r.price, 'number') + field('cycle', '计费周期', r.cycle || 'month', 'select', C.CYCLES) + field('currency', '币种', r.currency || 'CNY') + field('autoRenew', '自动续费', r.autoRenew, 'checkbox') + field('note', '备注', r.note);
    $('formErr').hidden = true; $('formSave').disabled = false; $('dlgForm').showModal();
  }
  function readForm() {
    var o = { kind: $('form').dataset.kind, id: editing ? editing.id : undefined };
    Array.prototype.forEach.call($('fields').querySelectorAll('[name]'), function (el) { o[el.name] = el.type === 'checkbox' ? el.checked : el.value; });
    return o;
  }

  function download(text, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  }
  function setTab(t) { tab = t; render(); }

  function bind() {
    document.querySelectorAll('.tabs button').forEach(function (b) { b.onclick = function () { setTab(b.dataset.tab); }; });
    $('q').oninput = render; $('sort').onchange = render;
    $('btnAdd').onclick = function () { if (tab === 'sum') tab = 'domain', render(); openForm(null); };
    $('btnTheme').onclick = function () {
      var n = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = n; try { localStorage.setItem('domain-cloud-ledger:theme', n); } catch (e) {}
    };
    $('btnDemo').onclick = function () {
      if (busy) return; busy = true;
      items = C.mergeImport(items, demo()).items; persist(); render(); busy = false;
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
      if (busy) return; busy = true; $('formSave').disabled = true;
      var res = C.normalize(readForm());
      if (!res.ok) { $('formErr').hidden = false; $('formErr').textContent = res.errors.join(';'); $('formSave').disabled = false; busy = false; return; }
      if (editing) items = items.map(function (i) { return i.id === editing.id ? res.item : i; }); else items.push(res.item);
      persist(); $('dlgForm').close(); busy = false; render();
    };
    // 导入
    $('btnImport').onclick = function () { $('importText').value = ''; $('file').value = ''; $('importErr').hidden = true; $('importOk').disabled = false; $('dlgImport').showModal(); };
    $('importCancel').onclick = function () { $('dlgImport').close(); };
    $('file').onchange = function () {
      var f = $('file').files[0]; if (!f) return;
      var rd = new FileReader(); rd.onload = function () { $('importText').value = String(rd.result); }; rd.onerror = function () { $('importErr').hidden = false; $('importErr').textContent = '读取文件失败'; };
      rd.readAsText(f);
    };
    $('importOk').onclick = function () {
      if (busy) return; busy = true; $('importOk').disabled = true;
      var res = C.parseImport($('importText').value);
      if (!res.ok) { $('importErr').hidden = false; $('importErr').textContent = res.error; $('importOk').disabled = false; busy = false; return; }
      if (!res.items.length && res.skipped.length) { $('importErr').hidden = false; $('importErr').textContent = '没有可导入的有效记录(跳过 ' + res.skipped.length + ' 条)'; $('importOk').disabled = false; busy = false; return; }
      items = C.mergeImport(items, res.items).items; persist(); $('dlgImport').close(); busy = false; render();
      banner('已导入 ' + res.items.length + ' 条' + (res.skipped.length ? ',跳过无效 ' + res.skipped.length + ' 条(第 ' + res.skipped.map(function (s) { return s.index; }).join('、') + ' 条)' : ''), res.skipped.length > 0);
    };
    // 导出
    $('btnExport').onclick = function () { $('exportText').value = C.exportJson(items); $('dlgExport').showModal(); };
    $('exportClose').onclick = function () { $('dlgExport').close(); };
    $('exportDl').onclick = function () { download($('exportText').value, 'domain-cloud-ledger-' + C.today() + '.json'); };
    $('exportCopy').onclick = function () {
      var t = $('exportText'); t.select();
      try { if (navigator.clipboard) navigator.clipboard.writeText(t.value); else document.execCommand('copy'); } catch (e) {}
    };
  }

  function init() {
    try { var th = localStorage.getItem('domain-cloud-ledger:theme'); if (th) document.documentElement.dataset.theme = th; else if (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) document.documentElement.dataset.theme = 'dark'; } catch (e) {}
    var st; try { st = window.localStorage; } catch (e) { st = null; }
    store = Store.create(st);
    items = C.sanitizeList(store.load()).items;
    if (store.isMemory()) banner('浏览器存储不可用,数据只在本次页面内有效,请及时导出 JSON 备份。', true);
    else if (store.isCorrupt()) banner('本地数据损坏,已备份原文到 corrupt-backup 键并以空台账启动。', true);
    bind(); render();
  }
  init();
})();
