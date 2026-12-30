// 第二轮完善(R28-R33 与细节问题)的单测
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/core.js');
const S = require('../js/store.js');

function sample() {
  const d = C.emptyData();
  d.staff = [{ id: 's1', name: '张三' }, { id: 's2', name: '李四' }];
  d.schedule['2026-12'] = { s1: { 2: 'sn', 3: 'sw' }, s2: { 2: 'sw', 3: 'sn' } };
  return d;
}

test('R28 凌晨显示昨晚夜班;8 点后不显示;跨月也取前一天', () => {
  const d = sample();
  const r = C.lastNightDuty(d, new Date(2026, 11, 3, 2, 30));
  assert.equal(r.date, '2026-12-02');
  assert.deepEqual(r.names, ['张三']);
  assert.equal(r.groups.length, 1);
  assert.equal(r.groups[0].shift.id, 'sn');
  assert.equal(C.lastNightDuty(d, new Date(2026, 11, 3, 8, 0)), null);
  assert.equal(C.lastNightDuty(d, new Date(2026, 11, 3, 23, 0)), null);
  // 1 月 1 日凌晨 -> 12 月 31 日
  d.schedule['2026-12'].s2[31] = 'sn';
  assert.deepEqual(C.lastNightDuty(d, new Date(2027, 0, 1, 1, 0)).names, ['李四']);
  // 自然日口径不变:今日值班仍按当天
  const today = C.dutyOn(d, '2026-12-03');
  assert.deepEqual(today.groups.find(g => g.shift.id === 'sn').names, ['李四']);
});

test('R29 班次简称:缺字段取首字,有字段用简称;冲突检测', () => {
  const types = C.defaultShiftTypes();
  assert.equal(C.shiftAbbr(types[0]), '白');
  assert.equal(C.shiftAbbr({ name: '白班半天', abbr: '半' }), '半');
  assert.equal(C.shiftAbbr({ name: '白班半天', abbr: ' 白半 ' }), '白半');
  assert.equal(C.shiftAbbr({ name: '白班半天', abbr: '' }), '白');
  assert.equal(C.shiftAbbr({ name: '白班半天', abbr: '太长了' }), '白'); // 非法简称按缺省处理
  assert.equal(C.shiftAbbr({ name: '😀班' }), '😀'); // 按字符而不是 UTF-16 单元取首字
  const t2 = types.concat([{ id: 'x', name: '白班半天', color: '#ffffff', kind: 'work' }]);
  assert.deepEqual(C.abbrConflicts(t2), [{ abbr: '白', names: ['白班', '白班半天'] }]);
  t2[4].abbr = '半';
  assert.deepEqual(C.abbrConflicts(t2), []);
});

test('R29 备份兼容:旧备份(无 abbr)可导入;新字段通过校验并保留;非法简称被拒', () => {
  const old = C.demoData('2026-12');
  old.shiftTypes.forEach(t => assert.equal('abbr' in t, false));
  assert.equal(C.validateBackup(old).ok, true);
  const n = C.normalizeData(C.clone(old));
  assert.equal(C.shiftAbbr(n.shiftTypes[0]), '白');
  assert.equal('abbr' in n.shiftTypes[0], false);

  const neo = C.clone(old); neo.shiftTypes[0].abbr = '早'; neo.shiftTypes[1].abbr = '';
  assert.equal(C.validateBackup(neo).ok, true);
  const n2 = C.normalizeData(C.clone(neo));
  assert.equal(n2.shiftTypes[0].abbr, '早');
  assert.equal('abbr' in n2.shiftTypes[1], false); // 空字符串视为未设置

  const bad = C.clone(old); bad.shiftTypes[0].abbr = '三个字';
  const v = C.validateBackup(bad);
  assert.equal(v.ok, false); assert.match(v.errors[0], /简称无效/);
  const bad2 = C.clone(old); bad2.shiftTypes[0].abbr = 12;
  assert.equal(C.validateBackup(bad2).ok, false);
  // 数据版本号不变,旧版本工具也能读新备份(多出的字段会被忽略)
  assert.equal(C.DATA_VERSION, 1);
});

test('R29 store 导入旧备份与新备份都成功', () => {
  const mem = { m: {}, getItem(k) { return k in this.m ? this.m[k] : null; }, setItem(k, v) { this.m[k] = String(v); }, removeItem(k) { delete this.m[k]; } };
  const st = S.createStore(mem);
  assert.equal(st.replaceAll(C.demoData('2026-12'), { fromBackupFile: true }).ok, true);
  const neo = C.demoData('2026-12'); neo.shiftTypes[2].abbr = '休';
  assert.equal(st.replaceAll(neo, { fromBackupFile: true }).ok, true);
  assert.equal(JSON.parse(mem.m[S.KEY]).shiftTypes[2].abbr, '休');
});

