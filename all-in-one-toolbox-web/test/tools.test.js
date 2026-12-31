// 11 个工具的纯函数测试(从 index.html 的 core 脚本提取)
const test = require('node:test');
const assert = require('node:assert');
const { TOOLS: T, html } = require('./helper');

test('时间戳:秒、毫秒、日期文本、非法输入', () => {
  const a = T.timestamp.run({ input: '0' });
  assert.ok(a.ok); assert.strictEqual(a.ms, 0);
  assert.match(a.text, /1970-01-01T00:00:00\.000Z/);
  assert.strictEqual(T.timestamp.run({ input: '1700000000000' }).ms, 1700000000000);
  assert.strictEqual(T.timestamp.run({ input: '1700000000' }).ms, 1700000000000);
  const b = T.timestamp.run({ input: '2026-12-29 08:30:00' });
  assert.ok(b.ok);
  assert.strictEqual(b.ms, new Date(2026, 11, 29, 8, 30, 0).getTime());
  assert.strictEqual(T.timestamp.run({ input: '2026-02-30' }).ok, false);
  assert.strictEqual(T.timestamp.run({ input: 'abc' }).ok, false);
  assert.strictEqual(T.timestamp.run({ input: '  ' }).ok, false);
});

test('JSON:格式化、压缩、校验、错误位置', () => {
  const src = '{"姓名":"张三","公司":"示例公司"}';
  assert.strictEqual(T.json.run({ input: src, mode: 'format' }).text, '{\n  "姓名": "张三",\n  "公司": "示例公司"\n}');
  assert.strictEqual(T.json.run({ input: '{ "a" : 1 }', mode: 'minify' }).text, '{"a":1}');
  assert.strictEqual(T.json.run({ input: '[1]', mode: 'check' }).text, 'JSON 合法');
  const bad = T.json.run({ input: '{\n  "a": 1,\n  "b": }', mode: 'format' });
  assert.strictEqual(bad.ok, false);
  assert.match(bad.error, /第 3 行/);
  assert.match(bad.error, /第 3 行,第 8 列/);
  assert.match(T.json.run({ input: '{"a":1,}' }).error, /第 1 行,第 7 列/); // 指向多余的逗号本身
  assert.match(T.json.run({ input: '[1, 2' }).error, /第 1 行/);
  assert.strictEqual(T.json.run({ input: '{"a":[1,{"b":null}],"c":"\\u4e2d"}', mode: 'check' }).ok, true);
  assert.strictEqual(T.json.run({ input: '' }).ok, false);
});

test('字数统计:中英混合', () => {
  const c = T.wordcount.count('张三 hello world 123\n李四');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(c)), { total: 21, nospace: 17, han: 4, words: 2, digits: 3, lines: 2, bytes: 29 });
  assert.strictEqual(T.wordcount.run({ input: '' }).ok, false);
  assert.strictEqual(T.wordcount.count('😀a').total, 2);
});

test('去重排序:去重、排序、去空行、保序', () => {
  const r = T.textlines.run({ input: 'b\n a\nb\n\na', dedupe: true, dropEmpty: true, trim: true, sort: 'asc' });
  assert.strictEqual(r.text, 'a\nb'); assert.strictEqual(r.before, 5); assert.strictEqual(r.after, 2);
  assert.strictEqual(T.textlines.run({ input: 'b\na\nb', dedupe: true, sort: 'none' }).text, 'b\na');
  assert.strictEqual(T.textlines.run({ input: 'a\nc\nb', sort: 'desc' }).text, 'c\nb\na');
  assert.strictEqual(T.textlines.run({ input: 'a\n\na', dedupe: false }).text, 'a\n\na');
  assert.strictEqual(T.textlines.run({ input: 'constructor\nconstructor', dedupe: true }).text, 'constructor');
  assert.strictEqual(T.textlines.run({ input: '' }).ok, false);
});

