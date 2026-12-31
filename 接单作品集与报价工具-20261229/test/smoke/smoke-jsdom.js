/* jsdom 冒烟测试：覆盖主要交互。jsdom 不随仓库提供，需自行指定：
   NODE_PATH=/opt/kiro-agent/node_modules node --test test/smoke/smoke-jsdom.js
   jsdom 没有 canvas / createImageBitmap / IntersectionObserver / 剪贴板，这里用桩模拟，只验证本工具的流程与分支。 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '../..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
// 等条件成立（默认最多 10 秒）。机器慢时固定 sleep 不够，这里改为等真正的完成信号。
async function waitFor(cond, what, ms = 10000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (cond()) return; await sleep(10); }
  throw new Error('等待超时 / timed out waiting for: ' + what);
}
// 导入文件：等上一次导入的防重复锁释放 → 选文件 → 等这次读取完成且锁释放
async function importFile(t, f) {
  await waitFor(() => !t.$('btnImport').disabled, '导入按钮可用');
  t.setFiles(t.$('fileImport'), [f]);
  await sleep(0);
  await waitFor(() => !t.$('btnImport').disabled, '导入完成');
}
const LOCK = 450; // app.js 的防重复点击锁 400ms

// opts.lang：模拟浏览器语言（navigator.language，jsdom 默认 en-US）；
// 存储里没有语言设置时默认写入 fk_lang=zh，保持下面的中文断言不变；opts.keepLang 为 true 时不写，测试按浏览器语言自动选择
function boot(storage, opts) {
  opts = opts || {};
  if (!opts.keepLang && !(storage && storage.fk_lang)) storage = Object.assign({ fk_lang: 'zh' }, storage || {});
  const raw = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const html = raw.replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/', pretendToBeVisual: true });
  const w = dom.window;
  if (opts.lang) Object.defineProperty(w.navigator, 'language', { value: opts.lang, configurable: true });
  const ctx = { confirmAnswer: true, confirms: [], objectUrls: 0, observed: [], copied: null, drawThrows: false, decodeFails: false };
  w.confirm = msg => { ctx.confirms.push(msg); return ctx.confirmAnswer; };
  w.scrollTo = () => {};
  w.URL.createObjectURL = () => { ctx.objectUrls++; return 'blob:x'; };
  w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = function () {}; // 不真的触发下载
  // 图片解码/压缩桩
  w.createImageBitmap = () => ctx.decodeFails ? Promise.reject(new Error('decode')) :
    new Promise(r => setTimeout(() => r({ width: 4000, height: 3000, close() { ctx.closed = true; } }), 20));
  // jsdom 的 <img> 不会真正解码，这里模拟 img.decode()：decodeFails 时失败（如非 Safari 打开 HEIC）
  w.HTMLImageElement.prototype.decode = function () { return ctx.decodeFails ? Promise.reject(new Error('EncodingError')) : Promise.resolve(); };
  w.HTMLCanvasElement.prototype.getContext = function () {
    return { fillRect() {}, set fillStyle(v) {}, drawImage() { if (ctx.drawThrows) { const e = new Error('The canvas has been tainted'); e.name = 'SecurityError'; throw e; } } };
  };
  w.HTMLCanvasElement.prototype.toBlob = function (cb) { ctx.canvasSize = [this.width, this.height]; cb(new w.Blob([new Uint8Array([255, 216, 255, 224])], { type: 'image/jpeg' })); };
  if (opts.io !== false) {
    w.IntersectionObserver = class { constructor(cb) { this.cb = cb; ctx.io = this; } observe(el) { ctx.observed.push(el); } unobserve() {} fire() { this.cb(ctx.observed.map(target => ({ target, isIntersecting: true }))); } };
  }
  if (opts.clipboard) {
    Object.defineProperty(w, 'isSecureContext', { value: true });
    Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: t => opts.clipboard === 'reject' ? Promise.reject(new Error('denied')) : (ctx.copied = t, Promise.resolve()) } });
  }
  // execCommand 桩：记录实际被选中的文字，用来验证回退复制是否完整（含换行）
  w.document.execCommand = cmd => {
    if (opts.execFails) return false;
    const el = w.document.activeElement;
    ctx.copied = el.value.slice(el.selectionStart, el.selectionEnd);
    return cmd === 'copy';
  };
  if (storage) Object.keys(storage).forEach(k => w.localStorage.setItem(k, storage[k]));
  if (opts.quota) { // 模拟存储写满：指定 key 写入时抛 QuotaExceededError
    const orig = w.Storage.prototype.setItem;
    w.Storage.prototype.setItem = function (k, v) {
      if (opts.quota(k, v)) { const e = new w.DOMException('full', 'QuotaExceededError'); throw e; }
      return orig.call(this, k, v);
    };
  }
  // 防闪烁脚本（head 里的内联 script）先执行一遍，记录它设置的 <html lang>
  const headJs = /<head>[\s\S]*?<script>([\s\S]*?)<\/script>/.exec(raw)[1];
  w.eval(headJs); ctx.headLang = w.document.documentElement.getAttribute('lang');
  ['i18n.js', 'lib.js', 'app.js'].forEach(f => w.eval(fs.readFileSync(path.join(root, f), 'utf8')));
  const $ = id => w.document.getElementById(id);
  const fire = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true }));
  const submit = id => fire($(id), 'submit');
  const setFiles = (inp, files) => { Object.defineProperty(inp, 'files', { value: files, configurable: true }); fire(inp, 'change'); };
  const toast = () => $('toast').textContent;
  const dump = () => { const o = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); o[k] = w.localStorage.getItem(k); } return o; };
  return { w, $, ctx, fire, submit, setFiles, toast, dump, doc: w.document };
}
function setVal(t, id, v) { t.$(id).value = v; t.fire(t.$(id), 'input'); }
function addOrder(t, o) {
  t.$('oName').value = o.name; t.$('oProject').value = o.project; t.$('oAmount').value = String(o.amount);
  t.$('oCur').value = o.cur || 'USD'; t.$('oStatus').value = o.status || '进行中'; t.$('oDue').value = o.due || '';
  t.submit('oForm');
}
function ymd(offset) { const d = new Date(); d.setDate(d.getDate() + offset); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

test('启动：空状态、默认报价、8 个模板、Alex 占位', () => {
  const t = boot();
  assert.ok(t.$('loading').hidden);
  assert.match(t.$('wList').textContent, /还没有作品/);
  assert.match(t.$('oList').textContent, /还没有订单/);
  assert.match(t.$('qResult').textContent, /^USD 135 - 180/);
  assert.match(t.$('qText').value, /^Hi there,/);
  assert.strictEqual(t.doc.querySelectorAll('#tList textarea').length, 8);
  assert.match(t.$('tList').textContent, /邀请反馈/);
  assert.ok(!/催评价/.test(t.doc.body.innerHTML));
  assert.strictEqual(t.$('qName').placeholder, 'Alex');
});

test('标签页与主题切换；导入按钮是真按钮', () => {
  const t = boot();
  t.doc.querySelector('[data-tab=quote]').click();
  assert.ok(t.$('works').hidden && !t.$('quote').hidden);
  // 界面打磨：三态循环 跟随系统 → 浅色 → 深色 → 跟随系统，按钮显示当前状态；跟随系统时删除 fk_theme
  const html = t.doc.documentElement;
  assert.strictEqual(t.$('btnTheme').textContent, '主题：跟随系统');
  t.$('btnTheme').click();
  assert.strictEqual(t.$('btnTheme').textContent, '主题：浅色'); assert.strictEqual(html.dataset.theme, 'light');
  assert.strictEqual(t.w.localStorage.getItem('fk_theme'), 'light');
  t.$('btnTheme').click();
  assert.strictEqual(t.$('btnTheme').textContent, '主题：深色'); assert.strictEqual(html.dataset.theme, 'dark');
  assert.match(t.$('btnTheme').getAttribute('aria-label'), /主题：深色/);
  assert.strictEqual(t.w.localStorage.getItem('fk_theme'), 'dark');
  t.$('btnTheme').click();
  assert.strictEqual(t.$('btnTheme').textContent, '主题：跟随系统'); assert.strictEqual(t.w.localStorage.getItem('fk_theme'), null);
  // 旧版本存的 dark 原样沿用
  const t3 = boot({ fk_theme: 'dark' });
  assert.strictEqual(t3.doc.documentElement.dataset.theme, 'dark'); assert.strictEqual(t3.$('btnTheme').textContent, '主题：深色');
  let clicked = false; t.$('fileImport').click = () => { clicked = true; };
  t.$('btnImport').click(); assert.ok(clicked);
});

test('报价：非法数量/天数提示、自动加急提示、千分位与客户昵称', () => {
  const t = boot();
  setVal(t, 'qQty', '0');
  assert.ok(!t.$('qWarn').hidden); assert.match(t.$('qWarn').textContent, /至少为 1/);
  setVal(t, 'qQty', '1'); assert.ok(t.$('qWarn').hidden);
  setVal(t, 'qDays', '');
  assert.match(t.$('qResult').textContent, /^USD 135 - 180/, '天数清空不应触发加急');
  setVal(t, 'qDays', '2');
  assert.ok(!t.$('qRushHint').hidden); assert.match(t.$('qRushHint').textContent, /自动按加急/);
  t.$('qRush').checked = true; t.fire(t.$('qRush'), 'change');
  assert.match(t.$('qRushHint').textContent, /不叠加/);
  assert.match(t.$('qResult').textContent, /^USD 175 - 235/);
  t.$('qService').value = '品牌识别'; t.fire(t.$('qService'), 'change');
  assert.strictEqual(t.$('qDays').value, '10');
  setVal(t, 'qQty', '3');
  assert.match(t.$('qResult').textContent, /^USD 2,105 - 2,810/);
  setVal(t, 'qName', 'Alex');
  assert.match(t.$('qText').value, /^Hi Alex,/);
  assert.match(t.$('qText').value, /Estimated price: USD 2,105 - 2,810/);
});

test('单价设置：空值/非法值不保存并标红，合法值保存并同步币种', async () => {
  const t = boot();
  const unit = t.$('pItems').querySelector('[data-f=unit]');
  unit.value = '';
  t.submit('pForm');
  assert.strictEqual(unit.getAttribute('aria-invalid'), 'true');
  assert.match(t.toast(), /未保存/);
  assert.strictEqual(t.w.localStorage.getItem('fk_prices'), null);
  assert.match(t.$('qResult').textContent, /^USD 135 - 180/, '报价仍用旧设置');
  await sleep(LOCK);
  unit.value = '200'; t.$('pCur').value = '$$';
  t.submit('pForm');
  assert.strictEqual(t.$('pCur').getAttribute('aria-invalid'), 'true');
  assert.strictEqual(t.w.localStorage.getItem('fk_prices'), null);
  await sleep(LOCK);
  t.$('pCur').value = 'eur'; t.$('pInc').value = '1.5';
  t.submit('pForm');
  assert.strictEqual(t.$('pInc').getAttribute('aria-invalid'), 'true', '含修改次数须为整数');
  await sleep(LOCK);
  t.$('pInc').value = '2'; t.submit('pForm');
  assert.match(t.toast(), /设置已保存/);
  const saved = JSON.parse(t.w.localStorage.getItem('fk_prices'));
  assert.strictEqual(saved.currency, 'EUR'); assert.strictEqual(saved.items.Logo.unit, 200);
  assert.match(t.$('qResult').textContent, /^EUR 180 - 240/);
  assert.match(t.$('qText').value, /EUR 180 - 240/);
  assert.strictEqual(t.$('oCur').value, 'USD', '订单表单在下一次重置时才带出新币种');
  t.ctx.confirmAnswer = false; t.$('pReset').click();
  assert.strictEqual(JSON.parse(t.w.localStorage.getItem('fk_prices')).currency, 'EUR', '取消确认不恢复');
  t.ctx.confirmAnswer = true; t.$('pReset').click();
  assert.strictEqual(JSON.parse(t.w.localStorage.getItem('fk_prices')).currency, 'USD');
});

test('复制：Clipboard API、execCommand 回退保留换行、失败弹出手动复制框', async () => {
  let t = boot(null, { clipboard: true });
  t.$('qCopy').click(); await sleep(10);
  assert.strictEqual(t.ctx.copied, t.$('qText').value);
  assert.match(t.toast(), /已复制/);

  t = boot(); // 无 Clipboard API -> execCommand
  setVal(t, 'tName', 'Alex'); setVal(t, 'tProject', '示例公司 Logo');
  t.doc.querySelector('[data-act=copy][data-id=brief]').click(); await sleep(10);
  assert.ok(t.ctx.copied.includes('\n\n1. Preferred style'), '换行完整');
  assert.ok(t.ctx.copied.startsWith('Hi Alex,') && t.ctx.copied.endsWith('Best regards'), '首尾完整');
  assert.ok(t.ctx.copied.includes('"示例公司 Logo"'));
  assert.strictEqual(t.doc.querySelectorAll('body > textarea').length, 0, '临时 textarea 已移除');

  t = boot(null, { clipboard: 'reject', execFails: true });
  t.$('qCopy').click(); await sleep(10);
  assert.ok(!t.$('copyBox').hidden);
  assert.strictEqual(t.$('copyBoxText').value, t.$('qText').value);
  t.$('copyBoxClose').click(); assert.ok(t.$('copyBox').hidden);
});

test('模板：特殊字符变量、多次出现全部替换、保存与恢复默认需确认', async () => {
  const t = boot();
  const ta = t.$('tb_confirm');
  ta.value = '{name} / {name} / {project}';
  t.doc.querySelector('[data-act=save][data-id=confirm]').click();
  assert.strictEqual(JSON.parse(t.w.localStorage.getItem('fk_tpls')).confirm, '{name} / {name} / {project}');
  setVal(t, 'tName', '$&{project}'); setVal(t, 'tProject', '$1');
  t.doc.querySelector('[data-act=copy][data-id=confirm]').click(); await sleep(10);
  assert.strictEqual(t.ctx.copied, '$&{project} / $&{project} / $1');
  t.ctx.confirmAnswer = false;
  t.doc.querySelector('[data-act=reset][data-id=confirm]').click();
  assert.strictEqual(ta.value, '{name} / {name} / {project}');
  assert.match(t.ctx.confirms.pop(), /恢复该模板默认/);
  t.ctx.confirmAnswer = true;
  t.doc.querySelector('[data-act=reset][data-id=confirm]').click();
  assert.match(ta.value, /^Hi \{name\},/);
  assert.ok(!('confirm' in JSON.parse(t.w.localStorage.getItem('fk_tpls'))));
});

test('防重复点击：连点导出只下载一次、连按保存订单只存一条', async () => {
  const t = boot();
  t.$('btnExport').click(); t.$('btnExport').click(); t.$('btnExport').click();
  assert.strictEqual(t.ctx.objectUrls, 1);
  await sleep(LOCK);
  t.$('btnExport').click(); assert.strictEqual(t.ctx.objectUrls, 2, '锁会释放');
  t.$('oName').value = 'Alex'; t.$('oProject').value = '示例公司海报'; t.$('oAmount').value = '100';
  t.submit('oForm');
  t.$('oName').value = 'Alex'; t.$('oProject').value = '示例公司海报'; t.$('oAmount').value = '100';
  t.submit('oForm');
  assert.strictEqual(JSON.parse(t.w.localStorage.getItem('fk_orders')).length, 1);
});

test('作品：新增无图作品、搜索筛选、编辑、删除', async () => {
  const t = boot();
  t.$('wAdd').click(); t.$('wTitle').value = '示例公司 Logo'; t.$('wCatSel').value = 'Logo'; t.$('wNote').value = '极简';
  t.submit('wForm');
  assert.ok(t.$('wForm').hidden);
  assert.strictEqual(t.doc.querySelectorAll('.work').length, 1);
  await sleep(LOCK);
  t.$('wAdd').click(); t.$('wTitle').value = '音乐节海报'; t.$('wCatSel').value = '海报'; t.submit('wForm');
  assert.strictEqual(t.doc.querySelectorAll('.work').length, 2);
  setVal(t, 'wSearch', '极简'); assert.strictEqual(t.doc.querySelectorAll('.work').length, 1);
  setVal(t, 'wSearch', ''); t.$('wCat').value = '海报'; t.fire(t.$('wCat'), 'change');
  assert.strictEqual(t.doc.querySelectorAll('.work').length, 1);
  t.$('wCat').value = 'Logo'; t.fire(t.$('wCat'), 'change');
  t.doc.querySelector('.work [data-act=edit]').click();
  assert.strictEqual(t.$('wTitle').value, '示例公司 Logo');
  await sleep(LOCK);
  t.$('wTitle').value = '示例公司 Logo v2'; t.submit('wForm');
  assert.match(t.$('wList').textContent, /v2/);
  t.doc.querySelector('.work [data-act=del]').click();
  t.$('wCat').value = ''; t.fire(t.$('wCat'), 'change');
  assert.strictEqual(t.doc.querySelectorAll('.work').length, 1);
});

test('图片：压缩到 ≤1024、异步解码、懒加载生效', async () => {
  const t = boot();
  t.$('wAdd').click(); t.$('wTitle').value = '示例公司 VI';
  t.setFiles(t.$('wFile'), [new t.w.File([new Uint8Array(10)], 'a.jpg', { type: 'image/jpeg' })]);
  assert.match(t.$('wPreview').textContent, /压缩中/);
  assert.ok(t.$('wSave').disabled, '压缩期间禁止保存');
  // 等压缩真正完成（解码桩 20ms + toBlob + 读成 dataURL），不用固定 60ms
  await waitFor(() => t.ctx.canvasSize && !t.$('wSave').disabled && t.$('wPreview').querySelector('img'), '图片压缩完成');
  assert.deepStrictEqual(t.ctx.canvasSize, [1024, 768]);
  assert.ok(t.ctx.closed, 'ImageBitmap 已释放');
  assert.ok(!t.$('wSave').disabled);
  assert.match(t.$('wPreview').querySelector('img').src, /^data:image\/jpeg;base64,/);
  t.submit('wForm');
  const img = t.doc.querySelector('.work img');
  assert.ok(!img.hasAttribute('src'), '进入视口前不加载');
  assert.ok(!t.$('wList').innerHTML.includes('data:image'), 'dataURL 不拼进列表 HTML');
  t.ctx.io.fire();
  assert.match(img.src, /^data:image\/jpeg/);
  // 无 IntersectionObserver 时直接加载
  const t2 = boot(t.dump(), { io: false });
  assert.match(t2.doc.querySelector('.work img').src, /^data:image\/jpeg/);
});

test('图片：拒绝 SVG/非图片/超大文件；canvas 污染与 HEIC 解码失败不会卡住', async () => {
  const t = boot();
  t.$('wAdd').click();
  t.setFiles(t.$('wFile'), [new t.w.File(['<svg onload="alert(1)"/>'], 'x.svg', { type: 'image/svg+xml' })]);
  assert.match(t.toast(), /不支持 SVG/);
  t.setFiles(t.$('wFile'), [new t.w.File(['hi'], 'a.txt', { type: 'text/plain' })]);
  assert.match(t.toast(), /请选择图片文件/);
  t.setFiles(t.$('wFile'), [{ name: 'big.jpg', type: 'image/jpeg', size: 45 * 1024 * 1024 }]);
  assert.match(t.toast(), /超过 20MB（当前 45.0MB）/);
  t.ctx.drawThrows = true;
  t.setFiles(t.$('wFile'), [new t.w.File([new Uint8Array(10)], 'a.png', { type: 'image/png' })]);
  await sleep(60);
  assert.match(t.toast(), /tainted/);
  assert.ok(!t.$('wSave').disabled, '出错后可继续保存');
  assert.ok(!/压缩中/.test(t.$('wPreview').textContent));
  t.ctx.drawThrows = false; t.ctx.decodeFails = true; // jsdom 的 Image 也无法解码，走完整失败链
  t.setFiles(t.$('wFile'), [new t.w.File([new Uint8Array(10)], 'IMG_0001.HEIC', { type: '' })]);
  await sleep(100);
  assert.match(t.toast(), /HEIC/);
  assert.ok(!t.$('wSave').disabled);
});

test('图片：压缩中取消并打开另一张表单，旧结果不会串进新表单', async () => {
  const t = boot();
  t.$('wAdd').click(); t.$('wTitle').value = 'A';
  t.setFiles(t.$('wFile'), [new t.w.File([new Uint8Array(10)], 'a.jpg', { type: 'image/jpeg' })]);
  t.$('wCancel').click(); t.$('wAdd').click(); t.$('wTitle').value = 'B';
  await sleep(60);
  assert.strictEqual(t.$('wPreview').innerHTML, '');
  t.submit('wForm');
  assert.strictEqual(JSON.parse(t.w.localStorage.getItem('fk_works'))[0].img, '');
});

test('存储写满：新图片降级为只存文字；编辑旧作品写入失败不会删掉旧图', async () => {
  const img = 'data:image/jpeg;base64,' + 'A'.repeat(400);
  const seed = { fk_works: JSON.stringify([{ id: 'w1', title: '示例公司 Logo', cat: 'Logo', note: '', img, t: 1 }]) };
  let full = true;
  const t = boot(seed, { quota: (k, v) => k === 'fk_works' && full && v.length > 300 });
  t.$('wAdd').click(); t.$('wTitle').value = '新作品';
  t.setFiles(t.$('wFile'), [new t.w.File([new Uint8Array(10)], 'a.jpg', { type: 'image/jpeg' })]);
  await sleep(60);
  t.submit('wForm');
  assert.match(t.toast(), /保存失败：浏览器存储已满/);
  let saved = JSON.parse(t.w.localStorage.getItem('fk_works'));
  assert.strictEqual(saved.length, 1, '整体放不下（旧图本身已超限）时回滚，不写半截');
  assert.strictEqual(saved[0].img, img);
  await sleep(LOCK);
  t.doc.querySelector('.work [data-act=edit]').click();
  t.$('wTitle').value = '改个名'; t.submit('wForm');
  assert.match(t.toast(), /保存失败/);
  saved = JSON.parse(t.w.localStorage.getItem('fk_works'));
  assert.strictEqual(saved[0].img, img); assert.strictEqual(saved[0].title, '示例公司 Logo');
  assert.ok(!t.$('wForm').hidden, '失败时表单保持打开，内容不丢');
});

test('存储写满：只有新图片放不下时保留文字', async () => {
  const t = boot(null, { quota: (k, v) => k === 'fk_works' && v.includes('data:image') });
  t.$('wAdd').click(); t.$('wTitle').value = '示例公司海报';
  t.setFiles(t.$('wFile'), [new t.w.File([new Uint8Array(10)], 'a.jpg', { type: 'image/jpeg' })]);
  await sleep(60);
  t.submit('wForm');
  assert.match(t.toast(), /新图片未保存，其余内容已保存/);
  const saved = JSON.parse(t.w.localStorage.getItem('fk_works'));
  assert.strictEqual(saved[0].title, '示例公司海报'); assert.strictEqual(saved[0].img, '');
});

test('订单：逾期提醒、今天截止、已完成不提醒、排序、币种与千分位', async () => {
  const t = boot();
  const orders = [
    { name: 'Alex', project: '已完成旧单', amount: 50, status: '已完成', due: ymd(-10) },
    { name: 'Alex', project: '今天交', amount: 1234.5, status: '进行中', due: ymd(0), cur: 'EUR' },
    { name: 'Alex', project: '逾期单', amount: 2000, status: '待交付', due: ymd(-1) },
    { name: 'Alex', project: '下周', amount: 80, status: '进行中', due: ymd(7) },
    { name: 'Alex', project: '已取消逾期', amount: 10, status: '已取消', due: ymd(-3) }
  ];
  for (const o of orders) { addOrder(t, o); await sleep(LOCK); }
  assert.ok(!t.$('alertBar').hidden);
  assert.strictEqual(t.$('alertBar').textContent, '有 1 个订单已逾期：Alex/逾期单');
  const cards = [...t.doc.querySelectorAll('#oList .order')].map(c => c.textContent);
  assert.match(cards[0], /逾期单.*USD 2,000.*已逾期/);
  assert.match(cards[1], /今天交.*EUR 1,234.50.*今天截止/);
  assert.ok(!/已逾期/.test(cards[1]), '截止日当天不算逾期');
  assert.match(cards[2], /下周/);
  assert.ok(/已完成旧单|已取消逾期/.test(cards[3]) && /已完成旧单|已取消逾期/.test(cards[4]));
  assert.strictEqual(t.doc.querySelectorAll('#oList .order.over').length, 1);
  // 编辑为已完成后提醒消失
  t.doc.querySelector('#oList .order [data-act=edit]').click();
  assert.strictEqual(t.$('oProject').value, '逾期单');
  t.$('oStatus').value = '已完成'; t.submit('oForm');
  assert.ok(t.$('alertBar').hidden);
  await sleep(LOCK);
  t.$('oName').value = 'Alex'; t.$('oProject').value = 'x'; t.$('oAmount').value = '10'; t.$('oCur').value = '元';
  t.submit('oForm');
  assert.match(t.toast(), /币种须为 3 位字母/);
});

test('导入：恶意备份被清洗，不产生可执行属性，页面不崩溃', async () => {
  const t = boot();
  const bad = {
    app: 'freelance-kit', version: 1,
    works: [{ id: 'x" onmouseover="alert(1)', title: '<img src=x onerror=alert(1)>', img: '" onerror="alert(1)' }, null, 42],
    orders: [{ id: '1"><script>alert(1)</script>', name: '<b>Alex</b>', project: '示例公司', amount: 1, status: '进行中' }],
    tpls: { review: '</textarea><img src=x onerror=alert(1)>' },
    prices: { currency: '<img src=x onerror=alert(1)>', items: { Logo: { unit: '"><svg onload=alert(1)>' } } }
  };
  await importFile(t, new t.w.File([JSON.stringify(bad)], 'b.json', { type: 'application/json' }));
  assert.match(t.ctx.confirms.pop(), /另有 2 条无效记录/);
  assert.match(t.toast(), /导入成功，跳过 2 条/);
  // head 里的防闪烁脚本和状态区的装饰图标（.state-icon svg）是页面自带的，不算注入
  assert.strictEqual(t.doc.querySelectorAll('[onerror],[onmouseover],[onload],body script,svg:not(.state-icon svg)').length, 0);
  assert.strictEqual(t.doc.querySelectorAll('#wList img').length, 0);
  assert.match(t.$('wList').textContent, /<img src=x onerror=alert\(1\)>/, '标题按文本显示');
  assert.strictEqual(t.$('tb_review').value, '</textarea><img src=x onerror=alert(1)>');
  assert.match(t.$('qResult').textContent, /^USD 135 - 180/);
  assert.strictEqual(t.$('fileImport').value, '');
  // 刷新后仍能正常启动
  const t2 = boot(t.dump());
  assert.ok(t2.$('loading').hidden); assert.strictEqual(t2.doc.querySelectorAll('.work').length, 1);
});

test('导入：版本校验、坏 JSON、写入失败整体回滚、重复导入结果一致、取消不改数据', async () => {
  const good = { app: 'freelance-kit', version: 1, works: [{ id: 'a', title: '示例公司 Logo', cat: 'Logo' }], orders: [{ id: 'o', name: 'Alex', project: '示例公司', amount: 99 }], tpls: {}, prices: {} };
  const file = (t, obj) => new t.w.File([typeof obj === 'string' ? obj : JSON.stringify(obj)], 'b.json', { type: 'application/json' });
  let t = boot();
  await importFile(t, file(t, Object.assign({}, good, { version: 9 })));
  assert.match(t.toast(), /更新版本/);
  await importFile(t, file(t, '{坏'));
  assert.match(t.toast(), /不是有效的 JSON/);
  t.ctx.confirmAnswer = false;
  await importFile(t, file(t, good));
  assert.strictEqual(t.w.localStorage.getItem('fk_works'), null, '取消确认不写入');
  t.ctx.confirmAnswer = true;
  await importFile(t, file(t, good));
  const first = t.dump();
  await importFile(t, file(t, good));
  assert.deepStrictEqual(t.dump(), first, '重复导入结果一致');
  assert.strictEqual(t.doc.querySelectorAll('.work').length, 1);

  // 写 fk_orders 时失败：fk_works 必须还原为导入前
  const seed = { fk_works: JSON.stringify([{ id: 'keep', title: '原有作品', cat: 'Logo' }]) };
  let armed = false;
  t = boot(seed, { quota: k => armed && k === 'fk_orders' });
  armed = true;
  await importFile(t, file(t, good));
  assert.match(t.toast(), /已还原/);
  assert.strictEqual(JSON.parse(t.w.localStorage.getItem('fk_works'))[0].id, 'keep');
  assert.strictEqual(t.w.localStorage.getItem('fk_orders'), null);
  assert.match(t.$('wList').textContent, /原有作品/);
});

test('坏的本地数据不会让页面启动失败', () => {
  const t = boot({ fk_prices: '{"items":{}}', fk_works: '[null,{"title":"x","img":"\\" onerror=alert(1)"}]', fk_orders: '{"a":1}', fk_tpls: '"str"' });
  assert.ok(t.$('loading').hidden, '没有进入加载出错状态');
  assert.match(t.$('qResult').textContent, /^USD 135 - 180/);
  assert.strictEqual(t.doc.querySelectorAll('.work').length, 1);
  assert.strictEqual(t.doc.querySelectorAll('[onerror]').length, 0);
  const t2 = boot({ fk_works: '{坏' });
  assert.ok(t2.$('loading').hidden); assert.match(t2.toast(), /部分数据读取失败/);
});

test('多标签页：其他标签页写入后本页同步，不会用旧数据覆盖', async () => {
  const t = boot();
  addOrder(t, { name: 'Alex', project: '本页订单', amount: 1 });
  await sleep(LOCK);
  // 模拟另一个标签页追加了一条订单
  const other = JSON.parse(t.w.localStorage.getItem('fk_orders'));
  other.unshift({ id: 'other1', name: 'Alex', project: '另一页订单', amount: 2, status: '进行中', due: '', t: Date.now() });
  t.w.localStorage.setItem('fk_orders', JSON.stringify(other));
  t.w.dispatchEvent(new t.w.StorageEvent('storage', { key: 'fk_orders', newValue: JSON.stringify(other) }));
  assert.match(t.$('oList').textContent, /另一页订单/);
  assert.match(t.toast(), /已同步/);
  addOrder(t, { name: 'Alex', project: '本页第二单', amount: 3 });
  const saved = JSON.parse(t.w.localStorage.getItem('fk_orders')).map(o => o.project);
  assert.deepStrictEqual(saved.sort(), ['另一页订单', '本页第二单', '本页订单'].sort());
  // 本页有未保存修改的模板不被覆盖
  t.$('tb_draft').value = '本页未保存';
  t.w.localStorage.setItem('fk_tpls', JSON.stringify({ draft: '别处改的', final: '别处改的 final' }));
  t.w.dispatchEvent(new t.w.StorageEvent('storage', { key: 'fk_tpls' }));
  assert.strictEqual(t.$('tb_draft').value, '本页未保存');
  assert.strictEqual(t.$('tb_final').value, '别处改的 final');
});

// 原来是一条测试包含三个场景；拆成三条，失败时能直接看出是哪一个场景（断言一条没删、没放宽）
test('界面状态①：空状态按钮可用（新增作品、填写第一个订单）', async () => {
  const t = boot();
  // 列表初始的加载占位在渲染后被替换
  assert.strictEqual(t.doc.querySelectorAll('#wList .state-loading, #oList .state-loading, #tList .state-loading').length, 0);
  const we = t.$('wList').querySelector('.state.state-empty');
  assert.ok(we && we.querySelector('.state-icon svg'), '作品空状态有 SVG 图标');
  we.querySelector('[data-sa=addWork]').click();
  assert.ok(!t.$('wForm').hidden, '「新增第一个作品」打开表单');
  // 像用户一样先切到「订单记录」再点按钮：隐藏面板里的元素在真实浏览器里拿不到焦点
  t.doc.querySelector('[data-tab="orders"]').click();
  assert.ok(!t.$('orders').hidden, '订单面板可见');
  const oe = t.$('oList').querySelector('[data-sa=addOrder]');
  assert.ok(oe, '订单空状态有「填写第一个订单」'); oe.click();
  assert.strictEqual(t.doc.activeElement, t.$('oName'), '「填写第一个订单」把焦点放到客户昵称');
});

test('界面状态②：在别的面板触发「填写第一个订单」也会切到订单面板并聚焦', async () => {
  const t = boot();
  assert.ok(t.$('orders').hidden, '初始在作品集面板');
  t.$('oList').querySelector('[data-sa=addOrder]').click();
  assert.ok(!t.$('orders').hidden, '自动切到订单面板');
  assert.ok(t.doc.querySelector('[data-tab="orders"]').classList.contains('on'), '标签高亮跟着切换');
  assert.strictEqual(t.doc.activeElement, t.$('oName'));
});

test('界面状态③：筛选无结果可清除', async () => {
  const t = boot();
  t.$('wList').querySelector('[data-sa=addWork]').click();
  t.$('wTitle').value = '示例公司 Logo'; t.$('wCatSel').value = 'Logo'; t.submit('wForm');
  await sleep(LOCK);
  assert.strictEqual(t.doc.querySelectorAll('.work').length, 1, '作品已保存');
  setVal(t, 'wSearch', '不存在的关键词');
  const clr = t.$('wList').querySelector('[data-sa=clearFilter]');
  assert.ok(clr, '筛选无结果有「清除筛选」');
  clr.click();
  assert.strictEqual(t.$('wSearch').value, ''); assert.strictEqual(t.doc.querySelectorAll('.work').length, 1);
});

test('界面状态④：读取失败显示错误区，可导入备份、可重试', async () => {
  const t2 = boot({ fk_works: '{坏', fk_orders: '{坏', fk_prices: '{坏', fk_tpls: '{坏' });
  for (const id of ['wList', 'oList', 'qState', 'tState']) {
    const e = t2.$(id).querySelector('.state.state-error');
    assert.ok(e, id + ' 有错误状态');
    assert.ok(e.querySelector('[data-sa=retry]') && e.querySelector('[data-sa=import]'), id + ' 错误区有两个按钮');
  }
  let picked = false; t2.$('fileImport').click = () => { picked = true; };
  t2.$('wList').querySelector('[data-sa=import]').click(); assert.ok(picked, '「导入备份」打开文件选择');
  t2.w.localStorage.setItem('fk_works', '[]');
  t2.$('wList').querySelector('[data-sa=retry]').click();
  assert.match(t2.toast(), /已重新读取/);
  assert.ok(t2.$('wList').querySelector('.state-empty'), '重试成功后回到空状态');
});

test('作品图片：点开预览大图，Esc 与遮罩关闭；逾期订单用 danger 标签', async () => {
  const img = 'data:image/jpeg;base64,/9j/4AAQ';
  const t = boot({ fk_works: JSON.stringify([{ id: 'a', title: '示例公司 VI', cat: 'Logo', note: '', img }]) });
  t.ctx.io.fire();
  t.doc.querySelector('.work [data-act=view]').click();
  assert.ok(!t.$('imgBox').hidden); assert.strictEqual(t.$('imgBoxImg').src, img);
  assert.strictEqual(t.$('imgBoxTitle').textContent, '示例公司 VI');
  t.doc.dispatchEvent(new t.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.ok(t.$('imgBox').hidden, 'Esc 关闭');
  t.doc.querySelector('.work [data-act=view]').click();
  t.$('imgBox').click();
  assert.ok(t.$('imgBox').hidden, '点遮罩关闭');
  addOrder(t, { name: 'Alex', project: '示例公司官网', amount: 300, status: '进行中', due: ymd(-2) });
  const tag = t.doc.querySelector('#oList .order.over .tag.tag-danger');
  assert.ok(tag && /已逾期/.test(tag.textContent));
});

/* ---------- 中英双语（规范 v1 第 5 节） ---------- */
const CJK = /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/;
// 收集可见文字与 placeholder / aria-label / title / alt：跳过 hidden 元素和脚本；语言按钮在英文界面显示「中文」，是白名单。
// panels 为 true 时把四个标签页都当作可见（逐页检查）
function visibleCjk(t, panels) {
  const d = t.doc, bad = [];
  const hiddenUp = (el) => { for (let e = el; e; e = e.parentElement) { if (e.hidden && !(panels && e.classList.contains('panel'))) return true; if (e.tagName === 'SCRIPT') return true; } return false; };
  const tw = d.createTreeWalker(d.body, t.w.NodeFilter.SHOW_TEXT);
  for (let n; (n = tw.nextNode());) if (CJK.test(n.nodeValue) && !hiddenUp(n.parentElement) && n.parentElement.id !== 'btnLang') bad.push(n.nodeValue.trim());
  d.querySelectorAll('[placeholder],[aria-label],[title],[alt]').forEach((el) => { if (hiddenUp(el)) return; ['placeholder', 'aria-label', 'title', 'alt'].forEach((a) => { const v = el.getAttribute(a); if (v && CJK.test(v)) bad.push(a + '=' + v); }); });
  if (CJK.test(d.title)) bad.push('title=' + d.title);
  return bad;
}
// 英文演示数据（假数据）：数据里的分类和状态照旧存中文枚举值，界面按语言显示
const EN_SEED = () => ({
  fk_works: JSON.stringify([
    { id: 'w1', title: 'Example Co. Logo', cat: 'Logo', note: 'Minimal line mark' },
    { id: 'w2', title: 'Example Co. Brand Kit', cat: '品牌识别', note: 'Fake demo data' },
    { id: 'w3', title: 'Music Night Poster', cat: '海报', note: '' }
  ]),
  fk_orders: JSON.stringify([
    { id: 'o1', name: 'Alex', project: 'Example Co. Logo', amount: 300, cur: 'USD', status: '待交付', due: ymd(-3) },
    { id: 'o2', name: 'Alex', project: 'Example Co. Poster', amount: 1234.5, cur: 'EUR', status: '进行中', due: ymd(0) },
    { id: 'o3', name: 'Example Co.', project: 'Brand kit', amount: 2000, cur: 'USD', status: '已完成', due: '' }
  ])
});

