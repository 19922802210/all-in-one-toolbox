const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const C = require('../js/core.js');
const X = require('../js/xlsx-export.js');
// 加载本地 SheetJS(与网页使用同一文件)
const XLSX = require('../lib/xlsx.full.min.js');

function roundTrip(sheets) {
  const wb = X.toWorkbook(XLSX, sheets);
  const file = path.join(os.tmpdir(), 'pm-test-' + process.pid + '-' + Math.random().toString(36).slice(2) + '.xlsx');
  // 用 write 得到 buffer 再自行落盘(精简版在 node 中未绑定 fs)
  const out = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  fs.writeFileSync(file, out);
  const buf = fs.readFileSync(file); fs.unlinkSync(file);
  assert.equal(buf.slice(0, 2).toString(), 'PK'); // xlsx 是 zip
  return XLSX.read(buf, { type: 'buffer' });
}
function sample() {
  const d = C.emptyData();
  d.staff = [{ id: 's1', name: '张三' }, { id: 's2', name: '李四' }];
  const m = { s1: {}, s2: {} };
  for (let i = 1; i <= 10; i++) m.s1[i] = 'sw';
  for (let i = 11; i <= 15; i++) m.s1[i] = 'sn';
  for (let i = 1; i <= 31; i++) m.s2[i] = ['sn', 'sr', 'sw', 'sw'][(i - 1) % 4];
  d.schedule['2026-12'] = m;
  d.adjustments['2026-12'] = { s1: { work: 1, note: '补记' } };
  return d;
}

test('排班 Excel 写出再读回', () => {
  const d = sample();
  const wb = roundTrip([X.scheduleSheet(d, '2026-12')]);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });
  assert.equal(rows[0][0], '2026-12 排班表');
  assert.equal(rows[3][0], '张三'); assert.equal(rows[3][1], '白班'); assert.equal(rows[3][11], '夜班');
  assert.equal(rows[2][1], '周二'.replace('二', '二')); // 12-01 是周二
  const head = rows[1]; const idx = head.indexOf('白班天数');
  assert.equal(rows[3][idx], 10);
  assert.equal(rows[3][head.indexOf('夜班次数')], 5);
  assert.equal(rows[4][head.indexOf('夜班次数')], 8);
});

test('考勤 Excel 含微调与标注', () => {
  const wb = roundTrip([X.attendanceSheet(sample(), '2026-12')]);
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 });
  assert.equal(rows[2][0], '张三'); assert.equal(rows[2][1], 15); assert.equal(rows[2][5], 1);
  assert.equal(rows[2][9], 16); assert.equal(rows[2][13], '补记');
});

test('档案盒与抽查 Excel,多工作表', () => {
  const d = C.demoData('2026-12');
  const rec = { rows: C.buildInspectionRows(d.inspection.slots, d.inspection.points, []) };
  rec.rows[0].situation = '正常'; rec.rows[0].inspector = '张三';
  const wb = roundTrip([X.boxesSheet(d.boxes), X.inspectionSheet('2026-12-29', rec)]);
  assert.equal(wb.SheetNames.length, 2);
  const b = XLSX.utils.sheet_to_json(wb.Sheets['档案盒台账'], { header: 1 });
  assert.equal(b.length, 5); assert.equal(b[2][3], '借出'); assert.equal(b[2][4], '张三');
  const i = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[1]], { header: 1 });
  assert.equal(i.length, 2 + 20); assert.equal(i[2][2], '正常');
});

test('读回 Excel 并走导入解析', () => {
  const d = C.demoData('2026-12');
  const wb = roundTrip([X.boxesSheet(d.boxes)]);
  const rows = XLSX.utils.sheet_to_json(wb.Sheets['档案盒台账'], { header: 1, raw: true, defval: '' });
  const r = C.parseBoxRows(rows);
  assert.equal(r.valid.length, 4); assert.equal(r.errors.length, 0);
});

test('工作表名过滤非法字符', () => {
  assert.equal(X.sheetName('a/b:c'), 'a_b_c');
  assert.equal(X.sheetName('x'.repeat(40)).length, 31);
});

