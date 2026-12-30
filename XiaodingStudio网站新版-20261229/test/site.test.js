/* 站点静态检查:i18n 键、无外链、JSON-LD、中文兜底文本一致、无固定宽度超限。 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { zh, en, t } = require('../js/i18n.js');

const root = path.join(__dirname, '..');
const pages = ['index.html', 'about.html'];
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&amp;/g, '&');

test('zh/en 键集合一致且无空值', () => {
  assert.deepStrictEqual(Object.keys(zh).sort(), Object.keys(en).sort());
  for (const k of Object.keys(zh)) {
    assert.ok(zh[k].trim(), 'zh 空: ' + k);
    assert.ok(en[k].trim(), 'en 空: ' + k);
  }
});

test('英文不含中文字符(除语言切换按钮键)', () => {
  for (const k of Object.keys(en)) {
    if (k === 'ctl.langBtn') continue;
    assert.ok(!/[\u4e00-\u9fff]/.test(en[k]), 'en 含中文: ' + k);
  }
});

test('中文不含整句英文遗漏(品牌名与 Fiverr/Concept Work 等除外)', () => {
  const allow = /^(work\.\d\.name|ctl\.langBtn|emailPh)$/;
  for (const k of Object.keys(zh)) {
    if (allow.test(k) || /emailPh|^title\.|^foot\./.test(k)) continue;
    const stripped = zh[k].replace(/Xiaoding Studio|Fiverr|Concept Work|dingshuyi\.com|wanwenjiao\.com|EN|Orbit Coffee/g, '');
    assert.ok(!/[A-Za-z]{4,}/.test(stripped), 'zh 疑似未翻译: ' + k + ' => ' + zh[k]);
  }
});

test('HTML 中 data-i18n 与 data-i18n-attr 键均存在', () => {
  for (const p of pages) {
    const h = read(p);
    for (const m of h.matchAll(/data-i18n="([^"]+)"/g)) assert.ok(m[1] in zh, p + ' 缺键 ' + m[1]);
    for (const m of h.matchAll(/data-i18n-attr="([^"]+)"/g)) {
      m[1].split(';').forEach((pair) => {
        const k = pair.slice(pair.indexOf(':') + 1).trim();
        assert.ok(k in zh, p + ' 缺属性键 ' + k);
      });
    }
  }
});

test('JS 中使用的静态 i18n 键存在', () => {
  const src = read('js/main.js');
  for (const m of src.matchAll(/(?:tr|say)\('([a-zA-Z.]+)'[,)]/g)) assert.ok(m[1] in zh, '缺键 ' + m[1]);
});

test('HTML 内预置中文文本与字典一致(无 JS 兜底)', () => {
  for (const p of pages) {
    const h = read(p);
    for (const m of h.matchAll(/<(\w+)[^>]*\bdata-i18n="([^"]+)"[^>]*>([^<]*)</g)) {
      assert.strictEqual(unesc(m[3]), zh[m[2]], p + ' 兜底不一致 ' + m[2]);
    }
  }
});

test('无外部资源引用(仅允许 schema.org / w3.org 命名空间与占位符)', () => {
  for (const f of [...pages, 'css/style.css', 'js/main.js', 'js/i18n.js']) {
    const s = read(f);
    const urls = s.match(/https?:\/\/[^\s"'<>)]+/g) || [];
    for (const u of urls) assert.ok(/^https?:\/\/(schema\.org|www\.w3\.org)/.test(u), f + ' 外链: ' + u);
    assert.ok(!/<(img|script|link|iframe)[^>]+(src|href)="\/\//.test(s), f + ' 含协议相对外链');
    assert.ok(!/@import|url\(\s*['"]?http/.test(s), f + ' CSS 外部引用');
  }
});

test('JSON-LD 可解析且含 Organization/WebSite,无评分评价字段', () => {
  for (const p of pages) {
    const h = read(p);
    const m = h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(m, p + ' 缺 JSON-LD');
    const j = JSON.parse(m[1]);
    const types = j['@graph'].map((x) => x['@type']);
    assert.ok(types.includes('Organization') && types.includes('WebSite'));
    assert.ok(!/aggregateRating|review|award/i.test(m[1]));
  }
});

test('title/description/OG/Twitter/canonical 齐全', () => {
  for (const p of pages) {
    const h = read(p);
    for (const re of [/<title[^>]*>[^<]+<\/title>/, /<meta name="description"/, /og:title/, /og:description/, /og:url/, /twitter:card/, /rel="canonical"/, /rel="icon"/]) {
      assert.ok(re.test(h), p + ' 缺 ' + re);
    }
  }
});

test('占位符存在,作品标注概念作品,卡片数量 6', () => {
  const h = read('index.html');
  for (const ph of ['{{CONTACT_EMAIL}}', '{{FIVERR_URL}}', '{{SITE_URL}}']) assert.ok(h.includes(ph), ph);
  assert.strictEqual((h.match(/class="card work/g) || []).length, 6);
  assert.strictEqual((h.match(/class="badge"/g) || []).length, 6);
  assert.ok(/概念作品/.test(zh['works.badge']) && /Concept Work/.test(en['works.badge']));
});

test('首页包含必需区块与关于页链接', () => {
  const h = read('index.html');
  for (const id of ['services', 'works', 'process', 'pricing', 'faq', 'contact']) assert.ok(h.includes('id="' + id + '"'), id);
  assert.ok(h.includes('href="about.html"'));
  assert.ok(/<h1>/.test(h));
});

test('CSS 无超限固定宽度(>375px 的 width/min-width 声明)', () => {
  const css = read('css/style.css');
  for (const m of css.matchAll(/(?<![-\w])(?:min-)?width:\s*(\d+)px/g)) assert.ok(Number(m[1]) <= 375, '固定宽度 ' + m[0]);
  assert.ok(/prefers-reduced-motion/.test(css));
});

test('HTML 无内联事件与假按钮(每个 button 有 type)', () => {
  for (const p of pages) {
    const h = read(p);
    assert.ok(!/\sonclick=/.test(h));
    for (const m of h.matchAll(/<button\b[^>]*>/g)) assert.ok(/type="/.test(m[0]), p + ' button 缺 type');
  }
});

test('t() 缺失键回退', () => {
  assert.strictEqual(t('en', 'nope.key'), 'nope.key');
});

test('站内链接目标存在(文件与锚点)', () => {
  for (const p of pages) {
    const h = read(p);
    for (const m of h.matchAll(/\shref="([^"]*)"/g)) {
      const href = m[1];
      if (/^(https?:|mailto:|data:|\{\{)/.test(href)) continue;
      const [file, hash] = href.split('#');
      const target = file || p;
      assert.ok(fs.existsSync(path.join(root, target)), p + ' 链接文件不存在: ' + href);
      if (hash) assert.ok(read(target).includes('id="' + hash + '"'), p + ' 锚点不存在: ' + href);
    }
    for (const m of h.matchAll(/\ssrc="([^"]*)"/g)) {
      assert.ok(fs.existsSync(path.join(root, m[1])), p + ' src 不存在: ' + m[1]);
    }
  }
});

test('占位符仅出现在预期文件(不进入 JS/CSS)', () => {
  const expected = ['index.html', 'about.html', 'robots.txt', 'sitemap.xml'];
  const scan = ['index.html', 'about.html', 'robots.txt', 'sitemap.xml', '_headers', 'css/style.css', 'js/i18n.js', 'js/main.js'];
  for (const f of scan) {
    const has = /\{\{[A-Z_]+\}\}/.test(read(f));
    assert.strictEqual(has, expected.includes(f), f + (has ? ' 不应含占位符' : ' 应含占位符'));
  }
  const known = new Set(['{{SITE_URL}}', '{{CONTACT_EMAIL}}', '{{FIVERR_URL}}']);
  for (const f of expected) for (const m of read(f).matchAll(/\{\{[A-Z_]+\}\}/g)) assert.ok(known.has(m[0]), f + ' 未知占位符 ' + m[0]);
});
