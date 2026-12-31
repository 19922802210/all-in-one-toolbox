// jsdom 界面冒烟:11 个工具的输入->输出、复制降级、防重复点击、主题、XSS、大文本、二维码绘制与下载文件名、中英双语。
// jsdom 不随仓库提交,运行方式:
//   NODE_PATH=/opt/kiro-agent/node_modules node --test            (连同单元测试一起跑)
//   NODE_PATH=/opt/kiro-agent/node_modules node test/smoke/smoke-jsdom.js
// 找不到 jsdom 时整组跳过,不影响 `node --test`。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

let JSDOM = null, VirtualConsole = null;
try { ({ JSDOM, VirtualConsole } = require('jsdom')); } catch (e) { /* 未安装 */ }
const html = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 打开页面;opts.lang / opts.navLang / opts.storage 见 beforeParse;opts.clipboard: 'ok' | 'fail' | 'none';opts.exec: execCommand 返回值;opts.theme: 预置主题;opts.sysDark: 模拟系统深色(提供 matchMedia 桩)
function open(opts = {}) {
  const errors = [], fills = [], downloads = [], copied = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push(String(e && (e.stack || e.message) || e)));
  vc.on('error', (e) => errors.push(String(e)));
  const dom = new JSDOM(html, {
    url: 'http://localhost/index.html', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      // 语言:默认预置中文,下面的中文断言不变;opts.lang 为 'en'/'zh' 时预置该值,为 null 时不预置(按 navigator.language)
      if (opts.lang !== null) w.localStorage.setItem('webtoolset.lang', opts.lang || 'zh');
      if (opts.navLang) Object.defineProperty(w.navigator, 'language', { configurable: true, value: opts.navLang });
      if (opts.storage) for (const k of Object.keys(opts.storage)) w.localStorage.setItem(k, opts.storage[k]);
      if (opts.theme !== undefined) w.localStorage.setItem('webtoolset.theme', opts.theme);
      if (opts.last) w.localStorage.setItem('webtoolset.last', opts.last);
      // canvas 桩:记录填充颜色
      w.HTMLCanvasElement.prototype.getContext = function () {
        const ctx = { fillStyle: '', fillRect() { fills.push(ctx.fillStyle); } };
        return ctx;
      };
      w.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAAA';
      w.HTMLAnchorElement.prototype.click = function () { downloads.push(this.download); };
      w.scrollTo = () => {};
      if (opts.sysDark !== undefined) {
        const mq = { matches: !!opts.sysDark, listeners: [], addEventListener(t, f) { mq.listeners.push(f); } };
        w.matchMedia = () => mq; w.__mq = mq;
      }
      if (!w.crypto || !w.crypto.getRandomValues) w.crypto = require('node:crypto').webcrypto;
      const clip = opts.clipboard || 'ok';
      if (clip !== 'none') {
        Object.defineProperty(w.navigator, 'clipboard', { configurable: true, value: {
          writeText: (t) => new Promise((res, rej) => setTimeout(() => (clip === 'ok' ? (copied.push(['clipboard', t]), res()) : rej(new Error('denied'))), 20)) } });
      }
      w.document.execCommand = (cmd) => { if (opts.exec !== false) copied.push(['exec', w.document.activeElement && w.document.activeElement.value]); return opts.exec !== false; };
      w.addEventListener('error', (e) => errors.push('window.onerror ' + e.message));
    }
  });
  const w = dom.window, d = w.document;
  const $ = (s) => d.querySelector(s);
  const api = {
    w, d, $, errors, fills, downloads, copied,
    go(id) { d.querySelector('#nav button[data-id="' + id + '"]').click(); },
    input(sel, value) { const i = $(sel); i.value = value; i.dispatchEvent(new w.Event('input', { bubbles: true })); },
    select(sel, value) { const i = $(sel); i.value = value; i.dispatchEvent(new w.Event('change', { bubbles: true })); },
    check(sel, on) { const i = $(sel); i.checked = on; i.dispatchEvent(new w.Event('change', { bubbles: true })); },
    out() { const p = $('#panel pre.out'); return p ? p.textContent : ''; },
    err() { const e = $('#panel .state-error'); return e ? e.textContent : ''; },
    btn(text) { return Array.from(d.querySelectorAll('#panel button')).find((b) => b.textContent === text); },
    close() { w.close(); }
  };
  return api;
}

