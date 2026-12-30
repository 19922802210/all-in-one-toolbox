// 第三轮 S2-6 JSON：去 BOM、重复键提示、准确的错误位置与原因、Tab 缩进、按原文保留数字（中英两套文案）
const test = require('node:test');
const assert = require('node:assert');
const i18n = require('../utils/i18n');
const J = require('../pages/tools/json/logic');
const { toolPage } = require('./helpers');

test.afterEach(() => i18n.setLang('zh'));

test('JSON：开头的 BOM 自动去掉并提示，格式化结果不带 BOM', () => {
  i18n.setLang('zh');
  const r = J.run('\ufeff{"a":1}', 'format');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.bom, true);
  assert.strictEqual(r.text, '{\n  "a": 1\n}');
  assert.match(r.message, /已去掉开头看不见的 BOM 字符/);
  // 中间的 BOM 不是合法空白，指出位置
  const mid = J.run('{"a":\ufeff1}');
  assert.strictEqual(mid.ok, false);
  assert.match(mid.message, /第 1 行第 6 列：这里有一个看不见的 BOM 字符/);
  i18n.setLang('en');
  assert.match(J.run('\ufeff[]', 'check').message, /^Valid JSON \(array, 0 items\)\. Removed the invisible BOM character \(U\+FEFF\) at the start$/);
});

test('JSON：重复的键按解码后的键名查重，提示键名和行号，不同层不算，最多列 5 个', () => {
  i18n.setLang('zh');
  const src = '{\n  "a": 1,\n  "b": {"a": 2},\n  "\\u0061": 3\n}';
  const r = J.run(src, 'check');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.duplicateCount, 1);
  assert.deepStrictEqual(r.duplicates.map((d) => d.key), ['a']);
  assert.match(r.message, /有 1 处重复的键：「a」（第 4 行），已全部原样保留/);
  // 格式化不合并重复键
  assert.strictEqual(J.run('{"k":1,"k":2}', 'minify').text, '{"k":1,"k":2}');
  const many = '{' + Array.from({ length: 8 }, (_, i) => `"x":${i}`).join(',') + '}';
  const m = J.run(many, 'check');
  assert.strictEqual(m.duplicateCount, 7);
  assert.strictEqual(m.duplicates.length, 5);
  assert.match(m.message, /有 7 处重复的键：.*等，已全部原样保留/);
  i18n.setLang('en');
  assert.match(J.run('{"k":1,\n"k":2}', 'check').message, /1 duplicate keys: "k" \(line 2\)\. All are kept as written/);
});

test('JSON：尾逗号指向逗号本身，列按字符计（表情算 1 列），附近原文用 ▶ 标出', () => {
  i18n.setLang('zh');
  const r = J.run('[1,2,]');
  assert.deepStrictEqual([r.line, r.column], [1, 5]);
  assert.match(r.message, /最后一项后面多了一个逗号/);
  assert.strictEqual(r.excerpt, '[1,2▶,]');
  const obj = J.run('{\n  "a": 1,\n}');
  assert.deepStrictEqual([obj.line, obj.column], [2, 9]);
  const emoji = J.run('{"😀😀😀":x}');
  assert.strictEqual(emoji.column, 8);
  assert.strictEqual(J.lineCol('😀a', 3).column, 3);
  // 长行只截取出错处前后各 15 个字符
  const long = J.run('[' + '1,'.repeat(30) + 'x]');
  assert.match(long.excerpt, /^….{15}▶x]$/);
});

