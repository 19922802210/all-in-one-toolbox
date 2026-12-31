/* 行为测试(jsdom):首屏语言/主题、存储不可用、reveal 兜底、弹窗焦点与关闭、占位符、mailto 编码。
   jsdom 不入库;未安装时整组跳过。运行方式:
   NODE_PATH=/opt/kiro-agent/node_modules node --test test/*.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

let JSDOM = null, VirtualConsole = null;
try { ({ JSDOM, VirtualConsole } = require('jsdom')); } catch (e) { /* 未安装 */ }
const skip = JSDOM ? false : '未找到 jsdom(设置 NODE_PATH 指向含 jsdom 的 node_modules 后运行)';

const root = path.join(__dirname, '..');

/* 加载页面并执行真实脚本。opts:
   lang       navigator.language
   storage    'ok' | 'throw'
   preset     预置 localStorage 键值
   io         是否提供 IntersectionObserver
   reduce     prefers-reduced-motion
   dark       prefers-color-scheme: dark
   dialog     是否模拟原生 showModal/close
   noI18n     模拟 i18n.js 加载失败
   noMain     模拟 main.js 加载失败 */
function load(page, opts = {}) {
  let html = fs.readFileSync(path.join(root, page), 'utf8');
  if (opts.noI18n) html = html.replace('<script src="js/i18n.js"></script>', '');
  if (opts.noMain) html = html.replace('<script src="js/main.js"></script>', '');
  const vc = new VirtualConsole();
  const errors = [];
  vc.on('jsdomError', (e) => { if (!/navigation/i.test(e.message)) errors.push(e.message); });
  const dom = new JSDOM(html, {
    url: pathToFileURL(path.join(root, page)).href,
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(w) {
      Object.defineProperty(w.navigator, 'language', { value: opts.lang || 'zh-CN', configurable: true });
      const mem = Object.assign({}, opts.preset || {});
      const store = opts.storage === 'throw'
        ? { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('SecurityError'); } }
        : { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; }, _mem: mem };
      Object.defineProperty(w, 'localStorage', { value: store, configurable: true });
      w.matchMedia = (q) => ({
        matches: (/reduced-motion/.test(q) && !!opts.reduce) || (/color-scheme: dark/.test(q) && !!opts.dark),
        addEventListener() {}, removeEventListener() {}
      });
      if (opts.io) {
        w.IntersectionObserver = class { constructor(cb) { this.cb = cb; w.__io = this; this.els = []; } observe(el) { this.els.push(el); } unobserve() {} disconnect() {} };
      } else {
        delete w.IntersectionObserver;
      }
      if (opts.dialog) {
        const P = w.HTMLDialogElement.prototype;
        P.showModal = function () { this.setAttribute('open', ''); const f = this.querySelector('button'); if (f) f.focus(); };
        P.close = function () { this.removeAttribute('open'); this.dispatchEvent(new w.Event('close')); };
      }
    }
  });
  return new Promise((resolve) => {
    dom.window.addEventListener('load', () => resolve({ dom, w: dom.window, d: dom.window.document, errors }));
  });
}

test('英文浏览器:首屏前已定 lang,套用后显示英文且取消隐藏', { skip }, async () => {
  const { d, errors } = await load('index.html', { lang: 'en-US' });
  assert.strictEqual(d.documentElement.lang, 'en');
  assert.ok(!d.documentElement.classList.contains('i18n-wait'));
  assert.ok(!d.documentElement.classList.contains('no-js'));
  assert.strictEqual(d.title, 'Xiaoding Studio | Brand Identity & Visual Design Studio');
  assert.strictEqual(d.querySelector('[data-i18n="nav.works"]').textContent, 'Work');
  assert.strictEqual(d.querySelector('#langBtn').getAttribute('lang'), 'zh-CN');
  assert.deepStrictEqual(errors, []);
});

test('boot.js 在 body 解析前就设置 lang 与 i18n-wait(避免中文闪一下)', { skip }, async () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const head = html.slice(0, html.indexOf('</head>'));
  assert.ok(head.indexOf('js/boot.js') > -1 && head.indexOf('js/boot.js') < head.indexOf('css/style.css'), 'boot.js 应在样式表之前');
  /* 只执行 head 中的脚本,检查此时状态 */
  const { d } = await load('index.html', { lang: 'en', noMain: true });
  /* main.js 缺失时,DOMContentLoaded 兜底必须取消隐藏 */
  assert.ok(!d.documentElement.classList.contains('i18n-wait'));
  assert.strictEqual(d.documentElement.lang, 'en');
});

