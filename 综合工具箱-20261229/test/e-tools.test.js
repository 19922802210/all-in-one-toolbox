// 2026-12 第二轮：对照网页版个人工具集第一轮修复项，找出小程序版同样存在的工具问题（编号见 docs/review-2026-12.md「第二轮」）
const test = require('node:test');
const assert = require('node:assert');
const C = require('../pages/tools/case/logic');
const W = require('../pages/tools/wordcount/logic');
const X = require('../pages/tools/textlines/logic');
const B = require('../pages/tools/base64/logic');
const b64 = require('../utils/base64');
const J = require('../pages/tools/json/logic');
const T = require('../pages/tools/timestamp/logic');
const Q = require('../pages/tools/qrcode/logic');

// 让 new RegExp('\\p{..}', 'u') 抛错，模拟不支持 Unicode 属性转义的旧引擎，再重新加载模块
function withoutUnicodeProps(modPath) {
  const Real = RegExp;
  const Fake = function (src, flags) {
    if (String(src).includes('\\p{')) throw new SyntaxError('Invalid regular expression');
    return new Real(src, flags);
  };
  Fake.prototype = Real.prototype;
  global.RegExp = Fake;
  try {
    delete require.cache[require.resolve(modPath)];
    return require(modPath);
  } finally {
    global.RegExp = Real;
    delete require.cache[require.resolve(modPath)];
  }
}

// ---------- 大小写 ----------
test('大小写：中文和带重音字母不丢；XMLHttpRequest、HTML5Parser、v2API 拆对；点号等符号也是分隔符', () => {
  assert.strictEqual(C.convert('示例 公司 name', 'camel').text, '示例公司Name');
  assert.strictEqual(C.convert('示例 公司 name', 'snake').text, '示例_公司_name');
  assert.strictEqual(C.convert('XMLHttpRequest', 'snake').text, 'xml_http_request');
  assert.strictEqual(C.convert('HTML5Parser', 'snake').text, 'html5_parser');
  assert.strictEqual(C.convert('v2API', 'snake').text, 'v2_api');
  assert.strictEqual(C.convert('hello.world/foo', 'kebab').text, 'hello-world-foo');
  assert.strictEqual(C.convert('ÉcoleNormale supérieure', 'snake').text, 'école_normale_supérieure');
  assert.strictEqual(C.convert('get user name', 'pascal').text, 'GetUserName');
  assert.strictEqual(C.convert('élan vital', 'title').text, 'Élan Vital');
  assert.strictEqual(C.convert("don't stop", 'title').text, "Don't Stop");
  assert.match(C.convert('!!! ###', 'camel').message, /没有可转换的字母或数字/);
  assert.strictEqual(C.convert('!!!', 'upper').text, '!!!');
});

test('大小写：引擎不支持 \\p{...} 时用兜底规则，常见输入结果一样', () => {
  const C2 = withoutUnicodeProps('../pages/tools/case/logic');
  ['示例 公司 name', 'XMLHttpRequest', 'HTML5Parser', 'v2API', 'ÉcoleNormale supérieure', 'hello.world', 'Привет мир', '𠮷野家 shop'].forEach((s) => {
    ['camel', 'pascal', 'snake', 'kebab', 'title'].forEach((m) => assert.strictEqual(C2.convert(s, m).text, C.convert(s, m).text, `${s} ${m}`));
  });
});

