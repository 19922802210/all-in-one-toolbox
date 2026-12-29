const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/core.js');

// 自测数据:2026-12 共 31 天
// 张三:1-10 白班,11-15 夜班,16-20 休息,21-22 请假,23-31 留空
// 李四:全月 周期 夜 休 白 白(demoData)
function sample() {
  const d = C.emptyData();
  d.staff = [{ id: 's1', name: '张三' }, { id: 's2', name: '李四' }];
  const m = { s1: {}, s2: {} };
  for (let i = 1; i <= 10; i++) m.s1[i] = 'sw';
  for (let i = 11; i <= 15; i++) m.s1[i] = 'sn';
  for (let i = 16; i <= 20; i++) m.s1[i] = 'sr';
  for (let i = 21; i <= 22; i++) m.s1[i] = 'sl';
  for (let i = 1; i <= 31; i++) m.s2[i] = ['sn', 'sr', 'sw', 'sw'][(i - 1) % 4];
  d.schedule['2026-12'] = m;
  return d;
}

test('日期工具', () => {
  assert.equal(C.daysInMonth('2026-12'), 31);
  assert.equal(C.daysInMonth('2024-02'), 29);
  assert.equal(C.daysInMonth('2026-02'), 28);
  assert.equal(C.weekName('2026-12', 29), '二'); // 2026-12-29 是周二
  assert.equal(C.prevMonth('2026-01'), '2025-12');
  assert.equal(C.shiftMonth('2026-12', 1), '2027-01');
  assert.equal(C.normDate('2026/1/5'), '2026-01-05');
  assert.equal(C.normDate('2026年12月29日'), '2026-12-29');
  assert.equal(C.normDate(46385), '2026-12-29'); // Excel 序列号
  assert.equal(C.normDate('2026-02-30'), null);
  assert.equal(C.normDate(''), '');
});

test('班次点击循环', () => {
  const t = C.defaultShiftTypes();
  assert.equal(C.nextShiftId(t, ''), 'sw');
  assert.equal(C.nextShiftId(t, 'sw'), 'sn');
  assert.equal(C.nextShiftId(t, 'sl'), '');
  assert.equal(C.nextShiftId(t, 'notexist'), 'sw');
});

test('排班统计:张三', () => {
  const d = sample();
  const c = C.countShifts(d.schedule['2026-12'], 's1', d.shiftTypes, '2026-12');
  assert.equal(c.byShift.sw, 10); assert.equal(c.byShift.sn, 5);
  assert.equal(c.byShift.sr, 5); assert.equal(c.byShift.sl, 2);
  assert.equal(c.night, 5); assert.equal(c.attend, 15); assert.equal(c.empty, 9);
});

test('排班统计:李四 31 天', () => {
  const d = sample();
  const c = C.countShifts(d.schedule['2026-12'], 's2', d.shiftTypes, '2026-12');
  // 31 天 = 7 个整周期(28 天)+ 3 天(夜 休 白)
  assert.equal(c.byShift.sn, 8); assert.equal(c.byShift.sr, 8); assert.equal(c.byShift.sw, 15); assert.equal(c.byShift.sl, 0);
  assert.equal(c.night, 8); assert.equal(c.attend, 23); assert.equal(c.empty, 0);
});

test('自定义班次改名不影响统计类别', () => {
  const d = sample();
  d.shiftTypes[1].name = '大夜'; // 夜班改名
  d.shiftTypes.push({ id: 'x1', name: '中班', color: '#ccc', kind: 'work' });
  d.schedule['2026-12'].s1[23] = 'x1';
  const c = C.countShifts(d.schedule['2026-12'], 's1', d.shiftTypes, '2026-12');
  assert.equal(c.night, 5); assert.equal(c.work, 11); assert.equal(c.byShift.x1, 1);
});

test('复制上月', () => {
  const d = sample();
  d.schedule['2026-12'].s1[31] = 'sw';
  const r = C.copyMonthSchedule(d.schedule['2026-12'], ['s1'], '2027-02'); // 2027-02 只有 28 天
  assert.equal(r.month.s1[31], undefined);
  assert.equal(r.month.s1[10], 'sw');
  assert.equal(r.cells, 22); // 张三 1-22 共 22 格,23-31 已丢弃(31 日排班被丢)
  assert.equal(r.month.s2, undefined);
  assert.equal(C.monthHasData({}), false);
  assert.equal(C.monthHasData(d.schedule['2026-12']), true);
});

