// 网页项目验收：能打开、无脚本报错、双语无残留中文、无假按钮、手机/电脑无横向溢出。
// Web acceptance: opens, no script errors, no untranslated Chinese in English mode, no dead buttons, no overflow on phone/desktop.
// 用法 / Usage: node tools/acceptance/web-audit.js <仓库根> <项目key> [输出json]
// 依赖 / Needs: playwright-core（NODE_PATH 或 npm i -g）和本机 Chromium（CHROMIUM_PATH 指定，或自动查找）。
// 双语：英文模式下遍历每个视图，收集可见文本节点、placeholder、title、aria-label、<title>、对话框内文本里的中文。
// 假按钮：每个视图里的每个可见、可用按钮/可点击链接，在刷新后的同一状态下点击，观察 DOM 变化、对话框、下载、地址变化、剪贴板写入、新窗口、焦点移动。
let chromium;
try { chromium = require('playwright-core').chromium; } catch (e) { console.error('SKIP: 找不到 playwright-core / playwright-core not found'); process.exit(3); }
const http = require('http'); const fs = require('fs'); const path = require('path');
// 找 Chromium：先 CHROMIUM_PATH，再在常见目录里找。优先无头 shell（体积小、在容器里最稳），其次完整 chrome。
// Find Chromium: CHROMIUM_PATH first, then common folders; prefer the headless shell, then full chrome.
function findChromium() {
  if (process.env.CHROMIUM_PATH && fs.existsSync(process.env.CHROMIUM_PATH)) return process.env.CHROMIUM_PATH;
  const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, path.join(require('os').homedir(), '.cache/ms-playwright'), '/opt/playwright', '/inner_container/opt/playwright', '/ms-playwright'].filter(Boolean);
  const found = [];
  const walk = (d, depth) => { try { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isFile() && /^(chrome-headless-shell|headless_shell|chrome)$/.test(e.name)) found.push(f); else if (e.isDirectory() && depth > 0) walk(f, depth - 1); } } catch (e) { /* 目录不存在 */ } };
  roots.forEach((r) => walk(r, 4));
  const rank = (f) => (/headless/.test(path.basename(f)) ? 0 : 1);
  found.sort((a, b) => rank(a) - rank(b));
  return found[0] || null;
}
// 容器里完整 chrome 会因 crashpad 启动失败，关掉崩溃上报即可 / full chrome dies on crashpad in containers; disable it
const LAUNCH_ARGS = ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--disable-crash-reporter', '--disable-crashpad-for-testing'];
const H = findChromium();
if (!H) { console.error('SKIP: 找不到 Chromium，请设置 CHROMIUM_PATH / Chromium not found; set CHROMIUM_PATH'); process.exit(3); }
const [repo, key, outArg] = process.argv.slice(2);
const out = outArg || path.join(require('os').tmpdir(), `acceptance-${key}.json`);
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain' };
const click = (re) => async (p) => { const b = p.getByRole('button', { name: re }).first(); if (await b.count() && await b.isVisible()) { await b.click(); await p.waitForTimeout(300); } };
const hash = (h) => async (p) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(300); };
const tab = (sel) => async (p) => { await p.click(sel); await p.waitForTimeout(250); };
const P = {
  office: { dir: '商场物业办公工具台-20261229', lang: ['pm_toolbox:lang', 'en'],
    seed: async (p) => { await hash('#/')(p); await click(/Load demo data|载入演示数据/)(p); await click(/Replace and load|覆盖载入/)(p); await click(/Remind me later|稍后提醒/)(p); },
    views: [['home', hash('#/')], ['schedule', hash('#/schedule')], ['attendance', hash('#/attendance')], ['boxes', hash('#/boxes')], ['inspection', hash('#/inspection')], ['data', hash('#/data')]] },
  studio: { dir: 'XiaodingStudio网站新版-20261229', lang: ['xd-lang', 'en'], seed: async () => {}, views: [['index', async () => {}], ['about', async (p, base) => { await p.goto(base + 'about.html'); await p.waitForTimeout(400); }]] },
  aiboard: { dir: 'AI订阅与额度看板-20261229', lang: ['ai-quota-board:lang', 'en'], seed: async (p) => { await p.click('#btnDemo'); await p.waitForTimeout(300); }, views: [['main', async () => {}]] },
  freelance: { dir: '接单作品集与报价工具-20261229', lang: ['fk_lang', 'en'],
    seed: async () => {},
    views: [['works', tab('[data-tab="works"]')], ['quote', async (p) => { await tab('[data-tab="quote"]')(p); await p.fill('#qQty', '2'); await p.locator('#qQty').dispatchEvent('input'); }], ['tpl', tab('[data-tab="tpl"]')], ['orders', tab('[data-tab="orders"]')]] },
  toolset: { dir: 'all-in-one-toolbox-web', lang: ['webtoolset.lang', 'en'], seed: async () => {}, views: 'nav' },
  ledger: { dir: '域名与云资源台账看板-20261229', lang: ['domain-cloud-ledger:lang', 'en'], seed: async (p) => { await p.click('#btnDemo'); await p.waitForTimeout(300); },
    views: [['domain', tab('[data-tab="domain"]')], ['cloud', tab('[data-tab="cloud"]')], ['sum', tab('[data-tab="sum"]')]] },
};
const THEME_BTN = { office: '#theme-btn', studio: '#themeBtn', aiboard: '#btnTheme', freelance: '#btnTheme', toolset: '#theme', ledger: '#btnTheme' };
const cfg = P[key];
if (!cfg) { console.error('未知项目 / unknown project: ' + key + '（可选 / choose: ' + Object.keys(P).join(', ') + '）'); process.exit(2); }
const root = path.join(repo, cfg.dir);
const CJK = /[\u3400-\u9fff\u3000-\u303f\uff00-\uffef]/;