// ---------- 字数统计 ----------
test('字数统计：组合表情、国旗、肤色、组合重音、按键表情都算 1 个字；末尾换行不多算一行；给出 UTF-8 字节', () => {
  assert.strictEqual(W.count('👨‍👩‍👧').chars, 1);
  assert.strictEqual(W.count('🇨🇳🇺🇸').chars, 2);
  assert.strictEqual(W.count('👍🏽').chars, 1);
  assert.strictEqual(W.count('e\u0301').chars, 1);
  assert.strictEqual(W.count('1\ufe0f\u20e3').chars, 1);
  assert.strictEqual(W.count('🏴\udb40\udc67\udb40\udc62\udb40\udc65\udb40\udc6e\udb40\udc67\udb40\udc7f').chars, 1);
  assert.strictEqual(W.count('你好abc').chars, 5);
  assert.strictEqual(W.count('a\r\nb').chars, 3);
  assert.strictEqual(W.count('a\n').lines, 1);
  assert.strictEqual(W.count('a\n\n').lines, 2);
  assert.strictEqual(W.count('你好a😀').bytes, 3 + 3 + 1 + 4);
  assert.strictEqual(W.count('café naïve').words, 2);
  assert.strictEqual(W.count('𠮷𰀀').cjk, 2); // 扩展 B、扩展 G
  // 和 Intl.Segmenter（Node 有）结论一致
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    const seg = new Intl.Segmenter('zh', { granularity: 'grapheme' });
    ['👨‍👩‍👧‍👦 家庭', '🇯🇵🇰🇷', '👩🏻‍💻 程序员', 'Zalgo z\u0351\u0352\u0353', '中文，标点！', 'a\r\nb\nc'].forEach((s) => {
      assert.strictEqual(W.count(s).chars, [...seg.segment(s)].length, s);
    });
  }
});

test('字数统计：引擎不支持 \\p{M} 时兜底，常见组合重音仍按 1 个字', () => {
  const W2 = withoutUnicodeProps('../pages/tools/wordcount/logic');
  assert.strictEqual(W2.count('e\u0301').chars, 1);
  assert.strictEqual(W2.count('👨‍👩‍👧').chars, 1);
});

// ---------- 去重排序 ----------
test('去重排序：末尾换行不算一行；数字按大小排序', () => {
  const r = X.process('a\nb\n', {});
  assert.deepStrictEqual([r.before, r.after, r.text], [2, 2, 'a\nb']);
  assert.strictEqual(X.process('第10条\n第2条\n第1条', { sort: 'asc' }).text, '第1条\n第2条\n第10条');
  assert.strictEqual(X.process('a\n\n', {}).before, 2); // 只去掉末尾一个换行
});

// ---------- Base64 ----------
test('Base64：URL 安全写法可解码也可编码；缺填充、data: 前缀可解；错误原因细分；二进制按十六进制显示', () => {
  const s = '张三?>>😀';
  const std = B.run(s, 'encode').text;
  const url = B.run(s, 'encodeUrl').text;
  assert.ok(/[+/]/.test(std) || std.endsWith('='), std);
  assert.ok(!/[+/=]/.test(url), url);
  assert.strictEqual(url, Buffer.from(s).toString('base64url'));
  assert.strictEqual(B.run(url, 'decode').text, s);
  assert.strictEqual(B.run('5L2g5aW9', 'decode').note, '共 6 字节，按 UTF-8 解码');
  assert.strictEqual(B.run('YQ', 'decode').text, 'a');
  assert.strictEqual(B.run('data:text/plain;base64,5L2g5aW9', 'decode').text, '你好');
  assert.match(B.run('ab!c', 'decode').message, /不允许的字符「!」（第 3 个字符）/);
  assert.match(B.run('TWFu=', 'decode').message, /4 的倍数/);
  assert.match(B.run('TQ=x', 'decode').message, /= 只能出现在末尾/);
  assert.match(B.run('A', 'decode').message, /除以 4 余 1/);
  assert.match(B.run('a+b-', 'decode').message, /混在了一起/);
  const bin = B.run(Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString('base64'), 'decode');
  assert.deepStrictEqual([bin.ok, bin.binary, bin.text], [true, true, '89 50 4e 47']);
  assert.match(bin.note, /十六进制.*共 4 字节/);
  const big = B.run(Buffer.alloc(5000, 0xff).toString('base64'), 'decode');
  assert.match(big.note, /只显示前 4096 字节/);
  // 工具库：decode 仍对非 UTF-8 抛 E_BASE64（图标等调用方不受影响），不成对代理按 U+FFFD 编码
  assert.throws(() => b64.decode('/w=='), { code: 'E_BASE64' });
  assert.strictEqual(b64.encode('\ud800'), Buffer.from('\ufffd').toString('base64'));
});