test('考勤汇总与微调', () => {
  const d = sample();
  d.adjustments['2026-12'] = { s1: { work: 1, leave: -1, note: '补记 12-23 白班,请假改半天' } };
  const rows = C.attendance(d, '2026-12');
  const z = rows[0];
  assert.deepEqual(z.auto, { work: 10, night: 5, rest: 5, leave: 2, attend: 15, empty: 9 });
  assert.equal(z.final.work, 11); assert.equal(z.final.leave, 1); assert.equal(z.final.attend, 16);
  assert.equal(z.adjusted, true);
  assert.equal(rows[1].adjusted, false);
  assert.equal(rows[1].final.attend, 23);
  // 最终值不为负
  d.adjustments['2026-12'].s1 = { rest: -99, note: 'x' };
  assert.equal(C.attendance(d, '2026-12')[0].final.rest, 0);
});

test('微调必须有标注', () => {
  assert.equal(C.validateAdjustment({ work: 1 }).ok, false);
  assert.equal(C.validateAdjustment({ work: 1, note: '补记' }).ok, true);
  assert.equal(C.validateAdjustment({ work: 1.5, note: 'a' }).ok, false);
  assert.equal(C.validateAdjustment({ work: 99, note: 'a' }).ok, false);
  assert.equal(C.validateAdjustment({}).ok, true);
});

test('今日值班与本月概览', () => {
  const d = sample();
  const r = C.dutyOn(d, '2026-12-12'); // 张三夜班;李四 12 日:(12-1)%4=3 -> 白
  assert.deepEqual(r.groups.find(g => g.shift.id === 'sn').names, ['张三']);
  assert.deepEqual(r.groups.find(g => g.shift.id === 'sw').names, ['李四']);
  const r2 = C.dutyOn(d, '2026-12-30');
  assert.deepEqual(r2.unassigned, ['张三']);
  const o = C.monthOverview(d, '2026-12');
  assert.equal(o.totals.sn, 13); assert.equal(o.totals.sw, 25); assert.equal(o.staffCount, 2);
});

test('档案盒校验', () => {
  assert.deepEqual(C.validateBox({ code: 'A1', name: 'n', status: '在库' }), []);
  assert.ok(C.validateBox({ code: '', name: 'n', status: '在库' }).length);
  assert.ok(C.validateBox({ code: 'A', name: 'n', status: '借出' }).length >= 2);
  assert.ok(C.validateBox({ code: 'A', name: 'n', status: '丢了' }).length);
  assert.deepEqual(C.validateBox({ code: 'A', name: 'n', status: '借出', borrower: '张三', borrowDate: '2026-12-01' }), []);
});

test('粘贴文本导入:带表头制表符', () => {
  const txt = '编号\t名称\t状态\t借出人\t借出日期\nDA-1\t合同\t借出\t张三\t2026/12/3\nDA-2\t台账\t\t\t\nDA-1\t重复\t在库\t\t\nDA-3\t\t在库\t\t\n\n';
  const r = C.parseBoxText(txt);
  assert.equal(r.valid.length, 2);
  assert.equal(r.valid[0].borrowDate, '2026-12-03');
  assert.equal(r.valid[1].status, '在库');
  assert.equal(r.errors.length, 2);
  assert.ok(/重复/.test(r.errors[0].reason));
  assert.equal(r.errors[0].line, 4);
});

test('粘贴文本导入:无表头逗号,按默认列序', () => {
  const r = C.parseBoxText('DA-9,示例公司合同,A区,待整改,,,封面破损\nDA-10,李四借阅件,B区,借出,李四,2026-12-05,');
  assert.equal(r.valid.length, 2);
  assert.equal(r.valid[0].status, '待整改'); assert.equal(r.valid[0].remark, '封面破损');
  assert.equal(r.valid[1].borrower, '李四');
});

test('Excel 行导入:表头乱序+序列号日期', () => {
  const rows = [['名称', '编号', '状态', '借出人', '日期'], ['合同', 'E1', '借出', '张三', 46385], ['台账', 'E2', '已整改', '', '']];
  const r = C.parseBoxRows(rows);
  assert.equal(r.valid.length, 2);
  assert.equal(r.valid[0].code, 'E1'); assert.equal(r.valid[0].borrowDate, '2026-12-29');
});

