// 2026-12 评审补充测试:每类问题至少一条回归用例(问题编号见 docs/review-2026-12.md)
const test = require('node:test');
const assert = require('node:assert');
const { TOOLS: T } = require('./helper');

test('时间戳 T1-T4:微秒/纳秒识别、负数、手动单位、2038 年以后', () => {
  const us = T.timestamp.run({ input: '1700000000123456' });
  assert.strictEqual(us.unit, 'us'); assert.strictEqual(us.ms, 1700000000123); assert.strictEqual(us.subNs, 456000);
  assert.match(us.text, /2023-11-14T22:13:20\.123456Z/);
  const ns = T.timestamp.run({ input: '1700000000123456789' }); // 19 位,超出 Number 精度
  assert.strictEqual(ns.unit, 'ns'); assert.strictEqual(ns.ms, 1700000000123);
  assert.match(ns.text, /22:13:20\.123456789Z/);
  assert.strictEqual(T.timestamp.run({ input: '1700000000123' }).unit, 'ms');
  assert.strictEqual(T.timestamp.run({ input: '1700000000' }).unit, 's');
  // 负数:向下取整,-1 微秒在 1970 之前
  assert.match(T.timestamp.run({ input: '-1' }).text, /1969-12-31T23:59:59\.000Z/);
  const negUs = T.timestamp.run({ input: '-1', unit: 'us' });
  assert.strictEqual(negUs.ms, -1); assert.strictEqual(negUs.subNs, 999000);
  assert.match(negUs.text, /1969-12-31T23:59:59\.999999Z/);
  // 手动单位覆盖自动识别
  assert.strictEqual(T.timestamp.run({ input: '1700000000', unit: 'ms' }).ms, 1700000000);
  // 2038 年问题:32 位秒溢出点之后照常
  assert.match(T.timestamp.run({ input: '2147483648' }).text, /2038-01-19T03:14:08\.000Z/);
  assert.match(T.timestamp.run({ input: '4102444800' }).text, /2100-01-01T00:00:00\.000Z/);
  assert.match(T.timestamp.run({ input: '1700000000.5' }).text, /22:13:20\.500Z/);
  assert.strictEqual(T.timestamp.run({ input: '9'.repeat(25) }).ok, false);
});

test('时间戳 T5-T6:时区显示、ISO 回填、非法日期', () => {
  const r = T.timestamp.run({ input: '0' });
  assert.match(r.text, /本地时间\(UTC[+-]\d{2}:\d{2}\)/);
  // 输出的 ISO 可以原样贴回解析
  const iso = T.timestamp.run({ input: '2026-12-29T00:30:00.000Z' });
  assert.ok(iso.ok); assert.strictEqual(iso.ms, Date.UTC(2026, 11, 29, 0, 30));
  assert.strictEqual(T.timestamp.run({ input: '2026-12-29T08:30:00+08:00' }).ms, Date.UTC(2026, 11, 29, 0, 30));
  assert.strictEqual(T.timestamp.run({ input: '2026-12-29T08:30:00+0800' }).ms, Date.UTC(2026, 11, 29, 0, 30));
  assert.strictEqual(T.timestamp.run({ input: '2026/12/29 08:30' }).ms, new Date(2026, 11, 29, 8, 30).getTime());
  assert.match(T.timestamp.run({ input: '2026-12-29T00:30:00.123456789Z' }).text, /纳秒:1798504200123456789/);
  for (const bad of ['2026-02-29', '2026-13-01', '2026-12-29 24:00', '2026-12-29 08:60', '2026-12-29T00:00:00+15:00', '29/12/2026']) {
    assert.strictEqual(T.timestamp.run({ input: bad }).ok, false, bad);
  }
  assert.ok(T.timestamp.run({ input: '2024-02-29' }).ok);
});

test('JSON J1:大整数、1e400、-0、转义原样保留', () => {
  const src = '{"id":12345678901234567890,"x":1e400,"z":-0,"f":1.50,"u":"\\u4e2d"}';
  const r = T.json.run({ input: src, mode: 'minify' });
  assert.strictEqual(r.text, src);
  assert.strictEqual(r.bigs, 2); assert.match(r.note, /超出 JavaScript 精度/);
  assert.match(T.json.run({ input: src }).text, /"id": 12345678901234567890,/);
  assert.match(T.json.run({ input: src }).text, /"x": 1e400,/);
});

