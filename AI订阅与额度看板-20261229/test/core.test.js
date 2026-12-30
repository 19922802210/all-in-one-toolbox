const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/core.js');
const S = require('../js/store.js');

test('跨年天数差:12-30 到次年 01-02 为 3 天', () => {
  assert.strictEqual(C.diffDays('2026-12-30', '2027-01-02'), 3);
  assert.strictEqual(C.diffDays('2027-01-02', '2026-12-30'), -3);
  assert.strictEqual(C.diffDays('2026-12-31', '2027-01-01'), 1);
});
test('闰年与月末', () => {
  assert.strictEqual(C.diffDays('2028-02-28', '2028-03-01'), 2);
  assert.strictEqual(C.diffDays('2027-02-28', '2027-03-01'), 1);
  assert.strictEqual(C.diffDays('2026-01-01', '2027-01-01'), 365);
});
test('非法日期被拒绝', () => {
  assert.strictEqual(C.parseYmd('2026-02-30'), null);
  assert.strictEqual(C.parseYmd('2026-2-3'), null);
  assert.strictEqual(C.diffDays('x', '2026-01-01'), null);
});
test('toYmd 用本地日期', () => {
  assert.strictEqual(C.toYmd(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
  assert.strictEqual(C.toYmd(new Date(2027, 0, 1, 0, 0)), '2027-01-01');
});
test('倒计时等级边界(跨年)', () => {
  const lv = (n) => C.countdown(n, '2026-12-30');
  assert.strictEqual(lv('2026-12-29').level, 'expired');
  assert.strictEqual(lv('2026-12-30').level, 'red');
  assert.strictEqual(lv('2026-12-30').text, '今天到期');
  assert.strictEqual(lv('2027-01-02').level, 'red');     // 3 天
  assert.strictEqual(lv('2027-01-03').level, 'yellow');  // 4 天
  assert.strictEqual(lv('2027-01-06').level, 'yellow');  // 7 天
  assert.strictEqual(lv('2027-01-07').level, 'notice');  // 8 天
  assert.strictEqual(lv('2027-01-29').level, 'notice');  // 30 天
  assert.strictEqual(lv('2027-01-30').level, 'normal');  // 31 天
  assert.strictEqual(lv('').level, 'none');
});
test('校验', () => {
  assert.ok(!C.normalize({}).ok);
  assert.ok(!C.normalize({ name: 'a', used: -1 }).ok);
  assert.ok(!C.normalize({ name: 'a', url: 'javascript:alert(1)' }).ok);
  assert.ok(!C.normalize({ name: 'a', expireDate: '2026-13-01' }).ok);
  const r = C.normalize({ name: ' 示例AI ', total: '100', used: '25' });
  assert.ok(r.ok); assert.strictEqual(r.item.name, '示例AI'); assert.strictEqual(C.usage(r.item), 25);
  assert.strictEqual(C.usage({ total: 0, used: 5 }), null);
  assert.strictEqual(C.usage({ total: 10, used: 50 }), 100);
});
const mk = (o) => C.normalize(Object.assign({ name: 'x' }, o)).item;
test('月度支出:多币种分开、年付/12、免费和过期不计', () => {
  const items = [
    mk({ name: 'A', price: 20, currency: 'usd', expireDate: '2027-02-01' }),
    mk({ name: 'B', price: 120, cycle: 'year', currency: 'CNY', expireDate: '2027-02-01' }),
    mk({ name: 'C', price: 50, currency: 'CNY', expireDate: '2026-12-01' }),
    mk({ name: 'D', price: 9, category: 'api', currency: 'CNY' }),
    mk({ name: 'E', price: 30, currency: 'CNY' })
  ];
  const s = C.stats(items, '2026-12-30');
  assert.deepStrictEqual(s.spend, { USD: 20, CNY: 40 });
});
test('30 天内清单跨年并排序', () => {
  const items = [mk({ name: 'L', expireDate: '2027-01-20' }), mk({ name: 'K', expireDate: '2027-01-02' }),
    mk({ name: 'Far', expireDate: '2027-06-01' }), mk({ name: 'Old', expireDate: '2026-12-01' })];
  const s = C.stats(items, '2026-12-30');
  assert.deepStrictEqual(s.soon.map(x => [x.item.name, x.days]), [['K', 3], ['L', 21]]);
});
test('排序与筛选搜索', () => {
  const items = [mk({ name: 'B站AI', expireDate: '2027-03-01', price: 5, plan: 'Pro' }),
    mk({ name: 'A模型', expireDate: '', price: 50, category: 'api' }), mk({ name: 'C云', expireDate: '2027-01-01', price: 10, note: '备用' })];
  assert.deepStrictEqual(C.filterSort(items, { sort: 'expire' }).map(x => x.name), ['C云', 'B站AI', 'A模型']);
  assert.deepStrictEqual(C.filterSort(items, { sort: 'price' }).map(x => x.name), ['A模型', 'C云', 'B站AI']);
  assert.deepStrictEqual(C.filterSort(items, { category: 'api' }).map(x => x.name), ['A模型']);
  assert.deepStrictEqual(C.filterSort(items, { q: '备用' }).map(x => x.name), ['C云']);
  assert.deepStrictEqual(C.filterSort(items, { q: 'pro' }).map(x => x.name), ['B站AI']);
});
test('导出后可重新导入且内容一致', () => {
  const items = [mk({ name: '示例AI', plan: 'Plus', total: 100, used: 30, unit: '次', expireDate: '2027-01-02', price: 20, currency: 'USD', autoRenew: true, note: 'n', url: 'https://example.com' }), mk({ name: '二' })];
  const back = C.parseImport(C.exportJson(items));
  assert.ok(back.ok); assert.strictEqual(back.skipped.length, 0);
  assert.deepStrictEqual(back.items, items);
});
test('导入:坏 JSON、非数组、部分无效、纯数组、id 冲突', () => {
  assert.ok(!C.parseImport('{bad').ok);
  assert.ok(!C.parseImport('{"a":1}').ok);
  const r = C.parseImport('[{"name":"好"},{"name":""},{"name":"x","used":"abc"}]');
  assert.strictEqual(r.items.length, 1); assert.strictEqual(r.skipped.length, 2); assert.strictEqual(r.skipped[0].index, 2);
  const a = mk({ id: 'same', name: 'a' }), b = mk({ id: 'same', name: 'b' });
  const m = C.mergeImport([a], [b]);
  assert.strictEqual(m.length, 2); assert.notStrictEqual(m[0].id, m[1].id); assert.strictEqual(m[0].name, 'a');
});
test('复制卡片', () => {
  const a = mk({ name: '甲' }); const d = C.duplicate(a);
  assert.notStrictEqual(d.id, a.id); assert.strictEqual(d.name, '甲（副本）'); // 本轮评审改为全角括号
});
function fakeStorage(init) { const m = Object.assign({}, init); return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; }, m }; }
test('存储:增删改后新实例(模拟刷新)仍在', () => {
  const st = fakeStorage();
  let s = S.create(st); let items = s.load(); assert.deepStrictEqual(items, []);
  items = C.mergeImport(items, [mk({ name: '甲' }), mk({ name: '乙' })]); s.save(items);
  items[0] = Object.assign({}, items[0], { name: '甲改' }); items = items.filter(x => x.name !== '乙'); s.save(items);
  const after = S.create(st).load();
  assert.deepStrictEqual(after.map(x => x.name), ['甲改']);
});
test('存储:损坏数据不崩溃且保留备份;写入失败降级内存', () => {
  const st = fakeStorage({ [S.KEY]: '{坏' });
  const s = S.create(st); assert.deepStrictEqual(s.load(), []); assert.ok(s.isCorrupt());
  assert.strictEqual(st.m[S.KEY + ':corrupt-backup'], '{坏');
  const bad = { getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem() {} };
  const s2 = S.create(bad); assert.ok(s2.isMemory()); s2.save([1]); assert.deepStrictEqual(s2.load(), [1]);
  assert.ok(S.create(null).isMemory());
});