const skip = !JSDOM && 'jsdom 未安装(设置 NODE_PATH=/opt/kiro-agent/node_modules)';

test('冒烟:11 个工具输入即算并出结果,无脚本错误', { skip }, async () => {
  const p = open();
  const ids = Array.from(p.d.querySelectorAll('#nav button')).map((b) => b.getAttribute('data-id'));
  assert.deepStrictEqual(ids, ['timestamp', 'json', 'wordcount', 'textlines', 'textcase', 'url', 'base64', 'password', 'daterange', 'unit', 'qrcode']);
  const cases = [
    ['timestamp', '1700000000123456', /自动识别为微秒/],
    ['json', '{"id":12345678901234567890}', /12345678901234567890/],
    ['wordcount', '张三 hello\n', /行数:1/],
    ['textlines', 'b\na\nb', /^b\na$/],
    ['textcase', 'XMLHttpRequest', /^XMLHTTPREQUEST$/],
    ['url', 'a+b%20c', /^a%2Bb%2520c$/],
    ['base64', '张三', /^5byg5LiJ$/],
    ['qrcode', '示例公司 张三', /版本 2/]
  ];
  for (const [id, val, re] of cases) {
    p.go(id);
    assert.strictEqual(p.$('#nav button.on').getAttribute('aria-current'), 'page');
    assert.match(p.$('#panel .state.state-empty').textContent, /请先输入内容/, id + ' 空状态');
    assert.ok(p.$('#panel .state-empty svg'), id + ' 空状态图标为内联 SVG');
    assert.ok(p.btn(id === 'qrcode' ? '复制文本' : '复制结果').disabled, id + ' 空状态下复制按钮禁用');
    p.input('#panel textarea, #panel input[type=text]', val);
    await sleep(260);
    assert.match(p.out(), re, id);
  }
  // 自动计算的三个工具打开即有结果
  p.go('password'); assert.strictEqual(p.out().length, 16);
  p.go('daterange'); assert.match(p.out(), /相差 0 天/);
  p.go('unit'); assert.match(p.out(), /1 米 = 100 厘米/);
  p.select('#f-category', 'temp'); await sleep(260);
  assert.match(p.out(), /1 摄氏度 = 33\.8 华氏度/);
  assert.deepStrictEqual(p.errors, []);
  p.close();
});

test('冒烟:新增选项生效(时间戳单位、JSON 缩进、URL + 号、Base64 URL 安全、密码易混、含结束日)', { skip }, async () => {
  const p = open();
  p.go('timestamp'); p.select('#f-unit', 'ms'); p.btn('填入现在').click();
  assert.match(p.out(), /^按毫秒/);
  p.go('json'); p.select('#f-indent', '4'); p.input('#f-input', '{"a":1}'); await sleep(260);
  assert.strictEqual(p.out(), '{\n    "a": 1\n}');
  p.go('url'); p.select('#f-mode', 'decode'); p.input('#f-input', 'a+b'); await sleep(260);
  assert.strictEqual(p.out(), 'a b');
  p.check('#panel .chk input', false); await sleep(260);
  assert.strictEqual(p.out(), 'a+b');
  p.go('base64'); p.select('#f-mode', 'encodeUrl'); p.input('#f-input', '??>'); await sleep(260);
  assert.strictEqual(p.out(), 'Pz8-');
  p.go('password'); p.input('#f-length', '64');
  const ex = Array.from(p.d.querySelectorAll('#panel .chk')).find((l) => /易混/.test(l.textContent)).querySelector('input');
  ex.checked = true; ex.dispatchEvent(new p.w.Event('change')); await sleep(260);
  assert.strictEqual(p.out().length, 64); assert.ok(!/[Il1O0o]/.test(p.out()));
  p.go('daterange');
  p.input('#f-start', '2026-01-01'); p.input('#f-end', '2026-01-31');
  const inc = Array.from(p.d.querySelectorAll('#panel .chk')).find((l) => /含结束日/.test(l.textContent)).querySelector('input');
  inc.checked = true; inc.dispatchEvent(new p.w.Event('change')); await sleep(260);
  assert.match(p.out(), /共 31 天\(含首尾两天\)\n即 0 年 1 个月 0 天/);
  assert.match(p.$('#panel .note').textContent, /未扣除法定节假日/);
  assert.deepStrictEqual(p.errors, []);
  p.close();
});

