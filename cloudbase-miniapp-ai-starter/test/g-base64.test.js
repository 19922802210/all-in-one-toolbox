// 第三轮 S2-6 Base64：URL 安全写法、错误原因细分、二进制按十六进制显示（中英两套文案）
const test = require('node:test');
const assert = require('node:assert');
const i18n = require('../utils/i18n');
const b64 = require('../utils/base64');
const B = require('../pages/tools/base64/logic');
const { toolPage } = require('./helpers');

test.afterEach(() => i18n.setLang('zh'));

const SAMPLES = ['', 'a', 'ab', 'abc', '你好，世界', '张三😀abc', '\u{20000}生僻', '>>>???~~~', 'x'.repeat(1000)];

test('Base64：URL 安全编码与 Node base64url 一致，解码同时认两种写法、可省略 =', () => {
  SAMPLES.forEach((s) => {
    const buf = Buffer.from(s, 'utf8');
    assert.strictEqual(b64.encode(s), buf.toString('base64'), s);
    assert.strictEqual(b64.encode(s, { urlSafe: true }), buf.toString('base64url'), s);
    if (!s) return;
    assert.strictEqual(B.run(s, 'encodeUrl').text, buf.toString('base64url'));
    assert.strictEqual(B.run(buf.toString('base64url'), 'decode').text, s);
    assert.strictEqual(B.run(buf.toString('base64').replace(/=+$/, ''), 'decode').text, s);
  });
  // 随机字节：两种写法解出相同字节
  for (let k = 0; k < 200; k += 1) {
    const bytes = Buffer.from(Array.from({ length: k % 37 }, (_, i) => (i * 97 + k * 31) % 256));
    assert.deepStrictEqual(b64.decodeBytes(bytes.toString('base64url')), [...bytes]);
    assert.deepStrictEqual(b64.decodeBytes(bytes.toString('base64')), [...bytes]);
  }
});

test('Base64：自动去掉 data:...;base64, 前缀，允许换行和空格', () => {
  assert.strictEqual(B.run('data:text/plain;base64,5L2g5aW9', 'decode').text, '你好');
  assert.strictEqual(B.run('  5L2g\r\n 5aW9 \n', 'decode').text, '你好');
});

test('Base64：错误按原因细分（中英）', () => {
  const cases = [
    ['5L2g$5aW9', 'base64BadChar', /不允许的字符「\$」（第 5 个字符）/, /contains "\$", which is not allowed in Base64 \(character 5\)/],
    ['5L2g😀', 'base64BadChar', /「😀」（第 5 个字符）/, /"😀"/],
    ['ab+/cd-_', 'base64Mixed', /混在了一起/, /mixes the standard alphabet/],
    ['ab=c', 'base64PadPos', /= 只能出现在末尾/, /= can only appear at the end/],
    ['abc===', 'base64PadPos', /= 只能出现在末尾/, /at most twice/],
    ['abcde=', 'base64PadLen', /4 的倍数/, /multiple of 4/],
    ['abcde', 'base64Len', /除以 4 余 1/, /remainder of 1/]
  ];
  cases.forEach(([src, key, zh, en]) => {
    i18n.setLang('zh');
    const a = B.run(src, 'decode');
    assert.strictEqual(a.ok, false, src);
    assert.strictEqual(a.reasonKey, key, src);
    assert.match(a.message, /^解码失败：/);
    assert.match(a.message, zh, src);
    i18n.setLang('en');
    const b = B.run(src, 'decode');
    assert.match(b.message, /^Decoding failed: /);
    assert.match(b.message, en, src);
  });
});

test('Base64：解出二进制时按十六进制显示并注明字节数，超过 4096 字节只显示前面', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff]);
  const r = B.run(png.toString('base64'), 'decode');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.binary, true);
  assert.strictEqual(r.text, '89 50 4e 47 0d 0a 1a 0a 00 ff');
  assert.match(r.note, /不是 UTF-8 文字.*十六进制.*共 10 字节$/);
  const big = Buffer.alloc(5000, 0xff);
  const rb = B.run(big.toString('base64'), 'decode');
  assert.strictEqual(rb.text.split(' ').length, B.HEX_LIMIT + 1); // 4096 个字节加一个省略号
  assert.match(rb.text, / …$/);
  assert.match(rb.note, /共 5000 字节，只显示前 4096 字节$/);
  i18n.setLang('en');
  assert.match(B.run('/w==', 'decode').note, /^The result is not UTF-8 text .* shown as hex\. Byte count: 1$/);
  // 文字结果也注明字节数
  i18n.setLang('zh');
  assert.strictEqual(B.run('5L2g5aW9', 'decode').note, '共 6 字节，按 UTF-8 解码');
});

test('utils/base64：decode 遇到非 UTF-8 仍抛 E_BASE64（图标等调用方不受影响），reason 说明原因', () => {
  assert.throws(() => b64.decode('/w=='), (e) => e.code === 'E_BASE64' && e.reasonKey === 'base64NotUtf8' && /UTF-8/.test(e.reason));
  assert.throws(() => b64.decode('a'), (e) => e.code === 'E_BASE64' && e.reasonKey === 'base64Len');
  assert.strictEqual(b64.decode('5L2g5aW9'), '你好');
});

test('Base64 页：URL 安全编码按钮、二进制说明、清空', () => {
  const s = toolPage('base64');
  s.input('onInput', '>>>???');
  s.tap('onEncodeUrl');
  assert.strictEqual(s.inst.data.output, 'Pj4-Pz8_');
  s.tap('onUseOutput');
  s.tap('onDecode');
  assert.strictEqual(s.inst.data.output, '>>>???');
  assert.match(s.inst.data.note, /共 6 字节/);
  s.input('onInput', '/w==');
  s.tap('onDecode');
  assert.strictEqual(s.inst.data.output, 'ff');
  assert.match(s.inst.data.note, /十六进制/);
  s.input('onInput', 'ab=c');
  s.tap('onDecode');
  assert.match(s.inst.data.error, /= 只能出现在末尾/);
  assert.strictEqual(s.inst.data.note, '');
  s.tap('onClear');
  assert.deepStrictEqual([s.inst.data.input, s.inst.data.output, s.inst.data.note], ['', '', '']);
  assert.strictEqual(s.inst.data.t.encodeUrl, '编码（URL 安全）');
});
