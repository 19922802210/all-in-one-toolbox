/* jsdom 冒烟(可选,需自行安装 jsdom):NODE_PATH=<含jsdom的node_modules> node test/smoke/smoke-jsdom.js */
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path'); const assert = require('assert');
const root = path.join(__dirname, '../..');
function boot(dump) {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<script src="[^"]+"><\/script>/g, '');
  const w = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/' }).window;
  w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  w.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  w.confirm = () => true;
  if (dump) Object.keys(dump).forEach(k => w.localStorage.setItem(k, dump[k]));
  ['core', 'store', 'app'].forEach(f => w.eval(fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8')));
  return w;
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
console.log('冒烟通过');
