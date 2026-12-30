/* jsdom 冒烟:需自行安装 jsdom;用法 NODE_PATH=<含jsdom的node_modules> node test/smoke/smoke-jsdom.js */
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path'); const assert = require('assert');
const root = path.join(__dirname, '../..');
function boot(storageDump) {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/' });
  const w = dom.window;
  // jsdom 无 dialog 方法,补上
  w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  w.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); if (this.onclose) this.onclose(); };
  if (storageDump) Object.keys(storageDump).forEach(k => w.localStorage.setItem(k, storageDump[k]));
  ['core', 'store', 'app'].forEach(f => w.eval(fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8')));
  return w;
}
const dump = w => { const o = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); o[k] = w.localStorage.getItem(k); } return o; };
let w = boot();
const $ = id => w.document.getElementById(id);
assert(!$('empty').hidden && /还没有平台/.test($('empty').textContent), '空状态');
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
console.log('冒烟通过');