test('JSON J2-J3:重复键提示、BOM', () => {
  const d = T.json.run({ input: '{"a":1,\n"a":2}' });
  assert.ok(d.ok); assert.strictEqual(d.dups, 1);
  assert.strictEqual(d.text, '{\n  "a": 1,\n  "a": 2\n}');
  assert.match(d.note, /重复键 "a"\(第 2 行\)/);
  const b = T.json.run({ input: '\uFEFF{"a":1}', mode: 'minify' });
  assert.ok(b.ok); assert.strictEqual(b.text, '{"a":1}'); assert.match(b.note, /BOM/);
});

test('JSON J4:错误位置与中文原因', () => {
  const pos = (s) => { const r = T.json.run({ input: s }); assert.strictEqual(r.ok, false, s); return [r.line, r.col, r.error]; };
  assert.deepStrictEqual(pos('[1,2,]').slice(0, 2), [1, 5]);
  assert.match(pos('[1,2,]')[2], /数组末尾多了逗号/);
  assert.deepStrictEqual(pos('{\n  "a": 1,\n}').slice(0, 2), [2, 9]);
  assert.match(pos("{'a':1}")[2], /双引号/);
  assert.match(pos('{"a":01}')[2], /前导 0/);
  assert.match(pos('[NaN]')[2], /NaN/);
  assert.match(pos('// x\n{}')[2], /注释/);
  assert.match(pos('{"a":1}\u3000')[2], /全角空格/);
  assert.match(pos('"abc')[2], /缺少结束引号/);
  assert.deepStrictEqual(pos('{"张三😀":1,}').slice(0, 2), [1, 9]); // 列按字符计,emoji 算 1 列
  const r = T.json.run({ input: '{"a":1,}' });
  assert.strictEqual(r.detail, '{"a":1,}\n      ^');
  assert.match(T.json.run({ input: '['.repeat(3000) + ']'.repeat(3000) }).error, /嵌套/);
});

test('JSON J5-J6:缩进选项与大文本耗时', () => {
  const src = '{"a":[1,{"b":2}],"c":{}}';
  assert.strictEqual(T.json.run({ input: src, indent: '4' }).text, '{\n    "a": [\n        1,\n        {\n            "b": 2\n        }\n    ],\n    "c": {}\n}');
  assert.strictEqual(T.json.run({ input: src, indent: 'tab' }).text.split('\n')[1], '\t"a": [');
  const rows = []; for (let i = 0; i < 40000; i++) rows.push({ id: i, name: '张三' + i, v: [i, i / 3, null, true] });
  const big = JSON.stringify(rows); // 约 2MB
  const t0 = Date.now(); const r = T.json.run({ input: big }); const ms = Date.now() - t0;
  assert.ok(r.ok); assert.strictEqual(JSON.stringify(JSON.parse(r.text)), big);
  assert.ok(ms < 2000, '2MB JSON 格式化耗时 ' + ms + 'ms');
});

test('字数 W1-W3:emoji 字素簇、扩展汉字、末尾换行、空白', () => {
  const c = T.wordcount.count('𠮷 café naïve 👨‍👩‍👧 🇨🇳 e\u0301');
  assert.strictEqual(c.total, 18); assert.strictEqual(c.han, 1); assert.strictEqual(c.words, 3);
  assert.strictEqual(T.wordcount.count('a\n').lines, 1);
  assert.strictEqual(T.wordcount.count('a\n\n').lines, 2);
  assert.strictEqual(T.wordcount.count('a\r\nb').lines, 2);
  const ws = T.wordcount.count(' \t\u3000\u00a0');
  assert.strictEqual(ws.total, 4); assert.strictEqual(ws.nospace, 0);
  assert.strictEqual(T.wordcount.count('张三😀').bytes, 10);
  assert.ok(T.wordcount.run({ input: '   ' }).ok); // 纯空白也能统计
});

test('去重排序 L1-L4:忽略大小写、自然序、只含空白的行、末尾换行', () => {
  const r = T.textlines.run({ input: 'B\nb\n a \n  \n第10条\n第2条\n张三\n李四\n', dedupe: true, ignoreCase: true, dropEmpty: true, trim: true, sort: 'asc' });
  assert.deepStrictEqual(Array.from(r.lines), ['第2条', '第10条', '李四', '张三', 'a', 'B']);
  assert.strictEqual(r.before, 8);
  assert.strictEqual(T.textlines.run({ input: 'a\n  \nb', dropEmpty: true }).text, 'a\nb');
  assert.strictEqual(T.textlines.run({ input: 'a\nA', dedupe: true }).text, 'a\nA');
  assert.strictEqual(T.textlines.run({ input: 'a\n', dedupe: false }).before, 1);
});