// ---------- JSON ----------
test('JSON：开头 BOM 自动去掉并提示', () => {
  const r = J.run('\ufeff{"a":1}', 'minify');
  assert.strictEqual(r.text, '{"a":1}');
  assert.match(r.message, /BOM/);
});

test('JSON：重复的键原样保留并提示键名和行号', () => {
  const r = J.run('{\n"a": 1,\n"b": {"x":1, "x":2},\n"a": 3\n}', 'format');
  assert.ok(r.ok);
  assert.strictEqual((r.text.match(/"a"/g) || []).length, 2);
  assert.match(r.message, /2 处重复的键：「x」（第 3 行）、「a」（第 4 行）/);
  // \u0061 与 a 是同一个键
  assert.match(J.run('{"a":1,"\\u0061":2}', 'check').message, /1 处重复的键/);
  assert.ok(!/重复/.test(J.run('{"a":{"a":1}}', 'check').message), '不同层的同名键不算重复');
});

test('JSON：错误位置与原因（尾逗号指向逗号、单引号、注释、前导 0、NaN、全角标点、未加引号的键），列按字符计', () => {
  const cases = [
    ['[1,2,]', 1, 5, /多了一个逗号/],
    ['{"a":1,\n}', 1, 7, /多了一个逗号/],
    ["{'a':1}", 1, 2, /单引号/],
    ['{"a":1} // 注释', 1, 9, /不支持注释/],
    ['[01]', 1, 2, /不能以 0 开头/],
    ['[NaN]', 1, 2, /不支持 NaN/],
    ['[-Infinity]', 1, 2, /不支持 -Infinity/],
    ['{"a"：1}', 1, 5, /中文标点「：」/],
    ['{"a":1,\u3000"b":2}', 1, 8, /全角空格/],
    ['{a:1}', 1, 2, /属性名必须用双引号/],
    ['["😀", x]', 1, 7, /意外的字符「x」/],
    ['[1.]', 1, 3, /小数点后面需要数字/]
  ];
  cases.forEach(([src, line, column, re]) => {
    const r = J.run(src);
    assert.strictEqual(r.ok, false, src);
    assert.deepStrictEqual([r.line, r.column], [line, column], src);
    assert.match(r.message, re, src);
  });
  assert.strictEqual(J.run('[1,2,]').excerpt, '[1,2▶,]');
  assert.match(J.run('{"name":"张三","age":12,"x":}').message, /附近原文：…/);
});

test('JSON：Tab 缩进；10 万个数字的数组校验在 1 秒内（原来每个数字复制一遍剩余文本）', () => {
  assert.strictEqual(J.run('{"a":[1]}', 'format', 'tab').text, '{\n\t"a": [\n\t\t1\n\t]\n}');
  const big = '[' + Array.from({ length: 100000 }, (_, i) => i * 1.5).join(',') + ']';
  const t0 = Date.now();
  assert.strictEqual(J.validate(big).ok, true);
  assert.ok(Date.now() - t0 < 1000, `${Date.now() - t0}ms`);
});

// ---------- 时间戳 ----------
test('时间戳：微秒、纳秒向下取整，不经过浮点（.999 不进位）；负数向更早取整', () => {
  assert.strictEqual(T.parseTimestamp('1700000000123999').ms, 1700000000123);
  assert.strictEqual(T.parseTimestamp('1700000000123999999').ms, 1700000000123);
  assert.strictEqual(T.parseTimestamp('1.001').ms, 1001);
  assert.strictEqual(T.parseTimestamp('-1700000000123456').ms, -1700000000124);
  assert.strictEqual(T.parseTimestamp('-0.0001').ms, -1);
  assert.strictEqual(T.parseTimestamp('-0').ms, 0);
});