test('双语：浏览器为英文且未保存设置时默认英文，各页无中文，枚举按语言显示、数据不变', async () => {
  const t = boot(EN_SEED(), { keepLang: true, lang: 'en-US' });
  assert.strictEqual(t.ctx.headLang, 'en', '防闪烁脚本按浏览器语言设 lang');
  assert.strictEqual(t.doc.documentElement.lang, 'en');
  assert.strictEqual(t.doc.title, 'Freelance Portfolio & Quote Kit');
  assert.strictEqual(t.$('btnLang').textContent, '中文');
  assert.strictEqual(t.$('btnLang').getAttribute('aria-label'), 'Switch to Chinese');
  assert.strictEqual(t.$('btnTheme').textContent, 'Theme: System');
  // 分类与状态：显示英文，选项的 value 仍是数据里的中文
  assert.deepStrictEqual([...t.doc.querySelectorAll('.work .tag')].map((x) => x.textContent), ['Logo', 'Brand identity', 'Poster']);
  assert.deepStrictEqual([...t.$('wCat').options].map((o) => o.value), ['', 'Logo', '品牌识别', '海报', '其他']);
  assert.deepStrictEqual([...t.$('oStatus').options].map((o) => o.textContent), ['Awaiting payment', 'In progress', 'Ready to deliver', 'Completed', 'Cancelled']);
  assert.match(t.$('oList').textContent, /Ready to deliver/);
  assert.match(t.$('oList').textContent, /Amount USD 300/);
  assert.match(t.$('oList').textContent, /Due not set/);
  assert.match(t.$('alertBar').textContent, /^1 order is overdue: Alex\/Example Co\. Logo$/);
  assert.ok(t.doc.querySelector('.over-tag').textContent === 'Overdue' && t.doc.querySelector('.today-tag').textContent === 'Due today');
  // 筛选按中文 value 照常工作
  t.$('wCat').value = '品牌识别'; t.fire(t.$('wCat'), 'change');
  assert.strictEqual(t.doc.querySelectorAll('.work').length, 1);
  t.$('wCat').value = ''; t.fire(t.$('wCat'), 'change');
  // 报价：明细行、自动加急提示、输入修正提示为英文；发给客户的英文文案不变
  t.$('qService').value = '品牌识别'; t.fire(t.$('qService'), 'change');
  setVal(t, 'qRev', '4'); setVal(t, 'qDays', '3'); setVal(t, 'qQty', '1.5');
  assert.match(t.$('qResult').querySelector('small').textContent, /^Base 1,200 \+ extra revisions 240 × rush 1\.3 =\u00a01,872$/);
  assert.match(t.$('qRushHint').textContent, /^Delivery is shorter than the standard 10 days/);
  assert.match(t.$('qWarn').textContent, /rounded up to 2/);
  assert.match(t.$('qText').value, /- Service: Brand Identity\n/);
  // 模板：标题和说明英文，正文仍是原英文模板
  assert.strictEqual(t.doc.querySelector('#tList h2').textContent, 'Order confirmation');
  assert.match(t.doc.querySelector('#tList textarea').value, /^Hi \{name\},\n\nThank you for choosing me/);
  assert.match(t.doc.querySelector('[data-i18n="tpl.help"]').textContent, /Keep the \{name\} and \{project\} placeholders/);
  assert.strictEqual(t.$('tProject').placeholder, 'Example Co. Logo');
  // 单价设置标签
  assert.match(t.$('pItems').textContent, /Brand identity unit price/);
  t.$('pForm').closest('details').open = true;
  assert.deepStrictEqual(visibleCjk(t, true), [], '四个标签页都没有中文');
});

