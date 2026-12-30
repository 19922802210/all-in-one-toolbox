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
  assert.strictEqual(L.fillVars('Hi {name} {project} {x}', { name: '张三', project: '' }), 'Hi 张三 {project} {x}');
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