test('时间戳：本工具输出的 ISO 时间贴回去能解析；支持毫秒、Z、+08:00、+0800', () => {
  const ms = 1798504200123;
  const iso = T.formatUtc(ms);
  assert.deepStrictEqual(T.parseDateTime(iso), { ok: true, ms, zone: 'UTC' });
  assert.strictEqual(T.parseDateTime('2026-12-29T08:30:00.123+08:00').ms, ms);
  assert.strictEqual(T.parseDateTime('2026-12-29 08:30:00.123+0800').zone, 'UTC+08:00');
  assert.strictEqual(T.parseDateTime('2026-12-28T19:30:00.123456789-05:00').ms, ms);
  assert.strictEqual(T.parseDateTime('2026-12-29 03:04:05.5').ms, new Date(2026, 11, 29, 3, 4, 5, 500).getTime());
  assert.strictEqual(T.parseDateTime('2026-12-29').zone, '本机时区');
  assert.strictEqual(T.parseDateTime('2026-02-30T00:00:00Z').ok, false);
  assert.strictEqual(T.parseDateTime('2026-01-01T24:00:00Z').ok, false);
  assert.match(T.parseDateTime('2026-01-01T00:00:00+15:00').message, /时区/);
});

// ---------- 二维码 ----------
test('二维码：容量按字节预检（四个纠错等级的边界）；残缺表情不吞掉后面的字', () => {
  ['L', 'M', 'Q', 'H'].forEach((lv) => {
    assert.strictEqual(Q.makeMatrix('a'.repeat(Q.CAPACITY[lv]), lv).ok, true, lv);
    assert.match(Q.makeMatrix('a'.repeat(Q.CAPACITY[lv] + 1), lv).message, new RegExp(`约 ${Q.CAPACITY[lv] + 1} 字节`));
  });
  assert.strictEqual(Q.fixSurrogates('\ud800X'), '\ufffdX');
  assert.strictEqual(Q.fixSurrogates('a\udc00'), 'a\ufffd');
  assert.strictEqual(Q.fixSurrogates('😀'), '😀');
  const r = Q.makeMatrix('\ud800X');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.bytes, 4); // U+FFFD 3 字节 + X
});

// ---------- L15 页面层 ----------
test('L15 工具页：存储写满时打开页面提示「最近使用没能保存」，页面照常可用', () => {
  const store = new Map();
  const toasts = [];
  global.getApp = () => ({ globalData: { theme: 'light' }, themeListeners: [], refreshTheme: () => 'light' });
  global.wx = {
    getStorageSync: (k) => (store.has(k) ? JSON.parse(store.get(k)) : ''),
    setStorageSync: () => { throw new Error('exceed storage max size'); },
    removeStorageSync: (k) => store.delete(k), getStorageInfoSync: () => ({ keys: [...store.keys()] }),
    setNavigationBarColor() {}, setBackgroundColor() {}, setBackgroundTextStyle() {}, onAppHide() {}, offAppHide() {},
    showToast: (o) => toasts.push(o.title)
  };
  let def;
  global.Page = (d) => { def = d; };
  try {
    ['../pages/tools/json/index', '../utils/page', '../utils/storage'].forEach((m) => delete require.cache[require.resolve(m)]);
    require('../pages/tools/json/index');
    const inst = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)), setData(p) { Object.assign(this.data, p); }, selectComponent: () => null });
    inst.onLoad();
    assert.match(toasts[0], /存储空间不足，最近使用没能保存/);
    inst.onInput({ detail: { value: '{"a":1}' } });
    inst.onFormat();
    assert.strictEqual(inst.data.output, '{\n  "a": 1\n}');
  } finally {
    delete global.Page; delete global.getApp; delete global.wx;
    ['../pages/tools/json/index', '../utils/page', '../utils/storage'].forEach((m) => delete require.cache[require.resolve(m)]);
  }
});