test('大小写 C1-C2:缩写、数字、中文不丢失', () => {
  const m = (s, mode) => T.textcase.run({ input: s, mode }).text;
  assert.strictEqual(m('XMLHttpRequest', 'snake'), 'xml_http_request');
  assert.strictEqual(m('getHTTPResponseCode', 'kebab'), 'get-http-response-code');
  assert.strictEqual(m('HTML5Parser', 'camel'), 'html5Parser');
  assert.strictEqual(m('v2API', 'snake'), 'v2_api');
  assert.strictEqual(m('user_id2', 'camel'), 'userId2');
  assert.strictEqual(m('hello-world.foo bar', 'pascal'), 'HelloWorldFooBar');
  assert.strictEqual(m('示例 公司 name', 'snake'), '示例_公司_name');
  assert.strictEqual(m('élan vital', 'title'), 'Élan Vital');
  assert.strictEqual(T.textcase.run({ input: '---', mode: 'snake' }).ok, false);
});

test('URL U1-U3:+ 作空格、encodeURI、畸形 % 定位', () => {
  assert.strictEqual(T.url.run({ input: 'a+b%20c', mode: 'decode' }).text, 'a b c');
  assert.strictEqual(T.url.run({ input: 'a+b', mode: 'decode', plusSpace: false }).text, 'a+b');
  assert.strictEqual(T.url.run({ input: '1%2B1', mode: 'decode' }).text, '1+1');
  assert.strictEqual(T.url.run({ input: 'https://例子.com/a b?q=张三&x=1#h', mode: 'encodeURI' }).text,
    'https://%E4%BE%8B%E5%AD%90.com/a%20b?q=%E5%BC%A0%E4%B8%89&x=1#h');
  assert.match(T.url.run({ input: 'abc%zz', mode: 'decode' }).error, /第 4 个字符处 "%zz",% 后应为两位十六进制/);
  assert.match(T.url.run({ input: '张三%E4%BA', mode: 'decode' }).error, /第 3 个字符处.*不是合法的 UTF-8/);
  assert.match(T.url.run({ input: '\ud800', mode: 'encode' }).error, /编码失败/);
});

test('Base64 B1-B4:URL 安全编码、填充校验、data 前缀、二进制、不成对代理', () => {
  const b = (input, mode) => T.base64.run({ input, mode });
  assert.strictEqual(b('??>', 'encode').text, 'Pz8+');
  assert.strictEqual(b('??>', 'encodeUrl').text, 'Pz8-');
  assert.strictEqual(b('Ma', 'encodeUrl').text, 'TWE');
  assert.strictEqual(b('TWE', 'decode').text, 'Ma');
  assert.strictEqual(b('TWE=', 'decode').text, 'Ma');
  assert.match(b('TWFu=', 'decode').error, /4 的倍数/);
  assert.match(b('TW=u', 'decode').error, /末尾/);
  assert.match(b('TW*u', 'decode').error, /非法字符 "\*"/);
  assert.match(b('T', 'decode').error, /长度不正确/);
  assert.strictEqual(b('data:text/plain;base64,5byg5LiJ', 'decode').text, '张三');
  assert.strictEqual(b('5byg\n5LiJ', 'decode').text, '张三');
  const bin = b('iVBORw0KGgo=', 'decode'); // PNG 文件头
  assert.ok(bin.ok); assert.strictEqual(bin.binary, true); assert.strictEqual(bin.text, '89 50 4e 47 0d 0a 1a 0a');
  assert.strictEqual(b('a\ud800', 'encode').text, 'Ye+/vQ=='); // 不成对代理按 U+FFFD
});

test('随机密码 P1-P3:排除易混字符、长度校验、熵提示、分布无明显偏差', () => {
  let seed = 11;
  const rand = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
  for (let i = 0; i < 30; i++) {
    const r = T.password.run({ length: '32', lower: true, upper: true, digit: true, symbol: true, excludeSimilar: true }, rand);
    assert.ok(!/[Il1O0o]/.test(r.text), r.text);
    assert.strictEqual(r.text.length, 32);
  }
  for (const bad of ['12.5', '', 'abc', '3', '65']) assert.strictEqual(T.password.run({ length: bad, lower: true }, rand).ok, false, bad);
  assert.match(T.password.run({ length: 16, lower: true }, rand).note, /约 75 位熵/);
  assert.strictEqual(T.password.run({ length: 16, lower: true }).ok, false); // 未提供随机源
  // 页面里的 rand 必须是 crypto.getRandomValues + 拒绝采样
  const { html } = require('./helper');
  assert.match(html, /crypto\.getRandomValues\(a\); \} while \(a\[0\] >= lim\)/);
});