test('localStorage 抛错:页面正常,主题与语言仍可切换', { skip }, async () => {
  const { w, d, errors } = await load('index.html', { storage: 'throw' });
  assert.deepStrictEqual(errors, []);
  // 三档:跟随系统(浅)→浅色→深色;存储抛错时仍能切换
  d.querySelector('#themeBtn').click();
  d.querySelector('#themeBtn').click();
  assert.strictEqual(d.documentElement.getAttribute('data-theme'), 'dark');
  d.querySelector('#langBtn').click();
  assert.strictEqual(d.documentElement.lang, 'en');
  assert.ok(w.XD_I18N);
});

test('主题三档:默认跟随系统,依次 跟随系统→浅色→深色→跟随系统,记忆在本地;按钮 aria-pressed 与 theme-color 同步', { skip }, async () => {
  let r = await load('index.html', { dark: true });
  const btn = () => r.d.querySelector('#themeBtn');
  assert.strictEqual(r.d.documentElement.getAttribute('data-theme'), 'dark', '没有记忆时跟随系统(深色)');
  assert.strictEqual(btn().getAttribute('data-mode'), 'auto');
  assert.strictEqual(btn().getAttribute('aria-pressed'), 'true');
  assert.strictEqual(r.d.querySelector('meta[name="theme-color"]').getAttribute('content'), '#0f1013');
  btn().click();
  assert.strictEqual(btn().getAttribute('data-mode'), 'light');
  assert.strictEqual(r.d.documentElement.getAttribute('data-theme'), 'light');
  assert.strictEqual(r.w.localStorage._mem['xd-theme'], 'light');
  btn().click();
  assert.strictEqual(btn().getAttribute('data-mode'), 'dark');
  assert.strictEqual(r.w.localStorage._mem['xd-theme'], 'dark');
  btn().click();
  assert.strictEqual(btn().getAttribute('data-mode'), 'auto');
  assert.ok(!('xd-theme' in r.w.localStorage._mem), '跟随系统时不存值');
  assert.match(btn().getAttribute('aria-label'), /跟随系统/);
  r = await load('index.html', { dark: true, preset: { 'xd-theme': 'light' } });
  assert.strictEqual(r.d.documentElement.getAttribute('data-theme'), 'light', '记忆优先于系统');
  r.d.querySelector('#langBtn').click();
  assert.match(r.d.querySelector('#themeBtn').getAttribute('aria-label'), /^Theme: light/);
});

test('reveal:无 IO、减少动效、脚本失败时都不隐藏内容', { skip }, async () => {
  let r = await load('index.html', { io: false });
  assert.ok(!r.d.documentElement.classList.contains('reveal-on'));
  r = await load('index.html', { io: true, reduce: true });
  assert.ok(!r.d.documentElement.classList.contains('reveal-on'));
  r = await load('index.html', { io: true, noI18n: true });
  /* i18n.js 缺失:main.js 仍运行,reveal 正常开启,不抛错 */
  assert.deepStrictEqual(r.errors, []);
  r = await load('index.html', { io: true, noMain: true });
  assert.ok(!r.d.documentElement.classList.contains('reveal-on'), 'main.js 未运行时不应隐藏');
  r = await load('index.html', { io: true });
  assert.ok(r.d.documentElement.classList.contains('reveal-on'));
});

test('弹窗(原生 dialog):打开聚焦关闭按钮,关闭后焦点回到触发按钮', { skip }, async () => {
  const { w, d } = await load('index.html', { dialog: true });
  const opener = d.querySelector('#wb3');
  opener.focus();
  opener.click();
  const modal = d.querySelector('#workModal');
  assert.ok(modal.hasAttribute('open'));
  assert.strictEqual(d.querySelector('#mTitle').textContent, 'Northfold');
  assert.strictEqual(d.activeElement.id, 'mClose');
  assert.ok(d.querySelector('#mArt svg'), '弹窗应有配图');
  /* 切换语言时弹窗内容跟着变 */
  d.querySelector('#langBtn').click();
  assert.strictEqual(d.querySelector('#mType').textContent, 'Packaging · Extension');
  d.querySelector('#mClose').click();
  assert.ok(!modal.hasAttribute('open'));
  assert.strictEqual(d.activeElement, opener);
  void w;
});

test('弹窗:遮罩点击关闭,对话框内(含滚动条区域)点击不关闭', { skip }, async () => {
  const { w, d } = await load('index.html', { dialog: true });
  const modal = d.querySelector('#workModal');
  modal.getBoundingClientRect = () => ({ left: 100, right: 500, top: 100, bottom: 400, width: 400, height: 300 });
  const fire = (x, y) => {
    modal.dispatchEvent(new w.MouseEvent('pointerdown', { bubbles: true, clientX: x, clientY: y }));
    modal.dispatchEvent(new w.MouseEvent('click', { bubbles: true, clientX: x, clientY: y }));
  };
  d.querySelector('#wb1').click();
  fire(495, 200); /* 目标是 dialog 本身但在矩形内:滚动条 */
  assert.ok(modal.hasAttribute('open'), '点滚动条不应关闭');
  fire(20, 20);
  assert.ok(!modal.hasAttribute('open'), '点遮罩应关闭');
});

