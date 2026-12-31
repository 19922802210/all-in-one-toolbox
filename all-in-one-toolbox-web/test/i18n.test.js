// 中英双语检查 / Bilingual checks(规范 v1 第 5 节)
// 字典 key 一致、无空串、占位一致;英文无中文;HTML 的 data-i18n* key 都存在、静态中文都有 key;
// JS 源码(boot、core、ui 三个脚本块,去掉注释和正则;字典块与二维码库不扫)里不再有直接写给用户的中文字符串;
// 核心逻辑在英文下输出英文;core 不加载字典也能独立运行。
const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const { TOOLS: C, I18N, html, block } = require('./helper');

const CJK = /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/; // 中文字符与全角标点
const { zh, en } = I18N.dict;
// 英文字典里允许出现中文的 key:语言切换按钮在英文界面显示目标语言「中文」
const EN_CJK_ALLOW = ['lang.toggle'];
// 扫描的脚本块(i18n 字典本身、第三方 qrlib 不扫)
const JS_BLOCKS = ['boot', 'core', 'ui'];
const vars = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',');

test('zh / en 字典 key 完全一致,没有空字符串,{var} 占位一致', () => {
  assert.deepStrictEqual(Object.keys(en).sort(), Object.keys(zh).sort());
  for (const k of Object.keys(zh)) {
    assert.ok(zh[k].trim(), 'zh 空值: ' + k);
    assert.ok(en[k].trim(), 'en 空值: ' + k);
    assert.strictEqual(vars(en[k]), vars(zh[k]), '占位不一致: ' + k);
  }
  for (const k of Object.keys(zh)) {
    if (k.endsWith('.one')) assert.ok(zh[k.replace(/\.one$/, '.other')], '缺 .other: ' + k);
    if (k.endsWith('.other')) assert.ok(zh[k.replace(/\.other$/, '.one')], '缺 .one: ' + k);
  }
});

test('en 字典不含中文字符(白名单除外)', () => {
  const bad = Object.keys(en).filter((k) => CJK.test(en[k]) && !EN_CJK_ALLOW.includes(k));
  assert.deepStrictEqual(bad, []);
});

test('11 个工具名、全部单位名称与结果写法都有中英文', () => {
  for (const id of ['timestamp', 'json', 'wordcount', 'textlines', 'textcase', 'url', 'base64', 'password', 'daterange', 'unit', 'qrcode']) assert.ok(zh['tool.' + id] && en['tool.' + id], id);
  for (const cat of Object.keys(C.unit.UNITS)) {
    assert.ok(zh['unit.cat.' + cat] && en['unit.cat.' + cat], cat);
    for (const u of Object.keys(C.unit.UNITS[cat].units)) {
      assert.ok(zh['unit.n.' + u] && en['unit.n.' + u], 'unit.n.' + u);
      assert.ok(zh['unit.s.' + u] && en['unit.s.' + u], 'unit.s.' + u);
    }
  }
  // 单位符号保持不变:英文名称里带符号,结果里用符号
  assert.strictEqual(en['unit.n.km'], 'Kilometer (km)'); assert.strictEqual(en['unit.s.km'], 'km');
  assert.strictEqual(en['unit.n.m'], 'Meter (m)'); assert.strictEqual(en['unit.s.C'], '°C');
});

test('示例输入:英文示例不含中文,且都是假数据', () => {
  for (const k of Object.keys(en).filter((k) => /\.(sample|ph)$/.test(k))) assert.ok(!CJK.test(en[k]), k);
  assert.match(en['json.sample'], /"Zhang San"/); assert.match(en['json.sample'], /"Example Co\."/);
  assert.doesNotThrow(() => JSON.parse(en['json.sample'])); assert.doesNotThrow(() => JSON.parse(zh['json.sample']));
});

