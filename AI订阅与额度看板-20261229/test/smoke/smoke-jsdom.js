/* jsdom 冒烟:需自行安装 jsdom;用法 NODE_PATH=<含jsdom的node_modules> node test/smoke/smoke-jsdom.js */
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path'); const assert = require('assert');
const root = path.join(__dirname, '../..');
// opt.lang：模拟浏览器语言（navigator.language）；存储里没有语言设置时默认写入 zh，保持下面中文断言不变
function boot(storageDump, opt) {
  opt = opt || {};
  if (!opt.keepLang && !(storageDump && storageDump['ai-quota-board:lang'])) storageDump = Object.assign({ 'ai-quota-board:lang': 'zh' }, storageDump || {});
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
  const w = dom.window;
  // jsdom 无 dialog 方法,补上
  w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  w.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); if (this.onclose) this.onclose(); };
  if (opt.lang) Object.defineProperty(w.navigator, 'language', { value: opt.lang, configurable: true });
  if (storageDump) Object.keys(storageDump).forEach(k => w.localStorage.setItem(k, storageDump[k]));
  // 可控时钟：__shift(ms) 让页面里的「现在」前进，用于验证跨午夜
  w.eval('(function(){var R=Date,off=0;class D extends R{constructor(...a){if(a.length)super(...a);else super(R.now()+off);}static now(){return R.now()+off;}}window.Date=D;window.__shift=function(ms){off+=ms;};})()');
  // 防闪烁脚本（head 里第一个内联 script）也执行一遍，检查 <html lang>
  const headJs = /<head>[\s\S]*?<script>([\s\S]*?)<\/script>/.exec(fs.readFileSync(path.join(root, 'index.html'), 'utf8'))[1];
  w.eval(headJs); w.__headLang = w.document.documentElement.getAttribute('lang');
  ['i18n', 'core', 'store', 'app'].forEach(f => w.eval(fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8')));
  return w;
}
const dump = w => { const o = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); o[k] = w.localStorage.getItem(k); } return o; };
let w = boot();
const $ = id => w.document.getElementById(id);
assert(!$('empty').hidden && /还没有平台/.test($('empty').textContent), '空状态');
// 界面打磨：空状态里有可用按钮；主题按钮三态循环并显示当前状态
assert($('loading').hidden, '加载状态在渲染后隐藏');
assert.strictEqual($('empty').querySelectorAll('.state-actions button').length, 3, '空状态有 3 个操作按钮');
assert.strictEqual($('btnTheme').textContent, '主题：跟随系统');
$('btnTheme').click(); assert.strictEqual($('btnTheme').textContent, '主题：浅色'); assert.strictEqual(w.document.documentElement.getAttribute('data-theme'), 'light');
$('btnTheme').click(); assert.strictEqual($('btnTheme').textContent, '主题：深色'); assert.strictEqual(w.document.documentElement.getAttribute('data-theme'), 'dark');
assert.strictEqual(w.localStorage.getItem('ai-quota-board:theme'), 'dark');
$('btnTheme').click(); assert.strictEqual($('btnTheme').textContent, '主题：跟随系统'); assert.strictEqual(w.localStorage.getItem('ai-quota-board:theme'), null);
$('btnDemo').click();
assert.strictEqual(w.document.querySelectorAll('.card').length, 5, '演示 5 张');
assert(w.document.querySelector('.card.lv-red') && w.document.querySelector('.card.lv-yellow') && w.document.querySelector('.card.lv-expired'), '红黄灰');
// 新增
$('btnAdd').click(); const f = $('form');
f.elements.name.value = '测试平台'; f.elements.expireDate.value = '2027-01-02';
f.dispatchEvent(new w.Event('submit', { cancelable: true }));
assert.strictEqual(w.document.querySelectorAll('.card').length, 6);
// 校验失败
$('formOk').disabled = false; // 防重复点击的 400ms 锁,测试中手动解除
$('btnAdd').click(); f.dispatchEvent(new w.Event('submit', { cancelable: true }));
assert(/名称必填/.test($('formErr').textContent)); $('formCancel').click();
// 刷新后仍在
const saved = dump(w); w = boot(saved);
assert.strictEqual(w.document.querySelectorAll('.card').length, 6, '刷新不丢');
// 搜索
const q = w.document.getElementById('q'); q.value = '测试'; q.dispatchEvent(new w.Event('input'));
assert.strictEqual(w.document.querySelectorAll('.card').length, 1);
q.value = '不存在'; q.dispatchEvent(new w.Event('input'));
assert(/没有符合/.test(w.document.getElementById('empty').textContent));
{ const clr = w.document.querySelector('#empty .state-actions button'); assert(clr && /清除/.test(clr.textContent), '筛选为空时有清除按钮'); }
// 导入坏 JSON
w.document.getElementById('btnImport').click(); w.document.getElementById('impText').value = '{坏';
w.document.getElementById('impForm').dispatchEvent(new w.Event('submit', { cancelable: true }));
assert(/JSON 格式错误/.test(w.document.getElementById('impMsg').textContent));
// XSS:名称含标签应作为文本
w.document.getElementById('impText').value = '[{"name":"<img src=x onerror=alert(1)>"}]';
w.document.getElementById('impForm').dispatchEvent(new w.Event('submit', { cancelable: true }));
assert.strictEqual(w.document.querySelectorAll('.card img').length, 0);
// 损坏数据
w = boot({ 'ai-quota-board:v1': '{坏' });
assert(!w.document.getElementById('banner').hidden);

