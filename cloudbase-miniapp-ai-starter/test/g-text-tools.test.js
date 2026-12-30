// 第三轮 S2-6：大小写（拆词、大驼峰）、字数（字素、UTF-8 字节）、去重排序（末尾换行、数字排序）、二维码（字节预检）
const test = require('node:test');
const assert = require('node:assert');
const i18n = require('../utils/i18n');
const C = require('../pages/tools/case/logic');
const W = require('../pages/tools/wordcount/logic');
const X = require('../pages/tools/textlines/logic');
const Q = require('../pages/tools/qrcode/logic');
const { toolPage } = require('./helpers');

test.afterEach(() => i18n.setLang('zh'));

// ---------- 大小写 ----------
test('大小写：字母和数字以外的字符都是分隔符，大小写边界与缩写按规则拆开', () => {
  const cases = [
    ['hello.world/foo', ['hello', 'world', 'foo']],
    ['XMLHttpRequest', ['XML', 'Http', 'Request']],
    ['v2Api', ['v2', 'Api']],
    ['userID2Name', ['user', 'ID2', 'Name']],
    ['élan vital', ['élan', 'vital']],
    ['你好 world', ['你好', 'world']],
    ['a😀b', ['a', 'b']],
    ['  --__  ', []],
    ['getHTTPResponseCode', ['get', 'HTTP', 'Response', 'Code']]
  ];
  cases.forEach(([src, words]) => assert.deepStrictEqual(C.splitWords(src), words, src));
  assert.strictEqual(C.convert('hello.world', 'snake').text, 'hello_world');
  assert.strictEqual(C.convert('Ölçü birimi', 'kebab').text, 'ölçü-birimi');
});

test('大小写：新增大驼峰；首字母大写认带重音的字母，don\'t 不变成 Don\'T', () => {
  assert.strictEqual(C.convert('hello world', 'pascal').text, 'HelloWorld');
  assert.strictEqual(C.convert('get_user_name', 'pascal').text, 'GetUserName');
  assert.strictEqual(C.convert('XMLHttpRequest', 'pascal').text, 'XmlHttpRequest');
  assert.strictEqual(C.convert('XMLHttpRequest', 'camel').text, 'xmlHttpRequest');
  assert.strictEqual(C.convert('élan vital', 'title').text, 'Élan Vital');
  assert.strictEqual(C.convert("don't stop", 'title').text, "Don't Stop");
  assert.strictEqual(C.convert('a\nb c', 'pascal').text, 'A\nBC');
  i18n.setLang('zh');
  assert.deepStrictEqual(C.modeRows().map((m) => m.name), ['全大写', '全小写', '首字母大写', '小驼峰', '大驼峰', '下划线', '短横线']);
});

test('大小写：命名模式下没有字母数字时提示（中英）', () => {
  i18n.setLang('zh');
  assert.match(C.convert('!!! ???', 'snake').message, /没有可转换的字母或数字/);
  assert.strictEqual(C.convert('!!!', 'upper').text, '!!!');
  i18n.setLang('en');
  assert.match(C.convert('!!!', 'camel').message, /^There are no letters or digits to convert/);
});

test('大小写：模拟不支持 \\p{...} 的引擎，常见输入结果一致', () => {
  const inputs = ['hello.world/foo', 'XMLHttpRequest', 'élan vital', '你好 world 123', 'getHTTPResponseCode', '𠮷野家 shop', 'Ölçü birimi'];
  const modes = ['camel', 'pascal', 'snake', 'kebab', 'title'];
  const expect = inputs.map((s) => modes.map((m) => C.convert(s, m).text));
  C._useUnicodeProps(false);
  try {
    assert.deepStrictEqual(inputs.map((s) => modes.map((m) => C.convert(s, m).text)), expect);
  } finally {
    C._useUnicodeProps(true);
  }
});

test('大小写页：大驼峰按钮可用', () => {
  const s = toolPage('case');
  assert.ok(s.inst.data.modes.some((m) => m.id === 'pascal'));
  s.input('onInput', 'hello world');
  s.tap('onPickMode', { id: 'pascal' });
  assert.strictEqual(s.inst.data.output, 'HelloWorld');
});

// ---------- 字数 ----------
test('字数：按字素计数，与 Intl.Segmenter 对照', () => {
  const samples = ['👨‍👩‍👧', '🇨🇳🇺🇸', '👍🏽', 'e\u0301', 'a\r\nb', '1️⃣', '🏴󠁧󠁢󠁥󠁮󠁧󠁿', 'café 你好 😀', 'ก่า', '\u{20000}\u{2A6D6}'];
  const seg = new Intl.Segmenter('und', { granularity: 'grapheme' });
  samples.forEach((s) => assert.strictEqual(W.count(s).chars, [...seg.segment(s)].length, JSON.stringify(s)));
  assert.strictEqual(W.count('👨‍👩‍👧').chars, 1);
  assert.strictEqual(W.count('🇨🇳').chars, 1);
  assert.strictEqual(W.count('e\u0301').chars, 1);
  // 模拟不支持 \p{M} 的引擎
  W._useUnicodeProps(false);
  try {
    samples.forEach((s) => assert.strictEqual(W.count(s).chars, [...seg.segment(s)].length, '兜底 ' + JSON.stringify(s)));
  } finally {
    W._useUnicodeProps(true);
  }
});