test('排班格子读屏文字', () => {
  assert.equal(C.cellLabel('张三', '2026-12', 3, { name: '白班' }), '张三 12 月 3 日 周四 白班');
  assert.equal(C.cellLabel('李四', '2026-01', 1, null), '李四 1 月 1 日 周四 未排班');
});

test('R32 TSV 引号字段:单元格内换行、制表符、双引号', () => {
  const text = '编号\t名称\t备注\nDA-1\t"示例公司\n合同"\t"第一行\n第二行"\nDA-2\t"含\t制表符"\t"他说""好"""\nDA-3\t普通\t5"屏幕';
  const p = C.parseDelimited(text, /\t/);
  assert.deepEqual(p.rows[1], ['DA-1', '示例公司\n合同', '第一行\n第二行']);
  assert.deepEqual(p.rows[2], ['DA-2', '含\t制表符', '他说"好"']);
  assert.deepEqual(p.rows[3], ['DA-3', '普通', '5"屏幕']); // 字段中间的引号按普通字符
  assert.deepEqual(p.lines, [1, 2, 5, 6]); // 每条记录的起始行号
  const r = C.parseBoxText(text);
  assert.equal(r.errors.length, 0, JSON.stringify(r.errors));
  assert.equal(r.valid.length, 3);
  assert.equal(r.valid[0].name, '示例公司 合同'); // 单行字段换行变空格
  assert.equal(r.valid[0].remark, '第一行\n第二行'); // 备注保留换行
  assert.equal(r.valid[1].name, '含\t制表符');
});

test('R32 错误行号对应原文起始行;未配对的引号不吞掉后面的行;CRLF', () => {
  const text = '编号\t名称\nDA-1\t"两行\n名称"\n\t缺编号\nDA-3\t"半个引号\nDA-4\t正常';
  const r = C.parseBoxText(text.replace(/\n/g, '\r\n'));
  assert.equal(r.errors.length, 1);
  assert.equal(r.errors[0].line, 4);
  assert.deepEqual(r.valid.map(b => b.code), ['DA-1', 'DA-3', 'DA-4']);
  assert.equal(r.valid[1].name, '"半个引号');
  // CSV 也支持引号内换行
  const csv = C.parseBoxText('编号,名称,备注\nDA-9,"示例公司,档案","多\n行"');
  assert.equal(csv.valid.length, 1);
  assert.equal(csv.valid[0].name, '示例公司,档案');
  assert.equal(csv.valid[0].remark, '多\n行');
  // 原有单行拆分保持兼容
  assert.deepEqual(C.splitLine('a,"b,c",d', /,/), ['a', 'b,c', 'd']);
});

test('R33 补齐预演:统计新增行与点位,不改动原有行', () => {
  const pts = [{ id: 'p1', name: '东门岗亭' }, { id: 'p2', name: '屋顶天台' }];
  const old = [{ slot: '22:00-23:00', point: '东门岗亭', situation: '正常', action: '', inspector: '张三' }];
  const plan = C.inspectionFillPlan(['22:00-23:00', '00:00-01:00'], pts, old);
  assert.equal(plan.addedRows, 3);
  assert.deepEqual(plan.addedPoints, ['屋顶天台', '东门岗亭']);
  assert.deepEqual(plan.addedSlots, ['22:00-23:00', '00:00-01:00']);
  assert.equal(plan.rows.find(r => r.point === '东门岗亭' && r.slot === '22:00-23:00').situation, '正常');
  const none = C.inspectionFillPlan(['22:00-23:00'], [pts[0]], old);
  assert.equal(none.addedRows, 0);
  assert.equal(old.length, 1);
});

test('档案盒编号自然排序', () => {
  const codes = ['DA-10', 'DA-2', 'da-1', 'DA-002', 'B-1', 'DA-1A', '10', '9', ''];
  const sorted = C.sortBoxes(codes.map(c => ({ code: c }))).map(b => b.code);
  assert.deepEqual(sorted, ['', '9', '10', 'B-1', 'da-1', 'DA-1A', 'DA-002', 'DA-2', 'DA-10']);
  assert.ok(C.naturalCompare('DA-2', 'DA-10') < 0);
  assert.ok(C.naturalCompare('DA-10', 'DA-9') > 0);
  assert.equal(C.naturalCompare('DA-1', 'DA-1'), 0);
});

test('考勤合计行', () => {
  const d = sample();
  d.adjustments['2026-12'] = { s1: { work: 1, night: 0, rest: 0, leave: 0, note: '补记' } };
  const rows = C.attendance(d, '2026-12');
  const t = C.attendanceTotals(rows);
  assert.equal(t.count, 2);
  assert.equal(t.auto.attend, 4);
  assert.equal(t.final.attend, 5);
  assert.equal(t.final.night, 2);
  assert.equal(t.adj.work, 1);
  assert.equal(C.attendanceTotals([]).final.attend, 0);
});
