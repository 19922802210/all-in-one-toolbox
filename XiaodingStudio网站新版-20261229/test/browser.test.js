/* 真实浏览器布局检查(无头 Chromium):顶栏单行与高度、菜单内的语言/主题按钮、锚点不被顶栏遮挡、无横向溢出。
   依赖本机 Chromium,不入库;缺任一项时整组跳过:
     - playwright-core 可被 require(NODE_PATH 指向含它的 node_modules)
     - CHROMIUM_PATH 指向 Chromium / chrome-headless-shell 可执行文件
   例:NODE_PATH=/a/node_modules:/b/node_modules CHROMIUM_PATH=/path/to/chrome node --test test/*.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const http = require('http');

let chromium = null;
try { ({ chromium } = require('playwright-core')); } catch (e) { /* 未安装 */ }
const exe = process.env.CHROMIUM_PATH;
const skip = !chromium ? '未找到 playwright-core' : (!exe || !fs.existsSync(exe)) ? '未设置 CHROMIUM_PATH' : false;

const root = path.join(__dirname, '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png' };

let server, base, browser;
test.before(async () => {
  if (skip) return;
  server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(root, p);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end(); }
    res.setHeader('Content-Type', MIME[path.extname(f)] || 'application/octet-stream');
    fs.createReadStream(f).pipe(res);
  });
  await new Promise((r) => server.listen(0, r));
  base = 'http://localhost:' + server.address().port + '/';
  browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--disable-gpu'] });
});
test.after(async () => {
  if (browser) await browser.close();
  if (server) server.close();
});

async function open(pg, width, lang) {
  const ctx = await browser.newContext({ viewport: { width, height: 700 }, isMobile: width < 800, hasTouch: width < 800 });
  await ctx.addInitScript((l) => { try { localStorage.setItem('xd-lang', l); } catch (e) { /* 忽略 */ } }, lang);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + pg, { waitUntil: 'load' });
  return { ctx, page, errors };
}

const state = (page) => page.evaluate(() => {
  const vis = (el) => !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
  const hdr = document.querySelector('.site-header').getBoundingClientRect();
  const brand = document.querySelector('.brand').getBoundingClientRect();
  const menu = document.querySelector('#menuBtn');
  const m = menu && vis(menu) ? menu.getBoundingClientRect() : null;
  return {
    h: hdr.height,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    sameRow: !m || Math.abs((brand.top + brand.height / 2) - (m.top + m.height / 2)) < 4,
    toolsVisible: vis(document.querySelector('.tools')),
    langVisible: vis(document.querySelector('#langBtn')),
    themeVisible: vis(document.querySelector('#themeBtn'))
  };
});

for (const width of [320, 375]) for (const lang of ['zh', 'en']) {
  test(`手机 ${width}px ${lang}:顶栏单行(≤64px)、无横向溢出;语言和主题按钮在菜单里可用`, { skip }, async () => {
    for (const pg of ['index.html', 'about.html']) {
      const { ctx, page, errors } = await open(pg, width, lang);
      let s = await state(page);
      assert.ok(s.h <= 64, `${pg} 顶栏高 ${s.h}px`);
      assert.ok(s.sameRow, pg + ' 品牌与菜单按钮不在同一行');
      assert.strictEqual(s.overflow, 0, pg + ' 横向溢出');
      assert.ok(!s.toolsVisible, pg + ' 收起时工具按钮应在菜单里');
      await page.tap('#menuBtn');
      s = await state(page);
      assert.ok(s.langVisible && s.themeVisible, pg + ' 展开菜单后应能看到语言和主题按钮');
      assert.strictEqual(s.overflow, 0, pg + ' 展开菜单后横向溢出');
      const before = await page.evaluate(() => document.documentElement.lang);
      await page.tap('#langBtn');
      assert.notStrictEqual(await page.evaluate(() => document.documentElement.lang), before, pg + ' 菜单内切换语言无效');
      assert.ok(await page.evaluate(() => document.querySelector('#nav').classList.contains('open')), pg + ' 切换语言后菜单不应收起');
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    }
  });
}

test('404 页手机宽度:没有菜单,语言和主题按钮直接留在顶栏且单行', { skip }, async () => {
  for (const width of [320, 375]) {
    const { ctx, page } = await open('404.html', width, 'en');
    const s = await state(page);
    assert.ok(s.h <= 64 && s.langVisible && s.themeVisible && s.overflow === 0, JSON.stringify(s));
    await ctx.close();
  }
});

test('平板与桌面:顶栏单行,工具按钮直接显示', { skip }, async () => {
  for (const width of [521, 768, 1440]) for (const lang of ['zh', 'en']) {
    const { ctx, page } = await open('index.html', width, lang);
    const s = await state(page);
    assert.ok(s.h <= 64 && s.toolsVisible && s.overflow === 0, `${width} ${lang} ${JSON.stringify(s)}`);
    await ctx.close();
  }
});

test('锚点:从菜单跳到各区块后,区块顶部不被顶栏遮住', { skip }, async () => {
  const { ctx, page } = await open('index.html', 375, 'zh');
  await page.emulateMedia({ reducedMotion: 'reduce' }); /* 关掉平滑滚动,直接读位置 */
  for (const id of ['works', 'pricing', 'contact']) {
    await page.tap('#menuBtn');
    await page.tap(`#nav a[href$="#${id}"]`);
    await page.waitForTimeout(150);
    const r = await page.evaluate((id) => ({ hdr: document.querySelector('.site-header').getBoundingClientRect().bottom, top: document.getElementById(id).getBoundingClientRect().top, open: document.querySelector('#nav').classList.contains('open') }), id);
    assert.ok(!r.open, '点链接后菜单应收起');
    assert.ok(r.top >= r.hdr - 1, `#${id} 顶部 ${r.top} 被顶栏(底边 ${r.hdr})遮住`);
    assert.ok(r.top - r.hdr < 40, `#${id} 偏移过大:${r.top - r.hdr}px`);
  }
  await ctx.close();
});

test('中文大标题:320/375 宽时每行完整,不让最后一两个字单独掉到下一行', { skip }, async () => {
  for (const width of [320, 375]) for (const pg of ['index.html', 'about.html']) {
    const { ctx, page } = await open(pg, width, 'zh');
    const lines = await page.evaluate(() => {
      const h = document.querySelector('h1');
      return (h.children.length ? [...h.children] : [h]).map((e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)));
    });
    assert.ok(lines.every((n) => n === 1), `${pg} ${width}px h1 行数 ${lines.join('+')}`);
    await ctx.close();
  }
});