test('字数：UTF-8 字节数与 Buffer 一致；英文词认带重音的字母；扩展区汉字算中文字', () => {
  ['', 'abc', '你好', '😀', 'café', '\u{20000}', 'a\r\nb', '👨‍👩‍👧'].forEach((s) => assert.strictEqual(W.count(s).bytes, Buffer.byteLength(s, 'utf8'), s));
  assert.strictEqual(W.utf8Bytes('\ud800'), 3); // 不成对代理按 U+FFFD
  assert.strictEqual(W.count('café naïve').words, 2);
  assert.strictEqual(W.count('\u{20000}\u{2B740}').cjk, 2);
  assert.strictEqual(W.count('a\n').lines, 1);
  i18n.setLang('en');
  assert.strictEqual(W.rows(W.count('你好'))[6].label, 'UTF-8 bytes');
  assert.match(W.toText(W.count('你好')), /UTF-8 bytes: 6$/);
});

test('字数页：显示 UTF-8 字节，复制摘要含字节数', async () => {
  const s = toolPage('wordcount');
  s.input('onInput', '你好a');
  assert.strictEqual(s.inst.data.rows.find((r) => r.label === 'UTF-8 字节').value, 7);
  await s.inst.onCopy();
  assert.match(s.log.clip, /UTF-8 字节：7/);
});

// ---------- 去重排序 ----------
test('去重排序：末尾一个换行不算一行，结果末尾不多空行', () => {
  const r = X.process('b\na\nb\n', { dedupe: true });
  assert.deepStrictEqual([r.before, r.after, r.removed, r.text], [3, 2, 1, 'b\na']);
  assert.strictEqual(X.process('a\r\n', {}).before, 1);
  assert.strictEqual(X.process('a\n\n', {}).before, 2); // 只去掉最后一个
  assert.strictEqual(X.process('a\n\n', { removeEmpty: true }).text, 'a');
});

test('去重排序：数字按大小排，中文仍按拼音；没有 Intl.Collator 时也按数字大小', () => {
  const src = '第10条\n第2条\n第1条\nitem10\nitem9\n张三\n李四';
  const asc = X.process(src, { sort: 'asc' }).lines;
  assert.ok(asc.indexOf('第2条') < asc.indexOf('第10条'));
  assert.ok(asc.indexOf('item9') < asc.indexOf('item10'));
  assert.ok(asc.indexOf('李四') < asc.indexOf('张三'));
  assert.deepStrictEqual(X.process('10\n9\n100\n09', { sort: 'desc' }).lines.slice(0, 2), ['100', '10']);
  X._useCollator(false);
  try {
    assert.deepStrictEqual(X.process('第10条\n第2条\n第1条', { sort: 'asc' }).lines, ['第1条', '第2条', '第10条']);
    assert.deepStrictEqual(X.process('a10\na9\nb1', { sort: 'asc' }).lines, ['a9', 'a10', 'b1']);
    assert.strictEqual(X.fallbackCompare('x007', 'x7'), 0); // 前导 0 不影响数字大小
  } finally {
    X._useCollator(true);
  }
});

// ---------- 二维码 ----------
test('二维码：按 UTF-8 字节数预检容量，四个纠错等级的边界都对', () => {
  Object.keys(Q.CAPACITY).forEach((lv) => {
    const max = Q.CAPACITY[lv];
    const ok = Q.makeMatrix('a'.repeat(max), lv);
    assert.strictEqual(ok.ok, true, lv);
    assert.strictEqual(ok.size, 177, lv); // 版本 40
    const over = Q.makeMatrix('a'.repeat(max + 1), lv);
    assert.strictEqual(over.ok, false, lv);
    assert.strictEqual(over.tooLong, true);
    assert.strictEqual(over.bytes, max + 1);
  });
  i18n.setLang('zh');
  const cn = Q.makeMatrix('中'.repeat(800), 'M'); // 2400 字节 > 2331
  assert.match(cn.message, /约 2400 字节，超过 M 级的容量（最多约 2331 字节，一个汉字占 3 字节）/);
  i18n.setLang('en');
  assert.match(Q.makeMatrix('中'.repeat(800), 'M').message, /^The content is too long: about 2400 bytes, more than level M can hold \(about 2331 bytes/);
});

test('二维码：不成对的代理先换成 U+FFFD，不会吞掉下一个字符', () => {
  assert.strictEqual(Q.fixSurrogates('a\ud83db'), 'a\ufffdb');
  assert.strictEqual(Q.fixSurrogates('\ude00x'), '\ufffdx');
  assert.strictEqual(Q.fixSurrogates('😀'), '😀');
  const r = Q.makeMatrix('a\ud83db', 'M');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.bytes, 5); // a + EF BF BD + b
});

test('二维码页：超容量时显示字节数提示', async () => {
  const s = toolPage('qrcode');
  s.inst.createSelectorQuery = () => ({ select: () => ({ fields: () => ({ exec: (cb) => cb([null]) }) }) });
  s.input('onInput', '中'.repeat(1000));
  s.tap('onPickLevel', { id: 'H' });
  await s.inst.onMake();
  assert.match(s.inst.data.error, /约 3000 字节，超过 H 级的容量/);
  assert.strictEqual(s.inst.data.hasQr, false);
});