test('导入合并:跳过/覆盖', () => {
  const ex = [{ id: 'b1', code: 'A', name: '旧', location: '', status: '在库', borrower: '', borrowDate: '', remark: '' }];
  const inc = [{ code: 'A', name: '新', location: '', status: '在库', borrower: '', borrowDate: '', remark: '' }, { code: 'B', name: 'b', location: '', status: '在库', borrower: '', borrowDate: '', remark: '' }];
  const s = C.mergeBoxes(ex, inc, 'skip');
  assert.equal(s.added, 1); assert.equal(s.skipped, 1); assert.equal(s.boxes[0].name, '旧');
  const o = C.mergeBoxes(ex, inc, 'overwrite');
  assert.equal(o.overwritten, 1); assert.equal(o.boxes[0].name, '新'); assert.equal(o.boxes[0].id, 'b1');
  assert.equal(ex.length, 1); // 不修改原数组
});

test('搜索与状态统计', () => {
  const d = C.demoData('2026-12');
  assert.equal(C.filterBoxes(d.boxes, '张三', '').length, 1);
  assert.equal(C.filterBoxes(d.boxes, '示例公司', '借出').length, 1);
  assert.equal(C.filterBoxes(d.boxes, '', '').length, 4);
  const s = C.boxStats(d.boxes);
  assert.equal(s['在库'], 1); assert.equal(s['借出'], 1); assert.equal(s.total, 4);
});

test('抽查行生成与合并', () => {
  const pts = [{ id: 'p1', name: '东门' }, { id: 'p2', name: '车库' }];
  const slots = ['22:00-23:00', '00:00-01:00'];
  const rows = C.buildInspectionRows(slots, pts, []);
  assert.equal(rows.length, 4);
  const old = [{ slot: '22:00-23:00', point: '车库', situation: '正常', action: '', inspector: '张三' }, { slot: '23:00', point: '旧点位', situation: '门未锁', action: '已锁', inspector: '李四' }];
  const r2 = C.buildInspectionRows(slots, pts, old);
  assert.equal(r2.length, 5);
  assert.equal(r2[1].situation, '正常');
  assert.equal(r2[4].point, '旧点位'); // 旧点位的历史行保留
  assert.deepEqual(C.inspectionDone({ rows: r2 }), { done: 2, total: 5 });
  const rec = { '2026-12-27': { rows: [] }, '2026-12-29': { rows: r2 }, '2026-12-28': { rows: [] } };
  assert.deepEqual(C.recentInspections(rec, 2).map(x => x.date), ['2026-12-29', '2026-12-28']);
});

test('备份校验', () => {
  const ok = C.demoData('2026-12');
  assert.equal(C.validateBackup(ok).ok, true);
  assert.equal(C.validateBackup(null).ok, false);
  assert.equal(C.validateBackup([]).ok, false);
  assert.equal(C.validateBackup({}).ok, false);
  const hi = C.clone(ok); hi.version = 99;
  assert.match(C.validateBackup(hi).errors[0], /高于/);
  const bad = C.clone(ok); bad.boxes[0].status = '丢失';
  assert.equal(C.validateBackup(bad).ok, false);
  const bad2 = C.clone(ok); bad2.shiftTypes[0].kind = 'x';
  assert.equal(C.validateBackup(bad2).ok, false);
  const bad3 = C.clone(ok); bad3.schedule['2026-13'] = {};
  assert.equal(C.validateBackup(bad3).ok, false);
  const bad4 = C.clone(ok); bad4.inspection.records['bad'] = {};
  assert.equal(C.validateBackup(bad4).ok, false);
});

test('备份提醒', () => {
  const D = 86400000, now = 100 * D;
  assert.equal(C.needBackupReminder({ lastChangeAt: null, lastBackupAt: null }, now), false);
  assert.equal(C.needBackupReminder({ lastChangeAt: now, lastBackupAt: null }, now), true);
  assert.equal(C.needBackupReminder({ lastChangeAt: now - D, lastBackupAt: now - 3 * D }, now), false);
  assert.equal(C.needBackupReminder({ lastChangeAt: now - D, lastBackupAt: now - 8 * D }, now), true);
  assert.equal(C.needBackupReminder({ lastChangeAt: now - 9 * D, lastBackupAt: now - 8 * D }, now), false);
});