// ---- 2026-12 评审补充 ----
const cards = () => [...w.document.querySelectorAll('.card')];
const byName = n => cards().find(c => c.querySelector('h2 .nm').textContent === n);
// 存储里的脏数据：缺字段、错类型、javascript: 链接；不崩溃、链接不渲染、提示已忽略
w = boot({ 'ai-quota-board:v1': JSON.stringify([{ id: 'a', name: '好' }, { id: 'b', name: '坏链接', url: 'javascript:alert(1)' }, 7, { name: 'x', category: 'constructor' }]) });
assert.strictEqual(cards().length, 1, '只显示有效条目');
assert(/3 条无效/.test(w.document.getElementById('banner').textContent), '无效条目提示');
assert(w.localStorage.getItem('ai-quota-board:v1:corrupt-backup'), '无效条目原文已备份');
assert.strictEqual(w.document.querySelectorAll('a[href^="javascript"]').length, 0);
// 复制：快速连点两次只复制一张，名称带全角副本后缀
w = boot();
w.document.getElementById('btnDemo').click();
const btnCopy = byName('星河对话（演示）').querySelector('[data-act=copy]');
btnCopy.click();
byName('星河对话（演示）').querySelector('[data-act=copy]').click(); // 重新渲染后的新按钮
assert.strictEqual(cards().length, 6, '连点只复制一次');
assert(byName('星河对话（演示）（副本）'), '副本名称');
// 再点演示数据不重复添加
w.document.getElementById('btnDemo').disabled = false; w.document.getElementById('btnDemo').click();
assert.strictEqual(cards().length, 6, '演示数据不重复');
// 超额显示
w.document.getElementById('btnAdd').click(); let fm = w.document.getElementById('form');
fm.elements.name.value = '超额测试'; fm.elements.total.value = '100'; fm.elements.used.value = '150';
w.document.getElementById('formOk').disabled = false; fm.dispatchEvent(new w.Event('submit', { cancelable: true }));
assert(/150%.*已超额/.test(byName('超额测试').textContent), '超额文案');
assert.strictEqual(byName('超额测试').querySelector('.bar i').style.width, '100%', '进度条封顶');
// 月支出两位小数
assert(/USD 40\.00/.test(w.document.getElementById('stats').textContent), '金额两位小数（原卡+副本 2×20）');
assert(/CNY 49\.00/.test(w.document.getElementById('stats').textContent), '年付 588/12');
// 跨午夜：日期前进一天后，回到页面时倒计时减一
assert(/还剩 2 天/.test(byName('星河对话（演示）').textContent));
w.__shift(86400000); w.document.dispatchEvent(new w.Event('visibilitychange'));
assert(/还剩 1 天/.test(byName('星河对话（演示）').textContent), '跨午夜更新');
// 多标签页：别的标签页写入后同步，不用旧数据覆盖
const other = JSON.parse(w.localStorage.getItem('ai-quota-board:v1')).slice(0, 2);
w.localStorage.setItem('ai-quota-board:v1', JSON.stringify(other));
w.dispatchEvent(new w.StorageEvent('storage', { key: 'ai-quota-board:v1' }));
assert.strictEqual(cards().length, 2, '多标签页同步');
// 编辑一张在别的标签页已删除的卡：另存为新卡，不丢输入
const victim = other[0];
cards().find(c => c.getAttribute('data-id') === victim.id).querySelector('[data-act=edit]').click();
w.localStorage.setItem('ai-quota-board:v1', JSON.stringify(other.slice(1)));
w.dispatchEvent(new w.StorageEvent('storage', { key: 'ai-quota-board:v1' }));
fm = w.document.getElementById('form'); fm.elements.note.value = '改过';
w.document.getElementById('formOk').disabled = false; fm.dispatchEvent(new w.Event('submit', { cancelable: true }));
assert.strictEqual(JSON.parse(w.localStorage.getItem('ai-quota-board:v1')).length, 2, '另存为新卡');
assert(/另存为新卡片/.test(w.document.getElementById('toast').textContent));
// 重复导入导出文件：提示全部重复，不翻倍
const exported = w.eval('Core.exportJson(' + w.localStorage.getItem('ai-quota-board:v1') + ')');
w.document.getElementById('btnImport').click(); w.document.getElementById('impText').value = exported;
w.document.getElementById('impForm').dispatchEvent(new w.Event('submit', { cancelable: true }));
assert(/完全相同/.test(w.document.getElementById('impMsg').textContent), '重复导入提示');
assert.strictEqual(cards().length, 2);
// 导出空数据：不下载，给提示
w = boot(); w.document.getElementById('btnExport').click();
assert(/还没有数据可导出/.test(w.document.getElementById('toast').textContent));
// 写满：降级提示，空间恢复后提示消失
w = boot(); w.document.getElementById('btnDemo').click();
const proto = Object.getPrototypeOf(w.localStorage), realSet = proto.setItem;
proto.setItem = function (k, v) { if (k === 'ai-quota-board:v1') throw new Error('QuotaExceededError'); return realSet.call(this, k, v); };
byName('墨云写作（演示）').querySelector('[data-act=copy]').click();
assert(/已写满/.test(w.document.getElementById('banner').textContent), '写满提示');
proto.setItem = realSet;
byName('青岚绘图（演示）').querySelector('[data-act=copy]').click();
assert(w.document.getElementById('banner').hidden, '恢复后提示消失');
assert.strictEqual(JSON.parse(w.localStorage.getItem('ai-quota-board:v1')).length, 7, '恢复后写回全部数据');

