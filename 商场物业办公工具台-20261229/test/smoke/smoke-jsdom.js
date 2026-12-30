/* 冒烟脚本(需要 jsdom,不属于 node --test 套件):
 * NODE_PATH=/tmp/jd/node_modules node test/smoke/smoke-jsdom.js
 * 用 jsdom 加载 index.html 和全部脚本,模拟主要操作,检查页面不报错、数据正确。
 * 注意:jsdom 不是真实浏览器,不能验证布局、打印预览、长按手势。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const { JSDOM } = require('jsdom');
const root = path.join(__dirname, '..', '..');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
html = html.replace(/<script[\s\S]*?<\/script>/g, '');
const dom = new JSDOM(html, { url: 'http://localhost/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window;
const errors = [];
w.addEventListener('error', e => errors.push(e.message));
w.scrollTo = () => {}; w.print = () => { w.__printed = true; };
w.HTMLElement.prototype.scrollIntoView = () => {};
// 记录下载
const downloads = [];
w.URL.createObjectURL = b => { downloads.push(b); return 'blob:x'; }; w.URL.revokeObjectURL = () => {};
w.HTMLAnchorElement.prototype.click = function () { downloads.push(this.download); };
w.document.addEventListener('DOMContentLoaded', () => {});
for (const s of scripts) { w.eval(fs.readFileSync(path.join(root, s), 'utf8') + '\n//# sourceURL=' + s); }
const $ = (s, r) => (r || w.document).querySelector(s), $$ = (s, r) => [...(r || w.document).querySelectorAll(s)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function go(hash) { w.location.hash = hash; await sleep(30); }
const click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
const btn = (text, r) => $$('button', r).find(b => b.textContent.trim() === text);
async function main() {
  await sleep(30);
  const App = w.PMApp, Core = w.PMCore;
  // 1. 空数据首页
  assert.ok($('#view').textContent.includes('首页'), '首页渲染');
  assert.ok($('#view').textContent.includes('还没有人员'), '首页空状态');
  // 2. 载入演示数据
  await go('#/data');
  click(btn('载入演示数据')); await sleep(20);
  click(btn('覆盖载入', $('#modal-root'))); await sleep(30);
  assert.equal(App.store.get().staff.length, 2);
  // 3. 首页数据
  await go('#/');
  assert.ok($('#view').textContent.includes('张三') || $('#view').textContent.includes('李四'), '今日值班');
  assert.ok($('#view').textContent.includes('档案盒状态统计'));
  // 4. 排班:点击循环
  await go('#/schedule');
  const ym = App.today().slice(0, 7);
  const cell = $('td.cell[data-day="1"]');
  const sid = cell.dataset.sid;
  const before = App.store.get().schedule[ym][sid][1];
  click(cell);
  const after = App.store.get().schedule[ym][sid][1];
  assert.notEqual(before, after, '点击后班次变化');
  assert.equal(after, Core.nextShiftId(App.store.get().shiftTypes, before));
  // 右键菜单选班次
  $('td.cell[data-day="2"]').dispatchEvent(new w.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 50, clientY: 50 }));
  const menu = $('.popmenu'); assert.ok(menu, '右键弹出菜单');
  click(btn('请假', menu));
  assert.equal(App.store.get().schedule[ym][sid][2], 'sl');
  // 统计列随之更新
  const row = $$('tbody tr', $('table.sched'))[0];
  assert.ok(row.textContent.includes('张三'));
  // 添加人员
  click(btn('人员管理')); await sleep(10);
  const nameInp = $('input[aria-label="新人员姓名"]'); nameInp.value = '王五';
  click(btn('添加', $('#modal-root'))); await sleep(10);
  assert.equal(App.store.get().staff.length, 3);
  click($('#modal-root .modal-head button')); await sleep(10);
  // 复制上月:上月无数据
  click(btn('复制上月')); await sleep(10);
  assert.ok($('#toast-root').textContent.includes('没有排班数据'));
  // 导出
  downloads.length = 0; click(btn('导出 Excel')); await sleep(10);
  assert.ok(downloads.length >= 1 && String(downloads[downloads.length - 1]).includes('排班表'), '触发排班导出下载');
  // 打印
  click(btn('打印')); assert.ok(w.__printed);
  // 5. 考勤
  await go('#/attendance');
  assert.ok($('#view').textContent.includes('出勤天数'));
  click(btn('微调')); await sleep(10);
  const ins = $$('#modal-root input[type=number]'); ins[0].value = '1';
  click(btn('保存', $('#modal-root'))); await sleep(10);
  assert.ok($('#modal-root .modal'), '无标注时弹窗不关闭');
  $('#modal-root textarea').value = '补记';
  click(btn('保存', $('#modal-root'))); await sleep(20);
  assert.ok($('#view').textContent.includes('微调:补记'));
  // 6. 档案盒
  await go('#/boxes');
  assert.equal($$('tbody tr', $('#view')).length, 4);
  const search = $('input[type=search]'); search.value = '张三'; search.dispatchEvent(new w.Event('input'));
  assert.equal($$('tbody tr', $('#view')).length, 1);
  search.value = ''; search.dispatchEvent(new w.Event('input'));
  click(btn('批量导入')); await sleep(10);
  $('#modal-root textarea').value = 'DA-100,李四合同,A区,在库\nDA-001,重复,A区,在库\nDA-101,,A区,在库';
  click(btn('解析预览')); await sleep(30);
  assert.ok($('#modal-root').textContent.includes('可导入 2 行,有问题 1 行'), $('#modal-root').textContent);
  // DA-001 已在库中(默认跳过),DA-101 缺名称无效
  click(btn('确认导入', $('#modal-root'))); await sleep(20);
  assert.ok(App.store.get().boxes.some(b => b.code === 'DA-100'));
  // 7. 抽查
  await go('#/inspection');
  click(btn('生成当天抽查表')); await sleep(20);
  const rows = $$('table.insp tbody tr'); assert.equal(rows.length, 20);
  const ta = $$('textarea', rows[0])[0]; ta.value = '正常'; ta.dispatchEvent(new w.Event('change'));
  assert.equal(App.store.get().inspection.records[App.today()].rows[0].situation, '正常');
  // 8. 数据页:清空需要二次确认
  await go('#/data');
  click(btn('清空全部数据')); await sleep(10);
  click(btn('清空', $('#modal-root')) || $$('button', $('#modal-root')).find(b => b.textContent === '清空'));
  await sleep(10);
  assert.equal(App.store.get().staff.length, 3, '未输入确认文字时不清空');
  $('#modal-root input[type=text]').value = '清空';
  $$('button', $('#modal-root')).filter(b => b.textContent === '清空').pop().click(); await sleep(30);
  assert.equal(App.store.get().staff.length, 0);
  // 主题按钮
  click($('#theme-btn')); await sleep(5);
  assert.ok($('#theme-btn').textContent.startsWith('主题:'));
  // 未知路由
  await go('#/nope'); assert.ok($('#view').textContent.includes('没有这个页面'));
  assert.deepEqual(errors, [], '页面无脚本错误: ' + errors.join('|'));
  console.log('冒烟通过(jsdom)');
}
main().then(() => process.exit(0), e => { console.error('冒烟失败:', e); console.error(errors); process.exit(1); });