test('日期间隔 D1-D4:含结束日按整月、工作日、反向、范围', () => {
  const inc = T.daterange.diff('2026-01-01', '2026-01-31', true);
  assert.strictEqual(inc.days, 31); assert.strictEqual(inc.months, 1); assert.strictEqual(inc.remDays, 0);
  const yr = T.daterange.diff('2026-01-01', '2026-12-31', true);
  assert.strictEqual(yr.years, 1); assert.strictEqual(yr.months, 0); assert.strictEqual(yr.remDays, 0);
  assert.strictEqual(T.daterange.diff('2024-02-01', '2024-02-29', true).months, 1); // 闰年 2 月整月
  assert.strictEqual(T.daterange.diff('2026-01-01', '2026-01-31').remDays, 30);
  // 工作日:2026-12-28(周一) 到 2027-01-04(周一),不含结束日为 5 天
  assert.strictEqual(T.daterange.diff('2026-12-28', '2027-01-04').workdays, 5);
  assert.strictEqual(T.daterange.diff('2026-12-28', '2027-01-04', true).workdays, 6);
  assert.strictEqual(T.daterange.diff('2026-12-26', '2026-12-28').workdays, 0); // 周六到周一
  const rev = T.daterange.diff('2026-12-31', '2026-12-01', true);
  assert.strictEqual(rev.days, -31); assert.strictEqual(rev.months, 1);
  const txt = T.daterange.run({ start: '2026-12-31', end: '2026-12-01', inclusive: true });
  assert.match(txt.text, /共 31 天\(含首尾两天\),结束日期早于开始日期/);
  assert.match(txt.note, /未扣除法定节假日/);
  assert.match(T.daterange.addDays('2026-01-01', 1e12).error, /超出/);
  assert.strictEqual(T.daterange.addDays('2026-01-01', ' 3 ').date, '2026-01-04');
  assert.strictEqual(T.daterange.diff('0001-01-01', '0001-03-01').days, 59);
  assert.strictEqual(T.daterange.diff('2100-02-29', '2100-03-01').ok, false); // 2100 不是闰年
});

test('单位换算 N1-N2:绝对零度、负数、-0、有效位', () => {
  const u = (category, value, from, to) => T.unit.run({ category, value, from, to });
  assert.match(u('temp', -500, 'C', 'K').error, /绝对零度/);
  assert.match(u('temp', -1, 'K', 'C').error, /绝对零度/);
  assert.match(u('temp', -460, 'F', 'C').error, /绝对零度/);
  assert.strictEqual(u('temp', 0, 'K', 'F').value, -459.67);
  assert.strictEqual(u('temp', -40, 'C', 'F').value, -40);
  assert.strictEqual(u('temp', 37, 'C', 'F').value, 98.6); // 非线性:不是 37 * 1.8
  assert.strictEqual(u('length', -3, 'km', 'm').value, -3000);
  assert.ok(Object.is(u('length', '-0', 'm', 'cm').value, 0));
  assert.strictEqual(u('length', 1, 'mi', 'km').value, 1.609344);
  assert.strictEqual(u('length', '1e3', 'm', 'km').value, 1);
});

test('二维码 Q1-Q2:容量边界提示、中文字节数、不成对代理', () => {
  const ok = T.qrcode.run({ input: 'a'.repeat(2331), level: 'M' });
  assert.ok(ok.ok); assert.strictEqual(ok.version, 40);
  const over = T.qrcode.run({ input: 'a'.repeat(2332), level: 'M' });
  assert.match(over.error, /内容 2332 字节.*M 级容错的最大容量 2331 字节/);
  assert.match(T.qrcode.run({ input: '张'.repeat(425), level: 'H' }).error, /1275 字节.*1273/);
  assert.ok(T.qrcode.run({ input: '张'.repeat(424), level: 'H' }).ok);
  for (const l of ['L', 'M', 'Q', 'H']) assert.ok(T.qrcode.run({ input: 'x'.repeat(T.qrcode.QR_MAX[l]), level: l }).ok, l);
  const lone = T.qrcode.run({ input: 'x\ud800y', level: 'M' });
  assert.ok(lone.ok); assert.strictEqual(lone.bytes, 5);
  assert.strictEqual(T.qrcode.run({ input: '示例公司 张三' }).text, '版本 2(25×25 模块),容错 M,内容 19 字节');
});
