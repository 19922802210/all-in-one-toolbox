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

/* ---------- 2026-12 评审补充 ---------- */
test('评审:月份天数与闰年', () => {
  assert.equal(C.daysInMonth('2028-02'), 29);
  assert.equal(C.daysInMonth('2100-02'), 28); // 整百年非 400 倍数不是闰年
  assert.equal(C.daysInMonth('2000-02'), 29);
  assert.equal(C.daysInMonth('2026-04'), 30);
  assert.equal(C.weekName('2028-02', 29), '二');
});

test('评审:Excel 日期序列号带时刻不跨天;带时刻的文本可识别', () => {
  assert.equal(C.normDate(46385.8), '2026-12-29'); // 当天 19:12,原来四舍五入会变成 12-30
  assert.equal(C.normDate(46385.0000001), '2026-12-29');
  assert.equal(C.normDate(46385.9999999999), '2026-12-30'); // 浮点误差视为次日 0 点
  assert.equal(C.normDate('2026/12/29 19:12'), '2026-12-29');
  assert.equal(C.normDate('2026-12-29T08:00:00'), '2026-12-29');
  assert.equal(C.normDate('  '), '');
});

test('评审:夜间抽查默认日期按"当晚"计算', () => {
  assert.equal(C.nightDate(new Date(2027, 0, 1, 2, 30)), '2026-12-31'); // 元旦凌晨属于跨年夜
  assert.equal(C.nightDate(new Date(2026, 11, 29, 7, 59)), '2026-12-28');
  assert.equal(C.nightDate(new Date(2026, 11, 29, 8, 0)), '2026-12-29');
  assert.equal(C.nightDate(new Date(2026, 11, 29, 23, 0)), '2026-12-29');
  assert.equal(C.nightDate(new Date(2028, 2, 1, 1, 0)), '2028-02-29');
});

test('评审:复制上月 31 天到 30 天,报告舍弃格数', () => {
  const src = { s1: {}, s2: {} };
  for (let i = 1; i <= 31; i++) { src.s1[i] = 'sw'; src.s2[i] = 'sn'; }
  const r = C.copyMonthSchedule(src, ['s1', 's2'], '2027-04', C.defaultShiftTypes(), '2027-03');
  assert.equal(r.cells, 60); assert.equal(r.dropped, 2); assert.deepEqual(r.droppedDays, [31]);
  assert.deepEqual(r.blankDays, []);
  assert.equal(r.month.s1[30], 'sw'); assert.equal(r.month.s1[31], undefined);
});

test('评审:复制上月 28/29 天到 31 天,报告留空日号;悬空班次不复制', () => {
  const src = { s1: {} };
  for (let i = 1; i <= 28; i++) src.s1[i] = 'sw';
  src.s1[5] = 'deleted-shift';
  const r = C.copyMonthSchedule(src, ['s1'], '2027-03', C.defaultShiftTypes(), '2027-02');
  assert.deepEqual(r.blankDays, [29, 30, 31]);
  assert.equal(r.cells, 27); assert.equal(r.invalid, 1); assert.equal(r.month.s1[5], undefined);
  const leap = C.copyMonthSchedule({ s1: { 29: 'sn' } }, ['s1'], '2028-03', C.defaultShiftTypes(), '2028-02');
  assert.equal(leap.month.s1[29], 'sn'); assert.deepEqual(leap.blankDays, [30, 31]);
  // 闰年 2 月 29 日复制到平年的下一个 2 月不会发生(上月必然是 1 月),但 1 月 29-31 日复制到 2 月要丢弃
  const feb = C.copyMonthSchedule({ s1: { 29: 'sw', 30: 'sw', 31: 'sw', 1: 'sw' } }, ['s1'], '2027-02', C.defaultShiftTypes(), '2027-01');
  assert.equal(feb.cells, 1); assert.equal(feb.dropped, 3); assert.deepEqual(feb.droppedDays, [29, 30, 31]);
});