test('冒烟:错误显示与 XSS(用户输入只走 textContent)', { skip }, async () => {
  const p = open();
  p.go('json'); p.input('#f-input', '{"a":1,}'); await sleep(260);
  assert.match(p.err(), /第 1 行,第 7 列/);
  assert.strictEqual(p.$('#panel .state-error pre').textContent, '{"a":1,}\n      ^');
  assert.strictEqual(p.$('#panel .state-error').getAttribute('role'), 'alert');
  assert.strictEqual(p.$('#f-input').getAttribute('aria-invalid'), 'true');
  assert.ok(p.btn('复制结果').disabled);
  // 错误状态里的“清空重来”真能用:清空输入并回到空状态
  p.btn('清空重来').click();
  assert.strictEqual(p.$('#f-input').value, '');
  assert.ok(p.$('#panel .state-empty'));
  assert.strictEqual(p.$('#f-input').getAttribute('aria-invalid'), null);
  // 空状态里的“填入示例”真能用:填入示例并出结果
  p.btn('填入示例').click();
  assert.match(p.out(), /"姓名": "张三"/);
  const xss = '<img src=x onerror="window.__x=1"><script>window.__x=2</script>';
  for (const id of ['wordcount', 'textcase', 'textlines', 'url', 'base64', 'qrcode']) {
    p.go(id); p.input('#f-input', xss); await sleep(260);
    assert.strictEqual(p.d.querySelectorAll('#panel img, #panel script').length, 0, id);
  }
  p.go('json'); p.input('#f-input', xss); await sleep(260);
  assert.ok(p.err().includes('意外的字符 "<"'));
  assert.strictEqual(p.w.__x, undefined);
  assert.deepStrictEqual(p.errors, []);
  p.close();
});

test('冒烟:复制三条路径与防重复点击', { skip }, async () => {
  for (const [clip, exec, expect, via] of [['ok', true, '已复制', 'clipboard'], ['fail', true, '已复制', 'exec'], ['none', true, '已复制', 'exec'], ['fail', false, '复制失败,请手动选中结果复制', null]]) {
    const p = open({ clipboard: clip, exec });
    p.go('base64'); p.input('#f-input', 'Man'); await sleep(260);
    const b = p.btn('复制结果');
    b.click(); b.click(); b.click(); // 连点三次
    if (clip !== 'none') assert.ok(b.disabled, '复制进行中按钮禁用');
    await sleep(60);
    assert.strictEqual(p.$('#toast').textContent, expect, clip + '/' + exec);
    assert.strictEqual(p.$('#toast').getAttribute('role'), 'status');
    assert.ok(!b.disabled);
    if (via) { assert.strictEqual(p.copied.length, 1, '连点只复制一次'); assert.deepStrictEqual(p.copied[0], [via, 'TWFu']); }
    assert.strictEqual(p.d.querySelectorAll('textarea').length, 1, '临时 textarea 已移除');
    p.close();
  }
});

