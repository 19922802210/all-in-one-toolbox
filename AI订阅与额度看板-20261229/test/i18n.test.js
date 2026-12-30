// 中英双语检查 / Bilingual checks（规范 v1 第 5 节）
// 字典 key 一致、无空串、占位一致；英文无中文；HTML 的 data-i18n* key 都存在、静态中文都有 key；
// JS 源码（去掉注释、正则、字典文件本身）里不再有直接写给用户的中文字符串；核心逻辑在英文下输出英文。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const I18N = require('../js/i18n.js');
const C = require('../js/core.js');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const CJK = /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/; // 中文字符与全角标点
const { zh, en } = I18N.dict;
// 英文字典里允许出现中文的 key：语言切换按钮在英文界面显示目标语言「中文」
const EN_CJK_ALLOW = ['lang.toggle'];
// 扫描的源码文件（字典文件 js/i18n.js 本身不扫）
const JS_FILES = ['js/app.js', 'js/core.js', 'js/store.js'];
const vars = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',');

test('zh / en 字典 key 完全一致，没有空字符串，{var} 占位一致', () => {
  assert.deepStrictEqual(Object.keys(en).sort(), Object.keys(zh).sort());
  for (const k of Object.keys(zh)) {
    assert.ok(zh[k].trim(), 'zh 空值: ' + k);
    assert.ok(en[k].trim(), 'en 空值: ' + k);
    assert.strictEqual(vars(en[k]), vars(zh[k]), '占位不一致: ' + k);
  }
  // 单复数成对出现
  for (const k of Object.keys(zh)) {
    if (k.endsWith('.one')) assert.ok(zh[k.replace(/\.one$/, '.other')], '缺 .other: ' + k);
    if (k.endsWith('.other')) assert.ok(zh[k.replace(/\.other$/, '.one')], '缺 .one: ' + k);
  }
});

test('en 字典不含中文字符（白名单除外）', () => {
  const bad = Object.keys(en).filter((k) => CJK.test(en[k]) && !EN_CJK_ALLOW.includes(k));
  assert.deepStrictEqual(bad, []);
});

test('演示数据：中英两份条数和字段一致，英文版不含中文，带演示标记', () => {
  assert.strictEqual(I18N.demo.en.length, I18N.demo.zh.length);
  I18N.demo.zh.forEach((z, i) => {
    const e = I18N.demo.en[i];
    assert.deepStrictEqual(Object.keys(e).sort(), Object.keys(z).sort(), '字段不一致 #' + i);
    for (const k of Object.keys(e)) assert.ok(!CJK.test(e[k]), '英文演示数据含中文: ' + e[k]);
    assert.ok(/（演示）$/.test(z.name)); assert.ok(/ \(demo\)$/.test(e.name));
  });
});

// ---- HTML ----
const html = read('index.html');
// 极简 HTML 扫描：返回 [{tag, attrs, text, parent}]，只用于本项目的静态页面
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
    if (tag === 'script') { re.lastIndex = body.indexOf('</script>', re.lastIndex) + 9; continue; }
    if (!VOID.has(tag)) stack.push(node);
  }
  return { texts, elems };
}
const { texts, elems } = scanHtml(html);

test('HTML 的 data-i18n* key 都在字典里，且中文兜底文字与 zh 字典一致', () => {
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
  assert.ok(n > 40, '至少扫到 40 处 data-i18n*，实际 ' + n);
  assert.strictEqual(/<title>([^<]*)<\/title>/.exec(html)[1], zh['app.title']);
});

