/* 考勤统计页:按排班汇总,支持手动微调并标注,导出 Excel */
(function (root) {
  'use strict';
  var h = PMUI.h, Core = PMCore, t = Core.t, tn = Core.tn;
  root.PMPages = root.PMPages || {};
  var ym = PMUI.viewMonth(); // 与排班页共用当前查看月份(R30),每次渲染时同步

  function openAdjust(row) {
    var cur = (((PMApp.store.get().adjustments || {})[ym] || {})[row.staffId]) || {};
    var inputs = {};
    var body = h('div', null, h('p', { class: 'muted', style: 'white-space:pre-line' }, t('att.help')));
    Core.STAT_KEYS.forEach(function (k) {
      inputs[k] = h('input', { class: 'input', type: 'number', step: 1, min: -31, max: 31, value: cur[k] || 0, 'aria-label': Core.statLabel(k) });
      body.appendChild(PMUI.field(t('att.fieldLabel', { label: Core.statLabel(k), n: row.auto[k] }), inputs[k]));
    });
    var note = h('textarea', { class: 'input', rows: 2, maxlength: 100, placeholder: t('att.notePh') });
    note.value = cur.note || '';
    body.appendChild(PMUI.field(t('att.note'), note));
    PMUI.modal({
      title: t('att.adjTitle', { name: row.name, ym: ym }), body: body,
      actions: [
        { text: t('c.cancel') },
        { text: t('c.save'), cls: 'btn-primary', onClick: function () {
          var input = { note: note.value.trim() };
          Core.STAT_KEYS.forEach(function (k) { input[k] = inputs[k].value === '' ? 0 : Number(inputs[k].value); });
          var v = Core.validateAdjustment(input);
          if (!v.ok) { PMUI.toast(v.errors.join(t('c.sep2')), 'error'); return false; }
          PMApp.store.update(function (d) {
            d.adjustments[ym] = d.adjustments[ym] || {};
            // 记下保存时的排班自动值,之后排班再改可提示核对
            var auto = Core.attendanceRow(d, ym, { id: row.staffId, name: row.name }).auto;
            if (v.hasAdjust) d.adjustments[ym][row.staffId] = Core.makeAdjustment(input, auto); else delete d.adjustments[ym][row.staffId];
          });
          PMUI.toast(t('att.adjSaved'), 'success'); PMApp.refresh();
        } }
      ]
    });
  }

  root.PMPages.attendance = {
    render: function (view) {
      PMUI.takeMonthFromHash(); ym = PMUI.viewMonth();
      var d = PMApp.store.get();
      view.appendChild(h('h2', { class: 'page-title' }, t('att.title')));
      view.appendChild(h('div', { class: 'print-only' }, t('att.printTitle', { month: Core.I18N.fmtYm(ym) })));
      view.appendChild(h('div', { class: 'toolbar' },
        PMUI.monthBar(ym, function (v) { PMUI.setViewMonth(v); PMApp.refresh(); }), h('span', { class: 'spacer' }),
        h('a', { href: '#/schedule?m=' + ym, class: 'btn' }, t('att.viewSched')),
        PMUI.button(t('c.exportXlsx'), { cls: 'btn-primary' }, function () {
          if (!d.staff.length) { PMUI.toast(t('c.noExport'), 'error'); return; }
          PMUI.downloadXlsx([PMExport.attendanceSheet(PMApp.store.get(), ym)], t('att.file', { ym: ym })); PMUI.toast(t('att.exported'), 'success');
        }),
        PMUI.button(t('c.print'), {}, function () { window.print(); })));
      if (!d.staff.length) { view.appendChild(PMUI.emptyOrProblem(t('c.noStaff'), h('a', { href: '#/schedule', class: 'btn btn-primary' }, t('att.gotoAdd')))); return; }
      if (!Core.monthHasData(d.schedule[ym], d.shiftTypes)) view.appendChild(h('p', { class: 'muted' }, t('att.noSched', { ym: ym }), h('a', { href: '#/schedule?m=' + ym }, t('att.gotoSched', { ym: ym }))));

      view.appendChild(PMUI.section(function () { return buildTable(d); }));
      view.appendChild(h('p', { class: 'muted' }, t('att.foot')));
    }
  };

  function buildTable(d) {
      var rows = Core.attendance(d, ym);
      var tbody = h('tbody');
      rows.forEach(function (r) {
        var cell = function (key, bold) {
          var a = r.auto[key], f = r.final[key], diff = f !== a;
          return h('td', { class: 'num', title: t('att.cellTitle', { a: a }) + (diff ? t('att.cellTitleDiff', { f: f }) : '') }, bold ? h('b', null, String(f)) : String(f), diff ? h('span', { class: 'muted' }, t('c.auto', { a: a })) : null);
        };
        tbody.appendChild(h('tr', { class: r.adjusted ? 'adjusted' : '' },
          h('td', { class: 'left' }, r.name), cell('attend', true), cell('night'), cell('rest'), cell('leave'),
          h('td', { class: 'left wrap' }, r.adjusted ? t('att.adjNote', { note: r.note }) : '',
            r.warnings.length ? h('div', { class: 'warn-text' }, '⚠ ' + r.warnings.join(t('c.sep2')) + (r.stale ? t('att.staleHint') : '')) : null),
          h('td', { class: 'print-hide' }, PMUI.button(t('att.adjust'), { cls: 'btn-sm' }, function () { openAdjust(r); }),
            r.adjusted ? PMUI.button(t('att.clearAdj'), { cls: 'btn-sm' }, function () {
              return PMUI.confirm({ title: t('att.clearAdj'), message: t('att.clearMsg', { name: r.name, ym: ym }), danger: true, okText: t('att.clearOk') }).then(function (ok) {
                if (!ok) return;
                PMApp.store.update(function (x) { if (x.adjustments[ym]) delete x.adjustments[ym][r.staffId]; }); PMApp.refresh();
              });
            }) : null)));
      });
      // 合计行:最终值相加;有微调时括号里给出自动值合计
      var tt = Core.attendanceTotals(rows);
      var tcell = function (key) { var a = tt.auto[key], f = tt.final[key]; return h('td', { class: 'num' }, String(f), f !== a ? h('span', { class: 'muted' }, t('c.auto', { a: a })) : null); };
      var tfoot = h('tfoot', null, h('tr', null, h('td', { class: 'left' }, tn('att.total', tt.count)), tcell('attend'), tcell('night'), tcell('rest'), tcell('leave'), h('td'), h('td', { class: 'print-hide' })));
      return h('div', { class: 'table-wrap' }, h('table', { class: 'tbl' },
        h('thead', null, h('tr', null, h('th', { class: 'left' }, t('c.name')), h('th', null, t('att.col.attend')), h('th', null, t('att.col.night')), h('th', null, t('att.col.rest')), h('th', null, t('att.col.leave')), h('th', { class: 'left' }, t('att.col.note')), h('th', { class: 'print-hide' }, t('c.ops')))),
        tbody, tfoot));
  }
})(window);