// ---- HTML ----
// 极简 HTML 扫描:返回 {texts:[{text,parent}], elems:[{tag,attrs}]},只用于本项目的静态页面;script/style 内容跳过
function scanHtml(src) {
  const body = src.slice(src.indexOf('<body'));
  const VOID = new Set(['input', 'meta', 'link', 'br', 'img', 'hr']);
  const stack = [], texts = [], elems = [];
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z0-9]+)((?:\s+[^\s=>]+(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>|([^<]+)/g;
  let m;
  while ((m = re.exec(body))) {
    if (m[0].startsWith('<!--')) continue;
    if (m[4] !== undefined) { if (m[4].trim()) texts.push({ text: m[4].trim(), parent: stack[stack.length - 1] }); continue; }
    const tag = m[2].toLowerCase();
    if (m[1]) { while (stack.length && stack.pop().tag !== tag); continue; }
    const attrs = {};
    for (const a of m[3].matchAll(/([^\s=>]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) attrs[a[1]] = a[2] ?? a[3] ?? a[4] ?? '';
    const node = { tag, attrs }; elems.push(node);
    if (tag === 'script' || tag === 'style') { re.lastIndex = body.indexOf('</' + tag + '>', re.lastIndex) + tag.length + 3; continue; }
    if (!VOID.has(tag)) stack.push(node);
  }
  return { texts, elems };
}
const { texts, elems } = scanHtml(html);

test('HTML 的 data-i18n* key 都在字典里,且中文兜底文字与 zh 字典一致', () => {
  let n = 0;
  for (const e of elems) for (const a of ['data-i18n', 'data-i18n-ph', 'data-i18n-title', 'data-i18n-aria']) {
    if (!(a in e.attrs)) continue;
    n++;
    const k = e.attrs[a];
    assert.ok(k in zh, '字典缺 key: ' + k);
    const target = { 'data-i18n-ph': 'placeholder', 'data-i18n-title': 'title', 'data-i18n-aria': 'aria-label' }[a];
    if (target) assert.strictEqual(e.attrs[target], zh[k], a + ' 兜底与字典不一致: ' + k);
  }
  for (const x of texts) if (x.parent && x.parent.attrs['data-i18n']) assert.strictEqual(x.text, zh[x.parent.attrs['data-i18n']], '文字兜底与字典不一致: ' + x.text);
  assert.ok(n >= 5, '至少扫到 5 处 data-i18n*,实际 ' + n);
  assert.strictEqual(/<title>([^<]*)<\/title>/.exec(html)[1], zh['app.title']);
});

test('HTML 里所有静态中文文字和属性都有对应的 data-i18n*(或标了 data-i18n-js 由脚本填写)', () => {
  const bad = [];
  for (const x of texts) {
    if (!CJK.test(x.text)) continue;
    const p = x.parent || { attrs: {} };
    if (!('data-i18n' in p.attrs) && !('data-i18n-js' in p.attrs)) bad.push(x.text);
  }
  for (const e of elems) for (const [attr, key] of [['placeholder', 'data-i18n-ph'], ['title', 'data-i18n-title'], ['aria-label', 'data-i18n-aria']]) {
    if (e.attrs[attr] && CJK.test(e.attrs[attr]) && !(key in e.attrs) && !('data-i18n-js' in e.attrs)) bad.push(e.tag + '[' + attr + ']=' + e.attrs[attr]);
  }
  assert.deepStrictEqual(bad, []);
});

test('防闪烁:boot 脚本在样式表之前设置 <html lang>,存储键与字典一致;语言按钮在主题按钮旁', () => {
  const head = html.slice(0, html.indexOf('</head>'));
  assert.ok(head.indexOf('<script id="boot">') >= 0 && head.indexOf('<script id="boot">') < head.indexOf('<style>'));
  const js = block('boot');
  assert.ok(js.includes("'" + I18N.LANG_KEY + "'"));
  assert.ok(/setAttribute\('lang'/.test(js));
  assert.match(html, /<button id="theme"[^>]*>[^<]*<\/button>\s*<button id="lang"[^>]*data-i18n="lang\.toggle"[^>]*data-i18n-aria="lang\.toggleAria"/);
});

// ---- JS 源码防漏译 ----
// 简易词法扫描:跳过注释和正则字面量,返回所有字符串字面量(含模板字符串)
function stringLiterals(src) {
  const out = []; let i = 0, prev = '';
  const REGEX_PREV = /^(?:[(,=:[!&|?{};+\-*%<>~^]|return|typeof|case|in|of|new|delete|void|throw|)$/;
  while (i < src.length) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { i = src.indexOf('\n', i); if (i < 0) break; continue; }
    if (c === '/' && d === '*') { i = src.indexOf('*/', i + 2) + 2; continue; }
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1, s = '';
      while (j < src.length && src[j] !== c) { if (src[j] === '\\') { s += src[j + 1]; j += 2; } else s += src[j++]; }
      out.push({ s, line: src.slice(0, i).split('\n').length }); i = j + 1; prev = 'str'; continue;
    }
    if (c === '/' && REGEX_PREV.test(prev)) {
      let j = i + 1, cls = false;
      while (j < src.length && (cls || src[j] !== '/')) { if (src[j] === '\\') j++; else if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; j++; }
      i = j + 1; while (/[a-z]/i.test(src[i])) i++; prev = 're'; continue;
    }
    if (/\s/.test(c)) { i++; continue; }
    if (/[\w$]/.test(c)) { let j = i; while (j < src.length && /[\w$]/.test(src[j])) j++; prev = src.slice(i, j); i = j; continue; }
    prev = c; i++;
  }
  return out;
}
const chineseStrings = (src) => stringLiterals(src).filter((x) => CJK.test(x.s));

test('扫描器自检:能抓到插入的中文字符串,忽略注释和正则', () => {
  const sample = "// 注释里的中文\n/* 块注释 */ var re = /[\\u4e00-\\u9fff]|中/u; x = a / b; toast('已复制'); y = \"双引号\"; z = `模板`;";
  assert.deepStrictEqual(chineseStrings(sample).map((x) => x.s), ['已复制', '双引号', '模板']);
});

test('JS 源码里没有直接写给用户的中文字符串(应走 t())', () => {
  const bad = [];
  for (const id of JS_BLOCKS) for (const x of chineseStrings(block(id))) bad.push(id + ':' + x.line + ' ' + JSON.stringify(x.s));
  assert.deepStrictEqual(bad, []);
});

// ---- 核心逻辑在英文下的输出 ----
test('英文:core 的错误信息与结果文字(JSON、Base64、日期、时间戳、单位、二维码)都是英文', (t) => {
  t.after(() => I18N.setLang('zh', false));
  I18N.setLang('en', false);
  const errs = [
    C.json.run({ input: '{"a":1,}' }).error, C.json.run({ input: "{'a':1}" }).error, C.json.run({ input: '[1,' }).error,
    C.json.run({ input: '{"a" 1}' }).error, C.json.run({ input: '"\\x"' }).error, C.json.run({ input: '' }).error,
    C.json.run({ input: '['.repeat(3000) + ']'.repeat(3000) }).error,
    C.base64.run({ input: 'TWFu=', mode: 'decode' }).error, C.base64.run({ input: 'TW*u', mode: 'decode' }).error, C.base64.run({ input: 'T', mode: 'decode' }).error, C.base64.run({ input: 'TW=u', mode: 'decode' }).error,
    C.daterange.run({ start: '2026-02-30', end: '2026-03-01' }).error, C.daterange.addDays('2026-01-01', 1e12).error, C.daterange.addDays('2026-01-01', 1.5).error,
    C.timestamp.run({ input: 'abc' }).error, C.timestamp.run({ input: '2026-02-29' }).error, C.timestamp.run({ input: '9'.repeat(40) }).error, C.timestamp.run({ input: '' }).error,
    C.url.run({ input: 'abc%zz', mode: 'decode' }).error, C.url.run({ input: '\ud800', mode: 'encode' }).error,
    C.unit.run({ category: 'temp', value: -500, from: 'C', to: 'K' }).error, C.unit.run({ category: 'length', value: 'x', from: 'm', to: 'km' }).error,
    C.qrcode.run({ input: 'a'.repeat(2332), level: 'M' }).error, C.password.run({ length: 3, lower: true }, () => 0).error,
    C.textcase.run({ input: '!!!', mode: 'snake' }).error, C.wordcount.run({ input: '' }).error, C.textlines.run({ input: '' }).error
  ];
  errs.forEach((e) => { assert.ok(e, '应有错误'); assert.ok(!CJK.test(e), e); assert.ok(!/^[a-z]+\.[\w.]+$/.test(e), '不应是裸 key: ' + e); });
  assert.strictEqual(errs[0], 'Invalid JSON (line 1, column 7): Trailing comma at the end of an object');
  assert.match(errs[7], /multiple of 4/);
  assert.match(errs[18], /at character 4, "%zz": % must be followed by two hex digits/);
  assert.match(errs[20], /Below absolute zero/);
  assert.match(errs[22], /2332 bytes.*2331-byte limit for level M/);
  const outs = [
    C.json.run({ input: '{"a":1,\n"a":12345678901234567890}', mode: 'check' }), C.timestamp.run({ input: '1700000000123456' }), C.timestamp.run({ input: '2026-12-29T08:30:00+08:00' }),
    C.wordcount.run({ input: 'hello world\n' }), C.textlines.run({ input: 'b\na\nb', dedupe: true }), C.base64.run({ input: 'TWFu', mode: 'decode' }), C.base64.run({ input: 'iVBORw0KGgo=', mode: 'decode' }),
    C.daterange.run({ start: '2026-12-31', end: '2026-12-01', inclusive: true, add: '1' }), C.unit.run({ category: 'length', value: 1, from: 'km', to: 'm' }),
    C.qrcode.run({ input: 'hello' }), C.password.run({ length: 16, lower: true }, () => 0)
  ];
  outs.forEach((r) => { assert.ok(r.ok); for (const s of [r.text, r.note || '', r.summary || '']) assert.ok(!CJK.test(s), s); });
  assert.match(outs[0].text, /^Valid JSON$/); assert.match(outs[0].note, /Duplicate keys "a" \(line 2\).*precision: 1/);
  assert.match(outs[1].text, /^Detected as microseconds \(16-digit integer part\)\nLocal time \(UTC[+-]\d\d:\d\d\): /);
  assert.match(outs[2].text, /^Parsed as UTC\+08:00\nSeconds: \d+\nMilliseconds: \d+/);
  assert.match(outs[3].text, /English words: 2\nDigits \(0-9\): 0\nLines: 1/);
  assert.strictEqual(outs[7].text, 'Total: 31 days (both ends included); the end date is before the start date\nThat is 0 yr 1 mo 0 d\nWeekdays (Mon-Fri): 23 days\nStart date +1 day = 2027-01-01');
  assert.match(outs[7].note, /Public holidays and make-up working days aren't taken into account/);
  assert.strictEqual(outs[8].text, '1 km = 1000 m');
  assert.strictEqual(C.unit.run({ category: 'temp', value: 100, from: 'C', to: 'F' }).text, '100 °C = 212 °F');
  assert.strictEqual(outs[9].text, 'Version 1 (21×21 modules), error correction M, 5 bytes');
  assert.strictEqual(C.daterange.run({ start: '2026-01-01', end: '2026-01-02' }).text.split('\n')[0], 'Difference: 1 day');
  // 切回中文,原文案不变
  I18N.setLang('zh', false);
  assert.strictEqual(C.unit.run({ category: 'length', value: 1, from: 'km', to: 'm' }).text, '1 千米 = 1000 米');
  assert.match(C.json.run({ input: '{"a":1,}' }).error, /第 1 行,第 7 列\):对象末尾多了逗号/);
});

test('core 不加载字典也能独立运行:计算结果不变,文案退回 key', () => {
  const ctx = vm.createContext({});
  vm.runInContext(block('qrlib'), ctx);
  vm.runInContext(block('core'), ctx);
  const T = vm.runInContext('TOOLS', ctx);
  assert.strictEqual(T.unit.run({ category: 'length', value: 1, from: 'km', to: 'm' }).value, 1000);
  assert.strictEqual(T.json.run({ input: '{"a":1}', mode: 'minify' }).text, '{"a":1}');
  assert.strictEqual(T.json.run({ input: '' }).error, 'json.empty');
  assert.strictEqual(T.base64.run({ input: 'Man' }).text, 'TWFu');
});

test('t() 变量替换、缺失 key 回退、tn() 单复数', () => {
  I18N.setLang('en', false);
  assert.strictEqual(I18N.t('state.loading', { n: 60000 }), 'Processing… (60000 characters)');
  assert.strictEqual(I18N.t('no.such.key'), 'no.such.key');
  assert.strictEqual(I18N.tn('dr.diff', 1), 'Difference: 1 day');
  assert.strictEqual(I18N.tn('dr.diff', 4), 'Difference: 4 days');
  I18N.setLang('zh', false);
  assert.strictEqual(I18N.tn('dr.diff', 4), '相差 4 天');
  assert.strictEqual(I18N.getLang(), 'zh', 'vm 里没有 window 时默认中文');
});
