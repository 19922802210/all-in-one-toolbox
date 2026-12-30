/* 冒烟脚本(需要 jsdom,不属于 node --test 套件):
 * NODE_PATH=/opt/kiro-agent/node_modules node test/smoke/smoke-jsdom.js(jsdom 不放进仓库,用 NODE_PATH 指向已安装的位置)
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
// 按钮有 400ms 防重复点击冷却,同一按钮连续操作之间要等过冷却
const COOL = 450;
function ptr(el, type, x, y) {
  const e = new w.Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'pointerType', { value: 'touch' });
  Object.defineProperty(e, 'clientX', { value: x }); Object.defineProperty(e, 'clientY', { value: y });
  el.dispatchEvent(e);
}
const check = [];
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
  await sleep(COOL);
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
  await reviewChecks(App, Core, ym, sid);
  // 7. 抽查
  await go('#/inspection');
  const idate = Core.nightDate(new Date());
  click(btn('生成当天抽查表')); await sleep(20);
  const rows = $$('table.insp tbody tr'); assert.equal(rows.length, 20);
  const ta = $$('textarea', rows[0])[0]; ta.value = '正常'; ta.dispatchEvent(new w.Event('change'));
  assert.equal(App.store.get().inspection.records[idate].rows[0].situation, '正常');
  // 评审:只输入不失焦,停顿后也会保存
  const ta2 = $$('textarea', rows[1])[1]; ta2.value = '已处理'; ta2.dispatchEvent(new w.Event('input'));
  await sleep(600);
  assert.equal(App.store.get().inspection.records[idate].rows[1].action, '已处理', '输入停顿后自动保存');
  const ta3 = $$('textarea', rows[2])[2]; ta3.value = '张三'; ta3.dispatchEvent(new w.Event('input'));
  w.dispatchEvent(new w.Event('pagehide'));
  assert.equal(App.store.get().inspection.records[idate].rows[2].inspector, '张三', '页面隐藏时立即保存');
  check.push('抽查输入防抖保存与页面隐藏保存');
  // 8. 数据页:清空需要二次确认
  await go('#/data');
  await sleep(COOL);
  click(btn('清空全部数据')); await sleep(10);
  click(btn('清空', $('#modal-root')) || $$('button', $('#modal-root')).find(b => b.textContent === '清空'));
  await sleep(10);
  assert.equal(App.store.get().staff.length, 3, '未输入确认文字时不清空');
  $('#modal-root input[type=text]').value = '清空';
  await sleep(COOL);
  $$('button', $('#modal-root')).filter(b => b.textContent === '清空').pop().click(); await sleep(30);
  assert.equal(App.store.get().staff.length, 0);
  // 主题按钮
  click($('#theme-btn')); await sleep(5);
  assert.ok($('#theme-btn').textContent.startsWith('主题:'));
  // 未知路由
  await go('#/nope'); assert.ok($('#view').textContent.includes('没有这个页面'));
  assert.deepEqual(errors, [], '页面无脚本错误: ' + errors.join('|'));
  console.log('评审补充断言通过:\n- ' + check.join('\n- '));
  console.log('冒烟通过(jsdom)');
}

/* ---------- 2026-12 评审补充 ---------- */
async function reviewChecks(App, Core, ym, sid) {
  const store = App.store;
  // 1. 防重复点击:同步处理函数(导出)双击只执行一次
  await go('#/boxes');
  downloads.length = 0;
  const ex = btn('导出 Excel'); click(ex); click(ex); await sleep(10);
  assert.equal(downloads.filter(x => typeof x === 'string').length, 1, '双击导出只下载一次');
  await sleep(COOL); click(btn('导出 Excel')); await sleep(10);
  assert.equal(downloads.filter(x => typeof x === 'string').length, 2, '冷却后可再次导出');
  check.push('防重复点击(双击只执行一次,冷却后恢复)');

  // 2. XSS:用户输入不会变成 HTML
  click(btn('新增')); await sleep(10);
  const ins = $$('#modal-root input.input');
  ins[0].value = 'DA-X'; ins[1].value = '<img src=x onerror="window.__xss=1">';
  click(btn('保存', $('#modal-root'))); await sleep(20);
  assert.equal($('#view img'), null); assert.equal(w.__xss, undefined);
  assert.ok($('#view').textContent.includes('<img src=x'));
  check.push('XSS:名称里的 HTML 以文本显示');

  // 3. 借出 → 在库,借出人和日期被清空
  const lent = store.get().boxes.find(b => b.status === '借出');
  const row = $$('#view tbody tr').find(tr => tr.textContent.includes(lent.code));
  click(btn('编辑', row)); await sleep(10);
  const sel = $('#modal-root select'); sel.value = '在库'; sel.dispatchEvent(new w.Event('change'));
  assert.ok($('#modal-root').textContent.includes('保存时会清空'));
  click(btn('保存', $('#modal-root'))); await sleep(20);
  const after = store.get().boxes.find(b => b.id === lent.id);
  assert.equal(after.status, '在库'); assert.equal(after.borrower, ''); assert.equal(after.borrowDate, '');
  check.push('档案盒非借出状态清空借出人/日期');
  // 打印时"操作"列表头与单元格一起隐藏
  assert.ok($$('#view thead th').pop().classList.contains('print-hide'), '操作列表头带 print-hide');

  // 4. CSV 文件导入:按文本解析,保留编号前导 0、引号字段
  click(btn('批量导入')); await sleep(10);
  const fileInp = $('#modal-root input[type=file]');
  const csv = '\uFEFF编号,名称,存放位置,状态\n001,"示例公司,合同",A区,在库\n\n002,,A区,在库\n';
  Object.defineProperty(fileInp, 'files', { value: [new w.File([csv], '示例.csv', { type: 'text/csv' })] });
  fileInp.dispatchEvent(new w.Event('change'));
  click(btn('解析预览')); await sleep(80);
  assert.ok($('#modal-root').textContent.includes('可导入 1 行,有问题 1 行'), $('#modal-root').textContent);
  assert.ok($('#modal-root').textContent.includes('第 4 行'), '错误行号对应原文(含空行)');
  click(btn('确认导入', $('#modal-root'))); await sleep(20);
  const b001 = store.get().boxes.find(b => b.code === '001');
  assert.ok(b001, 'CSV 编号保留前导 0'); assert.equal(b001.name, '示例公司,合同');
  check.push('CSV 导入:前导 0、引号字段、BOM、原文行号');

  // 5. 长按与右键在触屏上的冲突
  await go('#/schedule');
  const cell = () => $('td.cell[data-day="3"][data-sid="' + sid + '"]');
  const v0 = store.get().schedule[ym][sid][3];
  w.document.dispatchEvent(new w.Event('pointerdown', { bubbles: true })); // 模拟新的触摸开始
  ptr(cell(), 'pointerdown', 40, 40); await sleep(560);
  const menu = $('.popmenu'); assert.ok(menu, '长按 500ms 弹出菜单');
  // Android:长按后浏览器补发 contextmenu,不应重新弹一个菜单
  cell().dispatchEvent(new w.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }));
  assert.equal($('.popmenu'), menu, '补发的 contextmenu 被忽略');
  // iOS:菜单弹出后继续按住超过 600ms 再抬手,浏览器补发 click;原实现的 600ms 时间窗已过,会切换班次并关掉菜单
  await sleep(700);
  ptr(cell(), 'pointerup', 40, 40);
  click(cell());
  assert.equal(store.get().schedule[ym][sid][3], v0, '补发的 click 不切换班次');
  assert.ok($('.popmenu'), '补发的 click 不关闭菜单');
  // 用户再点菜单项(新的一次按下)才生效
  w.document.dispatchEvent(new w.Event('pointerdown', { bubbles: true }));
  click(btn('夜班', $('.popmenu')));
  assert.equal(store.get().schedule[ym][sid][3], 'sn'); assert.equal($('.popmenu'), null);
  // 长按中途移动超过 8px 取消
  ptr(cell(), 'pointerdown', 40, 40); ptr(cell(), 'pointermove', 60, 40); await sleep(560);
  assert.equal($('.popmenu'), null, '移动后不弹菜单');
  ptr(cell(), 'pointerup', 60, 40);
  // 之后的普通点击正常切换
  w.document.dispatchEvent(new w.Event('pointerdown', { bubbles: true }));
  click(cell());
  assert.equal(store.get().schedule[ym][sid][3], Core.nextShiftId(store.get().shiftTypes, 'sn'));
  check.push('触屏长按:补发的 contextmenu/click 不误触,移动取消,之后点击正常');

  // 6. 首页统计口径与排班表统计列一致
  const shiftCols = store.get().shiftTypes.map(t => t.name);
    // 表头第一行:姓名(1) + 天数列(n) + 班次列;tbody 每行同样顺序
  const n = Core.daysInMonth(ym); const sums2 = {};
  for (const tr of $$('table.sched tbody tr')) { const tds = [...tr.children]; shiftCols.forEach((nm, i) => { sums2[nm] = (sums2[nm] || 0) + Number(tds[1 + n + i].textContent); }); }
  await go('#/');
  const kvs = $$('#view .card')[0].querySelectorAll('.kv');
  shiftCols.forEach((nm, i) => { assert.equal(kvs[1 + i].textContent, nm + sums2[nm] + ' 人天', '首页 ' + nm + ' 与排班表一致'); });
  check.push('首页本月概览与排班表统计列一致');

  // 7. 考勤微调后再改排班,提示核对
  await go('#/attendance');
  const r0 = $$('#view tbody tr')[0];
  click(btn('微调', r0)); await sleep(10);
  $$('#modal-root input[type=number]')[2].value = '1'; $('#modal-root textarea').value = '补记休息';
  click(btn('保存', $('#modal-root'))); await sleep(20);
  assert.ok(!$('#view').textContent.includes('请核对'));
  const s0 = store.get().staff[0].id;
  store.update(d => { d.schedule[ym][s0][5] = d.schedule[ym][s0][5] === 'sr' ? 'sw' : 'sr'; });
  App.refresh();
  assert.ok($('#view').textContent.includes('请核对'), '排班改动后提示核对微调');
  check.push('考勤微调过时提示');

  // 8. 复制上月:31 天复制到 30 天,提示舍弃
  App.pages.schedule.setMonth('2031-04');
  store.update(d => { d.schedule['2031-03'] = {}; d.staff.forEach(s => { const r = {}; for (let i = 1; i <= 31; i++) r[i] = 'sw'; d.schedule['2031-03'][s.id] = r; }); });
  await go('#/schedule');
  click(btn('复制上月')); await sleep(20);
  assert.ok($('#toast-root').textContent.includes('31 日在本月不存在'), $('#toast-root').textContent);
  assert.equal(Object.keys(store.get().schedule['2031-04'][sid]).length, 30);
  // 28 天的 2 月复制到 3 月
  App.pages.schedule.setMonth('2031-03');
  store.update(d => { d.schedule['2031-02'] = {}; d.staff.forEach(s => { const r = {}; for (let i = 1; i <= 28; i++) r[i] = 'sn'; d.schedule['2031-02'][s.id] = r; }); });
  App.refresh(); await sleep(COOL);
  click(btn('复制上月')); await sleep(20);
  click(btn('覆盖', $('#modal-root'))); await sleep(20);
  assert.ok($('#toast-root').textContent.includes('29-31 日上月没有对应日期'), $('#toast-root').textContent);
  check.push('复制上月月长差异提示');

  // 9. 删除班次:提示涉及月份,删除后无悬空引用
  click(btn('班次类型')); await sleep(10);
  const rows = $$('#modal-root .edit-row');
  click(btn('删除', rows[1])); await sleep(10); // 夜班
  assert.ok($$('#modal-root .modal').pop().textContent.includes('包括历史月份'));
  click($$('button', $$('#modal-root .modal').pop()).find(b => b.textContent === '删除')); await sleep(20);
  const d = store.get();
  assert.equal(d.shiftTypes.some(t => t.id === 'sn'), false);
  assert.equal(Core.shiftUsage(d, 'sn').cells, 0);
  click($('#modal-root .modal-head button')); await sleep(10);
  check.push('删除班次后无悬空引用');

  // 10. 其他标签页写入后同步
  const other = JSON.parse(w.localStorage.getItem(store.KEY)); other.staff[0].name = '张三(另一页)';
  w.localStorage.setItem(store.KEY, JSON.stringify(other));
  w.dispatchEvent(new w.StorageEvent('storage', { key: store.KEY, storageArea: w.localStorage }));
  assert.equal(store.get().staff[0].name, '张三(另一页)');
  assert.ok($('#view').textContent.includes('张三(另一页)'));
  check.push('多标签页同步');
  App.pages.schedule.setMonth(ym);
  // 恢复夜班,供后续抽查等步骤使用默认数据
  store.update(x => { x.shiftTypes.splice(1, 0, { id: 'sn', name: '夜班', color: '#7986cb', kind: 'night' }); x.staff[0].name = '张三'; });
}
main().then(() => process.exit(0), e => { console.error('冒烟失败:', e); console.error(errors); process.exit(1); });