/* ---------- 2026-12 评审补充 ---------- */
test('评审:导出防公式注入,且导入能还原', () => {
  assert.equal(X.safeText('=HYPERLINK("x")'), '\'=HYPERLINK("x")');
  assert.equal(X.safeText('+cmd'), "'+cmd"); assert.equal(X.safeText('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(X.safeText('-1+2'), "'-1+2"); assert.equal(X.safeText('\tx'), "'\tx");
  assert.equal(X.safeText('-1'), '-1'); assert.equal(X.safeText('+86'), '+86'); assert.equal(X.safeText('-'), '-'); assert.equal(X.safeText('--'), '--');
  assert.equal(X.safeText('正常'), '正常'); assert.equal(X.safeText(5), 5);
  const d = C.demoData('2026-12');
  d.boxes[0].name = '=1+1'; d.boxes[0].remark = '@cmd';
  d.staff[0].name = '+张三';
  const wb = roundTrip([X.boxesSheet(d.boxes), X.scheduleSheet(d, '2026-12')]);
  const ws = wb.Sheets['档案盒台账'];
  assert.equal(ws.B2.t, 's'); assert.equal(ws.B2.v, "'=1+1"); assert.equal(ws.B2.f, undefined);
  assert.equal(wb.Sheets[wb.SheetNames[1]].A4.v, "'+张三");
  const r = C.parseBoxRows(X.sheetToRows(XLSX, ws));
  assert.equal(r.valid[0].name, '=1+1'); assert.equal(r.valid[0].remark, '@cmd');
});

test('评审:读取 Excel 保留编号前导 0,日期单元格带时刻不跨天', () => {
  const ws = XLSX.utils.aoa_to_sheet([
    ['编号', '名称', '状态', '借出人', '借出日期'],
    [{ t: 'n', v: 1, z: '000' }, '示例公司合同', '借出', '张三', { t: 'n', v: 46385.8, z: 'yyyy-mm-dd hh:mm' }],
    [1234, '示例公司台账', '在库', '', '']
  ]);
  const out = XLSX.write({ SheetNames: ['a'], Sheets: { a: ws } }, { type: 'buffer', bookType: 'xlsx' });
  const back = XLSX.read(out, { type: 'buffer', cellNF: true });
  const rows = X.sheetToRows(XLSX, back.Sheets.a);
  const r = C.parseBoxRows(rows);
  assert.equal(r.valid.length, 2);
  assert.equal(r.valid[0].code, '001'); assert.equal(r.valid[0].borrowDate, '2026-12-29');
  assert.equal(r.valid[1].code, '1234');
});

test('评审:考勤 Excel 带核对提示列', () => {
  const d = sample();
  const auto = C.attendanceRow(d, '2026-12', d.staff[0]).auto;
  d.adjustments['2026-12'] = { s1: C.makeAdjustment({ work: 1, note: '补记' }, auto) };
  d.schedule['2026-12'].s1[20] = 'sw';
  const rows = XLSX.utils.sheet_to_json(roundTrip([X.attendanceSheet(d, '2026-12')]).Sheets['2026-12 考勤'], { header: 1, defval: '' });
  assert.equal(rows[1][14], '核对提示');
  assert.match(rows[2][14], /核对/); assert.equal(rows[3][14], '');
});

/* ---------- 第二轮 ---------- */
function sheetXml(bytes, n) {
  const cfb = XLSX.CFB.read(bytes, { type: 'array' });
  const i = cfb.FullPaths.findIndex(p => new RegExp('/xl/worksheets/sheet' + n + '\\.xml$').test(p));
  return Buffer.from(cfb.FileIndex[i].content).toString('utf8');
}
test('第二轮:导出冻结表头(排班冻结 3 行 1 列,档案盒冻结首行),文件仍可读回', () => {
  const d = C.demoData('2026-12');
  const sheets = [X.scheduleSheet(d, '2026-12'), X.boxesSheet(d.boxes), X.attendanceSheet(d, '2026-12'), X.inspectionSheet('2026-12-29', { rows: [] })];
  const bytes = X.toXlsxBytes(XLSX, sheets);
  assert.match(sheetXml(bytes, 1), /<sheetView workbookViewId="0"><pane xSplit="1" ySplit="3" topLeftCell="B4" activePane="bottomRight" state="frozen"\/><\/sheetView>/);
  assert.match(sheetXml(bytes, 2), /<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"\/>/);
  assert.match(sheetXml(bytes, 3), /<pane xSplit="1" ySplit="2" topLeftCell="B3"/);
  assert.match(sheetXml(bytes, 4), /<pane ySplit="2" topLeftCell="A3"/);
  const wb = XLSX.read(bytes, { type: 'array' });
  assert.deepEqual(wb.SheetNames, ['2026-12 排班', '档案盒台账', '2026-12 考勤', '2026-12-29 抽查']);
  assert.equal(wb.Sheets['档案盒台账'].A2.v, 'DA-001');
  assert.equal(wb.Sheets['2026-12 排班'].A4.v, '张三');
  assert.equal(X.paneXml({ rows: 0, cols: 0 }), '');
  assert.match(X.paneXml({ rows: 0, cols: 27 }), /topLeftCell="AB1" activePane="topRight"/);
  // 补写失败时返回原文件
  const raw = new Uint8Array([1, 2, 3]);
  assert.equal(X.addFreeze(XLSX, raw, sheets), raw);
});
test('第二轮:考勤 Excel 末尾有合计行', () => {
  const rows = XLSX.utils.sheet_to_json(roundTrip([X.attendanceSheet(sample(), '2026-12')]).Sheets['2026-12 考勤'], { header: 1, defval: '' });
  const last = rows[rows.length - 1];
  assert.equal(last[0], '合计(2 人)');
  assert.equal(last[1], 15 + 23); assert.equal(last[5], 1); assert.equal(last[9], 16 + 23);
  // 没有人员时不加合计行
  const e = C.emptyData();
  assert.equal(X.attendanceSheet(e, '2026-12').aoa.length, 2);
});
