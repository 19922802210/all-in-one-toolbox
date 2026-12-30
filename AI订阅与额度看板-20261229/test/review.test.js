// 2026-12 评审补充的测试：每类修复至少一项
const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/core.js');
const S = require('../js/store.js');
const mk = (o) => { const r = C.normalize(Object.assign({ name: 'x' }, o)); assert.ok(r.ok, JSON.stringify(r.errors)); return r.item; };

test('使用率：已用超过总量、总量为 0 或空', () => {
  assert.deepStrictEqual(C.usageInfo(mk({ total: 500, used: 600 })), { pct: 120, bar: 100, over: true });
  assert.strictEqual(C.usage(mk({ total: 500, used: 600 })), 100);
  assert.deepStrictEqual(C.usageInfo(mk({ total: 100, used: 100 })), { pct: 100, bar: 100, over: false });
  assert.strictEqual(C.usageInfo(mk({ total: 0, used: 5 })), null);
  assert.strictEqual(C.usageInfo(mk({ total: '', used: 5 })), null);
  assert.strictEqual(C.usageInfo(mk({})), null);
});

test('数值校验：负数、非数字、布尔/数组/对象、超大值、全角数字', () => {
  for (const bad of [-1, '-0.5', 'abc', '12abc', true, [5], {}, 'Infinity', 1e13, NaN]) {
    assert.ok(!C.normalize({ name: 'a', total: bad }).ok, '应拒绝 total=' + JSON.stringify(bad));
  }
  assert.strictEqual(mk({ total: ' 100 ' }).total, 100);
  assert.strictEqual(mk({ total: '１００' }).total, 100);
  assert.strictEqual(mk({ used: '-0' }).used, 0);
  assert.ok(Object.is(mk({ used: -0 }).used, 0));
});

test('类别/周期不接受原型链上的键', () => {
  assert.ok(!C.normalize({ name: 'a', category: 'constructor' }).ok);
  assert.ok(!C.normalize({ name: 'a', category: '__proto__' }).ok);
  assert.ok(!C.normalize({ name: 'a', cycle: 'toString' }).ok);
  assert.ok(!C.normalize({ name: 'a', category: ['sub'] }).ok);
});

test('导入类型错误：名称为对象、自动续费为字符串 "false"、条目非对象', () => {
  assert.ok(!C.normalize({ name: { x: 1 } }).ok);
  assert.ok(!C.normalize({ name: 'a', note: ['x'] }).ok);
  assert.strictEqual(mk({ autoRenew: 'false' }).autoRenew, false);
  assert.strictEqual(mk({ autoRenew: 'true' }).autoRenew, true);
  assert.strictEqual(mk({ autoRenew: 1 }).autoRenew, true);
  assert.ok(!C.normalize({ name: 'a', autoRenew: 'yes' }).ok);
  const r = C.parseImport('[1, null, "s", [], {"name":"好"}]');
  assert.strictEqual(r.items.length, 1); assert.strictEqual(r.skipped.length, 4);
  assert.strictEqual(mk({ name: 123 }).name, '123');
});

test('价格精度：0.1+0.2、两位小数、1.005 四舍五入', () => {
  const s = C.stats([mk({ price: 0.1 }), mk({ price: 0.2 })], '2026-12-30');
  assert.deepStrictEqual(s.spend, { CNY: 0.3 });
  assert.strictEqual(C.fmtMoney(s.spend.CNY), '0.30');
  assert.strictEqual(C.fmtMoney(20), '20.00');
  assert.strictEqual(mk({ price: 1.005 }).price, 1.01);
  assert.strictEqual(mk({ price: '9.999' }).price, 10);
});

