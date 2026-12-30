/* jsdom 冒烟(可选,需自行安装 jsdom):NODE_PATH=<含jsdom的node_modules> node test/smoke/smoke-jsdom.js */
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path'); const assert = require('assert');
const root = path.join(__dirname, '../..');
const wins = []; // 页面有每分钟检查日期的定时器,结束时关闭所有窗口
function boot(dump) {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<script src="[^"]+"><\/script>/g, '');
  const w = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/' }).window;
  w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  w.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  w.confirm = () => true;
  if (dump) Object.keys(dump).forEach(k => w.localStorage.setItem(k, dump[k]));
  ['core', 'store', 'app'].forEach(f => w.eval(fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8')));
  wins.push(w); return w;
}
const dumpOf = w => { const o = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); o[k] = w.localStorage.getItem(k); } return o; };
let w = boot(); let $ = id => w.document.getElementById(id);
assert(!$('empty').hidden && /还没有域名/.test($('empty').textContent), '空状态');
$('btnDemo').click();
assert.strictEqual(w.document.querySelectorAll('.card').length, 4, '演示域名 4 条');
const first = w.document.querySelector('.card h3').textContent; assert.strictEqual(first, 'old.example.net', '按到期升序,已过期排最前');
w.document.querySelector('[data-tab=cloud]').click();
assert.strictEqual(w.document.querySelectorAll('.card').length, 3, '云资源 3 条');
w.document.querySelector('[data-tab=sum]').click();
assert(!$('summary').hidden && /年度费用估算/.test($('summary').textContent), '汇总页');
// 新增 + 刷新不丢
w.document.querySelector('[data-tab=domain]').click(); $('btnAdd').click();
w.document.querySelector('[name=name]').value = 'new.example.com'; w.document.querySelector('[name=expireDate]').value = '2030-01-01';
$('form').dispatchEvent(new w.Event('submit', { cancelable: true }));
assert.strictEqual(w.document.querySelectorAll('.card').length, 5, '新增后 5 条');
w = boot(dumpOf(w)); $ = id => w.document.getElementById(id);
assert.strictEqual(w.document.querySelectorAll('.card').length, 5, '刷新后仍 5 条');
// 删除
w.document.querySelector('[data-act=del]').click();
assert.strictEqual(w.document.querySelectorAll('.card').length, 4, '删除后 4 条');
// 导出再导入
$('btnExport').click(); const json = $('exportText').value;
w = boot(); $ = id => w.document.getElementById(id);
$('btnImport').click(); $('importText').value = json; $('importOk').click();
assert.strictEqual(w.document.querySelectorAll('.card').length, 4, '导入后域名 4 条');
$('btnImport').click(); $('importText').value = '{坏'; $('importOk').click();
assert(!$('importErr').hidden, '坏 JSON 报错');

