/* 档案盒台账页:增删改查、搜索筛选、批量导入、导出 */
(function (root) {
  'use strict';
  var h = PMUI.h, Core = PMCore, t = Core.t, tn = Core.tn;
  var LENT = Core.BOX_STATUS[1]; // 存储值"借出"
  var COLS = ['code', 'name', 'location', 'status', 'borrower', 'borrowDate', 'remark'];
  root.PMPages = root.PMPages || {};
  var keyword = '', status = '';

  function openEdit(box) {
    var isNew = !box;
    var b = box ? Object.assign({}, box) : { code: '', name: '', location: '', status: Core.BOX_STATUS[0], borrower: '', borrowDate: '', remark: '' };
    var f = {
      code: h('input', { class: 'input', value: b.code, maxlength: 30 }),
      name: h('input', { class: 'input', value: b.name, maxlength: 60 }),
      location: h('input', { class: 'input', value: b.location, maxlength: 40 }),
      status: h('select', { class: 'input' }),
      borrower: h('input', { class: 'input', value: b.borrower, maxlength: 20 }),
      borrowDate: h('input', { class: 'input', type: 'date', value: b.borrowDate }),
      remark: h('textarea', { class: 'input', rows: 2, maxlength: 200 })
    };
    f.remark.value = b.remark;
    Core.BOX_STATUS.forEach(function (s) { f.status.appendChild(h('option', { value: s, selected: s === b.status }, Core.statusLabel(s))); });
    var borrowHint = h('p', { class: 'muted' });
    var formErr = h('p', { class: 'form-error', role: 'alert' });
    // 借出人/日期只在"借出"状态下有意义:其他状态禁用并提示保存时会清空,避免"在库但有借出人"
    var syncBorrow = function () {
      var lend = f.status.value === LENT;
      f.borrower.disabled = !lend; f.borrowDate.disabled = !lend;
      borrowHint.textContent = lend ? t('box.hintLend') : t('box.hintNoLend');
      if (lend && !f.borrowDate.value) f.borrowDate.value = PMApp.today();
    };
    f.status.addEventListener('change', syncBorrow);
    var body = h('div', null, PMUI.field(t('box.f.code'), f.code), PMUI.field(t('box.f.name'), f.name), PMUI.field(t('box.col.location'), f.location), PMUI.field(t('box.col.status'), f.status),
      PMUI.field(t('box.f.borrower'), f.borrower), PMUI.field(t('box.f.borrowDate'), f.borrowDate), borrowHint, PMUI.field(t('box.col.remark'), f.remark), formErr);
    syncBorrow();
    PMUI.modal({
      title: isNew ? t('box.addTitle') : t('box.editTitle'), body: body,
      actions: [{ text: t('c.cancel') }, { text: t('c.save'), cls: 'btn-primary', onClick: function () {
        var nb = Core.normalizeBox({ code: f.code.value, name: f.name.value, location: f.location.value, status: f.status.value,
          borrower: f.borrower.value, borrowDate: f.borrowDate.value, remark: f.remark.value });
        var fe = Core.validateBoxFields(nb);
        var boxes = PMApp.store.get().boxes;
        if (boxes.some(function (x) { return x.code === nb.code && (isNew || x.id !== box.id); })) fe.push({ field: 'code', msg: t('box.dupCode', { code: nb.code }) });
        if (!isNew && !boxes.some(function (x) { return x.id === box.id; })) fe.push({ field: '', msg: t('box.gone') });
        var errs = fe.map(function (e) { return e.msg; });
        // 出错的输入框标红,错误文字显示在表单里(同时保留 toast);按出错字段判断,不依赖文案
        var bad = {}; ['code', 'name', 'borrower', 'borrowDate'].forEach(function (k) { bad[k] = fe.some(function (e) { return e.field === k; }); });
        Object.keys(bad).forEach(function (k) { if (bad[k]) f[k].setAttribute('aria-invalid', 'true'); else f[k].removeAttribute('aria-invalid'); });
        formErr.textContent = errs.join(t('c.sep2'));
        if (errs.length) { PMUI.toast(errs.join(t('c.sep2')), 'error'); return false; }
        PMApp.store.update(function (d) {
          if (isNew) d.boxes.push(Object.assign({ id: Core.genId('b') }, nb));
          else { var i = d.boxes.findIndex(function (x) { return x.id === box.id; }); if (i >= 0) d.boxes[i] = Object.assign({ id: box.id }, nb); }
        });
        PMUI.toast(t('c.saved'), 'success'); PMApp.refresh();
      } }]
    });
  }

  function openImport() {
    var parsed = null, tabText = null;
    var ta = h('textarea', { class: 'input', rows: 6, placeholder: t('box.pastePh') });
    var file = h('input', { type: 'file', accept: '.xlsx,.xls,.csv', 'aria-label': t('box.fileAria') });
    var mode = h('select', { class: 'input' }, h('option', { value: 'skip' }, t('box.modeSkip')), h('option', { value: 'overwrite' }, t('box.modeOver')));
    var result = h('div');
    var confirmBtn;
    function showPreview(p) {
      parsed = p; PMUI.clear(result);
      var existing = {}; PMApp.store.get().boxes.forEach(function (b) { existing[b.code] = true; });
      var dup = p.valid.filter(function (b) { return existing[b.code]; }).length;
      result.appendChild(h('p', null, t('box.previewSummary', { total: p.total, ok: p.valid.length, bad: p.errors.length })
        + (dup ? t('box.previewDup', { n: dup }) : '')
        + (p.header ? t('box.previewHeader') : t('box.previewNoHeader'))));
      if (p.errors.length) {
        var ul = h('ul', { class: 'errlist' });
        p.errors.slice(0, 50).forEach(function (e) { ul.appendChild(h('li', null, t('box.errLine', { line: e.line, reason: e.reason }))); });
        if (p.errors.length > 50) ul.appendChild(h('li', null, t('box.errMore', { n: p.errors.length - 50 })));
        result.appendChild(ul);
      }
      if (confirmBtn) confirmBtn.disabled = p.valid.length === 0;
    }
    var preview = PMUI.button(t('box.preview'), {}, function () {
      PMUI.clear(result); result.appendChild(PMUI.loadingBlock(t('box.parsing')));
      var f = file.files && file.files[0];
      return new Promise(function (r) { setTimeout(r, 0); }).then(function () {
        if (f) {
          // CSV 按文本自行解析:交给 SheetJS 会把 001 之类的编号变成数字 1,日期也会按本机时区换算
          if (/\.csv$/i.test(f.name)) {
            return PMUI.readFile(f, true).then(function (text) {
              if (text.indexOf('\uFFFD') >= 0) throw new Error(t('box.notUtf8'));
              showPreview(Core.parseBoxText(text));
            });
          }
          if (typeof XLSX === 'undefined') throw new Error(t('ui.xlsxMissing'));
          return PMUI.readFile(f, false).then(function (buf) {
            var wb = XLSX.read(buf, { type: 'array', cellNF: true });
            if (!wb.SheetNames.length) throw new Error(t('box.noSheet'));
            showPreview(Core.parseBoxRows(PMExport.sheetToRows(XLSX, wb.Sheets[wb.SheetNames[0]])));
          });
        }
        if (!ta.value.trim()) throw new Error(t('box.pasteFirst'));
        showPreview(Core.parseBoxText(ta.value));
      }).catch(function (e) { PMUI.clear(result); parsed = null; result.appendChild(PMUI.errorBlock(e.message || String(e))); });
    });
    var body = h('div', null, PMUI.field(t('box.way1'), ta), PMUI.field(t('box.way2'), file), h('div', { class: 'edit-row' }, mode, preview), result);
    var m = PMUI.modal({ title: t('box.importTitle'), body: body, wide: true,
      actions: [{ text: t('c.cancel') }, { text: t('box.doImport'), cls: 'btn-primary', onClick: function () {
        if (!parsed || !parsed.valid.length) { PMUI.toast(t('box.needPreview'), 'error'); return false; }
        var res;
        PMApp.store.update(function (d) { res = Core.mergeBoxes(d.boxes, parsed.valid, mode.value); d.boxes = res.boxes; });
        PMUI.toast(t('box.imported', { added: res.added, over: res.overwritten, skipped: res.skipped }), 'success'); PMApp.refresh();
      } }] });
    confirmBtn = m.el.querySelector('.modal-foot .btn-primary'); confirmBtn.disabled = true;
    // 内容变化后需重新解析
    var reset = function () { parsed = null; confirmBtn.disabled = true; };
    ta.addEventListener('input', reset); file.addEventListener('change', reset);
  }

  root.PMPages.boxes = {
    render: function (view) {
      var d = PMApp.store.get();
      view.appendChild(h('h2', { class: 'page-title' }, t('box.title')));
      var search = h('input', { class: 'input', type: 'search', placeholder: t('box.searchPh'), value: keyword, 'aria-label': t('c.search'), style: 'min-width:220px' });
      var sel = h('select', { class: 'input', 'aria-label': t('box.filterAria') }, h('option', { value: '' }, t('box.allStatus')));
      Core.BOX_STATUS.forEach(function (s) { sel.appendChild(h('option', { value: s, selected: s === status }, Core.statusLabel(s))); });
      var listHost = h('div');
      var drawList = function () {
        PMUI.clear(listHost);
        listHost.appendChild(PMUI.section(function () { var box = h('div'); drawInto(box); return box; }));
      };
      var drawInto = function (listHost) {
        // 按编号自然排序显示(DA-2 在 DA-10 前面);存储顺序不变
        var all = PMApp.store.get().boxes, list = Core.sortBoxes(Core.filterBoxes(all, keyword, status));
        if (!all.length) { listHost.appendChild(PMUI.emptyOrProblem(t('box.empty'),
          [PMUI.button(t('box.addFirst'), { cls: 'btn-primary' }, function () { openEdit(null); }), PMUI.button(t('box.import'), {}, openImport)])); return; }
        if (!list.length) { listHost.appendChild(PMUI.emptyBlock(t('box.noMatch'), PMUI.button(t('box.clearFilter'), {}, function () { keyword = ''; status = ''; PMApp.refresh(); }))); return; }
        var L = {}; COLS.forEach(function (k) { L[k] = t('box.col.' + k); });
        var tb = h('tbody');
        list.forEach(function (b) {
          tb.appendChild(h('tr', null,
            h('td', { class: 'left', 'data-label': L.code }, b.code), h('td', { class: 'left wrap', 'data-label': L.name }, b.name),
            h('td', { class: 'left wrap', 'data-label': L.location }, b.location), h('td', { 'data-label': L.status }, h('span', { class: 'tag tag-' + b.status }, Core.statusLabel(b.status))),
            h('td', { 'data-label': L.borrower }, b.borrower), h('td', { 'data-label': L.borrowDate }, b.borrowDate), h('td', { class: 'left wrap pre-line', 'data-label': L.remark }, b.remark),
            h('td', { class: 'print-hide' }, PMUI.button(t('c.edit'), { cls: 'btn-sm' }, function () { openEdit(b); }),
              PMUI.button(t('c.delete'), { cls: 'btn-sm btn-danger' }, function () {
                return PMUI.confirm({ title: t('box.delTitle'), message: t('box.delMsg', { code: b.code, name: b.name }), danger: true, okText: t('c.delete') }).then(function (ok) {
                  if (!ok) return; PMApp.store.update(function (x) { x.boxes = x.boxes.filter(function (y) { return y.id !== b.id; }); }); PMUI.toast(t('c.deleted'), 'success'); PMApp.refresh();
                });
              }))));
        });
        listHost.appendChild(h('p', { class: 'muted' }, t('box.count', { n: list.length, total: all.length })));
        listHost.appendChild(h('div', { class: 'table-wrap cards-wrap' }, h('table', { class: 'tbl cards' },
          h('thead', null, h('tr', null, COLS.map(function (k) { return h('th', null, L[k]); }), h('th', { class: 'print-hide' }, t('c.ops')))), tb)));
      };
      search.addEventListener('input', function () { keyword = search.value; drawList(); });
      sel.addEventListener('change', function () { status = sel.value; drawList(); });
      view.appendChild(h('div', { class: 'toolbar' }, search, sel, h('span', { class: 'spacer' }),
        PMUI.button(t('box.add'), { cls: 'btn-primary' }, function () { openEdit(null); }),
        PMUI.button(t('box.import'), {}, openImport),
        PMUI.button(t('c.exportXlsx'), {}, function () {
          var all = PMApp.store.get().boxes, list = Core.sortBoxes(Core.filterBoxes(all, keyword, status));
          if (!list.length) { PMUI.toast(t('box.noneToExport'), 'error'); return; }
          // 有搜索或筛选时只导出显示的条目,文件名注明"筛选",避免把部分台账误当成全部
          var partial = list.length < all.length;
          PMUI.downloadXlsx([PMExport.boxesSheet(list)], t('box.file', { date: PMApp.today(), partial: partial ? t('box.filePartial') : '' }));
          PMUI.toast(tn('box.exportedN', list.length) + (partial ? t('box.exportedPartial', { total: all.length }) : ''), 'success');
        })));
      view.appendChild(listHost); drawList();
    }
  };
})(window);