test('大小写:六种模式', () => {
  const s = 'hello Example company';
  assert.strictEqual(T.textcase.run({ input: s, mode: 'upper' }).text, 'HELLO EXAMPLE COMPANY');
  assert.strictEqual(T.textcase.run({ input: s, mode: 'lower' }).text, 'hello example company');
  assert.strictEqual(T.textcase.run({ input: s, mode: 'title' }).text, 'Hello Example Company');
  assert.strictEqual(T.textcase.run({ input: s, mode: 'camel' }).text, 'helloExampleCompany');
  assert.strictEqual(T.textcase.run({ input: s, mode: 'snake' }).text, 'hello_example_company');
  assert.strictEqual(T.textcase.run({ input: 'helloExampleCompany', mode: 'kebab' }).text, 'hello-example-company');
});

test('URL 编解码:中文与非法序列', () => {
  const e = T.url.run({ input: '示例公司 张三&a=1', mode: 'encode' });
  assert.strictEqual(e.text, '%E7%A4%BA%E4%BE%8B%E5%85%AC%E5%8F%B8%20%E5%BC%A0%E4%B8%89%26a%3D1');
  assert.strictEqual(T.url.run({ input: e.text, mode: 'decode' }).text, '示例公司 张三&a=1');
  assert.strictEqual(T.url.run({ input: '%E4%BA', mode: 'decode' }).ok, false);
});

test('Base64:ASCII、中文、URL 安全、非法', () => {
  assert.strictEqual(T.base64.run({ input: 'Man', mode: 'encode' }).text, 'TWFu');
  assert.strictEqual(T.base64.run({ input: 'Ma', mode: 'encode' }).text, 'TWE=');
  assert.strictEqual(T.base64.run({ input: '张三', mode: 'encode' }).text, '5byg5LiJ');
  assert.strictEqual(T.base64.run({ input: '5byg5LiJ', mode: 'decode' }).text, '张三');
  assert.strictEqual(T.base64.run({ input: '5byg5LiJ5pys', mode: 'decode' }).text, '张三本');
  assert.strictEqual(T.base64.run({ input: '4pyT', mode: 'decode' }).text, '✓');
  assert.strictEqual(T.base64.run({ input: '4py-', mode: 'decode' }).ok, true); // URL 安全字符
  assert.strictEqual(T.base64.run({ input: '!!!', mode: 'decode' }).ok, false);
  assert.strictEqual(T.base64.run({ input: '/w==', mode: 'decode' }).binary, true); // 0xFF 非法 UTF-8,改为十六进制显示
  const round = '你好,示例公司 😀 abc';
  assert.strictEqual(T.base64.run({ input: T.base64.run({ input: round, mode: 'encode' }).text, mode: 'decode' }).text, round);
});

test('随机密码:长度、字符类、每类至少一个、错误', () => {
  let seed = 7;
  const rand = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let i = 0; i < 50; i++) {
    const r = T.password.run({ length: 12, lower: true, upper: true, digit: true, symbol: true }, rand);
    assert.strictEqual(r.text.length, 12);
    assert.match(r.text, /[a-z]/); assert.match(r.text, /[A-Z]/); assert.match(r.text, /[0-9]/); assert.match(r.text, /[^A-Za-z0-9]/);
  }
  assert.match(T.password.run({ length: 8, digit: true }, rand).text, /^[0-9]{8}$/);
  assert.strictEqual(T.password.run({ length: 3, lower: true }, rand).ok, false);
  assert.strictEqual(T.password.run({ length: 65, lower: true }, rand).ok, false);
  assert.strictEqual(T.password.run({ length: 8 }, rand).ok, false);
});

test('日期间隔:天数、年月日、反向、加减、非法', () => {
  const r = T.daterange.diff('2026-01-31', '2026-03-01');
  assert.strictEqual(r.days, 29); assert.strictEqual(r.months, 1); assert.strictEqual(r.remDays, 1);
  assert.strictEqual(T.daterange.diff('2024-02-29', '2025-02-28').days, 365);
  const rev = T.daterange.diff('2026-12-29', '2026-12-01');
  assert.strictEqual(rev.days, -28); assert.strictEqual(rev.sign, -1);
  const y = T.daterange.diff('2000-01-01', '2026-12-29');
  assert.strictEqual(y.years, 26); assert.strictEqual(y.months, 11); assert.strictEqual(y.remDays, 28);
  assert.strictEqual(T.daterange.addDays('2026-12-29', 3).date, '2027-01-01');
  assert.strictEqual(T.daterange.addDays('2026-03-01', -1).date, '2026-02-28');
  assert.strictEqual(T.daterange.diff('2026-02-30', '2026-03-01').ok, false);
  assert.strictEqual(T.daterange.addDays('2026-01-01', 1.5).ok, false);
  assert.match(T.daterange.run({ start: '2026-01-01', end: '2026-01-11', add: '5' }).text, /= 2026-01-06/);
});

