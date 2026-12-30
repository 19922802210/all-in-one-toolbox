const test = require('node:test');
const assert = require('node:assert');
const L = require('../lib.js');

test('基础报价：Logo ×1，2 次修改，5 天，不加急', () => {
  const q = L.calcQuote({ service: 'Logo', qty: 1, revisions: 2, days: 5, rush: false });
  assert.strictEqual(q.total, 150);
  assert.strictEqual(q.low, 135);
  assert.strictEqual(q.high, 180);
});
test('超出含修改次数加收费用', () => {
  const q = L.calcQuote({ service: 'Logo', qty: 2, revisions: 4, days: 5 });
  assert.strictEqual(q.base, 300);
  assert.strictEqual(q.revisionFee, 60); // 2 次额外 × 10% × 300
  assert.strictEqual(q.total, 360);
});
test('加急与天数不足自动加急', () => {
  assert.strictEqual(L.calcQuote({ service: '海报', qty: 1, revisions: 0, days: 3, rush: true }).total, 130);
  const q = L.calcQuote({ service: '海报', qty: 1, revisions: 0, days: 1 });
  assert.ok(q.rush);
  assert.strictEqual(q.total, 130);
});
test('非法输入有兜底', () => {
  const q = L.calcQuote({ service: 'x', qty: -3, revisions: 'a', days: 0 });
  assert.strictEqual(q.qty, 1);
  assert.ok(q.total > 0);
});
test('报价文案完整', () => {
  const t = L.quoteText(L.calcQuote({ service: 'Logo', qty: 1, revisions: 2, days: 5 }));
  assert.match(t, /Estimated price: USD 135 - 180/);
  assert.match(t, /Best regards$/);
});
test('变量替换', () => {
  assert.strictEqual(L.fillVars('Hi {name} {project} {x}', { name: 'Alex', project: '' }), 'Hi Alex {project} {x}');
});
test('8 个模板且含 {name}', () => {
  assert.strictEqual(L.DEFAULT_TEMPLATES.length, 8);
  L.DEFAULT_TEMPLATES.forEach(t => assert.ok(t.body.includes('{name}')));
});
test('逾期判断', () => {
  assert.ok(L.isOverdue({ due: '2026-01-01', status: '进行中' }, '2026-01-02'));
  assert.ok(!L.isOverdue({ due: '2026-01-01', status: '已完成' }, '2026-01-02'));
  assert.ok(!L.isOverdue({ due: '2026-01-02', status: '进行中' }, '2026-01-02'));
  assert.ok(!L.isOverdue({ status: '进行中' }, '2026-01-02'));
});

/* ---------- 本轮评审新增 ---------- */
let n = 0; const gen = () => 'g' + (++n);

