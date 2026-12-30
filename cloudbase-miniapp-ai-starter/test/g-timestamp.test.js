// 第三轮 S2-6 时间戳：按位数识别秒/毫秒/微秒/纳秒、截断取整不经过浮点、ISO 写法可以贴回（中英两套文案）
const test = require('node:test');
const assert = require('node:assert');
const i18n = require('../utils/i18n');
const T = require('../pages/tools/timestamp/logic');
const { toolPage } = require('./helpers');

test.afterEach(() => i18n.setLang('zh'));

test('时间戳：按位数识别四种单位', () => {
  assert.deepStrictEqual(T.parseTimestamp('1700000000'), { ok: true, ms: 1700000000000, unit: 's' });
  assert.deepStrictEqual(T.parseTimestamp('1700000000123'), { ok: true, ms: 1700000000123, unit: 'ms' });
  assert.deepStrictEqual(T.parseTimestamp('1700000000123456'), { ok: true, ms: 1700000000123, unit: 'us' });
  assert.deepStrictEqual(T.parseTimestamp('1700000000123456789'), { ok: true, ms: 1700000000123, unit: 'ns' });
  i18n.setLang('zh');
  assert.deepStrictEqual(['s', 'ms', 'us', 'ns'].map(T.unitName), ['秒', '毫秒', '微秒', '纳秒']);
  i18n.setLang('en');
  assert.deepStrictEqual(['s', 'ms', 'us', 'ns'].map(T.unitName), ['seconds', 'milliseconds', 'microseconds', 'nanoseconds']);
});

test('时间戳：换算向下取整（负数向更早取整），不经过浮点', () => {
  assert.strictEqual(T.parseTimestamp('1700000000123999').ms, 1700000000123); // 四舍五入会变成 .124
  assert.strictEqual(T.parseTimestamp('1.001').ms, 1001); // 浮点乘法是 1000.9999…
  assert.strictEqual(T.parseTimestamp('1700000000.9999').ms, 1700000000999);
  assert.strictEqual(T.parseTimestamp('-1.0001').ms, -1001);
  assert.strictEqual(T.parseTimestamp('-1700000000123999').ms, -1700000000124);
  assert.strictEqual(T.parseTimestamp('-0.0001').ms, -1);
  assert.strictEqual(Object.is(T.parseTimestamp('-0').ms, 0), true);
  // 19 位纳秒超过 2^53，浮点会丢精度；按字符串截断结果准确
  assert.strictEqual(T.parseTimestamp('1700000000123456789').ms, 1700000000123);
  assert.strictEqual(T.parseTimestamp('1735689599999999999').ms, 1735689599999);
  assert.strictEqual(T.toMs('123', -6), 0);
  assert.strictEqual(T.toMs('-123', -6), -1);
  // 与 BigInt 参考算法逐一比对
  for (let k = 0; k < 500; k += 1) {
    const ns = BigInt(1600000000) * 1000000000n + BigInt(k) * 987654321n + BigInt(k * k);
    const expect = Number(ns / 1000000n);
    assert.strictEqual(T.parseTimestamp(String(ns)).ms, expect, String(ns));
  }
});

test('时间戳：超范围仍提示', () => {
  assert.match(T.parseTimestamp('9'.repeat(23)).message, /太大/);
  assert.strictEqual(T.parseTimestamp(String(8.64e15)).ok, true);
  assert.strictEqual(T.parseTimestamp(String(8.64e18)).ok, true); // 纳秒上限
  assert.strictEqual(T.parseTimestamp('8640000000000001000000').ok, false);
});

test('日期转时间戳：本工具输出的 UTC 时间可以原样贴回，带时区按该时区计算', () => {
  const ms = 1798504200123;
  const iso = T.formatUtc(ms);
  const r = T.parseDateTime(iso);
  assert.deepStrictEqual([r.ok, r.ms, r.zone], [true, ms, 'UTC']);
  assert.strictEqual(T.parseDateTime('2026-12-29T08:30:00+08:00').ms, Date.UTC(2026, 11, 29, 0, 30));
  assert.strictEqual(T.parseDateTime('2026-12-29T08:30:00+0800').zone, 'UTC+08:00');
  assert.strictEqual(T.parseDateTime('2026-12-28 19:30:00 -05:00').ms, Date.UTC(2026, 11, 29, 0, 30));
  assert.strictEqual(T.parseDateTime('2026-12-29T00:30:00.123456789Z').ms, Date.UTC(2026, 11, 29, 0, 30, 0, 123));
  assert.strictEqual(T.parseDateTime('2026-12-29t00:30:00z').ok, true);
  // 不带时区按本机时区，小数秒也认
  const local = T.parseDateTime('2025-01-02 03:04:05.678');
  assert.strictEqual(local.ms, new Date(2025, 0, 2, 3, 4, 5, 678).getTime());
  i18n.setLang('zh');
  assert.strictEqual(T.parseDateTime('2025-01-02').zone, '本机时区');
  i18n.setLang('en');
  assert.strictEqual(T.parseDateTime('2025-01-02').zone, 'Local time zone');
});

test('日期转时间戳：带时区时也校验日期，时区超范围单独提示（中英）', () => {
  i18n.setLang('zh');
  assert.match(T.parseDateTime('2023-02-29T00:00:00Z').message, /不存在/);
  assert.match(T.parseDateTime('2025-01-01T24:00:00Z').message, /不存在/);
  assert.match(T.parseDateTime('2025-01-01T00:00:00+15:00').message, /时区写法不对/);
  assert.match(T.parseDateTime('2025-01-01T00:00:00+08:60').message, /时区写法不对/);
  assert.match(T.parseDateTime('2025-01-01T00:00:00.1234567890Z').message, /格式不对/);
  i18n.setLang('en');
  assert.match(T.parseDateTime('2025-01-01T00:00:00+15:00').message, /^Invalid time zone/);
  assert.match(T.parseDateTime('tomorrow').message, /Z or \+08:00/);
});

test('时间戳页：识别单位显示微秒；日期转换多出「按时区」和 UTC 时间，UTC 时间贴回结果一致', async () => {
  i18n.setLang('zh');
  const s = toolPage('timestamp');
  s.input('onTsInput', '1700000000123456');
  assert.strictEqual(s.inst.data.tsRows[0].value, '微秒');
  assert.strictEqual(s.inst.data.tsRows[0].copyable, false);
  const utc = s.inst.data.tsRows.find((r) => r.label === 'UTC 时间').value;
  s.input('onDtInput', utc);
  assert.strictEqual(s.inst.data.dtError, '');
  assert.deepStrictEqual(s.inst.data.dtRows.map((r) => r.label), ['按时区', '秒', '毫秒', 'UTC 时间']);
  assert.strictEqual(s.inst.data.dtRows[0].value, 'UTC');
  assert.strictEqual(s.inst.data.dtRows[2].value, '1700000000123');
  assert.strictEqual(s.inst.data.dtRows[3].value, utc);
  assert.strictEqual(s.inst.data.dtRows[0].copyable, false);
  await s.inst.onCopyRow({ currentTarget: { dataset: { value: utc } } });
  assert.strictEqual(s.log.clip, utc);
});
