// 2026-12 第二轮：第一轮遗留的 L11（文案工坊温度）、L12（URL 解码 +）、L16（日期月末）。L13、L15 见 e-backup-stage，L14 见 c4-pages
const test = require('node:test');
const assert = require('node:assert');
const U = require('../pages/tools/url/logic');
const D = require('../pages/tools/datediff/logic');
const copy = require('../pages/copy/logic');
const { TEMPLATES } = require('../config/copy-templates');

// ---------- L11 文案工坊温度 ----------
test('L11 文案工坊：温度按模板类型取默认值，生成请求带上它，不再固定 0.7', async () => {
  const by = Object.fromEntries(TEMPLATES.map((t) => [t.id, copy.templateTemperature(t)]));
  assert.strictEqual(by.weekly, 0.5);
  assert.strictEqual(by.notice, 0.5);
  assert.strictEqual(by.moments, 0.9);
  assert.strictEqual(by.video, 0.9);
  assert.strictEqual(by.translate, 0.3);
  assert.strictEqual(by.polish, 0.5);
  assert.ok(TEMPLATES.every((t) => t.temperature >= 0 && t.temperature <= 1));
  assert.strictEqual(copy.templateTemperature({}), 0.7);
  assert.strictEqual(copy.templateTemperature({ temperature: 5 }), 0.7);
  assert.match(copy.temperatureNote(TEMPLATES.find((t) => t.id === 'translate')), /0\.3.*忠实/);
  let seen;
  const ai = { stream: (o) => { seen = o; return { done: Promise.resolve({ text: '' }), stop() {} }; } };
  copy.startGenerate({ ai, model: 'hy4-flash', template: TEMPLATES.find((t) => t.id === 'moments'), values: {}, onText() {} });
  assert.strictEqual(seen.temperature, 0.9);
});

// ---------- L12 URL ----------
test('L12 URL 解码：默认把 + 当空格，可关掉；编码再解码往返不受影响', () => {
  assert.strictEqual(U.run('q=%E5%BC%A0%E4%B8%89+%E6%9D%8E%E5%9B%9B', 'decode', 'component').text, 'q=张三 李四');
  assert.strictEqual(U.run('a+b', 'decode', 'component', { plusSpace: false }).text, 'a+b');
  assert.strictEqual(U.run('a+b', 'decode', 'full').text, 'a b');
  ['1+1=2', 'a + b', 'C++ 张三'].forEach((s) => {
    const enc = U.run(s, 'encode', 'component').text;
    assert.ok(!enc.includes('+'), enc);
    assert.strictEqual(U.run(enc, 'decode', 'component').text, s);
  });
});

test('URL 解码失败时指出第几个字符和原因（对照网页版 U3）', () => {
  assert.match(U.run('100%', 'decode', 'component').message, /第 4 个字符「%」处，% 后面应该是两位十六进制数/);
  assert.match(U.run('张三%E4%B8', 'decode', 'component').message, /第 3 个字符「%E4%B8」处.*UTF-8/);
  assert.match(U.run('%ZZ', 'decode', 'component').message, /不是有效的 URL 编码/);
});

test('URL 页：+ 当空格开关', () => {
  const store = new Map();
  global.getApp = () => ({ globalData: { theme: 'light' }, themeListeners: [], refreshTheme: () => 'light' });
  global.wx = {
    getStorageSync: (k) => (store.has(k) ? JSON.parse(store.get(k)) : ''), setStorageSync: (k, v) => store.set(k, JSON.stringify(v)),
    removeStorageSync: (k) => store.delete(k), getStorageInfoSync: () => ({ keys: [...store.keys()] }),
    setNavigationBarColor() {}, setBackgroundColor() {}, setBackgroundTextStyle() {}, onAppHide() {}, offAppHide() {}
  };
  let def;
  global.Page = (d) => { def = d; };
  try {
    ['../pages/tools/url/index', '../utils/page', '../utils/storage'].forEach((m) => delete require.cache[require.resolve(m)]);
    require('../pages/tools/url/index');
    const inst = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)), setData(p) { Object.assign(this.data, p); }, selectComponent: () => null });
    inst.onLoad();
    assert.strictEqual(inst.data.plusSpace, true);
    inst.onInput({ detail: { value: 'a+b' } });
    inst.onDecode();
    assert.strictEqual(inst.data.output, 'a b');
    inst.onTogglePlus();
    inst.onDecode();
    assert.strictEqual(inst.data.output, 'a+b');
  } finally { delete global.Page; delete global.getApp; delete global.wx; }
});

// ---------- L16 日期月末 ----------
// 参考实现：照网页版个人工具集 daterange.diff 的「开始日加整月，超出月末取月末」锚点算法独立写一份
function reference(a, b, inclusive) {
  const P = (t) => { const [y, m, d] = t.split('-').map(Number); return { y, m, d, t: Date.UTC(y, m - 1, d) }; };
  const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  let A = P(a); let Bd = P(b);
  if (Bd.t < A.t) [A, Bd] = [Bd, A];
  let e = Bd;
  if (inclusive) { const n = new Date(Bd.t + 864e5); e = { y: n.getUTCFullYear(), m: n.getUTCMonth() + 1, d: n.getUTCDate(), t: Bd.t + 864e5 }; }
  let tm = (e.y - A.y) * 12 + (e.m - A.m);
  const anchor = (k) => { let mm = A.m - 1 + k; const yy = A.y + Math.floor(mm / 12); mm = ((mm % 12) + 12) % 12; return Date.UTC(yy, mm, Math.min(A.d, dim(yy, mm + 1))); };
  if (anchor(tm) > e.t) tm -= 1;
  return [Math.floor(tm / 12), tm % 12, Math.round((e.t - anchor(tm)) / 864e5)];
}

test('L16 日期间隔：年月日与网页版锚点算法逐一一致（月末、闰年、含结束日、倒序）', () => {
  const pad = (n) => String(n).padStart(2, '0');
  const dates = [];
  for (const y of [2023, 2024]) for (let m = 1; m <= 12; m += 1) for (const d of [1, 28, 29, 30, 31]) { if (D.parseDate(`${y}-${pad(m)}-${pad(d)}`)) dates.push(`${y}-${pad(m)}-${pad(d)}`); }
  let n = 0;
  for (const a of dates) for (const b of dates) for (const inc of [false, true]) {
    const r = D.diff(a, b, { includeEnd: inc });
    assert.deepStrictEqual([r.years, r.months, r.remainDays], reference(a, b, inc), `${a} ~ ${b} ${inc}`);
    n += 1;
  }
  assert.ok(n > 10000);
  // 几个有代表性的结果
  const pick = (a, b, inc) => { const r = D.diff(a, b, { includeEnd: inc }); return [r.months, r.remainDays]; };
  assert.deepStrictEqual(pick('2024-01-31', '2024-03-01'), [1, 1]); // 1/31 + 1 月 = 2/29，再 1 天
  assert.deepStrictEqual(pick('2024-01-31', '2024-02-29'), [1, 0]);
  assert.deepStrictEqual(pick('2023-01-31', '2023-02-28'), [1, 0]);
  assert.deepStrictEqual(pick('2024-03-31', '2024-04-30'), [1, 0]);
});
