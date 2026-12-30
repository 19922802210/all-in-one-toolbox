// 中英双语检查 / Bilingual checks（规范 v1 第 5 节）
// 字典 key 一致、无空串、占位一致；英文无中文；HTML 的 data-i18n* key 都存在、静态中文都有 key；
// JS 源码（去掉注释、正则、字典文件本身）里不再有直接写给用户的中文字符串；纯逻辑在英文下输出英文。
// HTML 扫描器和 JS 词法扫描器与 AI 看板的 test/i18n.test.js 相同。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const I18N = require('../i18n.js');
const L = require('../lib.js');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const CJK = /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/; // 中文字符与全角标点
const { zh, en } = I18N.dict;
// 英文字典里允许出现中文的 key：语言切换按钮在英文界面显示目标语言「中文」
const EN_CJK_ALLOW = ['lang.toggle'];
// 扫描的源码文件（字典文件 i18n.js 本身不扫）
const JS_FILES = ['app.js', 'lib.js'];
// 白名单：数据里存的内置枚举值（服务类型/作品分类、订单状态）。它们是数据，不是界面文字，显示时经 svcLabel / statusLabel 查字典
const ENUM_ALLOW = new Set([...L.SERVICES, ...L.ORDER_STATUS]);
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

test('每个内置枚举值和模板都有字典条目', () => {
  for (const s of L.SERVICES) assert.notStrictEqual(L.svcLabel(s), undefined);
  for (const d of L.DEFAULT_TEMPLATES) assert.ok(('tpl.title.' + d.id) in zh, '缺模板标题: ' + d.id);
  const svcKeys = Object.keys(zh).filter((k) => k.startsWith('svc.'));
  const stKeys = Object.keys(zh).filter((k) => k.startsWith('status.'));
  assert.strictEqual(svcKeys.length, L.SERVICES.length);
  assert.strictEqual(stKeys.length, L.ORDER_STATUS.length);
  // 中文字典里的显示文字与数据里的中文枚举值一致（中文界面显示不变）
  assert.deepStrictEqual(L.SERVICES.map(L.svcLabel), L.SERVICES);
  assert.deepStrictEqual(L.ORDER_STATUS.map(L.statusLabel), L.ORDER_STATUS);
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
  assert.ok(js.includes("'fk_theme'"), '主题与语言在同一段脚本里');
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

test('JS 源码里没有直接写给用户的中文字符串（应走 t()；内置枚举值除外）', () => {
  const bad = [];
  for (const f of JS_FILES) for (const x of chineseStrings(read(f))) if (!ENUM_ALLOW.has(x.s)) bad.push(f + ':' + x.line + ' ' + JSON.stringify(x.s));
  assert.deepStrictEqual(bad, []);
});

test('防漏译自检：在 app.js 里插入一句中文提示，扫描会失败', () => {
  const src = read('app.js').replace("toast(t('toast.copied'));", "toast('已复制');");
  const hits = chineseStrings(src).filter((x) => !ENUM_ALLOW.has(x.s)).map((x) => x.s);
  assert.deepStrictEqual(hits, ['已复制']);
});

// ---- 纯逻辑在英文下的输出 ----
test('英文：报价提示、备份错误、枚举与模板标题为英文；数据值、英文报价文案和模板正文不变', (t) => {
  t.after(() => I18N.setLang('zh', false));
  const p = L.normalizePrices(null);
  const zhText = L.quoteText(L.calcQuote({ service: '品牌识别', qty: 2, revisions: 4, days: 3, rush: true }, p), p, 'Alex');
  const zhBodies = L.DEFAULT_TEMPLATES.map((d) => d.body);
  I18N.setLang('en', false);
  const warns = [
    ...L.calcQuote({ service: 'Logo', qty: 0, revisions: -1, days: 0 }, p).warnings,
    ...L.calcQuote({ service: 'Logo', qty: 1.5, revisions: 1.5, days: 2.5 }, p).warnings,
    ...L.calcQuote({ service: 'Logo', qty: 1 }, { items: { Logo: { unit: 0 } } }).warnings,
  ];
  assert.strictEqual(warns.length, 7);
  warns.forEach((w) => assert.ok(!CJK.test(w), w));
  assert.ok(warns.includes('Deliverables must be a whole number, rounded up to 2'));
  const gen = () => 'g';
  for (const d of [null, { app: 'x' }, { app: 'freelance-kit', version: 0 }, { app: 'freelance-kit', version: 9, works: [], orders: [] }, { app: 'freelance-kit' }]) {
    const e = L.normalizeBackup(d, gen).error; assert.ok(e && !CJK.test(e), e);
  }
  assert.match(L.normalizeBackup({ app: 'freelance-kit', version: 2, works: [], orders: [] }, gen).error, /newer version \(v2\)/);
  assert.strictEqual(L.svcLabel('品牌识别'), 'Brand identity');
  assert.strictEqual(L.statusLabel('待交付'), 'Ready to deliver');
  assert.strictEqual(L.statusLabel('自定义'), '自定义', '未知值原样显示');
  assert.strictEqual(L.DEFAULT_TEMPLATES.find((d) => d.id === 'review').title, 'Feedback request');
  L.DEFAULT_TEMPLATES.forEach((d) => assert.ok(!CJK.test(d.title), d.title));
  // 发给客户的英文内容不随界面语言变化；数据规范化后仍存中文枚举值（格式不变）
  assert.strictEqual(L.quoteText(L.calcQuote({ service: '品牌识别', qty: 2, revisions: 4, days: 3, rush: true }, p), p, 'Alex'), zhText);
  assert.deepStrictEqual(L.DEFAULT_TEMPLATES.map((d) => d.body), zhBodies);
  assert.strictEqual(L.normalizeOrder({ name: 'A', project: 'P', amount: 1, status: 'bad' }, gen).status, '进行中');
  assert.strictEqual(L.normalizeWork({ title: 'A', cat: 'bad' }, gen).cat, '其他');
  I18N.setLang('zh', false);
  assert.strictEqual(L.DEFAULT_TEMPLATES.find((d) => d.id === 'review').title, '邀请反馈');
  assert.strictEqual(L.svcLabel('品牌识别'), '品牌识别');
});

test('t() 变量替换、缺失 key 回退、tn() 单复数', () => {
  I18N.setLang('en', false);
  assert.strictEqual(I18N.t('quote.base', { n: '300' }), 'Base 300');
  assert.strictEqual(I18N.t('no.such.key'), 'no.such.key');
  assert.strictEqual(I18N.tn('order.overdueBar', 1, { list: 'Alex/P' }), '1 order is overdue: Alex/P');
  assert.strictEqual(I18N.tn('order.overdueBar', 3, { list: 'x' }), '3 orders are overdue: x');
  assert.strictEqual(I18N.tn('imp.works', 2), '2 portfolio items');
  I18N.setLang('zh', false);
  assert.strictEqual(I18N.tn('order.overdueBar', 3, { list: 'x' }), '有 3 个订单已逾期：x');
  assert.strictEqual(I18N.t('tpl.nameLabel'), '客户昵称 {name}', '不传变量时 {name} 原样保留');
});