test('冒烟:二维码黑码白底、下载文件名、深色主题与脏主题值', { skip }, async () => {
  const p = open({ theme: 'dark' });
  assert.strictEqual(p.d.documentElement.getAttribute('data-theme'), 'dark');
  p.go('qrcode');
  assert.ok(p.btn('下载 PNG').disabled);
  p.input('#f-input', 'hello'); await sleep(260);
  assert.ok(p.$('#panel canvas'));
  assert.strictEqual(p.fills[0], '#fff'); assert.ok(p.fills.slice(1).every((c) => c === '#000'));
  p.btn('下载 PNG').click();
  assert.match(p.downloads[0], /^二维码-\d{8}-\d{6}\.png$/);
  p.btn('复制文本').click(); await sleep(60);
  assert.deepStrictEqual(p.copied[0], ['clipboard', 'hello']);
  p.input('#f-input', 'a'.repeat(1300)); p.select('#f-level', 'H'); await sleep(260);
  assert.match(p.err(), /超过 H 级容错的最大容量 1273 字节/);
  assert.ok(p.btn('下载 PNG').disabled);
  assert.strictEqual(p.$('#panel canvas'), null);
  assert.strictEqual(p.$('#theme').textContent, '主题:深色');
  p.$('#theme').click(); // 深色 → 跟随系统:删除 key
  assert.strictEqual(p.w.localStorage.getItem('webtoolset.theme'), null);
  assert.strictEqual(p.$('#theme').textContent, '主题:跟随系统');
  p.$('#theme').click(); // 跟随系统 → 浅色
  assert.strictEqual(p.w.localStorage.getItem('webtoolset.theme'), 'light');
  assert.strictEqual(p.d.documentElement.getAttribute('data-theme'), 'light');
  assert.deepStrictEqual(p.errors, []);
  p.close();
  // 脏值回落跟随系统;data-theme 只写解析后的 light/dark
  const q = open({ theme: 'blue' });
  assert.strictEqual(q.d.documentElement.getAttribute('data-theme'), 'light');
  assert.strictEqual(q.$('#theme').getAttribute('data-pref'), 'auto');
  q.close();
  // CSS:浅深两套都声明了 color-scheme,原生控件(日期选择器等)跟着变色
  assert.match(html, /:root\{color-scheme:light;/);
  assert.match(html, /:root\[data-theme="dark"\]\{color-scheme:dark;/);
  assert.match(html, /canvas\{[^}]*background:#fff/);
});

test('冒烟:大文本先显示处理中,超大文本暂停输入即算', { skip }, async () => {
  const p = open();
  p.go('json');
  const rows = []; for (let i = 0; i < 3000; i++) rows.push({ id: i, n: '张三' });
  const mid = JSON.stringify(rows); // 约 6 万字符
  assert.ok(mid.length > 50000 && mid.length < 300000);
  const seen = [];
  new p.w.MutationObserver(() => { const l = p.$('#panel .state.state-loading[aria-busy], #panel [aria-busy="true"] .state-loading'); if (l) seen.push(l.textContent); }).observe(p.$('#panel'), { childList: true, subtree: true });
  p.input('#f-input', mid); await sleep(300);
  assert.strictEqual(p.out(), '', '大文本防抖放宽到 600ms,300ms 时尚未计算');
  await sleep(500);
  assert.match(seen[0] || '', /处理中/);
  assert.match(p.out(), /^\[\n  \{\n    "id": 0,/);
  const huge = JSON.stringify(rows.concat(rows, rows, rows, rows, rows));
  assert.ok(huge.length > 300000);
  p.input('#f-input', huge); await sleep(700);
  assert.match(p.$('#panel .state-empty').textContent, /已暂停输入即算/);
  p.btn('立即计算').click(); await sleep(150);
  assert.match(p.out(), /"id": 2999/);
  assert.deepStrictEqual(p.errors, []);
  p.close();
});

test('冒烟:主题跟随系统、防闪烁与系统切换', { skip }, () => {
  // 旧版存的 'auto' 与无值一样跟随系统;boot 脚本在样式表前已写入 data-theme
  const p = open({ theme: 'auto', sysDark: true });
  assert.strictEqual(p.d.documentElement.getAttribute('data-theme'), 'dark');
  assert.strictEqual(p.$('#theme').textContent, '主题:跟随系统');
  assert.match(p.$('#theme').getAttribute('aria-label'), /当前跟随系统,点击切换为浅色/);
  p.w.__mq.matches = false; p.w.__mq.listeners.forEach((f) => f());
  assert.strictEqual(p.d.documentElement.getAttribute('data-theme'), 'light', '系统切到浅色即时跟随');
  p.$('#theme').click(); p.$('#theme').click(); // → 浅色 → 深色
  p.w.__mq.matches = true; p.w.__mq.listeners.forEach((f) => f());
  p.w.__mq.matches = false; p.w.__mq.listeners.forEach((f) => f());
  assert.strictEqual(p.d.documentElement.getAttribute('data-theme'), 'dark', '手动深色不受系统变化影响');
  assert.deepStrictEqual(p.errors, []);
  p.close();
  assert.ok(html.indexOf('<script id="boot">') < html.indexOf('<style>'), 'boot 脚本在样式表之前');
});

test('冒烟:上次打开的工具与非法记录', { skip }, () => {
  const p = open({ last: 'qrcode' });
  assert.strictEqual(p.$('#title').textContent, '二维码生成'); p.close();
  const q = open({ last: '<img>' });
  assert.strictEqual(q.$('#title').textContent, '时间戳转换'); q.close();
});

// ---- 2026-12 中英双语 ----
const CJK = /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/;
// 页面可见文字:文本节点 + placeholder / aria-label / title + 页面标题;语言按钮在英文界面显示目标语言「中文」,不算
function visibleCjk(p) {
  const bad = [];
  const walk = (n) => {
    if (n.nodeType === 3) { if (CJK.test(n.nodeValue)) bad.push(n.nodeValue.trim()); return; }
    if (n.nodeType !== 1 || n.id === 'lang' || /^(SCRIPT|STYLE)$/.test(n.tagName)) return;
    for (const a of ['placeholder', 'aria-label', 'title']) if (CJK.test(n.getAttribute(a) || '')) bad.push(n.tagName + '[' + a + ']=' + n.getAttribute(a));
    n.childNodes.forEach(walk);
  };
  walk(p.d.body);
  if (CJK.test(p.d.title)) bad.push('title=' + p.d.title);
  return bad;
}

test('冒烟:英文界面 11 个工具(示例、结果、错误、提示)无中文', { skip }, async () => {
  const p = open({ lang: 'en' });
  assert.strictEqual(p.d.documentElement.getAttribute('lang'), 'en');
  assert.strictEqual(p.d.title, 'All-in-One Toolbox (Web)');
  assert.strictEqual(p.$('#lang').textContent, '中文');
  assert.strictEqual(p.$('#lang').getAttribute('aria-label'), 'Switch to Chinese');
  assert.strictEqual(p.$('#lang').getAttribute('lang'), 'zh-CN');
  assert.match(p.$('#theme').textContent, /^Theme: System$/);
  for (const id of ['timestamp', 'json', 'wordcount', 'textlines', 'textcase', 'url', 'base64', 'password', 'daterange', 'unit', 'qrcode']) {
    p.go(id);
    assert.deepStrictEqual(visibleCjk(p), [], id + ' 空状态');
    const sample = p.btn('Use example');
    if (sample) { sample.click(); await sleep(260); assert.ok(p.out(), id + ' 示例有结果'); }
    assert.deepStrictEqual(visibleCjk(p), [], id + ' 结果');
  }
  p.go('unit'); p.select('#f-category', 'temp'); await sleep(260);
  assert.strictEqual(p.out(), '1 °C = 33.8 °F');
  assert.strictEqual(p.$('#f-from option[value="C"]').textContent, 'Celsius (°C)');
  p.input('#f-value', '-500'); await sleep(260);
  assert.match(p.err(), /Below absolute zero/); assert.ok(p.btn('Reset to defaults'));
  p.go('daterange'); assert.match(p.$('#panel .note').textContent, /Public holidays/);
  p.go('json'); p.input('#f-input', '{"a":1,}'); await sleep(260);
  assert.match(p.err(), /Invalid JSON \(line 1, column 7\): Trailing comma/); assert.ok(p.btn('Clear and retry'));
  assert.deepStrictEqual(visibleCjk(p), [], 'JSON 错误');
  p.go('qrcode'); p.input('#f-input', 'a'.repeat(1300)); p.select('#f-level', 'H'); await sleep(260);
  assert.match(p.err(), /over the 1273-byte limit for level H/);
  p.input('#f-input', 'hello'); await sleep(260);
  assert.strictEqual(p.$('#panel canvas').getAttribute('aria-label'), 'QR code');
  assert.strictEqual(p.fills[0], '#fff', '英文界面二维码同样黑码白底');
  p.btn('Download PNG').click();
  assert.match(p.downloads[0], /^qrcode-\d{8}-\d{6}\.png$/);
  assert.match(p.$('#toast').textContent, /^Downloading qrcode-/);
  p.btn('Copy text').click(); await sleep(60);
  assert.strictEqual(p.$('#toast').textContent, 'Copied');
  p.go('json'); p.input('#f-input', 'x'.repeat(300001)); await sleep(700);
  assert.match(p.$('#panel .state-empty').textContent, /Live updates are paused/);
  assert.deepStrictEqual(visibleCjk(p), [], '暂停状态');
  assert.deepStrictEqual(p.errors, []);
  p.close();
});

test('冒烟:切换语言立即重绘、输入保留、刷新后保持', { skip }, async () => {
  const p = open({ lang: 'en' });
  p.go('json'); p.input('#f-input', '{"a":1,}'); await sleep(260);
  p.$('#lang').click();
  assert.strictEqual(p.d.documentElement.getAttribute('lang'), 'zh-CN');
  assert.strictEqual(p.w.localStorage.getItem('webtoolset.lang'), 'zh');
  assert.strictEqual(p.d.title, '综合工具箱（网页版）');
  assert.strictEqual(p.$('#lang').textContent, 'EN');
  assert.strictEqual(p.$('#title').textContent, 'JSON 工具');
  assert.strictEqual(p.$('#nav button[data-id="unit"]').textContent, '单位换算');
  assert.strictEqual(p.$('#f-input').value, '{"a":1,}', '输入保留');
  assert.match(p.err(), /第 1 行,第 7 列/, '错误按新语言重算');
  assert.strictEqual(p.$('#theme').textContent, '主题:跟随系统');
  assert.ok(visibleCjk(p).length > 5, '检查函数在中文界面能发现中文');
  // 单位换算:类别与单位选择保留,单位名称换成当前语言
  p.go('unit'); p.select('#f-category', 'temp'); p.select('#f-from', 'F'); p.select('#f-to', 'K'); p.input('#f-value', '32'); await sleep(260);
  assert.strictEqual(p.out(), '32 华氏度 = 273.15 开尔文');
  p.$('#lang').click();
  assert.strictEqual(p.$('#f-category').value, 'temp'); assert.strictEqual(p.$('#f-from').value, 'F'); assert.strictEqual(p.$('#f-to').value, 'K');
  assert.strictEqual(p.$('#f-value').value, '32');
  assert.strictEqual(p.out(), '32 °F = 273.15 K');
  assert.strictEqual(p.$('#f-to option[value="K"]').textContent, 'Kelvin (K)');
  assert.deepStrictEqual(visibleCjk(p), []);
  assert.deepStrictEqual(p.errors, []);
  const saved = p.w.localStorage.getItem('webtoolset.lang');
  p.close();
  assert.strictEqual(saved, 'en');
  // 刷新:保存的设置优先于浏览器语言
  const q = open({ lang: null, storage: { 'webtoolset.lang': 'en' }, navLang: 'zh-CN' });
  assert.strictEqual(q.d.documentElement.getAttribute('lang'), 'en'); assert.strictEqual(q.$('#title').textContent, 'Timestamp Converter'); q.close();
  // 没有保存设置:按 navigator.language,zh* 为中文,其他为英文
  const r = open({ lang: null, navLang: 'zh-TW' });
  assert.strictEqual(r.d.documentElement.getAttribute('lang'), 'zh-CN'); assert.strictEqual(r.$('#lang').textContent, 'EN'); r.close();
  const s = open({ lang: null, navLang: 'fr-FR' });
  assert.strictEqual(s.d.documentElement.getAttribute('lang'), 'en'); assert.strictEqual(s.$('#nav h1').textContent, 'All-in-One Toolbox (Web)'); s.close();
});