test('HTML 里所有静态中文文字和属性都有对应的 data-i18n*（或标了 data-i18n-js 由脚本填写）', () => {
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

test('防闪烁：head 脚本在样式表之前设置 <html lang>，存储键与 i18n.js 一致', () => {
  const head = html.slice(0, html.indexOf('</head>'));
  const s = head.indexOf('<script>'), css = head.indexOf('<link rel="stylesheet"');
  assert.ok(s >= 0 && s < css);
  const js = head.slice(s, head.indexOf('</script>'));
  assert.ok(js.includes("'" + I18N.LANG_KEY + "'"));
  assert.ok(/setAttribute\('lang'/.test(js));
});

// ---- JS 源码防漏译 ----
// 简易词法扫描：跳过注释和正则字面量，返回所有字符串字面量（含模板字符串）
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

test('扫描器自检：能抓到插入的中文字符串，忽略注释和正则', () => {
  const sample = "// 注释里的中文\n/* 块注释 */ var re = /（副本\\d*）$/; x = a / b; toast('已保存'); y = \"双引号\"; z = `模板`;";
  assert.deepStrictEqual(chineseStrings(sample).map((x) => x.s), ['已保存', '双引号', '模板']);
});

test('JS 源码里没有直接写给用户的中文字符串（应走 t()）', () => {
  const bad = [];
  for (const f of JS_FILES) for (const x of chineseStrings(read(f))) bad.push(f + ':' + x.line + ' ' + JSON.stringify(x.s));
  assert.deepStrictEqual(bad, []);
});

// ---- 核心逻辑在英文下的输出 ----
test('英文：倒计时单复数、校验与导入错误、副本后缀；中文保持原样', (t) => {
  t.after(() => I18N.setLang('zh', false));
  I18N.setLang('en', false);
  const cd = (d) => C.countdown(d, '2026-12-30').text;
  assert.strictEqual(cd('2026-12-31'), '1 day left');
  assert.strictEqual(cd('2027-01-02'), '3 days left');
  assert.strictEqual(cd('2026-12-30'), 'Due today');
  assert.strictEqual(cd('2026-12-29'), 'Expired 1 day ago');
  assert.strictEqual(cd('2026-12-25'), 'Expired 5 days ago');
  assert.strictEqual(cd(''), 'No due date');
  const errs = C.normalize({ name: '', used: -1, total: {}, category: 'x', cycle: 'w', expireDate: '2026-13-01', url: 'ftp://a', autoRenew: 'maybe' }).errors;
  assert.ok(errs.length >= 7);
  errs.forEach((e) => assert.ok(!CJK.test(e), e));
  assert.ok(errs.includes('Name is required'));
  assert.ok(errs.includes('Used must be zero or a positive number'));
  assert.strictEqual(C.normalize(null).errors[0], 'Item is not an object');
  for (const bad of ['', '{x', '{}', JSON.stringify(Array(C.MAX_IMPORT_ITEMS + 1).fill({}))]) {
    const e = C.parseImport(bad).error; assert.ok(e && !CJK.test(e), e);
  }
  assert.strictEqual(C.catLabel('free'), 'Free quota'); assert.strictEqual(C.cycleLabel('year'), 'Yearly');
  assert.strictEqual(C.catLabel('custom'), 'custom', '未知值原样显示');
  const a = C.normalize({ name: 'Alpha' }).item;
  const d1 = C.duplicate(a, [a]), d2 = C.duplicate(d1, [a, d1]);
  assert.deepStrictEqual([d1.name, d2.name], ['Alpha (copy)', 'Alpha (copy 2)']);
  I18N.setLang('zh', false);
  assert.strictEqual(C.countdown('2027-01-02', '2026-12-30').text, '还剩 3 天');
  assert.strictEqual(C.catLabel('free'), '免费额度');
  assert.strictEqual(C.duplicate(d1, [a, d1]).name, 'Alpha（副本）', '英文副本后缀在中文下也能识别并替换');
});

test('t() 变量替换、缺失 key 回退、tn() 单复数', () => {
  I18N.setLang('en', false);
  assert.strictEqual(I18N.t('stats.soon', { n: 2 }), 'Due within 30 days (2)');
  assert.strictEqual(I18N.t('no.such.key'), 'no.such.key');
  assert.strictEqual(I18N.tn('toast.exported', 1), 'Exported 1 card');
  assert.strictEqual(I18N.tn('toast.exported', 4), 'Exported 4 cards');
  I18N.setLang('zh', false);
  assert.strictEqual(I18N.tn('toast.exported', 4), '已导出 4 张');
});