test('双语：英文下的提示、确认框、导入错误；保存的订单状态仍存中文', async () => {
  const t = boot(undefined, { keepLang: true, lang: 'en-GB' });
  t.submit('wForm'); assert.strictEqual(t.toast(), 'Enter a title');
  t.$('oName').value = 'Alex'; t.$('oProject').value = ''; t.$('oAmount').value = '1'; t.submit('oForm');
  await sleep(LOCK); assert.strictEqual(t.toast(), 'Enter a client name and a project');
  addOrder(t, { name: 'Alex', project: 'Example Co. Logo', amount: 300, status: '待交付' });
  await sleep(LOCK); assert.strictEqual(t.toast(), 'Order saved');
  assert.strictEqual(JSON.parse(t.w.localStorage.getItem('fk_orders'))[0].status, '待交付', '数据格式不变');
  t.doc.querySelector('#oList [data-act=del]').click();
  assert.strictEqual(t.ctx.confirms.pop(), "Delete this order? This can't be undone.");
  // 单价设置非法值
  t.$('pCur').value = '1'; t.submit('pForm');
  assert.match(t.toast(), /^1 field is invalid, so nothing was saved\./);
  await sleep(LOCK);
  // 图片类型
  t.$('wAdd').click();
  t.setFiles(t.$('wFile'), [new t.w.File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' })]);
  assert.strictEqual(t.toast(), "SVG isn't supported. Export it as PNG or JPG first.");
  // 导入：坏 JSON、新版本、确认框（含单复数）
  const file = (obj) => new t.w.File([typeof obj === 'string' ? obj : JSON.stringify(obj)], 'b.json', { type: 'application/json' });
  await importFile(t, file('{bad'));
  assert.strictEqual(t.toast(), 'Import failed: the file is not valid JSON');
  t.setFiles(t.$('fileImport'), [file({ app: 'freelance-kit', version: 9, works: [], orders: [] })]); await sleep(LOCK + 50);
  assert.strictEqual(t.toast(), 'Import failed: This backup is from a newer version (v9). Update this tool first.');
  // 旧的中文备份照常导入，数据原样
  const old = { app: 'freelance-kit', version: 1, works: [{ id: 'a', title: '示例公司 Logo', cat: '品牌识别' }], orders: [{ id: 'o', name: 'Alex', project: '示例公司', amount: 99, status: '已完成' }, { name: '' }], tpls: {}, prices: {} };
  await importFile(t, file(old));
  assert.strictEqual(t.ctx.confirms.pop(), 'Importing replaces all current data (1 portfolio item, 1 order; 1 invalid record will be skipped). Continue?');
  assert.strictEqual(t.toast(), 'Import complete. Skipped 1 invalid record.');
  assert.strictEqual(JSON.parse(t.w.localStorage.getItem('fk_works'))[0].cat, '品牌识别');
  assert.match(t.$('wList').textContent, /示例公司 Logo/, '用户数据原样显示');
  assert.match(t.$('wList').textContent, /Brand identity/);
  assert.match(t.$('oList').textContent, /Completed/);
  // 读取失败的错误区
  const e = boot({ fk_works: '{bad', fk_lang: 'en' });
  assert.match(e.$('wList').textContent, /^Couldn't read portfolio data \(browser storage is unavailable or the data is damaged\)\. Showing an empty list/);
  assert.strictEqual(e.toast(), "Some data couldn't be read, so defaults are used");
  assert.deepStrictEqual(visibleCjk(e), []);
});

test('双语：切换语言立即重绘，不丢未保存输入；刷新后保持；导出备份数据不变', async () => {
  let t = boot(EN_SEED(), { keepLang: true, lang: 'en-US' });
  // 未保存的输入：报价、模板变量与编辑区、单价设置、订单表单、作品表单
  t.$('qService').value = '海报'; setVal(t, 'qQty', '3');
  t.$('tName').value = 'Alex';
  const ta = t.doc.querySelector('#tList textarea'); ta.value = 'Hi {name}, draft edit';
  t.doc.querySelector('#pItems input').value = '999';
  t.$('oName').value = 'Draft client'; t.$('oStatus').value = '待付款';
  t.$('wAdd').click(); t.$('wTitle').value = 'Unsaved work'; t.$('wCatSel').value = '海报';
  t.$('btnLang').click();
  assert.strictEqual(t.doc.documentElement.lang, 'zh-CN');
  assert.strictEqual(t.w.localStorage.getItem('fk_lang'), 'zh');
  assert.strictEqual(t.toast(), '已切换到中文');
  assert.strictEqual(t.$('btnLang').textContent, 'EN');
  assert.strictEqual(t.$('btnLang').getAttribute('aria-label'), '切换到英文');
  assert.strictEqual(t.$('btnTheme').textContent, '主题：跟随系统');
  assert.strictEqual(t.doc.title, '接单作品集与报价工具');
  assert.strictEqual(t.doc.querySelector('[data-tab=quote]').textContent, '报价计算器');
  assert.deepStrictEqual([...t.doc.querySelectorAll('.work .tag')].map((x) => x.textContent), ['Logo', '品牌识别', '海报']);
  assert.match(t.$('alertBar').textContent, /^有 1 个订单已逾期：Alex\/Example Co\. Logo$/);
  assert.match(t.$('qResult').querySelector('small').textContent, /^基础 300/);
  assert.strictEqual(t.doc.querySelector('#tList h2').textContent, '接单确认');
  assert.strictEqual(t.$('oStatus').options[0].textContent, '待付款');
  // 输入保留
  assert.strictEqual(t.$('qService').value, '海报'); assert.strictEqual(t.$('qQty').value, '3');
  assert.strictEqual(t.$('tName').value, 'Alex'); assert.strictEqual(t.doc.querySelector('#tList textarea').value, 'Hi {name}, draft edit');
  assert.strictEqual(t.doc.querySelector('#pItems input').value, '999');
  assert.match(t.doc.querySelector('#pItems label').textContent, /^Logo 单价$/);
  assert.strictEqual(t.$('oName').value, 'Draft client'); assert.strictEqual(t.$('oStatus').value, '待付款');
  assert.ok(!t.$('wForm').hidden); assert.strictEqual(t.$('wTitle').value, 'Unsaved work'); assert.strictEqual(t.$('wCatSel').value, '海报');
  // 刷新后保持中文（即使浏览器是英文）
  t = boot(t.dump(), { keepLang: true, lang: 'en-US' });
  assert.strictEqual(t.ctx.headLang, 'zh-CN'); assert.strictEqual(t.doc.documentElement.lang, 'zh-CN');
  assert.match(t.$('oList').textContent, /待交付/);
  // 再切回英文，刷新后保持英文（即使浏览器是中文）
  t.$('btnLang').click();
  assert.strictEqual(t.toast(), 'Switched to English');
  t = boot(t.dump(), { keepLang: true, lang: 'zh-CN' });
  assert.strictEqual(t.ctx.headLang, 'en'); assert.strictEqual(t.$('btnLang').textContent, '中文');
  assert.deepStrictEqual(visibleCjk(t), []);
  // 浏览器为中文、没有保存设置：默认中文
  const z = boot(undefined, { keepLang: true, lang: 'zh-TW' });
  assert.strictEqual(z.ctx.headLang, 'zh-CN'); assert.strictEqual(z.$('btnLang').textContent, 'EN');
  // 英文下导出：数据里的中文枚举值不变，文件名不含中文
  let blob = null, name = '';
  t.w.URL.createObjectURL = (b) => { blob = b; return 'blob:x'; };
  t.w.HTMLAnchorElement.prototype.click = function () { name = this.download; };
  t.$('btnExport').click();
  const data = JSON.parse(await new Promise((r) => { const fr = new t.w.FileReader(); fr.onload = () => r(fr.result); fr.readAsText(blob); }));
  assert.deepStrictEqual(data.works.map((w) => w.cat), ['Logo', '品牌识别', '海报']);
  assert.strictEqual(data.orders[0].status, '待交付');
  assert.ok(Object.keys(data.prices.items).includes('品牌识别'));
  assert.match(name, /^freelance-kit-backup-\d{4}-\d{2}-\d{2}\.json$/);
  // 其他标签页切换语言：本页跟随
  t.w.localStorage.setItem('fk_lang', 'zh');
  t.w.dispatchEvent(new t.w.StorageEvent('storage', { key: 'fk_lang', newValue: 'zh' }));
  assert.strictEqual(t.doc.documentElement.lang, 'zh-CN');
  assert.strictEqual(t.doc.querySelector('[data-tab=orders]').textContent, '订单记录');
});