test('评审:删除班次清掉所有月份的引用;删除人员清掉排班和微调', () => {
  const d = sample();
  d.schedule['2026-11'] = { s1: { 1: 'sl', 2: 'sw' } };
  d.adjustments['2026-12'] = { s1: { work: 1, note: 'x' }, s2: { rest: 1, note: 'y' } };
  assert.deepEqual(C.shiftUsage(d, 'sl'), { cells: 3, months: ['2026-11', '2026-12'] });
  assert.equal(C.removeShiftType(d, 'sl'), 3);
  assert.equal(d.shiftTypes.some(t => t.id === 'sl'), false);
  assert.equal(d.schedule['2026-11'].s1[1], undefined); assert.equal(d.schedule['2026-11'].s1[2], 'sw');
  const c = C.countShifts(d.schedule['2026-12'], 's1', d.shiftTypes, '2026-12');
  assert.equal(c.empty, 11); assert.equal(c.leave, 0); // 21-22 日原为请假,变为未排
  C.removeStaff(d, 's1');
  assert.equal(d.staff.length, 1); assert.equal(d.schedule['2026-12'].s1, undefined); assert.equal(d.schedule['2026-11'].s1, undefined);
  assert.equal(d.adjustments['2026-12'].s1, undefined); assert.ok(d.adjustments['2026-12'].s2);
});

test('评审:导入数据中的悬空引用会被清理,monthHasData 不把悬空格子当数据', () => {
  const d = sample();
  d.schedule['2026-12'].s1[23] = 'ghost';     // 不存在的班次
  d.schedule['2026-12'].s1[32] = 'sw';        // 超出天数
  d.schedule['2026-12'].gone = { 1: 'sw' };   // 不存在的人员
  d.schedule['2027-02'] = { s1: { 29: 'sw', 30: 'sn' } };
  d.adjustments['2026-12'] = { gone: { work: 1, note: 'x' } };
  d.shiftTypes[0].color = 'red;background-image:url(x)';
  assert.equal(C.monthHasData({ s1: { 1: 'ghost' } }, d.shiftTypes), false);
  assert.equal(C.monthHasData({ s1: { 1: 'sw' } }, d.shiftTypes), true);
  const r = C.normalizeData(C.clone(d));
  assert.equal(r.schedule['2026-12'].s1[23], undefined);
  assert.equal(r.schedule['2026-12'].s1[32], undefined);
  assert.equal(r.schedule['2026-12'].gone, undefined);
  assert.deepEqual(r.schedule['2027-02'].s1, {});
  assert.equal(r.adjustments['2026-12'].gone, undefined);
  assert.equal(r.shiftTypes[0].color, C.DEFAULT_COLOR);
  // 张三统计不变
  const c = C.countShifts(r.schedule['2026-12'], 's1', r.shiftTypes, '2026-12');
  assert.equal(c.attend, 15); assert.equal(c.empty, 9);
});

test('评审:微调后排班又改,标记需要核对', () => {
  const d = sample();
  const auto = C.attendanceRow(d, '2026-12', d.staff[0]).auto;
  d.adjustments['2026-12'] = { s1: C.makeAdjustment({ work: 1, note: '补记 23 日白班' }, auto) };
  let z = C.attendanceRow(d, '2026-12', d.staff[0]);
  assert.equal(z.stale, false); assert.deepEqual(z.warnings, []); assert.equal(z.final.attend, 16);
  d.schedule['2026-12'].s1[23] = 'sw'; // 之后又在排班表里补上了 23 日白班
  z = C.attendanceRow(d, '2026-12', d.staff[0]);
  assert.equal(z.stale, true); assert.equal(z.final.attend, 17); // 不自动改数,只提醒
  assert.match(z.warnings[0], /核对/);
  // 旧数据没有 base,不报过时
  d.adjustments['2026-12'].s1 = { work: 1, note: 'x' };
  assert.equal(C.attendanceRow(d, '2026-12', d.staff[0]).stale, false);
  // 合计超过当月天数、出现负数被截断都提示
  d.adjustments['2026-12'].s1 = { work: 20, rest: -9, note: 'x' };
  const w = C.attendanceRow(d, '2026-12', d.staff[0]).warnings.join('|');
  assert.match(w, /超过当月 31 天/); assert.match(w, /小于 0/);
  assert.match(C.validateAdjustment({ night: 1.5, note: 'a' }).errors[0], /夜班类天数/);
});

