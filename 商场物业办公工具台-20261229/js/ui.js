/* 通用界面工具:元素构建、提示、弹窗、确认、防重复点击、下载 */
(function (root) {
  'use strict';
  var t = function (k, v) { return root.I18N.t(k, v); };

  // 构建元素。文本一律用 textContent,避免注入
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === undefined || v === null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k === 'dataset') Object.keys(v).forEach(function (d) { el.dataset[d] = v[d]; });
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, c) {
    if (c === undefined || c === null || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { append(el, x); });
    else if (c.nodeType) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

  /* ---------- 提示 ---------- */
  function toast(msg, type) {
    var box = document.getElementById('toast-root');
    var el = h('div', { class: 'toast toast-' + (type || 'info'), role: type === 'error' ? 'alert' : 'status' }, msg);
    box.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, type === 'error' ? 6000 : 3000); // 规范 3 秒;错误信息通常较长,保留 6 秒
  }

  /* ---------- 防重复点击的按钮 ---------- */
  // handler 可返回 Promise;执行期间按钮禁用,出错时给出错误提示
  function button(text, opts, handler) {
    opts = opts || {};
    var b = h('button', { type: 'button', class: 'btn ' + (opts.cls || ''), title: opts.title });
    b.textContent = text;
    guard(b, handler);
    return b;
  }
  // 同步处理函数执行完立即恢复按钮的话,双击的第二下仍会再执行一次(如重复导出、重复下载),
  // 所以完成后再冷却一小段时间才恢复。
  var COOLDOWN_MS = 400;
  function guard(b, handler) {
    b.addEventListener('click', function (e) {
      if (b.disabled || b.dataset.busy) { e.stopImmediatePropagation(); return; }
      b.dataset.busy = '1'; b.disabled = true;
      var done = function () { setTimeout(function () { delete b.dataset.busy; b.disabled = false; }, COOLDOWN_MS); };
      var fail = function (err) { console.error(err); toast(t('c.opFail', { msg: err && err.message || err }), 'error'); done(); };
      try {
        var r = handler(e);
        if (r && typeof r.then === 'function') r.then(done, fail); else done();
      } catch (err) { fail(err); }
    });
  }

  /* ---------- 状态块 ---------- */
  function loadingBlock(text) { return h('div', { class: 'state state-loading', role: 'status', 'aria-busy': 'true' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), text || t('c.loading')); }
  function actionsOf(action) {
    var list = (Array.isArray(action) ? action : [action]).filter(Boolean);
    return list.length ? h('div', { class: 'state-actions' }, list) : null;
  }
  // action 可以是一个元素或元素数组(按钮或 a.btn 链接),必须是真实可用的操作
  function emptyBlock(text, action) { return h('div', { class: 'state state-empty' }, h('div', { class: 'state-icon', 'aria-hidden': 'true' }, '∅'), h('div', null, text), actionsOf(action)); }
  function errorBlock(text, retry, extra) {
    return h('div', { class: 'state state-error', role: 'alert' }, h('div', { class: 'state-icon', 'aria-hidden': 'true' }, '⚠'), h('div', null, t('c.error', { msg: text })),
      actionsOf([retry ? button(t('c.retry'), { cls: 'btn-primary' }, retry) : null].concat(extra || [])));
  }
  // 存储损坏或不可用时,列表"空"其实是"读不到",不能显示"还没有…"误导用户
  function storageProblem() {
    var st = root.PMApp && root.PMApp.store ? root.PMApp.store.state() : null;
    return st && st.mode !== 'local' ? st : null;
  }
  // 空状态,存储有问题时改为错误状态 + 去导入备份(仍保留原操作,内存模式下也能继续用)
  function emptyOrProblem(text, action) {
    var st = storageProblem();
    if (!st) return emptyBlock(text, action);
    return h('div', { class: 'state state-error', role: 'alert' }, h('div', { class: 'state-icon', 'aria-hidden': 'true' }, '⚠'),
      h('div', null, st.errorKey === 'store.broken' || st.errorKey === 'store.readFail' ? t('ui.storageBroken') : t('ui.storageNone')),
      actionsOf([h('a', { href: '#/data', class: 'btn btn-primary' }, t('ui.gotoImport'))].concat(action || [])));
  }
  // 区域渲染:单个列表/统计区域出错时只在该区域显示错误和重试,不拖垮整页
  function section(fn) {
    try { return fn(); }
    catch (err) {
      if (root.console) console.error(err);
      return errorBlock(err && err.message || String(err), function () { root.PMApp.refresh(); });
    }
  }

  /* ---------- 班次颜色上的文字 ---------- */
  // 用户自定义的底色保持不变,文字按底色亮度在深/浅两色里选对比度更高的一个
  var DARK_TEXT = '#1A1410', LIGHT_TEXT = '#FFFFFF';
  function luminance(hex) {
    var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return null;
    var x = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
    var c = [0, 2, 4].map(function (i) { var v = parseInt(x.substr(i, 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function readableText(bg) {
    var L = luminance(bg); if (L === null) return DARK_TEXT;
    var onDark = (L + 0.05) / (luminance(DARK_TEXT) + 0.05), onLight = (luminance(LIGHT_TEXT) + 0.05) / (L + 0.05);
    return onDark >= onLight ? DARK_TEXT : LIGHT_TEXT;
  }
  function colorStyle(bg) { return 'background:' + bg + ';color:' + readableText(bg); }

  /* ---------- 弹窗 ---------- */
  // actions: [{text, cls, onClick}] onClick 返回 false 表示不关闭
  // 遮罩点击和 Esc 都会关闭;弹窗里有输入过、还没保存的内容时先确认(确认框本身 opts.noDirtyCheck 不再追问)
  function modal(opts) {
    var rootEl = document.getElementById('modal-root');
    var mask = h('div', { class: 'modal-mask no-print' });
    var dirty = false, asking = false;
    var close = function () {
      document.removeEventListener('keydown', onKey, true);
      if (mask.parentNode) mask.parentNode.removeChild(mask);
      if (opts.onClose) opts.onClose();
    };
    var tryClose = function () {
      if (!dirty || opts.noDirtyCheck) { close(); return; }
      if (asking) return; asking = true;
      confirmBox({ title: t('ui.discardTitle'), message: t('ui.discardMsg'), okText: t('ui.discardOk'), danger: true })
        .then(function (ok) { asking = false; if (ok) close(); });
    };
    var onKey = function (e) { if (e.key === 'Escape' && rootEl.lastChild === mask) { e.stopPropagation(); tryClose(); } };
    var body = h('div', { class: 'modal-body' }, opts.body);
    body.addEventListener('input', function () { dirty = true; });
    var foot = h('div', { class: 'modal-foot' });
    (opts.actions || []).forEach(function (a) {
      foot.appendChild(button(a.text, { cls: a.cls }, function () {
        var r = a.onClick ? a.onClick() : undefined;
        if (r && typeof r.then === 'function') return r.then(function (x) { if (x !== false) close(); });
        if (r !== false) close();
      }));
    });
    if (!(opts.actions || []).length) foot.appendChild(button(t('c.close'), { cls: '' }, close));
    var box = h('div', { class: 'modal ' + (opts.wide ? 'modal-wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title },
      h('div', { class: 'modal-head' }, h('div', { class: 'modal-title' }, opts.title), h('button', { type: 'button', class: 'btn btn-ghost', 'aria-label': t('c.close'), onclick: tryClose }, '×')),
      body, foot);
    // 只在按下和抬起都落在遮罩上时关闭,避免在输入框里拖选文字到遮罩上松手误关
    var downOnMask = false;
    mask.addEventListener('mousedown', function (e) { downOnMask = e.target === mask; });
    mask.addEventListener('click', function (e) { if (e.target === mask && downOnMask) tryClose(); downOnMask = false; });
    mask.appendChild(box); rootEl.appendChild(mask);
    document.addEventListener('keydown', onKey, true);
    var f = box.querySelector('input,select,textarea'); if (f) f.focus();
    return { close: close, body: body, el: box, markClean: function () { dirty = false; } };
  }

  // 确认框:返回 Promise<boolean>;requireText 要求输入指定文字才可确认
  function confirmBox(opts) {
    return new Promise(function (resolve) {
      var settled = false; var inp = null;
      var done = function (v) { if (!settled) { settled = true; resolve(v); } };
      var body = h('div', null, h('p', { class: 'confirm-msg' }, opts.message));
      if (opts.requireText) { inp = h('input', { type: 'text', class: 'input', placeholder: t('ui.typeToConfirm', { text: opts.requireText }), 'aria-label': t('ui.confirmTextAria') }); body.appendChild(inp); }
      modal({
        title: opts.title || t('c.confirmTitle'), body: body, noDirtyCheck: true,
        onClose: function () { done(false); },
        actions: [
          { text: t('c.cancel'), onClick: function () { done(false); } },
          { text: opts.okText || t('c.ok'), cls: opts.danger ? 'btn-danger' : 'btn-primary', onClick: function () {
            if (inp && inp.value.trim() !== opts.requireText) { toast(t('ui.typeFirst', { text: opts.requireText }), 'error'); return false; }
            done(true);
          } }
        ]
      });
    });
  }

  /* ---------- 下载与文件读取 ---------- */
  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: name });
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
  }
  function downloadXlsx(sheets, name) {
    if (typeof XLSX === 'undefined') throw new Error(t('ui.xlsxMissing'));
    var out = root.PMExport.toXlsxBytes(XLSX, sheets); // 含冻结表头
    download(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name);
  }
  function readFile(file, asText) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(r.result); };
      r.onerror = function () { rej(new Error(t('ui.readFail'))); };
      if (asText) r.readAsText(file, 'utf-8'); else r.readAsArrayBuffer(file);
    });
  }

  /* ---------- 当前查看的月份(排班页、考勤页共用,R30) ---------- */
  // 没选过月份时始终是"本月"(按当前时间计算,页面开着跨月也会跟着变)
  var viewYm = null;
  function viewMonth() { return viewYm || root.PMCore.fmtDate(new Date()).slice(0, 7); }
  function setViewMonth(v) { if (root.PMCore.isYm(v)) viewYm = v; }
  // 地址里带 ?m=YYYY-MM 时(首页、排班页、考勤页互相跳转用)设为当前查看月份,并从地址里去掉,避免刷新后又被重置
  function takeMonthFromHash() {
    var m = location.hash.match(/[?&]m=(\d{4}-\d{2})(?:&|$)/);
    if (m && root.PMCore.isYm(m[1])) viewYm = m[1];
    if (/\?/.test(location.hash) && root.history && history.replaceState) history.replaceState(null, '', location.hash.replace(/\?.*$/, ''));
  }

  /* ---------- 常用片段 ---------- */
  // 月份切换工具条;onChange(ym)
  function monthBar(ym, onChange) {
    var inp = h('input', { type: 'month', class: 'input', value: ym, 'aria-label': t('ui.month') });
    inp.addEventListener('change', function () { if (root.PMCore.isYm(inp.value)) onChange(inp.value); });
    return h('div', { class: 'monthbar' },
      button(t('ui.prevMonth'), { cls: 'btn-sm' }, function () { onChange(root.PMCore.shiftMonth(ym, -1)); }), inp,
      button(t('ui.nextMonth'), { cls: 'btn-sm' }, function () { onChange(root.PMCore.shiftMonth(ym, 1)); }),
      button(t('ui.thisMonth'), { cls: 'btn-sm' }, function () { onChange(root.PMCore.fmtDate(new Date()).slice(0, 7)); }));
  }
  function field(label, control) { return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), control); }
  function shiftChip(st) { return h('span', { class: 'chip', style: colorStyle(st.color) }, root.PMCore.shiftName(st)); }
  // 上移/下移 数组元素
  function moveItem(arr, i, delta) {
    var j = i + delta; if (j < 0 || j >= arr.length) return false;
    var x = arr[i]; arr[i] = arr[j]; arr[j] = x; return true;
  }

  root.PMUI = { h: h, clear: clear, toast: toast, button: button, guard: guard, loadingBlock: loadingBlock, emptyBlock: emptyBlock, errorBlock: errorBlock, emptyOrProblem: emptyOrProblem, section: section,
    readableText: readableText, colorStyle: colorStyle, luminance: luminance,
    viewMonth: viewMonth, setViewMonth: setViewMonth, takeMonthFromHash: takeMonthFromHash,
    COOLDOWN_MS: COOLDOWN_MS, modal: modal, confirm: confirmBox, download: download, downloadXlsx: downloadXlsx, readFile: readFile, monthBar: monthBar, field: field, shiftChip: shiftChip, moveItem: moveItem };
})(window);