test('报价：数量 0/负数/小数/空 的修正与提示', () => {
  let q = L.calcQuote({ service: 'Logo', qty: 0, revisions: 2, days: 5 });
  assert.strictEqual(q.qty, 1); assert.ok(q.warnings.some(w => /至少为 1/.test(w)));
  q = L.calcQuote({ service: 'Logo', qty: -2, revisions: 2, days: 5 });
  assert.strictEqual(q.qty, 1);
  q = L.calcQuote({ service: 'Logo', qty: 1.2, revisions: 2, days: 5 });
  assert.strictEqual(q.qty, 2); assert.ok(q.warnings.some(w => /向上取整/.test(w)));
  q = L.calcQuote({ service: 'Logo', qty: '', revisions: 2, days: 5 });
  assert.strictEqual(q.qty, 1); assert.deepStrictEqual(q.warnings, []);
});
test('报价：修改次数少于含修改次数不减价，负数按 0', () => {
  const a = L.calcQuote({ service: 'Logo', qty: 1, revisions: 0, days: 5 });
  const b = L.calcQuote({ service: 'Logo', qty: 1, revisions: -3, days: 5 });
  assert.strictEqual(a.total, 150); assert.strictEqual(a.revisionFee, 0);
  assert.strictEqual(b.revisions, 0); assert.strictEqual(b.total, 150);
});
test('报价：天数为空按标准天数且不触发加急；0 天按 1 天并自动加急', () => {
  const e = L.calcQuote({ service: 'Logo', qty: 1, revisions: 2, days: '' });
  assert.strictEqual(e.days, 5); assert.strictEqual(e.rush, false); assert.strictEqual(e.total, 150);
  const z = L.calcQuote({ service: 'Logo', qty: 1, revisions: 2, days: 0 });
  assert.strictEqual(z.days, 1); assert.ok(z.autoRush); assert.ok(z.warnings.length);
  assert.strictEqual(L.calcQuote({ service: 'Logo', qty: 1, revisions: 2, days: 4.8 }).days, 4);
});
test('报价：勾选加急与天数不足同时成立只加一次', () => {
  const q = L.calcQuote({ service: '海报', qty: 1, revisions: 0, days: 1, rush: true });
  assert.ok(q.manualRush && q.autoRush);
  assert.strictEqual(q.total, 130);
});
test('报价：区间下限不为 0 且不大于上限；单价 0 时提示', () => {
  const pr = L.normalizePrices({ items: { 'Logo': { unit: 2, stdDays: 5 } } });
  const q = L.calcQuote({ service: 'Logo', qty: 1, revisions: 0, days: 5 }, pr);
  assert.strictEqual(q.low, 5); assert.ok(q.high >= q.low);
  const z = L.calcQuote({ service: 'Logo', qty: 1, revisions: 0, days: 5 }, L.normalizePrices({ items: { 'Logo': { unit: 0, stdDays: 5 } } }));
  assert.strictEqual(z.low, 0); assert.strictEqual(z.high, 0); assert.ok(z.warnings.some(w => /单价为 0/.test(w)));
  for (let u = 1; u < 400; u += 7) {
    const r = L.calcQuote({ service: 'Logo', qty: 1, revisions: 3, days: 1 }, L.normalizePrices({ items: { 'Logo': { unit: u, stdDays: 5 } } }));
    assert.ok(r.low >= 5 && r.low <= r.high, 'unit ' + u);
  }
});
test('报价：浮点精度（加急 30% 不出现 195.00000000000003）', () => {
  const q = L.calcQuote({ service: 'Logo', qty: 1, revisions: 2, days: 5, rush: true });
  assert.strictEqual(q.total, 195);
  assert.strictEqual(L.round5(112.49999999999999), 115);
  const r = L.calcQuote({ service: 'Logo', qty: 3, revisions: 3, days: 5 }, L.normalizePrices({ revisionRate: 7, items: { 'Logo': { unit: 33.3, stdDays: 5 } } }));
  assert.strictEqual(r.revisionFee, 6.99); assert.strictEqual(r.total, 106.89);
});
test('设置规范化：空串/负数/非法币种/缺少服务项回退默认', () => {
  const p = L.normalizePrices({ currency: '<b>', includedRevisions: '', revisionRate: -1, rushRate: 'x', items: { 'Logo': { unit: '', stdDays: 0 } } });
  assert.deepStrictEqual(p, L.DEFAULT_PRICES);
  assert.strictEqual(L.normalizePrices({ currency: 'EUR' }).currency, 'EUR');
  assert.ok(L.normalizePrices(null).items['海报']);
  assert.ok(Number.isNaN(L.toNum('')) && Number.isNaN(L.toNum(null)) && L.toNum('0') === 0);
});
test('英文文案：单复数、千分位、币种一致、无 {name} 残留', () => {
  const pr = L.normalizePrices({ currency: 'EUR', includedRevisions: 1 });
  let q = L.calcQuote({ service: '品牌识别', qty: 3, revisions: 1, days: 1 }, pr);
  let t = L.quoteText(q, pr, '');
  assert.match(t, /^Hi there,/);
  assert.match(t, /Revisions: 1 revision round included/);
  assert.match(t, /Delivery time: 1 day \(rush delivery\)/);
  assert.match(t, /Estimated price: EUR 2,105 - 2,810/);
  assert.ok(!/USD|\{name\}/.test(t));
  q = L.calcQuote({ service: 'Logo', qty: 2, revisions: 4, days: 5 });
  t = L.quoteText(q, null, 'Alex');
  assert.match(t, /Revisions: 4 revision rounds \(2 included \+ 2 extra\)/);
  assert.match(t, /Delivery time: 5 days\n/);
  assert.match(L.quoteText(L.calcQuote({ service: 'Logo', qty: 1, revisions: 0, days: 5 }, L.normalizePrices({ includedRevisions: 0 })), L.normalizePrices({ includedRevisions: 0 })), /No revisions included/);
  assert.strictEqual(L.fmtMoney(1234567.5), '1,234,567.50');
  assert.strictEqual(L.fmtMoney(999), '999');
  assert.strictEqual(L.fmtMoney(0.1 + 0.2), '0.30');
});
test('模板替换：多次出现全部替换；值含 {name}/$&/$1 原样保留；原型属性不替换', () => {
  assert.strictEqual(L.fillVars('{name}-{name}-{project}', { name: 'Alex', project: 'P' }), 'Alex-Alex-P');
  assert.strictEqual(L.fillVars('Hi {name}, {project}', { name: '{project}', project: '$& $1 $$' }), 'Hi {project}, $& $1 $$');
  assert.strictEqual(L.fillVars('{constructor} {toString}', {}), '{constructor} {toString}');
  assert.strictEqual(L.fillVars('a\n\nb {name}', { name: 'Alex' }), 'a\n\nb Alex');
});
test('模板文案：8 个模板、邀请反馈模板不索要好评/不以利益交换', () => {
  const r = L.DEFAULT_TEMPLATES.find(t => t.id === 'review');
  assert.strictEqual(r.title, '邀请反馈');
  assert.ok(!/5[- ]?star|five[- ]star|positive review|discount|bonus|for free|free (gift|revision|service)|coupon|in exchange|refund/i.test(r.body));
  assert.match(r.body, /honest feedback/);
  L.DEFAULT_TEMPLATES.forEach(t => {
    assert.ok(!/deposit|pay me (directly|outside)|paypal/i.test(t.body), t.id + ' 不引导站外付款/定金');
    assert.ok(t.body.includes('{project}'), t.id);
  });
});
test('逾期：截止日当天不逾期但标记今天截止；已完成/已取消不提醒；本地日期不受时区影响', () => {
  const today = '2026-03-10';
  assert.ok(!L.isOverdue({ due: today, status: '进行中' }, today));
  assert.ok(L.isDueToday({ due: today, status: '进行中' }, today));
  assert.ok(!L.isDueToday({ due: today, status: '已完成' }, today));
  assert.ok(!L.isOverdue({ due: '2026-03-01', status: '已取消' }, today));
  assert.strictEqual(L.todayStr(new Date(2026, 0, 1, 0, 0, 1)), '2026-01-01');
  assert.strictEqual(L.todayStr(new Date(2026, 11, 31, 23, 59, 59)), '2026-12-31');
});
test('订单排序：逾期在前，已完成/已取消在后，无截止日排进行中最后', () => {
  const today = '2026-03-10';
  const list = [
    { id: 'a', status: '已完成', due: '2026-01-01', t: 1 },
    { id: 'b', status: '进行中', due: '', t: 2 },
    { id: 'c', status: '进行中', due: '2026-03-20', t: 3 },
    { id: 'd', status: '待交付', due: '2026-03-01', t: 4 },
    { id: 'e', status: '进行中', due: '2026-03-12', t: 5 },
    { id: 'f', status: '已取消', due: '', t: 6 }
  ];
  assert.deepStrictEqual(L.sortOrders(list, today).map(o => o.id), ['d', 'e', 'c', 'b', 'a', 'f']);
});
test('导入校验：结构、版本、逐条清洗、XSS 字段、重复 id', () => {
  assert.ok(!L.normalizeBackup(null, gen).ok);
  assert.ok(!L.normalizeBackup([], gen).ok);
  assert.ok(!L.normalizeBackup({ app: 'x', works: [], orders: [] }, gen).ok);
  assert.match(L.normalizeBackup({ app: 'freelance-kit', version: 2, works: [], orders: [] }, gen).error, /更新版本/);
  assert.ok(!L.normalizeBackup({ app: 'freelance-kit', version: 1, works: {}, orders: [] }, gen).ok);
  const r = L.normalizeBackup({
    app: 'freelance-kit', version: 1,
    works: [null, { title: '' }, { id: 'x" onmouseover="alert(1)', title: '示例 Logo', cat: 'bad', img: '" onerror="alert(1)' },
      { id: 'dup', title: 'A', img: 'data:image/jpeg;base64,AAAA' }, { id: 'dup', title: 'B', img: 'javascript:alert(1)' }],
    orders: [{ id: 'o1', name: 'Alex', project: '示例公司官网', amount: '120.5', status: '??', due: '2026/01/01', cur: 'usd' },
      { name: 'Alex', project: 'P', amount: -1 }, 'junk'],
    tpls: { review: 'custom', evil: 'x', brief: 123 },
    prices: { currency: '<img src=x onerror=alert(1)>', items: {} }
  }, gen);
  assert.ok(r.ok); assert.strictEqual(r.dropped, 4);
  const w = r.data.works;
  assert.strictEqual(w.length, 3);
  assert.ok(/^g\d+$/.test(w[0].id)); assert.strictEqual(w[0].cat, '其他'); assert.strictEqual(w[0].img, '');
  assert.strictEqual(w[1].img, 'data:image/jpeg;base64,AAAA');
  assert.notStrictEqual(w[1].id, w[2].id); assert.strictEqual(w[2].img, '');
  const o = r.data.orders[0];
  assert.deepStrictEqual([o.amount, o.status, o.due, o.cur], [120.5, '进行中', '', '']);
  assert.deepStrictEqual(r.data.tpls, { review: 'custom' });
  assert.strictEqual(r.data.prices.currency, 'USD'); assert.ok(r.data.prices.items['Logo'].unit === 150);
  // 缺 version 的旧备份按 v1 接受
  assert.ok(L.normalizeBackup({ app: 'freelance-kit', works: [], orders: [] }, gen).ok);
});
test('图片 dataURL 白名单：拒绝 SVG 与非 data: 协议', () => {
  assert.ok(L.isSafeImg('data:image/png;base64,iVBORw0KGgo='));
  assert.ok(!L.isSafeImg('data:image/svg+xml;base64,PHN2Zz4='));
  assert.ok(!L.isSafeImg('https://example.com/a.jpg'));
  assert.ok(!L.isSafeImg('data:image/jpeg;base64,AA"><script>'));
});
