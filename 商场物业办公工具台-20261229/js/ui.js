/* 通用界面工具:元素构建、提示、弹窗、确认、防重复点击、下载 */
(function (root) {
  'use strict';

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
    var t = h('div', { class: 'toast toast-' + (type || 'info'), role: type === 'error' ? 'alert' : 'status' }, msg);
    box.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, type === 'error' ? 6000 : 2800);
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
      var fail = function (err) { console.error(err); toast('操作失败:' + (err && err.message || err), 'error'); done(); };
      try {
        var r = handler(e);
        if (r && typeof r.then === 'function') r.then(done, fail); else done();
      } catch (err) { fail(err); }
    });
  }

  /* ---------- 状态块 ---------- */
  function loadingBlock(text) { return h('div', { class: 'state state-loading', role: 'status' }, h('span', { class: 'spinner' }), text || '加载中…'); }
  function emptyBlock(text, action) { return h('div', { class: 'state state-empty' }, h('div', { class: 'state-icon', 'aria-hidden': 'true' }, '∅'), h('div', null, text), action || null); }
  function errorBlock(text, retry) {
    return h('div', { class: 'state state-error', role: 'alert' }, h('div', null, '出错了:' + text), retry ? button('重试', { cls: 'btn-primary' }, retry) : null);
  }

  /* ---------- 弹窗 ---------- */
  // actions: [{text, cls, onClick}] onClick 返回 false 表示不关闭
  function modal(opts) {
    var rootEl = document.getElementById('modal-root');
    var mask = h('div', { class: 'modal-mask no-print' });
    var close = function () {
      document.removeEventListener('keydown', onKey, true);
      if (mask.parentNode) mask.parentNode.removeChild(mask);
      if (opts.onClose) opts.onClose();
    };
    var onKey = function (e) { if (e.key === 'Escape' && rootEl.lastChild === mask) { e.stopPropagation(); close(); } };
    var body = h('div', { class: 'modal-body' }, opts.body);
    var foot = h('div', { class: 'modal-foot' });
    (opts.actions || []).forEach(function (a) {
      foot.appendChild(button(a.text, { cls: a.cls }, function () {
        var r = a.onClick ? a.onClick() : undefined;
        if (r && typeof r.then === 'function') return r.then(function (x) { if (x !== false) close(); });
        if (r !== false) close();
      }));
    });
    if (!(opts.actions || []).length) foot.appendChild(button('关闭', { cls: '' }, close));
    var box = h('div', { class: 'modal ' + (opts.wide ? 'modal-wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title },
      h('div', { class: 'modal-head' }, h('div', { class: 'modal-title' }, opts.title), h('button', { type: 'button', class: 'btn btn-ghost', 'aria-label': '关闭', onclick: close }, '×')),
      body, foot);
    mask.appendChild(box); rootEl.appendChild(mask);
    document.addEventListener('keydown', onKey, true);
    var f = box.querySelector('input,select,textarea'); if (f) f.focus();
    return { close: close, body: body, el: box };
  }

  // 确认框:返回 Promise<boolean>;requireText 要求输入指定文字才可确认
  function confirmBox(opts) {
    return new Promise(function (resolve) {
      var settled = false; var inp = null;
      var done = function (v) { if (!settled) { settled = true; resolve(v); } };
      var body = h('div', null, h('p', { class: 'confirm-msg' }, opts.message));
      if (opts.requireText) { inp = h('input', { type: 'text', class: 'input', placeholder: '请输入"' + opts.requireText + '"', 'aria-label': '确认文字' }); body.appendChild(inp); }
      modal({
        title: opts.title || '请确认', body: body,
        onClose: function () { done(false); },
        actions: [
          { text: '取消', onClick: function () { done(false); } },
          { text: opts.okText || '确定', cls: opts.danger ? 'btn-danger' : 'btn-primary', onClick: function () {
            if (inp && inp.value.trim() !== opts.requireText) { toast('请输入"' + opts.requireText + '"后再确认', 'error'); return false; }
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
    if (typeof XLSX === 'undefined') throw new Error('Excel 组件(lib/xlsx.full.min.js)未加载');
    var wb = root.PMExport.toWorkbook(XLSX, sheets);
    var out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    download(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name);
  }
  function readFile(file, asText) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(r.result); };
      r.onerror = function () { rej(new Error('读取文件失败')); };
      if (asText) r.readAsText(file, 'utf-8'); else r.readAsArrayBuffer(file);
    });
  }

  /* ---------- 常用片段 ---------- */
  // 月份切换工具条;onChange(ym)
  function monthBar(ym, onChange) {
    var inp = h('input', { type: 'month', class: 'input', value: ym, 'aria-label': '选择月份' });
    inp.addEventListener('change', function () { if (root.PMCore.isYm(inp.value)) onChange(inp.value); });
    return h('div', { class: 'monthbar' },
      button('‹ 上月', { cls: 'btn-sm' }, function () { onChange(root.PMCore.shiftMonth(ym, -1)); }), inp,
      button('下月 ›', { cls: 'btn-sm' }, function () { onChange(root.PMCore.shiftMonth(ym, 1)); }),
      button('本月', { cls: 'btn-sm' }, function () { onChange(root.PMCore.fmtDate(new Date()).slice(0, 7)); }));
  }
  function field(label, control) { return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), control); }
  function shiftChip(t) { return h('span', { class: 'chip', style: 'background:' + t.color }, t.name); }
  // 上移/下移 数组元素
  function moveItem(arr, i, delta) {
    var j = i + delta; if (j < 0 || j >= arr.length) return false;
    var x = arr[i]; arr[i] = arr[j]; arr[j] = x; return true;
  }

  root.PMUI = { h: h, clear: clear, toast: toast, button: button, guard: guard, loadingBlock: loadingBlock, emptyBlock: emptyBlock, errorBlock: errorBlock,
    COOLDOWN_MS: COOLDOWN_MS, modal: modal, confirm: confirmBox, download: download, downloadXlsx: downloadXlsx, readFile: readFile, monthBar: monthBar, field: field, shiftChip: shiftChip, moveItem: moveItem };
})(window);