test('JSON：常见错误有专门的原因（中英）', () => {
  const cases = [
    ["{'a':1}", /单引号/, /not single quotes/],
    ['{"a":1 // 注释\n}', /不支持注释/, /does not allow comments/],
    ['{"a":\u30001}', /全角空格/, /full-width space/],
    ['{"a"：1}', /中文标点「：」/, /Chinese punctuation mark "："/],
    ['[NaN]', /不支持 NaN/, /does not support NaN/],
    ['[-Infinity]', /不支持 -Infinity/, /does not support -Infinity/],
    ['[01]', /不能以 0 开头/, /cannot start with 0/],
    ['[1.]', /小数点后面需要数字/, /decimal point must be followed/],
    ['[-]', /负号后面需要数字/, /minus sign must be followed/],
    ['{a:1}', /属性名必须用双引号括起来/, /keys must be wrapped in double quotes/],
    ['"a\nb"', /不能直接换行/, /raw line break/],
    ['"a\tb"', /控制字符/, /control characters/],
    ['[1,2', /文本意外结束/, /ended unexpectedly/],
    ['{"a":1} x', /应该已经结束/, /should have ended/],
    ['{"a" 1}', /冒号/, /colon/]
  ];
  cases.forEach(([src, zh, en]) => {
    i18n.setLang('zh');
    const a = J.run(src);
    assert.strictEqual(a.ok, false, src);
    assert.match(a.message, zh, src);
    assert.match(a.message, /附近原文：/, src);
    i18n.setLang('en');
    const b = J.run(src);
    assert.match(b.message, en, src);
    assert.match(b.message, /^Line \d+, column \d+: .*\. Near: /, src);
    assert.ok(!/[\u4e00-\u9fff]/.test(b.message.replace(/Near: .*$/, '')), '英文提示不含中文：' + b.message);
  });
});

test('JSON：缩进可选 2、4、Tab；格式化按原文保留大整数、1e400 和 \\u 转义', () => {
  i18n.setLang('zh');
  const src = '{"a":[1,{"b":2}],"c":{},"d":[]}';
  assert.strictEqual(J.run(src, 'format', 'tab').text, '{\n\t"a": [\n\t\t1,\n\t\t{\n\t\t\t"b": 2\n\t\t}\n\t],\n\t"c": {},\n\t"d": []\n}');
  assert.strictEqual(J.run(src, 'format', 4).text, JSON.stringify(JSON.parse(src), null, 4));
  assert.strictEqual(J.run(src, 'format', 2).text, JSON.stringify(JSON.parse(src), null, 2));
  const big = '{"id":12345678901234567890,"x":1e400,"s":"\\u4e2d","f":1.50}';
  const r = J.run(big, 'minify');
  assert.strictEqual(r.text, big);
  assert.match(r.message, /含超出 JS 精度的数字，已按原文保留/);
  assert.ok(!/超出 JS 精度/.test(J.run('{"id":9007199254740991}', 'check').message));
  assert.strictEqual(J.hasUnsafeNumber('[1e-400]'), true);
  assert.strictEqual(J.hasUnsafeNumber('["12345678901234567890"]'), false);
});

test('JSON：校验器与 JSON.parse 对随机样例结论一致', () => {
  const atoms = ['{', '}', '[', ']', ',', ':', '"a"', '1', '-0.5e2', 'true', 'null', ' ', '\n', '"\\n"', '01', "'x'", 'NaN'];
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let k = 0; k < 3000; k += 1) {
    const s = Array.from({ length: 1 + rnd(8) }, () => atoms[rnd(atoms.length)]).join('');
    let expect = true;
    try { JSON.parse(s); } catch (e) { expect = false; }
    assert.strictEqual(J.validate(s).ok, expect, JSON.stringify(s));
  }
});

test('JSON 页：Tab 缩进按钮、BOM 与重复键提示显示在 note 里', () => {
  i18n.setLang('zh');
  const s = toolPage('json');
  s.input('onInput', '\ufeff{"a":1,"a":2}');
  s.tap('onPickIndent', { n: 'tab' });
  assert.strictEqual(s.inst.data.indent, 'tab');
  s.tap('onFormat');
  assert.strictEqual(s.inst.data.output, '{\n\t"a": 1,\n\t"a": 2\n}');
  assert.match(s.inst.data.note, /BOM/);
  assert.match(s.inst.data.note, /重复的键/);
  s.tap('onPickIndent', { n: '4' });
  assert.strictEqual(s.inst.data.indent, 4);
  s.tap('onPickIndent', { n: 'x' });
  assert.strictEqual(s.inst.data.indent, 2);
  assert.strictEqual(s.inst.data.t.indentTab, '缩进 Tab');
});