test('评审:档案盒非借出状态清空借出人和日期', () => {
  const b = C.normalizeBox({ code: ' A1 ', name: 'n', status: '在库', borrower: '张三', borrowDate: '2026-12-01' });
  assert.equal(b.code, 'A1'); assert.equal(b.borrower, ''); assert.equal(b.borrowDate, '');
  const k = C.normalizeBox({ code: 'A1', name: 'n', status: '借出', borrower: '张三', borrowDate: '2026-12-01' });
  assert.equal(k.borrower, '张三');
  const r = C.parseBoxText('DA-1,合同,A区,在库,李四,2026-12-01,');
  assert.equal(r.valid.length, 1); assert.equal(r.valid[0].borrower, ''); assert.equal(r.valid[0].borrowDate, '');
  const m = C.mergeBoxes([], [{ code: 'X', name: 'n', status: '已整改', borrower: '张三', borrowDate: '2026-12-01' }], 'skip');
  assert.equal(m.boxes[0].borrower, '');
});

test('评审:批量导入行号对应原文(含空行)、BOM、引号字段、中文逗号、表头带星号', () => {
  const txt = '\uFEFF编号*,名称*,状态\n\nDA-1,"示例公司,合同",在库\n\n\nDA-2,,在库\r\nDA-3,"带""引号""的名称",借出\n';
  const r = C.parseBoxText(txt);
  assert.equal(r.header, true);
  assert.equal(r.valid.length, 1);
  assert.equal(r.valid[0].name, '示例公司,合同');
  assert.equal(r.errors.length, 2);
  assert.equal(r.errors[0].line, 6); assert.match(r.errors[0].reason, /名称不能为空/);
  assert.equal(r.errors[1].line, 7); assert.match(r.errors[1].reason, /借出人/);
  assert.deepEqual(C.splitLine('a,"b,c",d', /,/), ['a', 'b,c', 'd']);
  const cn = C.parseBoxText('DA-5,示例公司台账,B区,需整改');
  assert.equal(cn.valid[0].status, '待整改');
  const cn2 = C.parseBoxText('DA-6，示例公司台账，B区，在库');
  assert.equal(cn2.valid[0].code, 'DA-6');
});

test('评审:导入时去掉防公式注入的前导单引号', () => {
  const r = C.parseBoxRows([['编号', '名称', '备注'], ['A1', "'=示例", "'-备注"]]);
  assert.equal(r.valid[0].name, '=示例'); assert.equal(r.valid[0].remark, '-备注');
  assert.equal(C.unescapeCell("'abc"), "'abc"); // 普通单引号开头不动
});

test('评审:抽查点位重名不会把同一条记录复制成两行', () => {
  const pts = [{ id: 'p1', name: '东门' }, { id: 'p2', name: '东门' }];
  const old = [{ slot: '22:00-23:00', point: '东门', situation: '正常', action: '', inspector: '张三' }];
  const rows = C.buildInspectionRows(['22:00-23:00', '22:00-23:00'], pts, old);
  assert.equal(rows.length, 1); assert.equal(rows[0].situation, '正常');
});

test('评审:备份深层结构校验', () => {
  const ok = C.demoData('2026-12');
  const cases = [
    [o => { o.version = 0.5; }, /版本号无效/],
    [o => { o.staff.push({ id: 's1', name: '重复' }); }, /人员 id 重复/],
    [o => { o.shiftTypes.push(C.clone(o.shiftTypes[0])); }, /班次 id 重复/],
    [o => { o.schedule['2026-12'].s1 = 'abc'; }, /数据类型不对/],
    [o => { o.schedule['2026-12'].s1[1] = 5; }, /班次值类型不对/],
    [o => { o.adjustments = { '2026-12': { s1: { work: '1' } } }; }, /不是数字/],
    [o => { o.adjustments = { bad: {} }; }, /月份键无效/],
    [o => { o.boxes.push(C.clone(o.boxes[0])); }, /档案盒编号重复/],
    [o => { o.inspection.records['2026-12-01'] = { rows: 'x' }; }, /结构不对/],
    [o => { o.inspection.points.push({ id: 'x' }); }, /缺少名称/],
    [o => { o.inspection.slots.push(''); }, /时间段/],
    [o => { o.meta = 'x'; }, /meta/]
  ];
  for (const [mut, re] of cases) {
    const o = C.clone(ok); mut(o);
    const v = C.validateBackup(o);
    assert.equal(v.ok, false, String(mut)); assert.match(v.errors.join('|'), re);
  }
  assert.equal(C.validateBackup(ok).ok, true);
});
