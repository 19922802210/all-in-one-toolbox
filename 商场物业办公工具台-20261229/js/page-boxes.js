/* 档案盒台账页:增删改查、搜索筛选、批量导入、导出 */
(function (root) {
  'use strict';
  var h = PMUI.h, Core = PMCore;
  root.PMPages = root.PMPages || {};
  var keyword = '', status = '';

  function openEdit(box) {
    var isNew = !box;
    var b = box ? Object.assign({}, box) : { code: '', name: '', location: '', status: '在库', borrower: '', borrowDate: '', remark: '' };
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
    Core.BOX_STATUS.forEach(function (s) { f.status.appendChild(h('option', { value: s, selected: s === b.status }, s)); });
    var borrowHint = h('p', { class: 'muted' });
    var formErr = h('p', { class: 'form-error', role: 'alert' });
    // 借出人/日期只在"借出"状态下有意义:其他状态禁用并提示保存时会清空,避免"在库但有借出人"
    var syncBorrow = function () {
      var lend = f.status.value === '借出';
      f.borrower.disabled = !lend; f.borrowDate.disabled = !lend;
      borrowHint.textContent = lend ? '借出状态必须填写借出人和借出日期。' : '非借出状态不记录借出人和借出日期,保存时会清空这两项。';
      if (lend && !f.borrowDate.value) f.borrowDate.value = PMApp.today();
    };
    f.status.addEventListener('change', syncBorrow);
    var body = h('div', null, PMUI.field('编号 *', f.code), PMUI.field('名称 *', f.name), PMUI.field('存放位置', f.location), PMUI.field('状态', f.status),
      PMUI.field('借出人(借出时必填)', f.borrower), PMUI.field('借出日期(借出时必填)', f.borrowDate), borrowHint, PMUI.field('备注', f.remark), formErr);
    syncBorrow();
    PMUI.modal({
      title: isNew ? '新增档案盒' : '编辑档案盒', body: body,
      actions: [{ text: '取消' }, { text: '保存', cls: 'btn-primary', onClick: function () {
        var nb = Core.normalizeBox({ code: f.code.value, name: f.name.value, location: f.location.value, status: f.status.value,
          borrower: f.borrower.value, borrowDate: f.borrowDate.value, remark: f.remark.value });
        var errs = Core.validateBox(nb);
        var boxes = PMApp.store.get().boxes;
        if (boxes.some(function (x) { return x.code === nb.code && (isNew || x.id !== box.id); })) errs.push('编号「' + nb.code + '」已存在');
        if (!isNew && !boxes.some(function (x) { return x.id === box.id; })) errs.push('这条记录已不存在(可能已被删除或数据已重新导入),请关闭后刷新');
        // 出错的输入框标红,错误文字显示在表单里(同时保留 toast)
        var bad = { code: !nb.code || errs.some(function (e) { return /编号/.test(e); }), name: !nb.name,
          borrower: nb.status === '借出' && !nb.borrower, borrowDate: nb.status === '借出' && errs.some(function (e) { return /日期/.test(e); }) };
        Object.keys(bad).forEach(function (k) { if (bad[k]) f[k].setAttribute('aria-invalid', 'true'); else f[k].removeAttribute('aria-invalid'); });
        formErr.textContent = errs.join(';');
        if (errs.length) { PMUI.toast(errs.join(';'), 'error'); return false; }
        PMApp.store.update(function (d) {
          if (isNew) d.boxes.push(Object.assign({ id: Core.genId('b') }, nb));
          else { var i = d.boxes.findIndex(function (x) { return x.id === box.id; }); if (i >= 0) d.boxes[i] = Object.assign({ id: box.id }, nb); }
        });
        PMUI.toast('已保存', 'success'); PMApp.refresh();
      } }]
    });
  }

  function openImport() {
    var parsed = null, tabText = null;
    var ta = h('textarea', { class: 'input', rows: 6, placeholder: '从 Excel 复制整块单元格粘贴到这里,或每行一条,用逗号/制表符分隔。\n列顺序:编号、名称、存放位置、状态、借出人、借出日期、备注(第一行可带表头)。' });
    var file = h('input', { type: 'file', accept: '.xlsx,.xls,.csv', 'aria-label': '选择 Excel 或 CSV 文件' });
    var mode = h('select', { class: 'input' }, h('option', { value: 'skip' }, '编号已存在:跳过'), h('option', { value: 'overwrite' }, '编号已存在:覆盖'));
    var result = h('div');
    var confirmBtn;
    function showPreview(p) {
      parsed = p; PMUI.clear(result);
      var existing = {}; PMApp.store.get().boxes.forEach(function (b) { existing[b.code] = true; });
      var dup = p.valid.filter(function (b) { return existing[b.code]; }).length;
      result.appendChild(h('p', null, '共 ' + p.total + ' 行:可导入 ' + p.valid.length + ' 行,有问题 ' + p.errors.length + ' 行(有问题的行不会导入)。'
        + (dup ? '其中 ' + dup + ' 行的编号台账里已有,将按上方选择跳过或覆盖。' : '')
        + (p.header ? '已按第一行表头识别列。' : '未识别到表头,按默认列顺序读取。')));
      if (p.errors.length) {
        var ul = h('ul', { class: 'errlist' });
        p.errors.slice(0, 50).forEach(function (e) { ul.appendChild(h('li', null, '第 ' + e.line + ' 行:' + e.reason)); });
        if (p.errors.length > 50) ul.appendChild(h('li', null, '…另有 ' + (p.errors.length - 50) + ' 行'));
        result.appendChild(ul);
      }
      if (confirmBtn) confirmBtn.disabled = p.valid.length === 0;
    }
    var preview = PMUI.button('解析预览', {}, function () {
      PMUI.clear(result); result.appendChild(PMUI.loadingBlock('解析中…'));
      var f = file.files && file.files[0];
      return new Promise(function (r) { setTimeout(r, 0); }).then(function () {
        if (f) {
          // CSV 按文本自行解析:交给 SheetJS 会把 001 之类的编号变成数字 1,日期也会按本机时区换算
          if (/\.csv$/i.test(f.name)) {
            return PMUI.readFile(f, true).then(function (text) {
              if (text.indexOf('\uFFFD') >= 0) throw new Error('文件里有无法识别的字符,可能不是 UTF-8 编码。请在 Excel 里另存为"CSV UTF-8",或直接选择 .xlsx 文件');
              showPreview(Core.parseBoxText(text));
            });
          }
          if (typeof XLSX === 'undefined') throw new Error('Excel 组件(lib/xlsx.full.min.js)未加载');
          return PMUI.readFile(f, false).then(function (buf) {
            var wb = XLSX.read(buf, { type: 'array', cellNF: true });
            if (!wb.SheetNames.length) throw new Error('文件里没有工作表');
            showPreview(Core.parseBoxRows(PMExport.sheetToRows(XLSX, wb.Sheets[wb.SheetNames[0]])));
          });
        }
        if (!ta.value.trim()) throw new Error('请先粘贴文本或选择文件');
        showPreview(Core.parseBoxText(ta.value));
      }).catch(function (e) { PMUI.clear(result); parsed = null; result.appendChild(PMUI.errorBlock(e.message || String(e))); });
    });
    var body = h('div', null, PMUI.field('方式一:粘贴文本', ta), PMUI.field('方式二:选择 Excel / CSV 文件(优先使用文件)', file), h('div', { class: 'edit-row' }, mode, preview), result);
    var m = PMUI.modal({ title: '批量导入档案盒', body: body, wide: true,
      actions: [{ text: '取消' }, { text: '确认导入', cls: 'btn-primary', onClick: function () {
        if (!parsed || !parsed.valid.length) { PMUI.toast('请先解析预览,且至少有一行可导入', 'error'); return false; }
        var res;
        PMApp.store.update(function (d) { res = Core.mergeBoxes(d.boxes, parsed.valid, mode.value); d.boxes = res.boxes; });
        PMUI.toast('导入完成:新增 ' + res.added + ',覆盖 ' + res.overwritten + ',跳过 ' + res.skipped, 'success'); PMApp.refresh();
      } }] });
    confirmBtn = m.el.querySelector('.modal-foot .btn-primary'); confirmBtn.disabled = true;
    // 内容变化后需重新解析
    var reset = function () { parsed = null; confirmBtn.disabled = true; };
    ta.addEventListener('input', reset); file.addEventListener('change', reset);
  }

  root.PMPages.boxes = {
    render: function (view) {
      var d = PMApp.store.get();
      view.appendChild(h('h2', { class: 'page-title' }, '档案盒台账'));
      var search = h('input', { class: 'input', type: 'search', placeholder: '搜索编号/名称/位置/借出人/备注', value: keyword, 'aria-label': '搜索', style: 'min-width:220px' });
      var sel = h('select', { class: 'input', 'aria-label': '按状态筛选' }, h('option', { value: '' }, '全部状态'));
      Core.BOX_STATUS.forEach(function (s) { sel.appendChild(h('option', { value: s, selected: s === status }, s)); });
      var listHost = h('div');
      var drawList = function () {
        PMUI.clear(listHost);
        listHost.appendChild(PMUI.section(function () { var box = h('div'); drawInto(box); return box; }));
      };
      var drawInto = function (listHost) {
        // 按编号自然排序显示(DA-2 在 DA-10 前面);存储顺序不变
        var all = PMApp.store.get().boxes, list = Core.sortBoxes(Core.filterBoxes(all, keyword, status));
        if (!all.length) { listHost.appendChild(PMUI.emptyOrProblem('还没有档案盒。可以逐个新增,也可以从 Excel 批量导入。',
          [PMUI.button('新增第一个档案盒', { cls: 'btn-primary' }, function () { openEdit(null); }), PMUI.button('批量导入', {}, openImport)])); return; }
        if (!list.length) { listHost.appendChild(PMUI.emptyBlock('没有符合条件的档案盒', PMUI.button('清除搜索条件', {}, function () { keyword = ''; status = ''; PMApp.refresh(); }))); return; }
        var tb = h('tbody');
        list.forEach(function (b) {
          tb.appendChild(h('tr', null,
            h('td', { class: 'left', 'data-label': '编号' }, b.code), h('td', { class: 'left wrap', 'data-label': '名称' }, b.name),
            h('td', { class: 'left wrap', 'data-label': '存放位置' }, b.location), h('td', { 'data-label': '状态' }, h('span', { class: 'tag tag-' + b.status }, b.status)),
            h('td', { 'data-label': '借出人' }, b.borrower), h('td', { 'data-label': '借出日期' }, b.borrowDate), h('td', { class: 'left wrap pre-line', 'data-label': '备注' }, b.remark),
            h('td', { class: 'print-hide' }, PMUI.button('编辑', { cls: 'btn-sm' }, function () { openEdit(b); }),
              PMUI.button('删除', { cls: 'btn-sm btn-danger' }, function () {
                return PMUI.confirm({ title: '删除档案盒', message: '删除档案盒「' + b.code + ' ' + b.name + '」,无法恢复。', danger: true, okText: '删除' }).then(function (ok) {
                  if (!ok) return; PMApp.store.update(function (x) { x.boxes = x.boxes.filter(function (y) { return y.id !== b.id; }); }); PMUI.toast('已删除', 'success'); PMApp.refresh();
                });
              }))));
        });
        listHost.appendChild(h('p', { class: 'muted' }, '显示 ' + list.length + ' / 共 ' + all.length + ' 盒'));
        listHost.appendChild(h('div', { class: 'table-wrap cards-wrap' }, h('table', { class: 'tbl cards' },
          h('thead', null, h('tr', null, ['编号', '名称', '存放位置', '状态', '借出人', '借出日期', '备注'].map(function (t) { return h('th', null, t); }), h('th', { class: 'print-hide' }, '操作'))), tb)));
      };
      search.addEventListener('input', function () { keyword = search.value; drawList(); });
      sel.addEventListener('change', function () { status = sel.value; drawList(); });
      view.appendChild(h('div', { class: 'toolbar' }, search, sel, h('span', { class: 'spacer' }),
        PMUI.button('新增', { cls: 'btn-primary' }, function () { openEdit(null); }),
        PMUI.button('批量导入', {}, openImport),
        PMUI.button('导出 Excel', {}, function () {
          var all = PMApp.store.get().boxes, list = Core.sortBoxes(Core.filterBoxes(all, keyword, status));
          if (!list.length) { PMUI.toast('当前没有可导出的档案盒', 'error'); return; }
          // 有搜索或筛选时只导出显示的条目,文件名注明"筛选",避免把部分台账误当成全部
          var partial = list.length < all.length;
          PMUI.downloadXlsx([PMExport.boxesSheet(list)], '档案盒台账-' + PMApp.today() + (partial ? '-筛选' : '') + '.xlsx');
          PMUI.toast('已导出 ' + list.length + ' 条' + (partial ? '(当前筛选结果,共 ' + all.length + ' 条)' : ''), 'success');
        })));
      view.appendChild(listHost); drawList();
    }
  };
})(window);