test('年付按 1/12：合计后只舍入一次，不逐项累积误差', () => {
  const y = (p) => mk({ price: p, cycle: 'year', currency: 'CNY' });
  // 3 × 10/12 = 2.50（逐项舍入会得到 2.49）
  assert.deepStrictEqual(C.stats([y(10), y(10), y(10)], '2026-12-30').spend, { CNY: 2.5 });
  assert.deepStrictEqual(C.stats([y(100)], '2026-12-30').spend, { CNY: 8.33 });
  assert.deepStrictEqual(C.stats([y(20)], '2026-12-30').spend, { CNY: 1.67 });
  // 月付 + 年付混合，多币种分开
  const s = C.stats([y(588), mk({ price: 19.9 }), mk({ price: 20, currency: 'usd' }), mk({ price: 0.1, currency: 'USD', cycle: 'year' })], '2026-12-30');
  assert.deepStrictEqual(s.spend, { CNY: 68.9, USD: 20.01 });
});

test('月支出不计免费额度、API、已过期、价格为 0；今天到期仍计入', () => {
  const s = C.stats([
    mk({ category: 'free', price: 10 }), mk({ category: 'api', price: 50 }),
    mk({ price: 30, expireDate: '2026-12-29' }), mk({ price: 0 }), mk({ price: 5, expireDate: '2026-12-30' })
  ], '2026-12-30');
  assert.deepStrictEqual(s.spend, { CNY: 5 });
});

test('到期日为空：排序排最后、倒计时为未设置、不进 30 天清单；当天显示 0 天', () => {
  const items = [mk({ name: '空', expireDate: '' }), mk({ name: '今', expireDate: '2026-12-30' }), mk({ name: '过', expireDate: '2026-12-01' })];
  assert.deepStrictEqual(C.filterSort(items, { sort: 'expire' }).map(x => x.name), ['过', '今', '空']);
  assert.deepStrictEqual(C.countdown('', '2026-12-30'), { days: null, level: 'none', text: '未设置到期日' });
  const c = C.countdown('2026-12-30', '2026-12-30');
  assert.strictEqual(c.days, 0); assert.strictEqual(c.text, '今天到期');
  assert.deepStrictEqual(C.stats(items, '2026-12-30').soon.map(x => [x.item.name, x.days]), [['今', 0]]);
  // 跨午夜：同一张卡日期变化后天数减一
  assert.strictEqual(C.countdown('2027-01-01', '2026-12-31').days, 1);
  assert.strictEqual(C.countdown('2027-01-01', '2027-01-01').days, 0);
});

test('价格排序：不同币种不直接比大小，按币种分组，无价格的排最后', () => {
  const items = [mk({ name: '免', price: 0 }), mk({ name: 'U小', price: 5, currency: 'USD' }), mk({ name: 'C大', price: 100 }),
    mk({ name: 'U大', price: 20, currency: 'USD' }), mk({ name: 'C年', price: 600, cycle: 'year' })];
  assert.deepStrictEqual(C.filterSort(items, { sort: 'price' }).map(x => x.name), ['C大', 'C年', 'U大', 'U小', '免']);
});

test('搜索：大小写、全角半角都能匹配', () => {
  const items = [mk({ name: 'ＰＲＯ助手' }), mk({ name: 'abc', plan: 'Plus１' }), mk({ name: '无关' })];
  assert.deepStrictEqual(C.filterSort(items, { q: 'pro' }).map(x => x.name), ['ＰＲＯ助手']);
  assert.deepStrictEqual(C.filterSort(items, { q: 'ＰＬＵＳ1' }).map(x => x.name), ['abc']);
  assert.deepStrictEqual(C.filterSort(items, { q: '　ABC　' }).map(x => x.name), ['abc']);
});

test('复制：新 id、副本编号不重复、名称不超过 40 字、可再次通过校验', () => {
  const a = mk({ name: '甲' });
  const d1 = C.duplicate(a, [a]);
  const d2 = C.duplicate(a, [a, d1]);
  const d3 = C.duplicate(d1, [a, d1, d2]);
  assert.deepStrictEqual([d1.name, d2.name, d3.name], ['甲（副本）', '甲（副本2）', '甲（副本3）']);
  assert.notStrictEqual(d1.id, a.id); assert.notStrictEqual(d1.id, d2.id);
  const long = mk({ name: '长'.repeat(40) });
  const dl = C.duplicate(long, [long]);
  assert.ok(dl.name.length <= 40); assert.ok(dl.name.endsWith('（副本）'));
  assert.ok(C.normalize(dl).ok);
});

