/* 站点静态检查:i18n 键、无外链、JSON-LD、中文兜底文本一致、无固定宽度超限。 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { zh, en, t } = require('../js/i18n.js');

const root = path.join(__dirname, '..');
const pages = ['index.html', 'about.html'];
const allPages = [...pages, '404.html'];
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
  for (const p of allPages) {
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
  const keys = [...src.matchAll(/'((?:contact|work|works|modal|ctl|nav)\.[a-zA-Z.]+)'/g)].map((m) => m[1]);
  assert.ok(keys.length >= 5, '应能扫描到 JS 中的键');
  for (const k of keys) assert.ok(k in zh, '缺键 ' + k);
});

test('HTML 内预置中文文本与字典一致(无 JS 兜底)', () => {
  for (const p of allPages) {
    const h = read(p);
    for (const m of h.matchAll(/<(\w+)[^>]*\bdata-i18n="([^"]+)"[^>]*>([^<]*)</g)) {
      assert.strictEqual(unesc(m[3]), zh[m[2]], p + ' 兜底不一致 ' + m[2]);
    }
  }
});

test('无外部资源引用(仅允许 schema.org / w3.org 命名空间与占位符)', () => {
  for (const f of [...allPages, 'css/style.css', 'js/main.js', 'js/i18n.js', 'js/boot.js']) {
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
  for (const p of allPages) {
    const h = read(p);
    assert.ok(!/\sonclick=/.test(h));
    for (const m of h.matchAll(/<button\b[^>]*>/g)) assert.ok(/type="/.test(m[0]), p + ' button 缺 type');
  }
});

test('t() 缺失键回退', () => {
  assert.strictEqual(t('en', 'nope.key'), 'nope.key');
});

test('站内链接目标存在(文件与锚点)', () => {
  for (const p of allPages) {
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
  const scan = ['index.html', 'about.html', '404.html', 'robots.txt', 'sitemap.xml', '_headers', 'css/style.css', 'js/i18n.js', 'js/main.js', 'js/boot.js'];
  for (const f of scan) {
    const has = /\{\{[A-Z_]+\}\}/.test(read(f));
    assert.strictEqual(has, expected.includes(f), f + (has ? ' 不应含占位符' : ' 应含占位符'));
  }
  const known = new Set(['{{SITE_URL}}', '{{CONTACT_EMAIL}}', '{{FIVERR_URL}}']);
  for (const f of expected) for (const m of read(f).matchAll(/\{\{[A-Z_]+\}\}/g)) assert.ok(known.has(m[0]), f + ' 未知占位符 ' + m[0]);
});

/* ---------- 本轮评审补充 ---------- */

const headers = () => read('_headers');
const csp = () => (headers().match(/Content-Security-Policy:\s*(.+)/) || [])[1] || '';
const directive = (name) => {
  const d = csp().split(';').map((x) => x.trim()).find((x) => x.startsWith(name + ' '));
  return d || '';
};

