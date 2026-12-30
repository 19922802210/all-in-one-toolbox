// 运行:node --test test/*.test.js
const test = require('node:test'); const assert = require('assert');
const C = require('../js/core.js'); const S = require('../js/store.js');

test('倒计时:跨年、闰年、已过期', () => {
  assert.strictEqual(C.diffDays('2026-12-29', '2027-01-02'), 4);
  assert.strictEqual(C.diffDays('2027-12-31', '2028-03-01'), 61); // 2028 闰年
  assert.strictEqual(C.diffDays('2026-12-31', '2027-12-31'), 365);
  assert.strictEqual(C.countdown('2027-01-02', '2026-12-29').level, 'yellow');
  assert.strictEqual(C.countdown('2026-12-29', '2026-12-29').text, '今天到期');
  assert.strictEqual(C.countdown('2026-12-31', '2026-12-29').level, 'red');
  assert.strictEqual(C.countdown('2027-01-20', '2026-12-29').level, 'notice');
  assert.strictEqual(C.countdown('2027-06-01', '2026-12-29').level, 'normal');
  assert.strictEqual(C.countdown('2026-12-28', '2026-12-29').level, 'expired');
  assert.strictEqual(C.countdown('', '2026-12-29').level, 'none');
  assert.strictEqual(C.parseYmd('2026-02-30'), null);
});
test('toYmd 使用本地日期', () => { assert.strictEqual(C.toYmd(new Date(2026, 11, 31, 23, 59)), '2026-12-31'); });

test('校验域名与云资源', () => {
  assert(!C.normalize({ kind: 'domain', name: '' }).ok);
  assert(!C.normalize({ kind: 'domain', name: 'a.example.com', expireDate: '2026-13-01' }).ok);
  assert(!C.normalize({ kind: 'domain', name: 'a.example.com', regDate: '2026-05-01', expireDate: '2026-01-01' }).ok);
  assert(!C.normalize({ kind: 'cloud', name: 'x', type: 'bad' }).ok);
  assert(!C.normalize({ kind: 'cloud', name: 'x', price: -1 }).ok);
  assert(!C.normalize({ name: 'x' }).ok);
  const r = C.normalize({ kind: 'cloud', platform: '示例云', type: 'free', price: '' });
  assert(r.ok && r.item.name === '示例云' && r.item.price === 0);
});

test('导出后可重新导入,坏条目被跳过', () => {
  const a = C.normalize({ kind: 'domain', name: 'demo.example.com', expireDate: '2027-01-05', price: 60, autoRenew: true }).item;
  const b = C.normalize({ kind: 'cloud', name: '示例云', type: 'vps', spec: '1核1G', expireDate: '2027-02-01', price: 10 }).item;
  const back = C.parseImport(C.exportJson([a, b], '2026-12-29'));
  assert(back.ok); assert.deepStrictEqual(back.items, [a, b]);
  const bad = C.parseImport(JSON.stringify([a, { kind: 'x' }]));
  assert.strictEqual(bad.items.length, 1); assert.strictEqual(bad.skipped.length, 1);
  assert(!C.parseImport('{oops').ok); assert(!C.parseImport('{"a":1}').ok);
  // 评审修复(重复导入翻倍):完全相同的条目再导入应跳过
  const merged = C.mergeImport([a], [a]);
  assert.strictEqual(merged.items.length, 1); assert.strictEqual(merged.same, 1);
});

test('排序:到期升序,未设置排最后', () => {
  const mk = (n, d) => C.normalize({ kind: 'domain', name: n, expireDate: d }).item;
  const out = C.filterSort([mk('c.example.com', ''), mk('b.example.com', '2027-01-01'), mk('a.example.com', '2026-12-30')], {});
  assert.deepStrictEqual(out.map(x => x.name), ['a.example.com', 'b.example.com', 'c.example.com']);
  assert.strictEqual(C.filterSort([mk('c.example.com', '')], { q: 'EXAMPLE' }).length, 1);
});

test('汇总:30/90 天与年度估算(跨年)', () => {
  const T = '2026-12-29';
  const items = [
    C.normalize({ kind: 'domain', name: 'a.example.com', expireDate: '2027-01-10', price: 60 }).item,       // 12天
    C.normalize({ kind: 'cloud', name: 'b', cycle: 'month', price: 10, expireDate: '2027-02-20' }).item, // 53天
    C.normalize({ kind: 'cloud', name: 'c', cycle: 'year', price: 100, expireDate: '2027-06-01' }).item, // >90
    C.normalize({ kind: 'domain', name: 'd.example.com', expireDate: '2026-12-01', price: 999 }).item        // 已过期不计费
  ];
  const s = C.summary(items, T);
  assert.strictEqual(s.within30.length, 1); assert.strictEqual(s.within90.length, 2);
  assert.strictEqual(s.within90[0].days, 12); assert.strictEqual(s.annual.CNY, 60 + 120 + 100);
  assert.strictEqual(s.expired, 1);
});

test('存储:保存后重读;损坏备份;不可用降级', () => {
  const mem = () => { const o = {}; return { getItem: k => (k in o ? o[k] : null), setItem: (k, v) => { o[k] = v; }, removeItem: k => { delete o[k]; }, o }; };
  const st = mem(); const s1 = S.create(st); s1.save([{ id: '1' }]);
  assert.deepStrictEqual(S.create(st).load(), [{ id: '1' }]);
  st.setItem(S.KEY, '{坏'); const s2 = S.create(st);
  assert.deepStrictEqual(s2.load(), []); assert(s2.isCorrupt()); assert.strictEqual(st.o[S.KEY + ':corrupt-backup'], '{坏');
  const s3 = S.create({ getItem() { throw 1; }, setItem() { throw 1; }, removeItem() {} });
  assert(s3.isMemory()); s3.save([{ id: 'm' }]); assert.deepStrictEqual(s3.load(), [{ id: 'm' }]);
});
