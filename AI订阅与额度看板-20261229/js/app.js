/* 界面层:渲染与事件。文本一律 textContent,避免 XSS */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var store, items = [], view = { q: '', category: 'all', sort: 'expire' }, editingId = null, busy = false;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function toast(msg) { var t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(function () { t.hidden = true; }, 2200); }
  // 防重复点击:同一按钮执行期间禁用
  function guard(btn, fn) { if (btn.disabled) return; btn.disabled = true; try { fn(); } finally { setTimeout(function () { btn.disabled = false; }, 400); } }
  function persist() {
    var ok = store.save(items);
    if (!ok) showBanner('浏览器存储不可用,数据仅保存在本页内存,刷新会丢失。请及时导出 JSON 备份。');
  }
  function showBanner(t) { $('banner').textContent = t; $('banner').hidden = !t; }
  function confirmBox(text, cb) {
    $('confirmText').textContent = text; var d = $('dlgConfirm');
    d.onclose = function () { if (d.returnValue === 'yes') cb(); d.returnValue = ''; };
    d.showModal();
  }
  function money(n) { return (Math.round(n * 100) / 100).toString(); }

  function renderStats() {
    var s = Core.stats(items), box = $('stats'); box.textContent = '';
    var p1 = el('div', 'panel'); p1.appendChild(el('h3', '', '月度订阅支出(各币种分开,不换算)'));
    var cur = Object.keys(s.spend);
    if (!cur.length) p1.appendChild(el('div', 'meta', '暂无付费订阅'));
    cur.forEach(function (c) { p1.appendChild(el('div', 'big', c + ' ' + money(s.spend[c]))); });
    var p2 = el('div', 'panel'); p2.appendChild(el('h3', '', '30 天内到期(' + s.soon.length + ')'));
    var ul = el('ul');
    s.soon.forEach(function (x) {
      var li = el('li'); li.appendChild(el('span', '', x.item.name));
      li.appendChild(el('span', 'cd ' + x.level, x.days === 0 ? '今天' : x.days + ' 天')); ul.appendChild(li);
    });
    if (!s.soon.length) p2.appendChild(el('div', 'meta', '没有即将到期的项目')); else p2.appendChild(ul);
    var p3 = el('div', 'panel'); p3.appendChild(el('h3', '', '额度使用率'));
    var any = false;
    items.forEach(function (x) {
      var u = Core.usage(x); if (u === null) return; any = true;
      var r = el('div'); var h = el('div', 'meta', x.name + ' ' + u + '%'); r.appendChild(h); r.appendChild(bar(u)); p3.appendChild(r);
    });
    if (!any) p3.appendChild(el('div', 'meta', '没有设置总量的项目'));
    box.appendChild(p1); box.appendChild(p2); box.appendChild(p3);
  }
  function bar(u) { var b = el('div', 'bar'), i = el('i', u >= 100 ? 'full' : u >= 80 ? 'warn' : ''); i.style.width = u + '%'; b.appendChild(i); return b; }

  function renderList() {
    var list = $('list'), empty = $('empty'); list.textContent = '';
    var shown = Core.filterSort(items, view);
    $('loading').hidden = true;
    if (!shown.length) {
      list.hidden = true; empty.hidden = false;
      empty.textContent = items.length ? '没有符合搜索/筛选条件的平台' : '还没有平台。点「新增平台」或「载入演示数据」开始。';
      return;
    }
    empty.hidden = true; list.hidden = false;
    shown.forEach(function (x) { list.appendChild(card(x)); });
  }
  function card(x) {
    var cd = Core.countdown(x.expireDate), c = el('article', 'card lv-' + cd.level);
    var h = el('h2'); h.appendChild(el('span', '', x.name)); h.appendChild(el('span', 'tag', Core.CATEGORIES[x.category])); c.appendChild(h);
    c.appendChild(el('div', 'meta', (x.plan ? '套餐:' + x.plan : '套餐:未填')));
    var line = el('div'); line.appendChild(el('span', 'cd ' + cd.level, cd.text));
    if (x.expireDate) line.appendChild(el('span', 'meta', '(' + x.expireDate + ')')); c.appendChild(line);
    var u = Core.usage(x);
    if (u !== null) { c.appendChild(el('div', 'meta', '额度:' + x.used + ' / ' + x.total + ' ' + x.unit + '(' + u + '%)')); c.appendChild(bar(u)); }
    else if (x.used) c.appendChild(el('div', 'meta', '已用:' + x.used + ' ' + x.unit));
    if (x.price > 0) c.appendChild(el('div', 'meta', '续费:' + x.currency + ' ' + money(x.price) + '/' + (x.cycle === 'year' ? '年' : '月')));
    c.appendChild(el('div', 'meta', '自动续费:' + (x.autoRenew ? '是' : '否') + '(仅记录)'));
    if (x.note) c.appendChild(el('div', 'meta', '备注:' + x.note));
    if (x.url) { var a = el('a', '', '官网'); a.href = x.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; c.appendChild(a); }
    var row = el('div', 'row');
    [['编辑', function () { openForm(x); }], ['复制', function () { items.push(Core.duplicate(x)); persist(); render(); toast('已复制'); }],
     ['删除', function () { confirmBox('确认删除「' + x.name + '」?', function () { items = items.filter(function (y) { return y.id !== x.id; }); persist(); render(); toast('已删除'); }); }]
    ].forEach(function (p) { var b = el('button', '', p[0]); b.type = 'button'; b.onclick = function () { guard(b, p[1]); }; row.appendChild(b); });
    c.appendChild(row); return c;
  }
  function render() { renderStats(); renderList(); }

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
      if (editingId) items = items.map(function (y) { return y.id === editingId ? r.item : y; }); else items.push(r.item);
      persist(); $('dlgForm').close(); render(); toast('已保存');
    });
  });
  $('formCancel').onclick = function () { $('dlgForm').close(); };

  // ---- 导入导出 ----
  $('btnImport').onclick = function () { $('impText').value = ''; $('impMsg').textContent = ''; $('impFile').value = ''; $('dlgImport').showModal(); };
  $('impCancel').onclick = function () { $('dlgImport').close(); };
  $('impFile').onchange = function (e) {
    var file = e.target.files[0]; if (!file) return; var fr = new FileReader();
    fr.onload = function () { $('impText').value = String(fr.result); }; fr.onerror = function () { $('impMsg').textContent = '读取文件失败'; };
    fr.readAsText(file);
  };
  $('impForm').addEventListener('submit', function (e) {
    e.preventDefault(); var btn = $('impOk'); if (btn.disabled) return;
    var r = Core.parseImport($('impText').value);
    if (!r.ok) { $('impMsg').textContent = r.error; return; }
    if (!r.items.length) { $('impMsg').textContent = '没有可导入的有效卡片' + skipText(r.skipped); return; }
    guard(btn, function () {
      items = Core.mergeImport(items, r.items); persist(); $('dlgImport').close(); render();
      toast('已导入 ' + r.items.length + ' 张' + (r.skipped.length ? ',跳过 ' + r.skipped.length + ' 张' : ''));
    });
  });
  function skipText(sk) { return sk.length ? '\n' + sk.slice(0, 5).map(function (s) { return '第 ' + s.index + ' 条:' + s.errors.join('、'); }).join('\n') : ''; }
  $('btnExport').onclick = function () {
    guard($('btnExport'), function () {
      var blob = new Blob([Core.exportJson(items)], { type: 'application/json' }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'ai-quota-board-' + Core.today() + '.json'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000); toast('已导出 ' + items.length + ' 张');
    });
  };

  // ---- 演示数据:全是假平台名,到期日相对今天生成 ----
  function addDays(n) { var d = new Date(); d.setDate(d.getDate() + n); return Core.toYmd(d); }
  $('btnDemo').onclick = function () {
    guard($('btnDemo'), function () {
      var demo = [
        { name: '星河对话(演示)', category: 'sub', plan: 'Pro 月付', total: 500, used: 410, unit: '次', expireDate: addDays(2), price: 20, currency: 'USD', autoRenew: true, note: '假数据', url: 'https://example.com/xinghe' },
        { name: '墨云写作(演示)', category: 'sub', plan: '年度会员', total: 100, used: 20, unit: '万字', expireDate: addDays(6), price: 588, cycle: 'year', currency: 'CNY' },
        { name: '青岚绘图(演示)', category: 'free', plan: '免费版', total: 50, used: 12, unit: '张', expireDate: addDays(25) },
        { name: '云帆接口(演示)', category: 'api', plan: '预付费', total: 100, used: 63.5, unit: '美元', expireDate: addDays(120), price: 0, currency: 'USD' },
        { name: '旧版助手(演示)', category: 'sub', plan: '基础', expireDate: addDays(-5), price: 30, currency: 'CNY' }
      ];
      items = Core.mergeImport(items, demo.map(function (d) { return Core.normalize(d).item; })); persist(); render(); toast('已载入演示数据');
    });
  };

  $('btnAdd').onclick = function () { openForm(null); };
  $('q').oninput = function () { view.q = this.value; renderList(); };
  $('cat').onchange = function () { view.category = this.value; renderList(); };
  $('sort').onchange = function () { view.sort = this.value; renderList(); };

  // ---- 主题 ----
  function setTheme(t) { document.documentElement.setAttribute('data-theme', t); try { localStorage.setItem('ai-quota-board:theme', t); } catch (e) {} }
  $('btnTheme').onclick = function () { setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); };
  (function () {
    var t = null; try { t = localStorage.getItem('ai-quota-board:theme'); } catch (e) {}
    if (!t) t = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
  })();

  // ---- 启动 ----
  try {
    var st = null; try { st = window.localStorage; } catch (e) {}
    store = Store.create(st); items = store.load();
    if (store.isMemory()) showBanner('浏览器存储不可用,数据仅保存在本页内存,刷新会丢失。请及时导出 JSON 备份。');
    else if (store.isCorrupt()) showBanner('检测到本地数据损坏,已显示为空,原始内容已备份到 localStorage 的 corrupt-backup 键。');
    render();
  } catch (e) {
    $('loading').hidden = true; $('empty').hidden = false; $('empty').className = 'state error'; $('empty').textContent = '加载失败:' + e.message;
  }
})();
