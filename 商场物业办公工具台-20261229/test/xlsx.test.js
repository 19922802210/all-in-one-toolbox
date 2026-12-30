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
