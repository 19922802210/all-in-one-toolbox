/* 考勤统计页:按排班汇总,支持手动微调并标注,导出 Excel */
(function (root) {
  'use strict';
  var h = PMUI.h, Core = PMCore;
  root.PMPages = root.PMPages || {};
  var ym = PMUI.viewMonth(); // 与排班页共用当前查看月份(R30),每次渲染时同步

  var LABELS = Core.STAT_LABEL;

  function openAdjust(row) {
    var cur = (((PMApp.store.get().adjustments || {})[ym] || {})[row.staffId]) || {};
    var inputs = {};
    var body = h('div', null, h('p', { class: 'muted', style: 'white-space:pre-line' }, '填写要增减的天数(可为负数,如 -1)。出勤 = 白班类 + 夜班类。有微调时必须写标注说明原因。\n微调按"增减量"保存:之后如果又改了排班,最终值 = 新的自动值 + 增减量,页面会提示核对。'));
    Core.STAT_KEYS.forEach(function (k) {
      inputs[k] = h('input', { class: 'input', type: 'number', step: 1, min: -31, max: 31, value: cur[k] || 0, 'aria-label': LABELS[k] });
      body.appendChild(PMUI.field(LABELS[k] + '(自动值 ' + row.auto[k] + ')', inputs[k]));
    });
    var note = h('textarea', { class: 'input', rows: 2, maxlength: 100, placeholder: '例如:12 月 23 日补记白班' });
    note.value = cur.note || '';
    body.appendChild(PMUI.field('标注', note));
    PMUI.modal({
      title: '微调考勤:' + row.name + '(' + ym + ')', body: body,
      actions: [
        { text: '取消' },
        { text: '保存', cls: 'btn-primary', onClick: function () {
          var input = { note: note.value.trim() };
          Core.STAT_KEYS.forEach(function (k) { input[k] = inputs[k].value === '' ? 0 : Number(inputs[k].value); });
          var v = Core.validateAdjustment(input);
          if (!v.ok) { PMUI.toast(v.errors.join(';'), 'error'); return false; }
          PMApp.store.update(function (d) {
            d.adjustments[ym] = d.adjustments[ym] || {};
            // 记下保存时的排班自动值,之后排班再改可提示核对
            var auto = Core.attendanceRow(d, ym, { id: row.staffId, name: row.name }).auto;
            if (v.hasAdjust) d.adjustments[ym][row.staffId] = Core.makeAdjustment(input, auto); else delete d.adjustments[ym][row.staffId];
          });
          PMUI.toast('微调已保存', 'success'); PMApp.refresh();
        } }
      ]
    });
  }

  root.PMPages.attendance = {
    render: function (view) {
      PMUI.takeMonthFromHash(); ym = PMUI.viewMonth();
      var d = PMApp.store.get();
      view.appendChild(h('h2', { class: 'page-title' }, '考勤统计'));
      view.appendChild(h('div', { class: 'print-only' }, ym.replace('-', ' 年 ') + ' 月 安全部考勤统计'));
      view.appendChild(h('div', { class: 'toolbar' },
        PMUI.monthBar(ym, function (v) { PMUI.setViewMonth(v); PMApp.refresh(); }), h('span', { class: 'spacer' }),
        h('a', { href: '#/schedule?m=' + ym, class: 'btn' }, '看本月排班'),
        PMUI.button('导出 Excel', { cls: 'btn-primary' }, function () {
          if (!d.staff.length) { PMUI.toast('没有人员,无可导出内容', 'error'); return; }
          PMUI.downloadXlsx([PMExport.attendanceSheet(PMApp.store.get(), ym)], '考勤统计-' + ym + '.xlsx'); PMUI.toast('已导出考勤统计', 'success');
        }),
        PMUI.button('打印', {}, function () { window.print(); })));
      if (!d.staff.length) { view.appendChild(PMUI.emptyOrProblem('还没有人员,请先到排班表添加', h('a', { href: '#/schedule', class: 'btn btn-primary' }, '去添加'))); return; }
      if (!Core.monthHasData(d.schedule[ym], d.shiftTypes)) view.appendChild(h('p', { class: 'muted' }, ym + ' 还没有排班,下表自动值全为 0。', h('a', { href: '#/schedule?m=' + ym }, '去排班表填写 ' + ym)));

      view.appendChild(PMUI.section(function () { return buildTable(d); }));
      view.appendChild(h('p', { class: 'muted' }, '出勤 = 白班类 + 夜班类;夜班次数 = 夜班类天数。底色标出的行含手动微调,括号内为排班自动值。合计行是各人最终值相加(单位:人天)。'));
    }
  };

  function buildTable(d) {
      var rows = Core.attendance(d, ym);
      var tbody = h('tbody');
      rows.forEach(function (r) {
        var cell = function (key, bold) {
          var a = r.auto[key], f = r.final[key], diff = f !== a;
          return h('td', { class: 'num', title: '自动 ' + a + (diff ? ',最终 ' + f : '') }, bold ? h('b', null, String(f)) : String(f), diff ? h('span', { class: 'muted' }, ' (自动' + a + ')') : null);
        };
        tbody.appendChild(h('tr', { class: r.adjusted ? 'adjusted' : '' },
          h('td', { class: 'left' }, r.name), cell('attend', true), cell('night'), cell('rest'), cell('leave'),
          h('td', { class: 'left wrap' }, r.adjusted ? '微调:' + r.note : '',
            r.warnings.length ? h('div', { class: 'warn-text' }, '⚠ ' + r.warnings.join(';') + (r.stale ? '(核对后点"微调"重新保存即可消除提示)' : '')) : null),
          h('td', { class: 'print-hide' }, PMUI.button('微调', { cls: 'btn-sm' }, function () { openAdjust(r); }),
            r.adjusted ? PMUI.button('清除微调', { cls: 'btn-sm' }, function () {
              return PMUI.confirm({ title: '清除微调', message: '清除「' + r.name + '」在 ' + ym + ' 的考勤微调和标注,最终值恢复为排班自动值,无法恢复。', danger: true, okText: '清除' }).then(function (ok) {
                if (!ok) return;
                PMApp.store.update(function (x) { if (x.adjustments[ym]) delete x.adjustments[ym][r.staffId]; }); PMApp.refresh();
              });
            }) : null)));
      });
      // 合计行:最终值相加;有微调时括号里给出自动值合计
      var t = Core.attendanceTotals(rows);
      var tcell = function (key) { var a = t.auto[key], f = t.final[key]; return h('td', { class: 'num' }, String(f), f !== a ? h('span', { class: 'muted' }, ' (自动' + a + ')') : null); };
      var tfoot = h('tfoot', null, h('tr', null, h('td', { class: 'left' }, '合计(' + t.count + ' 人)'), tcell('attend'), tcell('night'), tcell('rest'), tcell('leave'), h('td'), h('td', { class: 'print-hide' })));
      return h('div', { class: 'table-wrap' }, h('table', { class: 'tbl' },
        h('thead', null, h('tr', null, h('th', { class: 'left' }, '姓名'), h('th', null, '出勤天数'), h('th', null, '夜班次数'), h('th', null, '休息天数'), h('th', null, '请假天数'), h('th', { class: 'left' }, '微调标注与提示'), h('th', { class: 'print-hide' }, '操作'))),
        tbody, tfoot));
  }
})(window);
