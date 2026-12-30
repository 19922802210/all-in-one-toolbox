/* Excel 内容构造(UMD):只生成二维数组与列宽,工作簿由 XLSX 全局或注入的 XLSX 生成 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'));
  else root.PMExport = factory(root.PMCore);
})(typeof self !== 'undefined' ? self : this, function (Core) {
  'use strict';

  // 工作表名:去掉非法字符,最长 31
  function sheetName(s) { return String(s).replace(/[\\\/\?\*\[\]:]/g, '_').slice(0, 31) || 'Sheet1'; }

  // 防公式注入:文本以 = + - @ 或制表符/回车开头时,前面加一个英文单引号,
  // 这样即使文件被另存为 CSV 再打开,也不会被当成公式执行。
  // 纯数字(如 -1、+86)、纯横线(如 "-"、"--")不是公式,不加,避免影响正常显示。
  // 本工具导入时会去掉这个单引号(core.unescapeCell),所以导出再导入内容不变。
  function safeText(v) {
    if (typeof v !== 'string' || v === '') return v;
    if (!/^[=+\-@\t\r]/.test(v)) return v;
    if (/^[+-]?\d+(\.\d+)?$/.test(v) || /^-+$/.test(v)) return v;
    return "'" + v;
  }

  function scheduleSheet(data, ym) {
    var n = Core.daysInMonth(ym), types = data.shiftTypes;
    var head1 = ['姓名'], head2 = [''];
    for (var d = 1; d <= n; d++) { head1.push(String(d)); head2.push('周' + Core.weekName(ym, d)); }
    types.forEach(function (t) { head1.push(t.name + '天数'); head2.push(''); });
    head1.push('夜班次数'); head2.push('');
    var aoa = [[ym + ' 排班表'], head1, head2];
    var m = data.schedule[ym] || {};
    data.staff.forEach(function (s) {
      var row = [s.name];
      for (var d = 1; d <= n; d++) { var t = Core.shiftById(types, (m[s.id] || {})[d]); row.push(t ? t.name : ''); }
      var c = Core.countShifts(m, s.id, types, ym);
      types.forEach(function (t) { row.push(c.byShift[t.id]); });
      row.push(c.night);
      aoa.push(row);
    });
    var cols = [{ wch: 10 }]; for (var i = 0; i < n; i++) cols.push({ wch: 5 });
    types.forEach(function () { cols.push({ wch: 9 }); }); cols.push({ wch: 9 });
    return { name: sheetName(ym + ' 排班'), aoa: aoa, cols: cols };
  }

  function attendanceSheet(data, ym) {
    var aoa = [[ym + ' 考勤统计'], ['姓名',
      '出勤(自动)', '夜班类(自动)', '休息(自动)', '请假(自动)',
      '白班类微调', '夜班类微调', '休息微调', '请假微调',
      '出勤(最终)', '夜班类(最终)', '休息(最终)', '请假(最终)', '微调标注', '核对提示']];
    Core.attendance(data, ym).forEach(function (r) {
      aoa.push([r.name, r.auto.attend, r.auto.night, r.auto.rest, r.auto.leave,
        r.adj.work, r.adj.night, r.adj.rest, r.adj.leave,
        r.final.attend, r.final.night, r.final.rest, r.final.leave, r.note, r.warnings.join(';')]);
    });
    return { name: sheetName(ym + ' 考勤'), aoa: aoa, cols: [{ wch: 10 }].concat(new Array(12).fill({ wch: 12 })).concat([{ wch: 30 }, { wch: 30 }]) };
  }

  function boxesSheet(boxes) {
    var aoa = [['编号', '名称', '存放位置', '状态', '借出人', '借出日期', '备注']];
    boxes.forEach(function (b) { aoa.push([b.code, b.name, b.location, b.status, b.borrower, b.borrowDate, b.remark]); });
    return { name: '档案盒台账', aoa: aoa, cols: [{ wch: 12 }, { wch: 28 }, { wch: 20 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 24 }] };
  }

  function inspectionSheet(date, rec) {
    var aoa = [[date + ' 夜间抽查表'], ['时间段', '抽查点位', '情况', '处理', '抽查人']];
    ((rec && rec.rows) || []).forEach(function (r) { aoa.push([r.slot, r.point, r.situation, r.action, r.inspector]); });
    return { name: sheetName(date + ' 抽查'), aoa: aoa, cols: [{ wch: 14 }, { wch: 18 }, { wch: 30 }, { wch: 24 }, { wch: 10 }] };
  }

  // 生成工作簿(XLSX 为 SheetJS 对象);sheets 为上面函数的返回值数组
  function toWorkbook(XLSX, sheets) {
    var wb = XLSX.utils.book_new();
    sheets.forEach(function (s) {
      var ws = XLSX.utils.aoa_to_sheet(s.aoa.map(function (row) { return row.map(safeText); }));
      ws['!cols'] = s.cols;
      XLSX.utils.book_append_sheet(wb, ws, s.name);
    });
    return wb;
  }
  // 从工作表读出二维数组(档案盒导入用)。与 sheet_to_json(raw) 的区别:
  // 数字单元格带非日期的自定义格式(如 "000" 显示为 001)时取显示文本,避免编号丢前导 0;
  // 日期单元格保留序列号,交给 core.normDate 转换(不涉及时区)。
  function sheetToRows(XLSX, ws) {
    if (!ws || !ws['!ref']) return [];
    var range = XLSX.utils.decode_range(ws['!ref']); var rows = [];
    for (var R = range.s.r; R <= range.e.r; R++) {
      var row = [];
      for (var C = range.s.c; C <= range.e.c; C++) {
        var cell = ws[XLSX.utils.encode_cell({ r: R, c: C })];
        if (!cell || cell.v === undefined || cell.v === null) { row.push(''); continue; }
        if (cell.t === 'n') {
          // 读取时需带 cellNF:true 才有 z。只在显示文本是"带前导 0 的纯数字"时取文本(如 001),
          // 其他格式(千分位、货币等)仍取原值,避免把 1234 变成 "1,234"。
          var z = cell.z || '';
          var isDate = z && XLSX.SSF.is_date(z);
          if (!isDate && typeof cell.w === 'string' && /^0\d+$/.test(cell.w) && Number(cell.w) === cell.v) row.push(cell.w);
          else row.push(cell.v);
        } else if (cell.t === 'd') {
          var dt = cell.v instanceof Date ? cell.v : new Date(cell.v);
          row.push(dt.getFullYear() + '-' + Core.pad(dt.getMonth() + 1) + '-' + Core.pad(dt.getDate()));
        } else if (cell.t === 'b') row.push(cell.v ? 'TRUE' : 'FALSE');
        else row.push(cell.v);
      }
      rows.push(row);
    }
    return rows;
  }

  return { sheetName: sheetName, safeText: safeText, sheetToRows: sheetToRows, scheduleSheet: scheduleSheet, attendanceSheet: attendanceSheet, boxesSheet: boxesSheet, inspectionSheet: inspectionSheet, toWorkbook: toWorkbook };
});
