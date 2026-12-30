// 2026-12 评审修复的回归测试。运行:node --test test/*.test.js
const test = require('node:test'); const assert = require('assert');
const C = require('../js/core.js'); const S = require('../js/store.js');
const D = (o) => C.normalize(Object.assign({ kind: 'domain' }, o));
const K = (o) => C.normalize(Object.assign({ kind: 'cloud', name: '示例云' }, o));
const memStorage = () => { const o = {}; return { getItem: k => (k in o ? o[k] : null), setItem: (k, v) => { o[k] = String(v); }, removeItem: k => { delete o[k]; }, o }; };

test('H1 读取本地数据逐条校验:缺字段/null/非对象被剔除,不崩溃', () => {
  const good = D({ name: 'ok.example.com', expireDate: '2027-01-01' }).item;
  const s = C.sanitizeList([good, null, 5, 'x', [], { kind: 'domain' }, { kind: 'cloud', name: 'c', type: 'toString' }]);
  assert.strictEqual(s.items.length, 1); assert.strictEqual(s.dropped.length, 6);
  assert.deepStrictEqual(s.dropped.map(d => d.index), [2, 3, 4, 5, 6, 7]);
  assert.doesNotThrow(() => C.filterSort(s.items, { kind: 'domain' }));
  assert.doesNotThrow(() => C.summary(s.items, '2026-12-29'));
  assert.deepStrictEqual(C.sanitizeList({ not: 'array' }).items, []);
});
test('H1 读取时重复 id 换新;旧版不规范域名宽松保留并警告', () => {
  const a = D({ id: 'same', name: 'a.example.com' }).item, b = D({ id: 'same', name: 'b.example.com' }).item;
  const s = C.sanitizeList([a, b]);
  assert.strictEqual(s.reIds, 1); assert.notStrictEqual(s.items[0].id, s.items[1].id);
  const legacy = C.sanitizeList([{ id: 'l1', kind: 'domain', name: '公司官网 旧记录' }]);
  assert.strictEqual(legacy.items.length, 1); assert.strictEqual(legacy.items[0].name, '公司官网 旧记录');
  assert.strictEqual(legacy.warned.length, 1);
  assert(!C.parseImport(JSON.stringify([{ kind: 'domain', name: '公司官网 旧记录' }])).items.length, '导入仍严格');
});
test('M 原型链键不能通过枚举校验', () => {
  for (const k of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    assert(!C.normalize({ kind: k, name: 'x.example.com' }).ok, 'kind ' + k);
    assert(!K({ type: k }).ok, 'type ' + k); assert(!K({ cycle: k }).ok, 'cycle ' + k);
  }
  assert(!K({ type: ['vps'] }).ok, '数组不当作字符串键');
});
test('M 导入类型不静默转换', () => {
  assert(!K({ price: true }).ok); assert(!K({ price: [5] }).ok); assert(!K({ price: {} }).ok); assert(!K({ price: 'abc' }).ok);
  assert(!K({ price: Infinity }).ok); assert(!K({ price: 1e10 }).ok);
  assert.strictEqual(K({ price: '１２.５' }).item.price, 12.5, '全角数字');
  assert.strictEqual(K({ price: ' 30 ' }).item.price, 30);
  assert(!K({ name: {} }).ok, '名称为对象'); assert(!D({ name: ['a.example.com'] }).ok);
  assert.strictEqual(K({ autoRenew: 'false' }).item.autoRenew, false);
  assert.strictEqual(K({ autoRenew: 'true' }).item.autoRenew, true);
  assert.strictEqual(K({ autoRenew: 1 }).item.autoRenew, true);
  assert.strictEqual(K({ autoRenew: 0 }).item.autoRenew, false);
  assert(!K({ autoRenew: 'yes' }).ok); assert(!K({ autoRenew: {} }).ok);
  assert(!K({ note: 'x'.repeat(201) }).ok, '超长不再静默截断');
  assert(!K({ currency: '人民币' }).ok); assert(!K({ currency: 5 }).ok);
  assert.strictEqual(K({ currency: ' usd ' }).item.currency, 'USD');
  assert(!D({ name: 'a.example.com', expireDate: '0999-01-01' }).ok, '年份范围');
  assert(!D({ name: 'a.example.com', expireDate: 20270101 }).ok);
  assert.strictEqual(K({ id: { x: 1 } }).item.id.charAt(0), 'r', '非法 id 换新');
  assert.strictEqual(K({ id: 'ok-1' }).item.id, 'ok-1');
});
test('M 金额:按分整数累加,不逐项舍入', () => {
  const items = [1, 2, 3].map(i => K({ name: 'c' + i, price: 0.33, cycle: 'month', expireDate: '2027-06-01' }).item);
  assert.strictEqual(C.summary(items, '2026-12-29').annual.CNY, 11.88);
  // 原实现:0.333 月付 ×3 逐项舍入得 12.00,而卡片显示单价 0.33,应为 11.88
  const sub = [1, 2, 3].map(i => K({ name: 's' + i, price: 0.333, cycle: 'month' }).item);
  assert.strictEqual(sub[0].price, 0.33); assert.strictEqual(C.summary(sub, '2026-12-29').annual.CNY, 11.88);
  assert.strictEqual(K({ price: 0.1 + 0.2 }).item.price, 0.3);
  assert.strictEqual(K({ price: 1.005 }).item.price, 1.01);
  const ten = Array.from({ length: 10 }, (_, i) => K({ name: 'p' + i, price: 0.1, cycle: 'year' }).item);
  assert.strictEqual(C.summary(ten, '2026-12-29').annual.CNY, 1);
  assert.strictEqual(C.annualCost(K({ price: 19.99, cycle: 'month' }).item), 239.88);
});
test('M 重复导入不翻倍;重复域名(大小写/末尾点/IDN)跳过且不覆盖', () => {
  const a = D({ name: 'demo.example.com', expireDate: '2027-01-05', price: 60 }).item;
  const k = K({ spec: '1核1G', price: 10 }).item;
  const exp = C.exportJson([a, k], '2026-12-29');
  let r = C.mergeImport([a, k], C.parseImport(exp).items);
  assert.strictEqual(r.items.length, 2); assert.strictEqual(r.same, 2); assert.strictEqual(r.added, 0);
  r = C.mergeImport([a], [D({ name: 'DEMO.Example.COM.', price: 99 }).item]);
  assert.strictEqual(r.items.length, 1); assert.strictEqual(r.conflict, 1); assert.strictEqual(r.items[0].price, 60, '不覆盖');
  const idn = D({ name: '例子.中国' }).item, puny = D({ name: 'xn--fsqu00a.xn--fiqs8s' }).item;
  assert.strictEqual(C.mergeImport([idn], [puny]).conflict, 1, 'IDN 与 punycode 视为同一域名');
  r = C.mergeImport([], [D({ name: 'x.example.com' }).item, D({ name: 'X.example.com' }).item]);
  assert.strictEqual(r.items.length, 1, '同一文件内重复');
  const k2 = Object.assign({}, k, { price: 11 });
  r = C.mergeImport([k], [k2]);
  assert.strictEqual(r.items.length, 2); assert.strictEqual(r.renamed, 1); assert.notStrictEqual(r.items[1].id, k.id);
  assert.strictEqual(C.mergeImport([], [K({ id: 'constructor' }).item]).items[0].id, 'constructor', 'id 判重不受原型链影响');
});
test('M 导入大小与条数上限、BOM', () => {
  assert(!C.parseImport(' '.repeat(C.MAX_IMPORT_CHARS + 1)).ok);
  const many = Array.from({ length: C.MAX_IMPORT_ITEMS + 1 }, (_, i) => ({ kind: 'cloud', name: 'c' + i }));
  const r = C.parseImport(JSON.stringify(many)); assert(!r.ok && /2000/.test(r.error));
  assert(C.parseImport('\uFEFF[{"kind":"cloud","name":"x"}]').ok);
  assert(!C.parseImport('').ok); assert(!C.parseImport(null).ok); assert(!C.parseImport('null').ok);
  assert.strictEqual(C.parseImport('[null,1]').skipped.length, 2);
});
test('M 存储写满后可恢复;读取抛错降级;损坏备份', () => {
  const st = memStorage(); const s = S.create(st); let full = true;
  const orig = st.setItem; st.setItem = (k, v) => { if (full && k === S.KEY) throw new Error('QuotaExceeded'); orig(k, v); };
  assert.strictEqual(s.save([{ id: 1 }]), false); assert(s.isFailing()); assert(!s.isMemory());
  full = false;
  assert.strictEqual(s.save([{ id: 2 }]), true, '腾出空间后重试成功'); assert(!s.isFailing());
  assert.deepStrictEqual(S.create(st).load(), [{ id: 2 }]);
  const bad = S.create({ getItem() { throw new Error('denied'); }, setItem() {}, removeItem() {} });
  assert.deepStrictEqual(bad.load(), []); assert(bad.isMemory());
  const st2 = memStorage(); st2.setItem(S.KEY, '[1,2]'); const s2 = S.create(st2);
  assert.strictEqual(s2.backup(), true); assert.strictEqual(st2.o[S.BACKUP_KEY], '[1,2]');
  const st3 = memStorage(); st3.setItem(S.KEY, '{坏'); const s3 = S.create(st3); s3.load();
  assert(s3.isCorrupt() && s3.isBackedUp());
});
test('域名格式:IDN、punycode、大小写、末尾点、全角句点、非法格式', () => {
  const ok = n => C.domainInfo(n);
  assert.strictEqual(ok('Example.COM.').name, 'example.com');
  assert.strictEqual(ok('例子.中国').ascii, 'xn--fsqu00a.xn--fiqs8s');
  assert.strictEqual(ok('例子。中国').name, '例子.中国', '中文句号');
  assert.strictEqual(ok('ＥＸＡＭＰＬＥ．ｃｏｍ').name, 'example.com', '全角');
  assert(ok('xn--fsqu00a.xn--fiqs8s').ok); assert(ok('a-b.example.co.uk').ok);
  for (const bad of ['', 'localhost', 'http://a.example.com', 'a.example.com/x', 'a b.com', '-a.com', 'a-.com', 'a..com', '*.example.com',
    '1.2.3.4', 'a.example.com:8080', 'user@a.com', 'a_b.com', 'x'.repeat(64) + '.com', ('a'.repeat(60) + '.').repeat(5) + 'com']) {
    assert(!ok(bad).ok, '应拒绝 ' + JSON.stringify(bad));
  }
  assert.strictEqual(D({ name: ' Demo.Example.com ' }).item.name, 'demo.example.com');
  const items = [D({ id: 'a', name: 'a.example.com' }).item, D({ id: 'b', name: 'A.EXAMPLE.COM' }).item];
  assert.deepStrictEqual(C.duplicateDomains(items), ['a.example.com']);
  assert.strictEqual(C.findDomain(items, 'A.example.com.', 'zzz').id, 'a');
  assert.strictEqual(C.findDomain([items[0]], 'a.example.com', 'a'), null, '编辑自身不算重复');
  assert.strictEqual(C.filterSort([D({ name: '例子.中国' }).item], { q: 'xn--fsqu00a' }).length, 1, '可按 punycode 搜索');
});
test('注册日与到期日', () => {
  assert(!D({ name: 'a.example.com', regDate: '2027-01-02', expireDate: '2027-01-01' }).ok);
  assert(D({ name: 'a.example.com', regDate: '2027-01-01', expireDate: '2027-01-01' }).ok, '同一天允许');
  assert(D({ name: 'a.example.com', regDate: '2027-01-01' }).ok, '只有注册日');
  assert(!D({ name: 'a.example.com', regDate: '2027-02-30' }).ok);
});
test('汇总口径:30/90 天边界、免费额度、未过期、未设到期日、未自动续费', () => {
  const T = '2026-12-29';
  const items = [
    D({ name: 'd30.example.com', expireDate: '2027-01-28', price: 10 }).item,   // 正好 30 天
    D({ name: 'd31.example.com', expireDate: '2027-01-29', price: 10 }).item,   // 31 天
    D({ name: 'd90.example.com', expireDate: '2027-03-29', price: 10, autoRenew: true }).item, // 正好 90 天
    D({ name: 'd0.example.com', expireDate: T, price: 10 }).item,               // 今天到期,仍计入
    D({ name: 'dx.example.com', expireDate: '2026-12-28', price: 999 }).item,   // 昨天过期,不计
    K({ name: '免费云', type: 'free', price: 0, expireDate: '2027-01-05' }).item,
    K({ name: '无到期', price: 5, cycle: 'month', autoRenew: true }).item,       // 未设到期日:计入估算,不进清单
    D({ name: 'usd.example.com', price: 12.5, currency: 'USD', expireDate: '2027-12-31' }).item
  ];
  const s = C.summary(items, T);
  assert.deepStrictEqual(s.within30.map(r => r.days), [0, 7, 30]);
  assert.deepStrictEqual(s.within90.map(r => r.days), [0, 7, 30, 31, 90]);
  assert.strictEqual(s.expired, 1); assert.strictEqual(s.noDate, 1);
  assert.strictEqual(s.zeroPrice, 1); assert.strictEqual(s.free, 1);
  assert.deepStrictEqual(s.annual, { CNY: 10 * 4 + 60, USD: 12.5 });
  assert.deepStrictEqual(s.annualNoRenew, { CNY: 30, USD: 12.5 });
  assert.strictEqual(s.counted, 6);
  assert.strictEqual(C.countdown('2027-01-28', T).level, 'notice', '第 30 天颜色为蓝');
  assert.strictEqual(C.countdown('2027-01-29', T).level, 'normal');
});
test('排序与搜索稳定:同日按名称;全角搜索', () => {
  const a = D({ name: 'b.example.com', expireDate: '2027-01-01' }).item, b = D({ name: 'a.example.com', expireDate: '2027-01-01' }).item;
  assert.deepStrictEqual(C.filterSort([a, b], {}).map(x => x.name), ['a.example.com', 'b.example.com']);
  assert.strictEqual(C.filterSort([a], { q: 'ＥＸＡＭＰＬＥ' }).length, 1);
  assert.strictEqual(C.filterSort([a], {}).length, 1, 'opt 缺省不抛错');
});