// ===== 2026-12 评审补充 =====
const KEY = 'domain-cloud-ledger:v1';
const cards = () => w.document.querySelectorAll('.card');
const submit = () => $('form').dispatchEvent(new w.Event('submit', { cancelable: true }));
const setField = (n, v) => { w.document.querySelector('[name=' + n + ']').value = v; };
// H1:本地脏数据不崩溃,无效条目不显示并备份,HTML 被转义
w = boot({ [KEY]: JSON.stringify([{ kind: 'domain' }, null, 7, { kind: 'cloud', name: '<img src=x onerror="window.__x=1">' }, { id: 'ok1', kind: 'domain', name: 'ok.example.com', expireDate: '2030-01-01' }]) });
$ = id => w.document.getElementById(id);
assert.strictEqual(cards().length, 1, '脏数据:有效域名仍显示');
assert(/3 条无效记录/.test($('banner').textContent) && /corrupt-backup/.test($('banner').textContent), '脏数据提示');
assert(w.localStorage.getItem(KEY + ':corrupt-backup'), '脏数据原文已备份');
w.document.querySelector('[data-tab=cloud]').click();
assert.strictEqual(cards().length, 1); assert(!w.document.querySelector('.card img') && w.__x === undefined, 'HTML 被转义');
w.document.querySelector('[data-tab=sum]').click(); assert(!$('summary').hidden, '脏数据下汇总页可用');
// 演示数据重复点击不翻倍
w = boot(); $ = id => w.document.getElementById(id);
$('btnDemo').click(); $('btnDemo').click();
assert.strictEqual(cards().length, 4, '演示数据点两次仍 4 条'); assert(/已存在/.test($('banner').textContent));
// 重复域名(大小写、末尾点)不能新增;非法域名报错
$('btnAdd').click(); setField('name', 'DEMO.Example.com.'); submit();
assert(!$('formErr').hidden && /域名已存在/.test($('formErr').textContent), '重复域名被拦截'); assert.strictEqual(cards().length, 4);
setField('name', 'http://x.example.com/path'); submit(); assert(/域名格式无效/.test($('formErr').textContent), '非法域名');
setField('name', '例子.中国'); setField('regDate', '2030-02-01'); setField('expireDate', '2030-01-01'); submit();
assert(/注册日不能晚于到期日/.test($('formErr').textContent), '注册日晚于到期日');
setField('regDate', ''); setField('expireDate', ''); submit();
assert.strictEqual(cards().length, 5, '中文域名可新增(未设到期日)');
const idnCard = [...cards()].find(c => c.querySelector('h3').textContent === '例子.中国');
assert(/xn--fsqu00a\.xn--fiqs8s/.test(idnCard.textContent) && /未设置到期日/.test(idnCard.textContent), 'IDN 显示 punycode 与未设到期日');
assert.strictEqual(cards()[cards().length - 1], idnCard, '未设到期日排最后');
// 重复导入同一份导出不翻倍
$('btnExport').click(); const json2 = $('exportText').value; $('exportClose').click();
$('btnImport').click(); $('importText').value = json2; $('importOk').click();
assert(!$('importErr').hidden && /没有新记录/.test($('importErr').textContent), '重复导入提示'); assert.strictEqual(cards().length, 5, '重复导入不翻倍');
$('importText').value = '\uFEFF' + JSON.stringify([{ kind: 'domain', name: 'bom.example.com' }, { kind: 'cloud', name: 'x', type: 'constructor' }]); $('importOk').click();
assert.strictEqual(cards().length, 6, 'BOM 导入成功'); assert(/无效已跳过 1 条/.test($('banner').textContent) && /类型无效/.test($('banner').textContent), '跳过原因');
// 汇总口径文案与免费额度
w.document.querySelector('[data-tab=sum]').click();
assert(/不是某个日历年/.test($('sumRule').textContent) && /免费额度 1 条/.test($('sumRule').textContent), '汇总口径说明');
assert(/CNY/.test($('annual').textContent) && /CNY/.test($('annualNoRenew').textContent), '年化与未自动续费部分');
w.document.querySelector('[data-tab=domain]').click();
// 跨午夜:日期变化后回到页面刷新倒计时
const before = [...cards()].find(c => c.querySelector('h3').textContent === 'demo.example.com').querySelector('.cd').textContent;
const RealDate = w.Date; w.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + 86400000); } static now() { return RealDate.now() + 86400000; } };
Object.defineProperty(w.document, 'hidden', { configurable: true, get: () => false }); // jsdom 默认 hidden=true
w.document.dispatchEvent(new w.Event('visibilitychange'));
const after = [...cards()].find(c => c.querySelector('h3').textContent === 'demo.example.com').querySelector('.cd').textContent;
assert.strictEqual(before, '还剩 12 天'); assert.strictEqual(after, '还剩 11 天', '跨午夜刷新');
w.Date = RealDate;
// 多标签页:其他标签页写入后同步
const other = JSON.parse(w.localStorage.getItem(KEY)); other.push({ id: 'fromB', kind: 'domain', name: 'tab-b.example.com', expireDate: '2031-01-01', price: 0, currency: 'CNY', autoRenew: false, note: '' });
w.localStorage.setItem(KEY, JSON.stringify(other)); w.dispatchEvent(new w.StorageEvent('storage', { key: KEY }));
assert.strictEqual(cards().length, 7, '多标签页同步'); assert(/其他标签页/.test($('banner').textContent));
// 编辑中的条目被其他标签页删除:保存时另存为新条目,不丢输入
const tgt = [...cards()].find(c => c.querySelector('h3').textContent === 'tab-b.example.com');
tgt.querySelector('[data-act=edit]').click(); setField('purpose', '编辑中');
w.localStorage.setItem(KEY, JSON.stringify(other.filter(x => x.id !== 'fromB'))); w.dispatchEvent(new w.StorageEvent('storage', { key: KEY }));
assert.strictEqual(cards().length, 6); submit();
assert.strictEqual(cards().length, 7, '另存为新条目'); assert(/另存为新条目/.test($('banner').textContent));
assert(/编辑中/.test(w.localStorage.getItem(KEY)), '编辑内容已写入');
// 存储写满后恢复
const realSet = w.Storage.prototype.setItem; w.Storage.prototype.setItem = function (k, v) { if (k === KEY) throw new Error('QuotaExceededError'); return realSet.call(this, k, v); };
$('btnAdd').click(); setField('name', 'full1.example.com'); submit();
assert($('banner').classList.contains('error') && /写满/.test($('banner').textContent), '写满提示');
w.Storage.prototype.setItem = realSet;
$('btnAdd').click(); setField('name', 'full2.example.com'); submit();
assert($('banner').hidden, '恢复写入后提示消失');
const saved = JSON.parse(w.localStorage.getItem(KEY)).map(x => x.name);
assert(saved.includes('full1.example.com') && saved.includes('full2.example.com'), '写满期间的修改恢复后写回');
// 连按保存:对话框关闭后的第二次提交被忽略
// (用云资源测:域名有重名拦截,云资源允许同名,更能暴露问题)
w.document.querySelector('[data-tab=cloud]').click();
$('btnAdd').click(); setField('name', '连按云'); submit(); submit();
assert.strictEqual([...cards()].filter(c => c.querySelector('h3').textContent === '连按云').length, 1, '连按保存只新增一条');
// hidden 属性不能被 .grid/.toolbar 的 display 覆盖(真实浏览器里汇总页曾仍显示卡片;jsdom 不算样式,这里检查规则存在)
assert(/\[hidden\]\{display:none!important\}/.test(fs.readFileSync(path.join(root, 'css/style.css'), 'utf8')), 'hidden 规则');
wins.forEach(x => x.close());
console.log('冒烟通过');