// ---- 2026-12 中英双语 ----
const CJK = /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/;
// 收集可见文字与 placeholder / aria-label / title：跳过 hidden 元素、未打开的弹窗、脚本；语言按钮在英文界面显示「中文」，是白名单
function visibleCjk(win) {
  const d = win.document, bad = [];
  const hiddenUp = (el) => { for (let e = el; e && e !== d.body; e = e.parentElement) { if (e.hidden || (e.tagName === 'DIALOG' && !e.open) || e.tagName === 'SCRIPT') return true; } return false; };
  const tw = d.createTreeWalker(d.body, win.NodeFilter.SHOW_TEXT);
  for (let n; (n = tw.nextNode());) if (CJK.test(n.nodeValue) && !hiddenUp(n.parentElement) && n.parentElement.id !== 'btnLang') bad.push(n.nodeValue.trim());
  d.querySelectorAll('[placeholder],[aria-label],[title]').forEach((el) => { if (hiddenUp(el)) return; ['placeholder', 'aria-label', 'title'].forEach((a) => { const v = el.getAttribute(a); if (v && CJK.test(v)) bad.push(a + '=' + v); }); });
  if (CJK.test(d.title)) bad.push('title=' + d.title);
  return bad;
}
// 浏览器语言为英文、没有保存设置：默认英文，防闪烁脚本先把 lang 设为 en
w = boot(undefined, { keepLang: true, lang: 'en-US' });
assert.strictEqual(w.__headLang, 'en', '防闪烁脚本按浏览器语言设 lang');
assert.strictEqual(w.document.documentElement.lang, 'en');
assert.strictEqual(w.document.title, 'AI Subscriptions & Quotas');
assert(/No platforms yet/.test(w.document.getElementById('empty').textContent), '英文空状态');
assert.strictEqual(w.document.getElementById('btnLang').textContent, '中文');
assert.strictEqual(w.document.getElementById('btnLang').getAttribute('aria-label'), 'Switch to Chinese');
assert.strictEqual(w.document.getElementById('btnTheme').textContent, 'Theme: System');
assert.deepStrictEqual(visibleCjk(w), [], '英文空状态无中文');
// 英文演示数据：英文假名，倒计时单复数，类别英文
w.document.getElementById('btnDemo').click();
assert.strictEqual(cards().length, 5);
assert(byName('Galaxy Chat (demo)'), '英文演示数据');
assert(/2 days left/.test(byName('Galaxy Chat (demo)').textContent));
assert(/Subscription/.test(byName('Galaxy Chat (demo)').querySelector('.tag').textContent));
assert(/Expired 5 days ago/.test(byName('Legacy Helper (demo)').textContent));
assert(/Renews at CNY 588\.00 \/ year/.test(byName('Inkcloud Writer (demo)').textContent));
assert(/Due within 30 days \(3\)/.test(w.document.getElementById('stats').textContent));
assert(/Demo data loaded/.test(w.document.getElementById('toast').textContent));
assert.deepStrictEqual(visibleCjk(w), [], '英文演示数据页无中文');
// 打开删除确认：英文正文和按钮
byName('Galaxy Chat (demo)').querySelector('[data-act=del]').click();
assert(/^Delete "Galaxy Chat \(demo\)"\? This can't be undone\.$/.test(w.document.getElementById('confirmText').textContent));
assert.strictEqual(w.document.getElementById('confirmYes').textContent, 'Delete');
assert.deepStrictEqual(visibleCjk(w), []);
w.document.getElementById('dlgConfirm').close();
// 表单校验与导入错误为英文
w.document.getElementById('btnAdd').click();
assert.strictEqual(w.document.getElementById('formTitle').textContent, 'Add platform');
fm = w.document.getElementById('form'); fm.dispatchEvent(new w.Event('submit', { cancelable: true }));
assert(/Name is required/.test(w.document.getElementById('formErr').textContent));
assert.deepStrictEqual(visibleCjk(w), [], '英文表单无中文');
// 表单打开时切换语言：只换静态文字，已填内容保留
fm.elements.name.value = 'Typed'; fm.elements.note.value = 'keep me';
w.document.getElementById('btnLang').click();
assert.strictEqual(w.document.documentElement.lang, 'zh-CN');
assert.strictEqual(w.localStorage.getItem('ai-quota-board:lang'), 'zh');
assert.strictEqual(fm.elements.name.value, 'Typed'); assert.strictEqual(fm.elements.note.value, 'keep me');
assert.strictEqual(w.document.getElementById('formTitle').textContent, '新增平台');
assert.strictEqual(fm.querySelector('[data-i18n="form.name"]').textContent, '名称*');
assert.strictEqual(w.document.getElementById('btnLang').textContent, 'EN');
w.document.getElementById('formCancel').click();
// 切回中文：界面中文，用户数据（英文演示名）原样显示
assert(/还剩 2 天/.test(byName('Galaxy Chat (demo)').textContent), '切回中文后倒计时为中文');
assert(/订阅/.test(byName('Galaxy Chat (demo)').querySelector('.tag').textContent));
assert(/30 天内到期（3）/.test(w.document.getElementById('stats').textContent));
// 中文下再点演示数据：同位置的英文演示卡已在，不重复添加
w.document.getElementById('btnDemo').disabled = false; w.document.getElementById('btnDemo').click();
assert.strictEqual(cards().length, 5, '切换语言后演示数据不重复');
// 刷新后语言保持
w = boot(dump(w), { keepLang: true, lang: 'en-US' });
assert.strictEqual(w.document.documentElement.lang, 'zh-CN', '刷新后保持中文');
assert(/主题：跟随系统/.test(w.document.getElementById('btnTheme').textContent));
w.document.getElementById('btnLang').click();
w = boot(dump(w), { keepLang: true, lang: 'zh-CN' });
assert.strictEqual(w.document.documentElement.lang, 'en', '刷新后保持英文（即使浏览器是中文）');
assert.deepStrictEqual(visibleCjk(w), []);
// 英文下导入坏 JSON、导入旧的中文备份（数据原样，格式不变）
w.document.getElementById('btnImport').click(); w.document.getElementById('impText').value = '{bad';
w.document.getElementById('impForm').dispatchEvent(new w.Event('submit', { cancelable: true }));
assert(/^Invalid JSON/.test(w.document.getElementById('impMsg').textContent));
assert.deepStrictEqual(visibleCjk(w), [], '英文导入弹窗无中文');
const oldBackup = JSON.stringify({ app: 'ai-quota-board', version: 1, exportedAt: '2026-12-01', items: [{ id: 'old1', name: '旧备份平台', category: 'free', cycle: 'year', price: 12, plan: '基础', unit: '次' }, { name: '' }] });
w.document.getElementById('impText').value = oldBackup;
w.document.getElementById('impForm').dispatchEvent(new w.Event('submit', { cancelable: true }));
assert(/^Imported 1 card, skipped 1 invalid$/.test(w.document.getElementById('toast').textContent), w.document.getElementById('toast').textContent);
assert(byName('旧备份平台') && /Free quota/.test(byName('旧备份平台').textContent) && /Plan: 基础/.test(byName('旧备份平台').textContent), '旧中文备份照常导入，数据原样');
const savedOld = JSON.parse(w.localStorage.getItem('ai-quota-board:v1')).find((x) => x.id === 'old1');
assert.strictEqual(savedOld.category, 'free'); assert.strictEqual(savedOld.cycle, 'year');
// 英文复制后缀；导出 toast
byName('Galaxy Chat (demo)').querySelector('[data-act=copy]').click();
assert(byName('Galaxy Chat (demo) (copy)'), '英文副本名');
w.document.getElementById('btnExport').disabled = false;
w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
w.document.getElementById('btnExport').click();
assert(/^Exported 7 cards$/.test(w.document.getElementById('toast').textContent));
// 提示条随语言重绘：英文下的损坏提示，切到中文后变中文
w = boot({ 'ai-quota-board:v1': '{坏', 'ai-quota-board:lang': 'en' });
assert(/^Local data is corrupted/.test(w.document.getElementById('banner').textContent));
assert.deepStrictEqual(visibleCjk(w), []);
w.document.getElementById('btnLang').click();
assert(/^检测到本地数据损坏/.test(w.document.getElementById('banner').textContent), '提示条随语言重绘');
// 浏览器语言为中文且没有保存设置：默认中文
w = boot(undefined, { keepLang: true, lang: 'zh-TW' });
assert.strictEqual(w.__headLang, 'zh-CN'); assert.strictEqual(w.document.documentElement.lang, 'zh-CN');
assert(/还没有平台/.test(w.document.getElementById('empty').textContent));
console.log('冒烟通过');
process.exit(0); // 页面里有每分钟检查日期的定时器，主动退出