test('单位换算:各类别与温度、浮点噪声、非法', () => {
  const u = (category, value, from, to) => T.unit.run({ category, value, from, to });
  assert.strictEqual(u('length', 1, 'km', 'm').value, 1000);
  assert.strictEqual(u('length', 1, 'in', 'cm').value, 2.54);
  assert.strictEqual(u('length', 0.1, 'm', 'mm').value, 100);
  assert.strictEqual(u('weight', 1, 'kg', 'jin').value, 2);
  assert.strictEqual(u('weight', 1, 'lb', 'g').value, 453.59237);
  assert.strictEqual(u('area', 1, 'ha', 'm2').value, 10000);
  assert.strictEqual(u('area', 15, 'mu', 'ha').value, 1);
  assert.strictEqual(u('volume', 1, 'm3', 'L').value, 1000);
  assert.strictEqual(u('temp', 100, 'C', 'F').value, 212);
  assert.strictEqual(u('temp', 32, 'F', 'C').value, 0);
  assert.strictEqual(u('temp', 0, 'C', 'K').value, 273.15);
  assert.strictEqual(u('length', '', 'm', 'cm').ok, false);
  assert.strictEqual(u('length', 'abc', 'm', 'cm').ok, false);
  assert.strictEqual(u('length', 1, 'kg', 'cm').ok, false);
  assert.strictEqual(u('nope', 1, 'm', 'cm').ok, false);
});

test('二维码:矩阵非空、版本随内容增长、中文 UTF-8、错误', () => {
  const a = T.qrcode.run({ input: 'hello', level: 'M' });
  assert.ok(a.ok); assert.strictEqual(a.size, 21); // 版本 1
  assert.strictEqual(a.matrix.length, a.size);
  assert.ok(a.matrix.every((row) => row.length === a.size));
  assert.ok(a.matrix.flat().some(Boolean));
  // 定位图案左上角 7x7 外框为深色
  for (let i = 0; i < 7; i++) assert.ok(a.matrix[0][i] && a.matrix[6][i] && a.matrix[i][0] && a.matrix[i][6]);
  // 中文按 UTF-8 编码:"张三李四" 12 字节,与同长度 ASCII 得到相同版本;若按单字节截断则内容不同
  const zh = T.qrcode.run({ input: '示例公司 张三', level: 'L' });
  assert.ok(zh.ok);
  const zhAscii = T.qrcode.run({ input: 'a'.repeat(16), level: 'L' }); // 示例公司 张三 = 4*3+1+2*3 = 19 字节
  const zhAscii19 = T.qrcode.run({ input: 'a'.repeat(19), level: 'L' });
  assert.strictEqual(zh.size, zhAscii19.size);
  assert.ok(zhAscii.ok);
  assert.ok(T.qrcode.run({ input: 'x'.repeat(200), level: 'M' }).size > a.size);
  assert.strictEqual(T.qrcode.run({ input: '' }).ok, false);
  const big = T.qrcode.run({ input: 'x'.repeat(5000), level: 'H' });
  assert.strictEqual(big.ok, false);
  // 非法级别回落到 M
  assert.ok(T.qrcode.run({ input: 'hello', level: 'Z' }).ok);
});

test('页面结构:含 11 个工具、主题与离线要点', () => {
  for (const id of ['timestamp', 'json', 'wordcount', 'textlines', 'textcase', 'url', 'base64', 'password', 'daterange', 'unit', 'qrcode']) {
    assert.ok(html.includes("id: '" + id + "'"), id);
  }
  assert.ok(html.includes('prefers-color-scheme'));
  assert.ok(html.includes('getRandomValues'));
  assert.ok(html.includes('execCommand'));
  assert.ok(!/https?:\/\/[^\s"']*\.(js|css)/.test(html.replace(/\/\/.*$/gm, '')));
});