(async () => {
  const srv = http.createServer((q, s) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; const f = path.join(root, u); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.statusCode = 404; return s.end(); } s.setHeader('Content-Type', MIME[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(s); });
  await new Promise((r) => srv.listen(0, r));
  const base = `http://localhost:${srv.address().port}/`;
  let b;
  try { b = await chromium.launch({ executablePath: H, args: LAUNCH_ARGS, timeout: 30000 }); }
  catch (e) { console.error('SKIP: Chromium 启动失败 / could not launch Chromium (' + H + '): ' + e.message.split('\n')[0]); srv.close(); process.exit(3); }
  const result = { key, bilingual: [], buttons: [], errors: [] };

  async function fresh(lang) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: lang === 'en' ? 'en-US' : 'zh-CN', acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
    await ctx.route(/^(?!http:\/\/localhost)/, (r) => r.abort());
    await ctx.addInitScript(([k, v]) => { try { if (!sessionStorage.getItem('__init')) { localStorage.clear(); localStorage.setItem(k, v); sessionStorage.setItem('__init', '1'); } } catch (e) {} }, [cfg.lang[0], lang]);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => result.errors.push(`[${lang}] ${e.message}`));
    await p.goto(base + 'index.html', { waitUntil: 'load' }); await p.waitForTimeout(300);
    await cfg.seed(p);
    return { ctx, p };
  }
  async function viewList(p) {
    if (cfg.views !== 'nav') return cfg.views;
    const n = await p.locator('#nav button').count();
    const vs = [];
    for (let i = 0; i < n; i++) vs.push([`tool${i}`, async (pg) => { await pg.locator('#nav button').nth(i).click(); await pg.waitForTimeout(250); const s = pg.getByRole('button', { name: /Use example|填入示例/ }).first(); if (await s.count() && await s.isVisible()) { await s.click(); await pg.waitForTimeout(300); } }]);
    return vs;
  }
  // 双语：英文模式
  {
    const { ctx, p } = await fresh('en');
    const views = await viewList(p);
    for (const [name, go] of views) {
      await go(p, base);
      const hits = await p.evaluate((re) => {
        const R = new RegExp(re); const out = new Set();
        const vis = (el) => { const st = getComputedStyle(el); return st.display !== 'none' && st.visibility !== 'hidden' && el.getClientRects().length; };
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let n; while ((n = w.nextNode())) { const t = n.nodeValue.trim(); if (t && R.test(t) && n.parentElement && vis(n.parentElement) && !n.parentElement.closest('textarea,input,[data-userdata]')) out.add('text: ' + t.slice(0, 80)); }
        for (const el of document.querySelectorAll('[placeholder],[title],[aria-label]')) for (const a of ['placeholder', 'title', 'aria-label']) { const v = el.getAttribute(a); if (v && R.test(v)) out.add(a + ': ' + v.slice(0, 80)); }
        if (R.test(document.title)) out.add('document.title: ' + document.title);
        return [...out];
      }, CJK.source);
      result.bilingual.push({ view: name, lang: await p.evaluate(() => document.documentElement.lang), hits });
    }
    await ctx.close();
  }
  // 假按钮：中文模式，每个按钮在新页面里点
  {
    const { ctx, p } = await fresh('zh');
    const views = await viewList(p);
    await ctx.close();
    for (const [name, go] of views) {
      const probe = await fresh('zh'); await go(probe.p, base);
      const list = await probe.p.evaluate(() => {
        const vis = (el) => { const st = getComputedStyle(el); const r = el.getBoundingClientRect(); return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
        const els = [...document.querySelectorAll('button, a[href], [role="button"], [role="tab"], summary, label[for], input[type="checkbox"], input[type="file"]')].filter((e) => vis(e) && !e.disabled && !e.closest('[hidden]') && !(e.closest('details:not([open])') && e.tagName !== 'SUMMARY'));
        return els.map((e, i) => { e.setAttribute('data-audit', String(i)); return { i, tag: e.tagName.toLowerCase(), text: (e.innerText || e.getAttribute('aria-label') || e.getAttribute('title') || e.value || '').trim().slice(0, 30), href: e.getAttribute('href') || '' }; });
      });
      await probe.ctx.close();
      for (const it of list.slice(0, 60)) {
        const { ctx: c2, p: pg } = await fresh('zh'); await go(pg, base);
        await pg.evaluate(() => {
          const vis = (el) => { const st = getComputedStyle(el); const r = el.getBoundingClientRect(); return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
          [...document.querySelectorAll('button, a[href], [role="button"], [role="tab"], summary, label[for], input[type="checkbox"], input[type="file"]')].filter((e) => vis(e) && !e.disabled && !e.closest('[hidden]')).forEach((e, i) => e.setAttribute('data-audit', String(i)));
          window.__mut = 0; new MutationObserver((m) => { window.__mut += m.length; }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
          window.__clip = 0; try { const w = navigator.clipboard.writeText.bind(navigator.clipboard); navigator.clipboard.writeText = (t) => { window.__clip++; return w(t); }; } catch (e) {}
          const ex = document.execCommand.bind(document); document.execCommand = (c, ...a) => { if (c === 'copy') window.__clip++; return ex(c, ...a); };
          window.__print = 0; window.print = () => { window.__print++; };
          window.__open = 0; const wo = window.open; window.open = (...a) => { window.__open++; return null; };
          const ac = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) window.__dl = (window.__dl || 0) + 1; return ac.call(this); };
        });
        const before = pg.url();
        let dialog = 0, download = 0, popup = 0, chooser = 0;
        pg.on('dialog', (d) => { dialog++; d.dismiss().catch(() => {}); });
        pg.on('download', () => { download++; });
        pg.on('filechooser', () => { chooser++; });
        c2.on('page', () => { popup++; });
        const loc = pg.locator(`[data-audit="${it.i}"]`);
        let err = '';
        try { if (await loc.count()) await loc.click({ timeout: 2000 }); else err = 'gone'; } catch (e) { err = e.message.split('\n')[0].slice(0, 80); }
        await pg.waitForTimeout(400);
        const st = await pg.evaluate((idx) => { const el = document.querySelector(`[data-audit="${idx}"]`); const f = el && el.form; return { nativeInvalid: !!(f && el.type === 'submit' && !f.checkValidity()), mut: window.__mut || 0, clip: window.__clip || 0, print: window.__print || 0, open: window.__open || 0, dl: window.__dl || 0, focus: document.activeElement && document.activeElement !== document.body }; }, it.i);
        const urlChanged = pg.url() !== before;
        const benign = it.tag === 'label' || (it.tag === 'a' && /^#|^index\.html$|^about\.html$|^mailto:|^\{\{/.test(it.href)) || /跳到正文|Skip/.test(it.text);
        const effect = benign || st.nativeInvalid || st.mut > 0 || dialog || download || popup || chooser || st.clip || st.print || st.open || st.dl || urlChanged;
        result.buttons.push({ view: name, ...it, effect: !!effect, detail: { ...st, dialog, download, popup, chooser, urlChanged }, err });
        await c2.close();
      }
    }
  }
  // 主题三档：默认跟随系统；点击循环 跟随系统→浅色→深色→跟随系统；刷新后保持；手机和电脑都测
  result.theme = [];
  for (const [w, scheme] of [[1280, 'dark'], [1280, 'light'], [375, 'dark']]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 800 }, colorScheme: scheme, isMobile: w < 800, hasTouch: w < 800 });
    await ctx.route(/^(?!http:\/\/localhost)/, (r) => r.abort());
    const p = await ctx.newPage(); await p.goto(base + 'index.html', { waitUntil: 'load' }); await p.waitForTimeout(300);
    const th = () => p.evaluate(() => document.documentElement.getAttribute('data-theme'));
    const sel = THEME_BTN[key];
    const clickTheme = async () => {
      if (!(await p.locator(sel).isVisible())) { const m = p.locator('#menuBtn'); if (await m.count() && await m.isVisible()) await m.click(); await p.waitForTimeout(150); }
      await p.locator(sel).click(); await p.waitForTimeout(150);
    };
    const seq = [await th()];
    for (let i = 0; i < 3; i++) { await clickTheme(); seq.push(await th()); }
    await clickTheme(); await clickTheme(); // 到“深色”
    const chosen = await th();
    await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(300);
    const afterReload = await th();
    const other = scheme === 'dark' ? 'light' : 'dark';
    // 期望：seq = [系统, light, dark, 系统]；第二轮停在 dark，刷新后仍为 dark
    const ok = seq[0] === scheme && seq[1] === 'light' && seq[2] === 'dark' && seq[3] === scheme && chosen === 'dark' && afterReload === 'dark';
    result.theme.push({ width: w, scheme, seq, afterReload, ok, other });
    await ctx.close();
  }
  // 手机 / 电脑横向溢出
  result.overflow = [];
  for (const w of [320, 375, 1440]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 800 }, isMobile: w < 800, hasTouch: w < 800 });
    await ctx.route(/^(?!http:\/\/localhost)/, (r) => r.abort());
    const p = await ctx.newPage(); await p.goto(base + 'index.html', { waitUntil: 'load' }); await p.waitForTimeout(300); await cfg.seed(p);
    const vs = cfg.views === 'nav' ? [['main', async () => {}]] : cfg.views;
    for (const [name, go] of vs) { await go(p, base); await p.waitForTimeout(200); const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (o > 1) result.overflow.push({ width: w, view: name, over: o }); }
    await ctx.close();
  }
  await b.close(); srv.close();
  fs.writeFileSync(out, JSON.stringify(result, null, 1));
  const noEff = result.buttons.filter((x) => !x.effect);
  if (!result.buttons.length) result.errors.push('没有找到任何可点击的按钮 / no clickable buttons found');
  const cjk = result.bilingual.reduce((a, v) => a + v.hits.length, 0);
  console.log(`${key}: theme3=${result.theme.filter((x) => x.ok).length}/${result.theme.length} overflow=${result.overflow.length} views=${result.bilingual.length} enCJK=${cjk} buttons=${result.buttons.length} noEffect=${noEff.length} pageErrors=${result.errors.length}`);
  for (const v of result.bilingual) for (const h of v.hits) console.log(`  [en ${v.view}] ${h}`);
  for (const o of result.overflow) console.log(`  [overflow] ${o.width}px ${o.view} +${o.over}px`);
  for (const x of noEff) console.log(`  [noeffect ${x.view}] <${x.tag}> "${x.text}" ${x.href} ${x.err}`);
  for (const e of [...new Set(result.errors)].slice(0, 5)) console.log('  [pageerror] ' + e);
  const realCjk = result.bilingual.reduce((a, v) => a + v.hits.filter((h) => h !== 'text: 中文').length, 0);
  const themeBad = result.theme.filter((x) => !x.ok);
  for (const x of themeBad) console.log(`  [theme] ${x.width}px 系统=${x.scheme} 顺序=${x.seq.join('→')} 刷新后=${x.afterReload}`);
  const bad = noEff.length + realCjk + result.errors.length + result.overflow.length + themeBad.length;
  console.log(bad ? `FAIL ${key}` : `PASS ${key}`);
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