test('CSP:script-src/style-src 不含 unsafe-inline,且页面没有会被 CSP 拦截的内联脚本或样式', () => {
  assert.ok(csp(), '_headers 缺 CSP');
  for (const d of ['script-src', 'style-src']) {
    assert.ok(directive(d), '缺 ' + d);
    assert.ok(!/unsafe-inline|unsafe-eval/.test(directive(d)), d + ' 不应放开内联');
  }
  assert.ok(/object-src 'none'/.test(csp()) && /frame-ancestors 'none'/.test(csp()));
  for (const p of allPages) {
    const h = read(p);
    for (const m of h.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
      const attrs = m[1];
      if (/type="application\/ld\+json"/.test(attrs)) continue; /* 数据块,不执行,不受 script-src 约束 */
      assert.ok(/\ssrc="\/?js\/[\w.-]+\.js"/.test(attrs), p + ' 有内联或非本站脚本: ' + m[0].slice(0, 60));
      assert.strictEqual(m[2].trim(), '', p + ' 外链脚本标签内不应有代码');
    }
    assert.ok(!/<style\b/i.test(h), p + ' 含 <style>,会被 style-src 拦截');
    assert.ok(!/\sstyle="/i.test(h), p + ' 含 style 属性,会被 style-src 拦截');
    assert.ok(!/\son[a-z]+="/i.test(h), p + ' 含内联事件,会被 script-src 拦截');
  }
  /* JS 中也不能通过 setAttribute('style') 或 innerHTML 注入样式 */
  for (const f of ['js/main.js', 'js/i18n.js', 'js/boot.js']) {
    const s = read(f);
    assert.ok(!/setAttribute\(\s*'style'/.test(s) && !/innerHTML\s*=/.test(s), f + ' 含内联样式/HTML 注入');
  }
});

test('脚本顺序:i18n.js 与 boot.js 在 <head> 且在样式表之前,main.js 在 body 末尾', () => {
  for (const p of allPages) {
    const h = read(p);
    const head = h.slice(0, h.indexOf('</head>'));
    const at = (re) => { const m = head.match(re); return m ? m.index : -1; };
    const iI = at(/src="\/?js\/i18n\.js"/), iB = at(/src="\/?js\/boot\.js"/), iC = at(/href="\/?css\/style\.css"/);
    assert.ok(iI > -1 && iB > iI && iC > iB, p + ' 首屏脚本顺序不对');
    assert.ok(h.search(/src="\/?js\/main\.js"/) > h.indexOf('<body'), p + ' main.js 位置');
    assert.ok(/<html lang="zh-CN" class="no-js">/.test(h), p + ' html 不应写死 data-theme');
  }
});

test('reveal 只在 html.reveal-on 下隐藏;无 JS 时隐藏无效控件', () => {
  const css = read('css/style.css');
  for (const m of css.matchAll(/([^{}]+)\{[^}]*opacity:\s*0\s*;/g)) {
    if (/\.reveal\b/.test(m[1])) assert.ok(/\.reveal-on\s+\.reveal/.test(m[1]), '裸 .reveal 隐藏: ' + m[1].trim());
  }
  assert.ok(/\.no-js[^{]*\.tools/.test(css) && /\.no-js[^{]*\.menu-btn/.test(css) && /\.no-js \.nav \{ display: flex/.test(css));
  assert.ok(/\.i18n-wait body \{ visibility: hidden/.test(css));
});

test('作品卡片:<button> 内不嵌块级元素,按钮有可区分的可访问名', () => {
  const h = read('index.html');
  for (const m of h.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)) {
    assert.ok(!/<(div|p|h[1-6]|article|section|ul)\b/.test(m[1]), 'button 内含块级元素');
  }
  for (let n = 1; n <= 6; n++) {
    const b = h.match(new RegExp('<button[^>]*id="wb' + n + '"[^>]*>'));
    assert.ok(b && b[0].includes('aria-labelledby="wb' + n + ' wn' + n + '"'), '卡片 ' + n + ' 按钮名');
    assert.ok(h.includes('id="wn' + n + '"'));
  }
  assert.ok(!/role="img" aria-hidden="true"/.test(h), '装饰图不应同时 role=img 与 aria-hidden');
});

test('语言按钮:可见文字即可访问名,并标注其语言', () => {
  for (const p of pages) {
    const b = read(p).match(/<button[^>]*id="langBtn"[^>]*>/)[0];
    assert.ok(!/aria-label=/.test(b), p + ' 语言按钮不应用与可见文字不符的 aria-label');
    assert.ok(/\slang="en"/.test(b) && /lang:ctl\.langBtnLang/.test(b));
  }
  assert.strictEqual(zh['ctl.langBtnLang'], 'en');
  assert.strictEqual(en['ctl.langBtnLang'], 'zh-CN');
});

test('对比度:文字用色在两套主题下 ≥ 4.5:1', () => {
  const css = read('css/style.css');
  const block = (sel) => {
    const i = css.indexOf(sel + ' {');
    return css.slice(i, css.indexOf('}', i));
  };
  const vars = (b) => Object.fromEntries([...b.matchAll(/--([\w-]+):\s*(#[0-9a-f]{3,6})/gi)].map((m) => [m[1], m[2]]));
  const light = vars(block(':root'));
  const dark = Object.assign({}, light, vars(block(':root[data-theme="dark"]')));
  const hex = (h) => (h.length === 4 ? '#' + [...h.slice(1)].map((c) => c + c).join('') : h);
  const lum = (h) => {
    const c = [1, 3, 5].map((i) => parseInt(hex(h).slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  for (const [name, v] of [['浅色', light], ['深色', dark]]) {
    for (const bg of ['bg', 'bg2', 'card']) {
      for (const fg of ['ink', 'muted', 'accent-text', 'err', 'ok']) {
        assert.ok(ratio(v[fg], v[bg]) >= 4.5, name + ' --' + fg + ' 在 --' + bg + ' 上 ' + ratio(v[fg], v[bg]).toFixed(2));
      }
    }
    assert.ok(ratio(v['accent-ink'], v['accent-text']) >= 4.5, name + ' 按钮文字对比 ' + ratio(v['accent-ink'], v['accent-text']).toFixed(2));
  }
  /* 小字号强调色必须用 --accent-text */
  for (const sel of ['.eyebrow', '.num', '.work .meta small', '.modal-body h4', '.direct a']) {
    const i = css.indexOf(sel + ' {');
    assert.ok(i > -1 && /color: var\(--accent-text\)/.test(css.slice(i, css.indexOf('}', i))), sel);
  }
});

test('SEO:canonical 与 og:url 一致、用无 .html 的地址(Cloudflare Pages 会 308 跳转 .html),与 sitemap、JSON-LD 对应', () => {
  const canon = {};
  for (const p of pages) {
    const h = read(p);
    const c = (h.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
    const og = (h.match(/<meta property="og:url" content="([^"]+)"/) || [])[1];
    assert.ok(c && c === og, p + ' canonical 与 og:url 不一致');
    assert.ok(c.startsWith('{{SITE_URL}}/') && !/\.html$/.test(c), p + ' canonical 应为占位符根地址且不带 .html: ' + c);
    canon[p] = c;
    assert.ok(/og:locale" content="zh_CN"/.test(h) && /og:locale:alternate" content="en_US"/.test(h), p + ' og:locale');
    /* 同一 URL 靠 JS 切换语言,不应声明指向自身的 hreflang 备选 */
    assert.ok(!/hreflang=/.test(h), p + ' 单 URL 双语不应写 hreflang');
    const j = JSON.parse(h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    const page = j['@graph'].find((x) => /Page$/.test(x['@type']));
    assert.ok(page && page.url === c, p + ' JSON-LD 页面节点 url 应等于 canonical');
    const ids = new Set(j['@graph'].map((x) => x['@id']));
    const site = j['@graph'].find((x) => x['@type'] === 'WebSite');
    assert.ok(ids.has(site.publisher['@id']) && ids.has(page.isPartOf['@id']), p + ' JSON-LD @id 引用悬空');
  }
  const locs = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort();
  assert.deepStrictEqual(locs, Object.values(canon).sort());
  assert.ok(/^Sitemap: \{\{SITE_URL\}\}\/sitemap\.xml$/m.test(read('robots.txt')));
  assert.strictEqual((read('robots.txt').match(/\{\{SITE_URL\}\}/g) || []).length, 1, 'robots.txt 注释里不应再含占位符');
});

test('404 页:noindex、不进 sitemap、资源用根路径', () => {
  const h = read('404.html');
  assert.ok(/<meta name="robots" content="noindex">/.test(h));
  assert.ok(!/rel="canonical"/.test(h));
  assert.ok(!read('sitemap.xml').includes('404'));
  for (const m of h.matchAll(/\s(?:src|href)="([^"]+)"/g)) {
    if (/^(data:|#)/.test(m[1])) continue;
    assert.ok(m[1].startsWith('/'), '404 页相对路径在深层 URL 下会失效: ' + m[1]);
  }
});

test('中文文案用全角标点,无半角逗号/冒号/问号/括号/直引号', () => {
  const skip = new Set(['contact.emailPh', 'ctl.langBtn', 'ctl.langBtnLang']);
  for (const [k, v] of Object.entries(zh)) {
    if (skip.has(k)) continue;
    assert.ok(!/[,:?;!()"]/.test(v), 'zh 半角标点: ' + k + ' => ' + v);
  }
  for (const p of allPages) {
    const text = read(p).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');
    assert.ok(!/[\u4e00-\u9fff][,:?;!(]|[,:?;!)][\u4e00-\u9fff]/.test(text), p + ' 正文中文旁有半角标点');
  }
});

test('HTML 兜底(文本与属性)与字典同步:tools/sync-fallback.js 不再产生改动', () => {
  const { sync } = require('../tools/sync-fallback.js');
  for (const p of allPages) assert.strictEqual(sync(read(p)), read(p), p + ' 需运行 node tools/sync-fallback.js');
});

test('文案不夸大、不编造:无评价/获奖/规模/人气暗示,无已知误译', () => {
  const all = Object.values(zh).join('\n') + '\n' + Object.values(en).join('\n');
  const banned = [
    /go public/i, /most common|most popular/i, /^Shown here:/m, /third-party server/i,
    /常见选择|最受欢迎|示例包含|第三方服务器/,
    /testimonial|award|years of experience|\d+\+?\s*(clients|projects|brands)/i,
    /获奖|客户评价|好评|\d+\s*(位|个|家)(客户|品牌|项目)|团队规模|资深/
  ];
  for (const re of banned) assert.ok(!re.test(all), '命中 ' + re);
  /* 价格单位:英文 from 放在金额前 */
  assert.ok(/:root\[lang="en"\] \.price \.amt small \{ order: -1; \}/.test(read('css/style.css')));
  /* 概念作品说明不能暗示已有待授权的真实案例 */
  assert.ok(!/真实案例会在获得授权后/.test(zh['works.note']));
});

test('移动端:导航展开排在工具按钮之后,锚点偏移不小于顶栏高度', () => {
  const css = read('css/style.css');
  const mq = css.slice(css.indexOf('@media (max-width: 820px)'));
  assert.ok(/\.nav \{[^}]*order: 3/.test(mq), '窄屏 .nav 需 order: 3');
  const pad = Number((css.match(/scroll-padding-top:\s*(\d+)px/) || [])[1]);
  const bar = Number((css.match(/\.bar \{[^}]*min-height:\s*(\d+)px/) || [])[1]);
  assert.ok(pad >= bar + 16, 'scroll-padding-top ' + pad + ' 应大于顶栏高度 ' + bar + ' 留出余量');
  assert.ok(/dialog\.modal \{[^}]*width: min\(94vw, 760px\)/.test(css));
  assert.ok(/overflow-wrap: anywhere/.test(css), '长英文单词需可断行');
  for (const m of css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)rem/g)) assert.ok(Number(m[1]) <= 2.4, '超过 2.4rem 的字号应使用 clamp(): ' + m[0]);
});

/* ---------- 第二轮 ---------- */
test('手机顶栏:≤520px 时语言/主题收进菜单,只在菜单展开时显示;404 页无导航,按钮留在顶栏', () => {
  const css = read('css/style.css');
  const i = css.indexOf('@media (max-width: 520px)');
  assert.ok(i > -1, '缺 520px 断点');
  const mq = css.slice(i, css.indexOf('\n}', i));
  assert.ok(/\.nav ~ \.tools \{[^}]*display: none/.test(mq) && /\.nav ~ \.tools \{[^}]*order: 4/.test(mq), '窄屏工具按钮应隐藏并排在导航之后');
  assert.ok(/\.nav\.open ~ \.tools \{ display: flex; \}/.test(mq), '菜单展开时应显示工具按钮');
  for (const p of pages) {
    const h = read(p);
    /* .nav ~ .tools 依赖 DOM 顺序:菜单按钮、导航、工具按钮 */
    assert.ok(h.indexOf('id="menuBtn"') < h.indexOf('id="nav"') && h.indexOf('id="nav"') < h.indexOf('class="tools"'), p + ' 顶栏顺序');
  }
  assert.ok(!/id="nav"/.test(read('404.html')) && /class="tools tools-end"/.test(read('404.html')));
  /* 顶栏单行 60px + 1px 边框,锚点偏移留 15px 余量,不再按两行(88px)预留 */
  const pad = Number(css.match(/scroll-padding-top:\s*(\d+)px/)[1]);
  assert.ok(pad >= 76 && pad <= 84, 'scroll-padding-top ' + pad);
});

test('SVG 着色:呈现属性里不写 var(),改用 class;用到的 class 都有样式', () => {
  const css = read('css/style.css');
  for (const p of allPages) {
    const h = read(p);
    assert.ok(!/\s(fill|stroke|stop-color|color)="var\(/.test(h), p + ' 呈现属性含 var()');
    for (const m of h.matchAll(/class="([^"]*)"/g)) {
      for (const c of m[1].split(/\s+/)) if (/^[fs]-/.test(c)) assert.ok(new RegExp('\\.' + c + ' \\{ (fill|stroke): var\\(--').test(css), '缺样式 .' + c);
    }
  }
});

function pngSize(buf) {
  assert.strictEqual(buf.slice(0, 8).toString('hex'), '89504e470d0a1a0a', '不是 PNG');
  assert.strictEqual(buf.slice(12, 16).toString(), 'IHDR');
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

test('og:image:本地 PNG 存在、1200×630、≤150KB,元数据齐全且用占位符地址', () => {
  const buf = fs.readFileSync(path.join(root, 'assets/og.png'));
  assert.deepStrictEqual(pngSize(buf), [1200, 630]);
  assert.ok(buf.length <= 150 * 1024, 'og.png ' + buf.length + ' 字节');
  for (const p of pages) {
    const h = read(p);
    const meta = (attr, name) => (h.match(new RegExp('<meta ' + attr + '="' + name + '" content="([^"]*)"')) || [])[1];
    assert.strictEqual(meta('property', 'og:image'), '{{SITE_URL}}/assets/og.png', p);
    assert.strictEqual(meta('property', 'og:image:type'), 'image/png', p);
    assert.strictEqual(meta('property', 'og:image:width'), '1200', p);
    assert.strictEqual(meta('property', 'og:image:height'), '630', p);
    assert.strictEqual(unesc(meta('property', 'og:image:alt') || ''), zh['og.alt'], p + ' og:image:alt');
    assert.strictEqual(meta('name', 'twitter:card'), 'summary_large_image', p);
    assert.strictEqual(meta('name', 'twitter:image'), '{{SITE_URL}}/assets/og.png', p);
    assert.ok(/<meta name="twitter:image:alt" content="[^"]+" data-i18n-attr="content:og\.alt">/.test(h), p + ' twitter:image:alt');
  }
  assert.ok(en['og.alt'] && !/[\u4e00-\u9fff]/.test(en['og.alt']));
});

test('og 生成脚本:设计稿文案取自字典,不引用任何外部资源', () => {
  const { page } = require('../tools/og-image.js');
  const html = page('');
  for (const k of ['hero.t1', 'hero.t2', 'hero.eyebrow']) assert.ok(html.includes(en[k]), '缺 en ' + k);
  assert.ok(html.includes(zh['hero.t1'] + zh['hero.t2']), '缺中文主张');
  assert.ok(!/https?:\/\/|url\((?!data:)/.test(html), '设计稿含外部引用');
  assert.ok(!/<img\b/.test(html), '设计稿不应引用图片(不放人物或客户 logo)');
});

test('_redirects:test/docs/tools 与说明文档不公开,公开页面不受影响', () => {
  const rules = read('_redirects').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/));
  for (const r of rules) {
    /* Cloudflare Pages 的 _redirects 只支持 301/302/303/307/308(和 200 代理),不支持直接返回 404 */
    assert.ok(r.length === 3 && /^(301|302|303|307|308)$/.test(r[2]), '只支持跳转码: ' + r.join(' '));
    assert.ok(!fs.existsSync(path.join(root, r[1])), '跳转目标必须不存在才会落到 404: ' + r[1]);
  }
  const hit = (p) => rules.some(([src]) => (src.endsWith('/*') ? p.startsWith(src.slice(0, -1)) : p === src));
  for (const p of ['/test/site.test.js', '/docs/review-2026-12.md', '/tools/og-image.js', '/README.md', '/' + encodeURIComponent('进度.md')]) assert.ok(hit(p), '未屏蔽 ' + p);
  for (const p of ['/', '/index.html', '/about', '/about.html', '/404.html', '/css/style.css', '/js/main.js', '/js/i18n.js', '/js/boot.js', '/assets/og.png', '/robots.txt', '/sitemap.xml']) assert.ok(!hit(p), '误伤 ' + p);
});