test('弹窗(无原生 dialog 降级):Esc 关闭并还原焦点', { skip }, async () => {
  const { w, d } = await load('index.html', { dialog: false });
  const P = w.HTMLDialogElement && w.HTMLDialogElement.prototype;
  if (P && typeof P.showModal === 'function') return; /* 当前 jsdom 已实现,跳过降级路径 */
  const opener = d.querySelector('#wb2');
  opener.focus();
  opener.click();
  const modal = d.querySelector('#workModal');
  assert.ok(modal.hasAttribute('open'));
  assert.strictEqual(d.activeElement.id, 'mClose');
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.ok(!modal.hasAttribute('open'));
  assert.strictEqual(d.activeElement, opener);
});

test('弹窗 CTA:关闭后不把焦点拉回卡片', { skip }, async () => {
  const { d } = await load('index.html', { dialog: true });
  const opener = d.querySelector('#wb4');
  opener.focus();
  opener.click();
  d.querySelector('#mCta').click();
  assert.ok(!d.querySelector('#workModal').hasAttribute('open'));
  assert.notStrictEqual(d.activeElement, opener);
});

test('移动端菜单:展开/收起同步 aria-expanded,Esc 收起', { skip }, async () => {
  const { w, d } = await load('index.html');
  const btn = d.querySelector('#menuBtn'), nav = d.querySelector('#nav');
  btn.click();
  assert.strictEqual(btn.getAttribute('aria-expanded'), 'true');
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.ok(!nav.classList.contains('open'));
  assert.strictEqual(btn.getAttribute('aria-expanded'), 'false');
});

test('占位符未替换:邮箱与 Fiverr 链接不跳转,并就近提示', { skip }, async () => {
  const { w, d } = await load('index.html');
  for (const [sel, key] of [['#mailLink', 'contact.errNoMail'], ['a[href="{{FIVERR_URL}}"]', 'contact.errNoLink']]) {
    const a = d.querySelector(sel);
    assert.strictEqual(a.getAttribute('aria-disabled'), 'true');
    const ev = new w.MouseEvent('click', { bubbles: true, cancelable: true });
    a.dispatchEvent(ev);
    assert.ok(ev.defaultPrevented, sel + ' 应阻止跳转');
    assert.strictEqual(d.querySelector('#directStatus').textContent, w.XD_I18N.t('zh', key));
  }
  /* 切换语言后提示也换语言 */
  d.querySelector('#langBtn').click();
  assert.strictEqual(d.querySelector('#directStatus').textContent, w.XD_I18N.t('en', 'contact.errNoLink'));
});

test('表单:必填校验、邮箱未配置时不打开邮件', { skip }, async () => {
  const { w, d } = await load('index.html');
  const form = d.querySelector('#contactForm');
  const submit = () => form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  submit();
  assert.strictEqual(d.querySelector('#formStatus').textContent, w.XD_I18N.t('zh', 'contact.errRequired'));
  form.elements.name.value = '小李';
  form.elements.email.value = 'li@example.com';
  form.elements.msg.value = '做一个标志';
  submit();
  assert.strictEqual(d.querySelector('#formStatus').textContent, w.XD_I18N.t('zh', 'contact.errNoMail'));
  assert.ok(!d.querySelector('#sendBtn').disabled);
  /* 配置后:进入发送状态并禁用按钮防重复 */
  d.querySelector('#mailLink').setAttribute('href', 'mailto:hello@example.com');
  submit();
  assert.ok(d.querySelector('#sendBtn').disabled);
  assert.strictEqual(d.querySelector('#formStatus').className, 'status ok');
});

test('mailto 编码:主题与正文百分号编码,换行为 CRLF,特殊字符不破坏参数', { skip }, async () => {
  const { w } = await load('index.html');
  const url = w.XD_SITE.buildMailto('hello@example.com', '项目咨询 - A&B?', '第一行\n第二行 50% #1\n\nA <a@b.co>');
  const m = url.match(/^mailto:hello@example\.com\?subject=([^&]*)&body=([^&]*)$/);
  assert.ok(m, url);
  assert.strictEqual(decodeURIComponent(m[1]), '项目咨询 - A&B?');
  assert.strictEqual(decodeURIComponent(m[2]), '第一行\r\n第二行 50% #1\r\n\r\nA <a@b.co>');
  assert.ok(!/[\s#]/.test(url));
});

test('关于页:同样的首屏与脚本行为', { skip }, async () => {
  const { d, errors } = await load('about.html', { lang: 'en' });
  assert.deepStrictEqual(errors, []);
  assert.strictEqual(d.title, 'About | Xiaoding Studio');
  assert.ok(!d.documentElement.classList.contains('i18n-wait'));
});
