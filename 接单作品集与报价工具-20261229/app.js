/* 界面与存储逻辑 */
(function () {
  'use strict';
  var F = window.FK;
  var $ = function (id) { return document.getElementById(id); };
  var KEY = { works: 'fk_works', prices: 'fk_prices', tpls: 'fk_tpls', orders: 'fk_orders', theme: 'fk_theme' };
  var store = {}; // 内存副本
  var busy = {};  // 防重复点击锁

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  var toastTimer;
  function toast(msg, err) {
    var t = $('toast'); t.textContent = msg; t.className = 'toast show' + (err ? ' err' : '');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.className = 'toast'; }, 2500);
  }
  // 防重复点击：同一 key 在 fn 完成前忽略再次触发；fn 可返回 Promise
  function once(key, btn, fn) {
    if (busy[key]) return;
    busy[key] = true; if (btn) btn.disabled = true;
    var done = function () { busy[key] = false; if (btn) btn.disabled = false; };
    try { var r = fn(); if (r && r.then) r.then(done, function (e) { done(); toast('操作失败：' + e.message, true); }); else done(); }
    catch (e) { done(); toast('操作失败：' + e.message, true); }
  }

  function load(k, def) {
    try { var s = localStorage.getItem(KEY[k]); return s ? JSON.parse(s) : def; }
    catch (e) { loadErr = true; return def; }
  }
  var loadErr = false;
  // 写入；失败返回 false（通常是配额已满或隐私模式）
  function save(k) {
    try { localStorage.setItem(KEY[k], JSON.stringify(store[k])); return true; }
    catch (e) { return false; }
  }

  /* ---------- 主题与标签页 ---------- */
  function setTheme(t) { document.documentElement.setAttribute('data-theme', t); try { localStorage.setItem(KEY.theme, t); } catch (e) {} }
  $('btnTheme').onclick = function () {
    setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  };
  $('tabs').onclick = function (e) {
    var b = e.target.closest('button'); if (!b) return;
    [].forEach.call($('tabs').children, function (x) { x.classList.toggle('on', x === b); });
    ['works', 'quote', 'tpl', 'orders'].forEach(function (id) { $(id).hidden = id !== b.dataset.tab; });
  };

  /* ---------- 复制 ---------- */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { toast('已复制'); }, function () { fallbackCopy(text); });
    }
    fallbackCopy(text);
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
    toast(ok ? '已复制' : '复制失败，请手动选中文本复制', !ok);
  }

  /* ---------- 作品集 ---------- */
  var CATS = F.SERVICES; // Logo/品牌识别/海报/其他
  var pendingImg = null; // 当前表单压缩后的图片 dataURL
  var keepOldImg = true;

  function initWorksUi() {
    CATS.forEach(function (c) {
      $('wCat').insertAdjacentHTML('beforeend', '<option>' + esc(c) + '</option>');
      $('wCatSel').insertAdjacentHTML('beforeend', '<option>' + esc(c) + '</option>');
    });
    $('wSearch').oninput = renderWorks; $('wCat').onchange = renderWorks;
    $('wAdd').onclick = function () { openWorkForm(null); };
    $('wCancel').onclick = function () { $('wForm').hidden = true; };
    $('wFile').onchange = onPickImage;
    $('wForm').onsubmit = function (e) { e.preventDefault(); once('wSave', $('wSave'), saveWork); };
    $('wList').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var id = b.dataset.id;
      if (b.dataset.act === 'edit') openWorkForm(store.works.filter(function (w) { return w.id === id; })[0]);
      if (b.dataset.act === 'del' && confirm('确定删除该作品？')) {
        store.works = store.works.filter(function (w) { return w.id !== id; });
        if (!save('works')) toast('保存失败', true); renderWorks();
      }
    };
  }
  function openWorkForm(w) {
    $('wForm').hidden = false; pendingImg = null; keepOldImg = true;
    $('wId').value = w ? w.id : ''; $('wTitle').value = w ? w.title : '';
    $('wCatSel').value = w ? w.cat : CATS[0]; $('wNote').value = w ? w.note : '';
    $('wFile').value = '';
    $('wPreview').innerHTML = w && w.img ? '<img alt="预览" src="' + w.img + '">' : '';
    $('wTitle').focus();
  }
  // 读取并压缩图片：FileReader -> Image -> canvas，最长边 ≤1024，JPEG 0.7
  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onerror = function () { reject(new Error('读取图片失败')); };
      fr.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('无法识别该图片')); };
        img.onload = function () {
          var max = 1024, r = Math.min(1, max / Math.max(img.width, img.height));
          var c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.width * r)); c.height = Math.max(1, Math.round(img.height * r));
          var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.7));
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  function onPickImage() {
    var f = $('wFile').files[0]; if (!f) return;
    if (!/^image\//.test(f.type)) { toast('请选择图片文件', true); $('wFile').value = ''; return; }
    if (f.size > 20 * 1024 * 1024) { toast('图片超过 20MB，请换一张小图', true); $('wFile').value = ''; return; }
    $('wPreview').innerHTML = '<div class="state">压缩中…</div>';
    $('wSave').disabled = true;
    compressImage(f).then(function (d) {
      pendingImg = d; keepOldImg = false;
      $('wPreview').innerHTML = '<img alt="预览" src="' + d + '">';
    }).catch(function (e) {
      $('wPreview').innerHTML = ''; toast(e.message, true);
    }).then(function () { $('wSave').disabled = false; });
  }
  function saveWork() {
    var title = $('wTitle').value.trim();
    if (!title) { toast('请填写标题', true); return; }
    var id = $('wId').value, old = store.works.filter(function (w) { return w.id === id; })[0];
    var w = { id: id || uid(), title: title, cat: $('wCatSel').value, note: $('wNote').value.trim(),
      img: keepOldImg ? (old ? old.img : '') : pendingImg, t: old ? old.t : Date.now() };
    var prev = store.works.slice();
    if (old) store.works = store.works.map(function (x) { return x.id === id ? w : x; }); else store.works.unshift(w);
    if (!save('works')) {
      // 降级：去掉图片再保存文字信息
      var hadImg = !!w.img; w.img = '';
      if (save('works')) toast('存储空间不足，图片未保存，其余内容已保存。可导出备份并删除旧作品后重试', true);
      else { store.works = prev; toast('保存失败：浏览器存储已满或被禁用', true); renderWorks(); return; }
      if (!hadImg) toast('保存失败', true);
    } else toast('已保存');
    $('wForm').hidden = true; renderWorks();
  }
  function renderWorks() {
    var kw = $('wSearch').value.trim().toLowerCase(), cat = $('wCat').value;
    var list = store.works.filter(function (w) {
      return (!cat || w.cat === cat) && (!kw || (w.title + ' ' + w.note).toLowerCase().indexOf(kw) >= 0);
    });
    if (!list.length) {
      $('wList').innerHTML = '<div class="state" style="grid-column:1/-1">' + (store.works.length ? '没有符合条件的作品' : '还没有作品，点「新增作品」开始') + '</div>';
      return;
    }
    $('wList').innerHTML = list.map(function (w) {
      return '<div class="card work">' + (w.img ? '<img loading="lazy" decoding="async" alt="' + esc(w.title) + '" src="' + w.img + '">' : '<div class="noimg">无图片</div>') +
        '<h3 style="margin:8px 0 2px">' + esc(w.title) + '</h3><span class="tag">' + esc(w.cat) + '</span>' +
        '<p style="color:var(--sub);margin:6px 0">' + esc(w.note) + '</p><div class="row">' +
        '<button class="btn sm" data-act="edit" data-id="' + w.id + '">编辑</button>' +
        '<button class="btn sm danger" data-act="del" data-id="' + w.id + '">删除</button></div></div>';
    }).join('');
  }

  /* ---------- 报价计算器 ---------- */
  function initQuoteUi() {
    F.SERVICES.forEach(function (s) { $('qService').insertAdjacentHTML('beforeend', '<option>' + esc(s) + '</option>'); });
    ['qService', 'qQty', 'qRev', 'qDays', 'qRush', 'qName'].forEach(function (id) {
      $(id).oninput = renderQuote; $(id).onchange = renderQuote;
    });
    $('qService').onchange = function () { // 切换服务时带出标准天数
      $('qDays').value = store.prices.items[$('qService').value].stdDays; renderQuote();
    };
    $('qForm').onsubmit = function (e) { e.preventDefault(); };
    $('qCopy').onclick = function () { once('qCopy', $('qCopy'), function () { return copyText($('qText').value); }); };
    $('pForm').onsubmit = function (e) { e.preventDefault(); once('pSave', $('pSave'), savePrices); };
    $('pReset').onclick = function () {
      if (!confirm('恢复默认单价与规则？')) return;
      store.prices = JSON.parse(JSON.stringify(F.DEFAULT_PRICES)); save('prices'); fillPriceForm(); renderQuote(); toast('已恢复默认');
    };
    $('qDays').value = store.prices.items[CATS[0]].stdDays;
    fillPriceForm(); renderQuote();
  }
  function fillPriceForm() {
    var p = store.prices;
    $('pCur').value = p.currency; $('pInc').value = p.includedRevisions; $('pRevRate').value = p.revisionRate; $('pRush').value = p.rushRate;
    $('pItems').innerHTML = F.SERVICES.map(function (s, i) {
      return '<div class="two"><label>' + esc(s) + ' 单价<input type="number" min="0" data-i="' + i + '" data-f="unit" value="' + p.items[s].unit + '"></label>' +
        '<label>' + esc(s) + ' 标准天数<input type="number" min="1" data-i="' + i + '" data-f="stdDays" value="' + p.items[s].stdDays + '"></label></div>';
    }).join('');
  }
  function savePrices() {
    var p = JSON.parse(JSON.stringify(store.prices));
    var nonneg = function (v) { var n = Number(v); return isFinite(n) && n >= 0 ? n : null; };
    var cur = $('pCur').value.trim().toUpperCase() || 'USD';
    var inc = nonneg($('pInc').value), rr = nonneg($('pRevRate').value), ru = nonneg($('pRush').value);
    if (inc === null || rr === null || ru === null) { toast('请填写不小于 0 的数字', true); return; }
    p.currency = cur; p.includedRevisions = Math.floor(inc); p.revisionRate = rr; p.rushRate = ru;
    var ok = true;
    [].forEach.call($('pItems').querySelectorAll('input'), function (inp) {
      var v = nonneg(inp.value); if (v === null || (inp.dataset.f === 'stdDays' && v < 1)) { ok = false; return; }
      p.items[F.SERVICES[inp.dataset.i]][inp.dataset.f] = v;
    });
    if (!ok) { toast('单价/天数填写有误', true); return; }
    var prev = store.prices; store.prices = p;
    if (!save('prices')) { store.prices = prev; toast('保存失败：存储不可用', true); return; }
    renderQuote(); toast('设置已保存');
  }
  function renderQuote() {
    var q = F.calcQuote({ service: $('qService').value, qty: $('qQty').value, revisions: $('qRev').value,
      days: $('qDays').value, rush: $('qRush').checked }, store.prices);
    var c = store.prices.currency;
    $('qResult').innerHTML = c + ' ' + q.low + ' - ' + q.high +
      '<small>基础 ' + q.base + (q.revisionFee ? ' + 额外修改 ' + q.revisionFee : '') + (q.rush ? ' × 加急 ' + (1 + store.prices.rushRate / 100) : '') + ' = ' + Math.round(q.total * 100) / 100 + '</small>';
    $('qText').value = F.quoteText(q, store.prices, $('qName').value.trim());
  }

  /* ---------- 沟通模板 ---------- */
  function initTplUi() {
    $('tName').oninput = $('tProject').oninput = renderTplPreviews;
    $('tList').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var id = b.dataset.id, ta = $('tb_' + id);
      if (b.dataset.act === 'copy') once('tc' + id, b, function () { return copyText(filled(ta.value)); });
      if (b.dataset.act === 'save') once('ts' + id, b, function () {
        store.tpls[id] = ta.value; if (save('tpls')) toast('模板已保存'); else toast('保存失败：存储不可用', true);
      });
      if (b.dataset.act === 'reset' && confirm('恢复该模板默认内容？')) {
        delete store.tpls[id]; save('tpls');
        ta.value = F.DEFAULT_TEMPLATES.filter(function (t) { return t.id === id; })[0].body; toast('已恢复默认');
      }
    };
    $('tList').innerHTML = F.DEFAULT_TEMPLATES.map(function (t) {
      return '<div class="card"><h2>' + esc(t.title) + '</h2><textarea id="tb_' + t.id + '" rows="9">' + esc(store.tpls[t.id] != null ? store.tpls[t.id] : t.body) + '</textarea>' +
        '<div class="row" style="margin-top:8px"><button class="btn pri" data-act="copy" data-id="' + t.id + '">复制（已替换变量）</button>' +
        '<button class="btn" data-act="save" data-id="' + t.id + '">保存修改</button>' +
        '<button class="btn" data-act="reset" data-id="' + t.id + '">恢复默认</button></div></div>';
    }).join('');
  }
  function filled(text) { return F.fillVars(text, { name: $('tName').value.trim(), project: $('tProject').value.trim() }); }
  function renderTplPreviews() { /* 变量在复制时替换，编辑区保留占位符，无需实时渲染 */ }

  /* ---------- 订单 ---------- */
  function initOrderUi() {
    F.ORDER_STATUS.forEach(function (s) { $('oStatus').insertAdjacentHTML('beforeend', '<option>' + esc(s) + '</option>'); });
    $('oForm').onsubmit = function (e) { e.preventDefault(); once('oSave', $('oSave'), saveOrder); };
    $('oCancel').onclick = resetOrderForm;
    $('oList').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return; var id = b.dataset.id;
      var o = store.orders.filter(function (x) { return x.id === id; })[0];
      if (b.dataset.act === 'edit') {
        $('oId').value = o.id; $('oName').value = o.name; $('oProject').value = o.project; $('oAmount').value = o.amount;
        $('oStatus').value = o.status; $('oDue').value = o.due || ''; window.scrollTo(0, 0);
      }
      if (b.dataset.act === 'del' && confirm('确定删除该订单？')) {
        store.orders = store.orders.filter(function (x) { return x.id !== id; }); save('orders'); renderOrders();
      }
    };
  }
  function resetOrderForm() { $('oForm').reset(); $('oId').value = ''; }
  function saveOrder() {
    var name = $('oName').value.trim(), project = $('oProject').value.trim(), amount = Number($('oAmount').value);
    if (!name || !project) { toast('请填写客户昵称和项目', true); return; }
    if (!isFinite(amount) || amount < 0 || $('oAmount').value === '') { toast('金额须为不小于 0 的数字', true); return; }
    var id = $('oId').value;
    var o = { id: id || uid(), name: name, project: project, amount: amount, status: $('oStatus').value, due: $('oDue').value };
    var prev = store.orders.slice();
    store.orders = id ? store.orders.map(function (x) { return x.id === id ? o : x; }) : [o].concat(store.orders);
    if (!save('orders')) { store.orders = prev; toast('保存失败：存储不可用', true); return; }
    resetOrderForm(); renderOrders(); toast('订单已保存');
  }
  function renderOrders() {
    var over = store.orders.filter(function (o) { return F.isOverdue(o); });
    $('alertBar').hidden = !over.length;
    $('alertBar').textContent = over.length ? '有 ' + over.length + ' 个订单已逾期：' + over.map(function (o) { return o.name + '/' + o.project; }).join('、') : '';
    if (!store.orders.length) { $('oList').innerHTML = '<div class="state">还没有订单，在上方填写后保存</div>'; return; }
    var sorted = store.orders.slice().sort(function (a, b) { return (a.due || '9999').localeCompare(b.due || '9999'); });
    $('oList').innerHTML = sorted.map(function (o) {
      var ov = F.isOverdue(o);
      return '<div class="card order' + (ov ? ' over' : '') + '"><div><b>' + esc(o.name) + '</b> · ' + esc(o.project) +
        '<br><span class="tag">' + esc(o.status) + '</span> 金额 ' + esc(o.amount) + ' · 截止 ' + esc(o.due || '未设置') +
        (ov ? ' <span class="over-tag">已逾期</span>' : '') + '</div><div class="row">' +
        '<button class="btn sm" data-act="edit" data-id="' + o.id + '">编辑</button>' +
        '<button class="btn sm danger" data-act="del" data-id="' + o.id + '">删除</button></div></div>';
    }).join('');
  }

  /* ---------- 备份 ---------- */
  $('btnExport').onclick = function () {
    once('exp', $('btnExport'), function () {
      var data = { app: 'freelance-kit', version: 1, works: store.works, prices: store.prices, tpls: store.tpls, orders: store.orders };
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
      a.download = 'freelance-kit-backup-' + F.todayStr() + '.json'; a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    });
  };
  $('fileImport').onchange = function () {
    var f = this.files[0]; if (!f) return; var inp = this;
    var fr = new FileReader();
    fr.onerror = function () { toast('读取备份失败', true); };
    fr.onload = function () {
      try {
        var d = JSON.parse(fr.result);
        if (d.app !== 'freelance-kit' || !Array.isArray(d.works) || !Array.isArray(d.orders)) throw new Error('不是有效的备份文件');
        if (!confirm('导入会覆盖当前全部数据，继续？')) return;
        var old = JSON.stringify(store);
        store.works = d.works; store.orders = d.orders; store.tpls = d.tpls || {};
        store.prices = d.prices && d.prices.items ? d.prices : JSON.parse(JSON.stringify(F.DEFAULT_PRICES));
        if (!(save('works') && save('orders') && save('tpls') && save('prices'))) {
          store = JSON.parse(old); toast('导入失败：存储空间不足', true); return;
        }
        toast('导入成功，正在刷新'); setTimeout(function () { location.reload(); }, 600);
      } catch (e) { toast('导入失败：' + e.message, true); }
      inp.value = '';
    };
    fr.readAsText(f);
  };

  /* ---------- 启动 ---------- */
  function boot() {
    try { setTheme(localStorage.getItem(KEY.theme) || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')); } catch (e) { setTheme('light'); }
    store.works = load('works', []); store.orders = load('orders', []); store.tpls = load('tpls', {});
    store.prices = load('prices', null);
    if (!store.prices || !store.prices.items) store.prices = JSON.parse(JSON.stringify(F.DEFAULT_PRICES));
    if (!Array.isArray(store.works)) store.works = []; if (!Array.isArray(store.orders)) store.orders = [];
    initWorksUi(); initQuoteUi(); initTplUi(); initOrderUi();
    renderWorks(); renderOrders();
    $('loading').hidden = true;
    if (loadErr) { toast('部分数据读取失败，已使用默认值', true); }
  }
  try { boot(); } catch (e) {
    $('loading').className = 'state err'; $('loading').textContent = '页面加载出错：' + e.message + '。请刷新或清除站点数据。';
  }
})();