test('导入：重复导入同一导出文件不会翻倍；id 相同内容不同则追加', () => {
  const items = [mk({ name: '甲', price: 20 }), mk({ name: '乙' })];
  const text = C.exportJson(items);
  const r = C.mergeImportReport(items, C.parseImport(text).items);
  assert.strictEqual(r.added, 0); assert.strictEqual(r.duplicates, 2); assert.strictEqual(r.items.length, 2);
  const changed = C.parseImport(text).items; changed[0].price = 30;
  const r2 = C.mergeImportReport(items, changed);
  assert.strictEqual(r2.added, 1); assert.strictEqual(r2.items.length, 3);
  assert.strictEqual(new Set(r2.items.map(x => x.id)).size, 3);
  // 导入到空看板后再导出，与原文件一致
  const back = C.parseImport(C.exportJson(C.mergeImport([], C.parseImport(text).items), '2026-12-30'));
  assert.deepStrictEqual(back.items, items);
});

test('导入：超大内容、条数过多、BOM、空内容', () => {
  assert.ok(/过大/.test(C.parseImport(' '.repeat(C.MAX_IMPORT_CHARS + 1)).error));
  const many = JSON.stringify(Array.from({ length: C.MAX_IMPORT_ITEMS + 1 }, (_, i) => ({ name: 'n' + i })));
  assert.ok(/最多导入/.test(C.parseImport(many).error));
  assert.strictEqual(C.parseImport('\uFEFF[{"name":"a"}]').items.length, 1);
  assert.ok(!C.parseImport('').ok);
});

test('导入：javascript:/data: 等链接被拒绝，http(s) 通过', () => {
  for (const u of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,1', 'vbscript:x', '//example.com', 'https://a b']) {
    assert.ok(!C.normalize({ name: 'a', url: u }).ok, u);
  }
  assert.ok(C.normalize({ name: 'a', url: 'HTTPS://example.com/x?y=1' }).ok);
});

test('sanitizeList：读取存储时剔除无效条目并修复重复 id', () => {
  const r = C.sanitizeList([{ id: 'a', name: '好' }, { id: 'a', name: '同 id' }, { name: 'x', url: 'javascript:1' }, null, { name: 'y' }]);
  assert.strictEqual(r.dropped, 2);
  assert.deepStrictEqual(r.items.map(x => x.name), ['好', '同 id', 'y']);
  assert.strictEqual(new Set(r.items.map(x => x.id)).size, 3);
  assert.deepStrictEqual(C.sanitizeList('不是数组'), { items: [], dropped: 0 });
});

function fakeStorage(init) { const m = Object.assign({}, init); return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; }, m }; }
test('存储写满：降级内存后，空间恢复时下次保存自动写回', () => {
  const st = fakeStorage(); let full = false;
  const real = st.setItem; st.setItem = (k, v) => { if (full && k === S.KEY) throw new Error('QuotaExceededError'); real(k, v); };
  const s = S.create(st);
  assert.ok(s.save([1])); full = true;
  assert.strictEqual(s.save([1, 2]), false); assert.ok(s.isMemory()); assert.ok(!s.isUnavailable());
  assert.deepStrictEqual(s.load(), [1, 2]);           // 内存里的最新数据
  full = false;
  assert.ok(s.save([1, 2, 3])); assert.ok(!s.isMemory());
  assert.deepStrictEqual(S.create(st).load(), [1, 2, 3]);
});

test('存储：getItem 抛错不崩溃；备份失败可被识别', () => {
  const st = { getItem() { throw new Error('denied'); }, setItem() {}, removeItem() {} };
  const s = S.create(st); assert.deepStrictEqual(s.load(), []); assert.ok(s.isMemory());
  const st2 = fakeStorage({ [S.KEY]: '{坏' }); const real = st2.setItem;
  st2.setItem = (k, v) => { if (k === S.BACKUP_KEY) throw new Error('full'); real(k, v); };
  const s2 = S.create(st2); s2.load(); assert.ok(s2.isCorrupt()); assert.strictEqual(s2.backupOk(), false);
});
