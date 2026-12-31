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
// jsdom 的 navigator.language 是 en-US:下面的原有断言都是中文文案,先把界面语言设为中文(双语段在文件末尾)
w.localStorage.setItem('pm_toolbox:lang', 'zh');
for (const s of scripts) { w.eval(fs.readFileSync(path.join(root, s), 'utf8') + '\n//# sourceURL=' + s); }
const $ = (s, r) => (r || w.document).querySelector(s), $$ = (s, r) => [...(r || w.document).querySelectorAll(s)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
// 切换路由：等 hashchange 真正触发并渲染完，而不是固定等 30ms（机器慢时 30ms 不够，Muse 上就因此失败过）
async function go(hash) {
  if (w.location.hash === hash) { await sleep(30); return; }
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('等待 hashchange 超时 / hashchange timeout: ' + hash)), 10000);
    w.addEventListener('hashchange', function once() { w.removeEventListener('hashchange', once); clearTimeout(timer); setTimeout(resolve, 0); });
    w.location.hash = hash;
  });
  await sleep(30);
}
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
  await round2Checks(App, Core, ym, sid);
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
main().then(bilingualChecks).then(() => process.exit(0), e => { console.error('冒烟失败:', e); console.error(errors); process.exit(1); });

/* ---------- 第二轮完善 ---------- */
async function round2Checks(App, Core, ym, sid) {
  const store = App.store;
  const key = (e, opts) => new w.KeyboardEvent('keydown', Object.assign({ key: e, bubbles: true, cancelable: true }, opts || {}));
  await sleep(COOL);

  // R30:排班页切到上月,考勤页跟着显示上月;跳转链接带月份
  await go('#/schedule'); App.refresh(); // 上一组断言停在排班页,只改了月份没有重绘
  click(btn('‹ 上月')); await sleep(20);
  const prev = Core.prevMonth(ym);
  assert.equal(App.pages.schedule.getMonth(), prev);
  const link = $$('#view a.btn').find(a => a.textContent === '看本月考勤');
  assert.equal(link.getAttribute('href'), '#/attendance?m=' + prev);
  await go('#/attendance');
  assert.equal($('#view input[type=month]').value, prev, '考勤页沿用排班页的月份');
  await go('#/attendance?m=2030-05');
  assert.equal($('#view input[type=month]').value, '2030-05', '地址里的 m 参数生效');
  assert.equal(w.location.hash, '#/attendance', '参数用过后从地址里去掉');
  await go('#/schedule');
  assert.equal($('#view input[type=month]').value, '2030-05');
  App.pages.schedule.setMonth(ym); App.refresh(); await sleep(COOL);
  check.push('R30 排班/考勤共用当前查看月份,跳转链接带月份');

  // 格子 aria-label;R29 简称
  const c1 = $('td.cell[data-day="1"][data-sid="' + sid + '"]');
  const name0 = store.get().staff.find(s => s.id === sid).name;
  assert.match(c1.getAttribute('aria-label'), new RegExp('^' + name0 + ' \\d+ 月 1 日 周. '));
  assert.equal($('table.sched').getAttribute('role'), 'grid');
  click(btn('班次类型')); await sleep(10);
  const ab = $$('#modal-root input[aria-label^="格子简称"]');
  assert.equal(ab.length, store.get().shiftTypes.length);
  assert.equal(ab[0].placeholder, '白');
  // 加一个首字相同的班次,出现冲突提示
  $('#modal-root input[aria-label="新班次名称"]').value = '白班半天';
  click(btn('添加班次', $('#modal-root'))); await sleep(10);
  assert.ok($('#modal-root').textContent.includes('「白」同时用于 白班、白班半天'), $('#modal-root').textContent);
  const ab2 = $$('#modal-root input[aria-label^="格子简称"]');
  ab2[ab2.length - 1].value = '半'; ab2[ab2.length - 1].dispatchEvent(new w.Event('change'));
  assert.ok(!$('#modal-root').textContent.includes('同时用于'), '设置简称后冲突消失');
  ab2[0].value = '三个字'; ab2[0].dispatchEvent(new w.Event('change'));
  assert.equal(store.get().shiftTypes[0].abbr, undefined, '超长简称被拒绝');
  ab2[0].value = '早'; ab2[0].dispatchEvent(new w.Event('change'));
  assert.equal(store.get().shiftTypes[0].abbr, '早');
  click($('#modal-root .modal-head button')); await sleep(20);
  const swCell = $$('td.cell').find(td => store.get().schedule[ym][td.dataset.sid] && store.get().schedule[ym][td.dataset.sid][td.dataset.day] === 'sw');
  assert.equal(swCell.textContent, '早', '格子显示简称');
  assert.ok(swCell.getAttribute('aria-label').endsWith(' 白班'), '读屏文字仍是完整名称');
  assert.ok($('#view .legend').textContent.includes('白班(早)'));
  // 备份导出再导入,简称保留
  const json = JSON.parse(store.exportJSON());
  assert.equal(json.shiftTypes[0].abbr, '早');
  assert.equal(Core.validateBackup(json).ok, true);
  // 恢复:去掉简称和新班次
  store.update(d => { delete d.shiftTypes[0].abbr; d.shiftTypes = d.shiftTypes.filter(t => t.name !== '白班半天'); });
  App.refresh();
  check.push('R29 班次简称:冲突提示、格子显示简称、读屏读全名、备份保留');

  // 键盘操作格子
  const cellAt = d => $('td.cell[data-day="' + d + '"][data-sid="' + sid + '"]');
  assert.equal($$('td.cell[tabindex="0"]').length, 1, '整张表只有一个 Tab 位置');
  cellAt(5).focus();
  cellAt(5).dispatchEvent(key('ArrowRight'));
  assert.equal(w.document.activeElement, cellAt(6), '方向键右移');
  const v6 = store.get().schedule[ym][sid][6];
  cellAt(6).dispatchEvent(key('Enter'));
  assert.equal(store.get().schedule[ym][sid][6], Core.nextShiftId(store.get().shiftTypes, v6), '回车切换班次');
  assert.equal(w.document.activeElement, cellAt(6), '重绘后焦点留在原格子');
  cellAt(6).dispatchEvent(key('F10', { shiftKey: true }));
  assert.ok($('.popmenu'), 'Shift+F10 弹出班次菜单');
  assert.ok($('.popmenu').contains(w.document.activeElement), '焦点进入菜单');
  w.document.activeElement.dispatchEvent(key('ArrowDown'));
  assert.equal(w.document.activeElement, $$('.popmenu button')[1]);
  w.document.dispatchEvent(key('Escape'));
  assert.equal($('.popmenu'), null);
  assert.equal(w.document.activeElement, cellAt(6), 'Esc 关闭菜单后焦点回到格子');
  cellAt(6).dispatchEvent(key('Delete'));
  assert.equal(store.get().schedule[ym][sid][6], undefined, 'Delete 清空');
  store.update(d => { d.schedule[ym][sid][6] = v6; }); App.refresh();
  check.push('排班格子键盘操作(方向键、回车、Delete、Shift+F10、Esc 回焦点)');

  // 首页:凌晨显示昨晚夜班(固定时间为今天凌晨 2 点)
  const orig = Core.lastNightDuty;
  const t = new w.Date(); const night = new Date(t.getFullYear(), t.getMonth(), t.getDate(), 2, 0);
  Core.lastNightDuty = (d) => orig(d, night);
  await go('#/');
  const exp = orig(store.get(), night);
  assert.ok($('#view').textContent.includes('昨晚夜班(' + exp.date.slice(5) + ')'), '凌晨显示昨晚夜班');
  Core.lastNightDuty = (d) => orig(d, new Date(t.getFullYear(), t.getMonth(), t.getDate(), 10, 0));
  await go('#/schedule'); await go('#/');
  assert.ok(!$('#view').textContent.includes('昨晚夜班'), '白天不显示');
  Core.lastNightDuty = orig;
  assert.ok($('#view').textContent.includes('夜班记在开始的那一天'));
  check.push('R28 首页凌晨额外显示昨晚夜班');

  // 考勤合计行
  await go('#/attendance');
  const tf = $('#view tfoot tr');
  assert.ok(tf && tf.textContent.startsWith('合计(' + store.get().staff.length + ' 人)'));
  const rowsA = Core.attendance(store.get(), ym);
  assert.equal(Number(tf.children[1].firstChild.textContent), rowsA.reduce((a, r) => a + r.final.attend, 0));
  check.push('考勤合计行');

  // R31:导出备份后需确认才记为已备份
  await go('#/data');
  const before = store.get().meta.lastBackupAt;
  downloads.length = 0;
  click(btn('导出备份(JSON)')); await sleep(10);
  assert.ok(downloads.some(x => /^商场物业工具台备份-\d{8}\.json$/.test(x)));
  assert.equal(store.get().meta.lastBackupAt, before, '导出后未确认前不记为已备份');
  assert.ok($('#notice').textContent.includes('请确认已保存到安全位置'));
  click(btn('稍后再说', $('#notice'))); await sleep(10);
  assert.equal(store.get().meta.lastBackupAt, before, '稍后再说不记为已备份');
  assert.ok(!$('#notice').textContent.includes('请确认已保存'));
  await sleep(COOL);
  click(btn('导出备份(JSON)')); await sleep(10);
  click(btn('已确认', $('#notice'))); await sleep(10);
  assert.ok(store.get().meta.lastBackupAt > (before || 0), '点已确认后记为已备份');
  assert.ok(!$('#notice').textContent.includes('请确认已保存'));
  assert.ok(!$('#view').textContent.includes('从未备份'), '数据页上次备份时间已更新');
  check.push('R31 导出备份后在提示条确认,只有"已确认"清除提醒');

  // R32:粘贴含换行的 Excel 单元格
  await go('#/boxes');
  click(btn('批量导入')); await sleep(10);
  $('#modal-root textarea').value = '编号\t名称\t存放位置\t状态\t借出人\t借出日期\t备注\nDA-10\t"示例公司\n多行名称"\tA区\t在库\t\t\t"第一行\n第二行"\nDA-2\t示例公司 台账\tB区\t在库\t\t\t';
  click(btn('解析预览')); await sleep(30);
  assert.ok($('#modal-root').textContent.includes('共 2 行:可导入 2 行,有问题 0 行'), $('#modal-root').textContent);
  click(btn('确认导入', $('#modal-root'))); await sleep(20);
  const b10 = store.get().boxes.find(b => b.code === 'DA-10');
  assert.equal(b10.name, '示例公司 多行名称'); assert.equal(b10.remark, '第一行\n第二行');
  check.push('R32 粘贴 TSV 引号字段(单元格内换行)');
  // 编号自然排序:DA-2 在 DA-10 前
  const codes = $$('#view tbody tr').map(tr => tr.children[0].textContent);
  assert.ok(codes.indexOf('DA-2') < codes.indexOf('DA-10'), codes.join(','));
  assert.ok(codes.indexOf('DA-004') < codes.indexOf('DA-10'));
  // 筛选后导出,文件名注明筛选
  const search = $('input[type=search]'); search.value = 'DA-1'; search.dispatchEvent(new w.Event('input'));
  downloads.length = 0; await sleep(COOL); click(btn('导出 Excel')); await sleep(10);
  assert.ok(downloads.some(x => typeof x === 'string' && /^档案盒台账-\d{4}-\d{2}-\d{2}-筛选\.xlsx$/.test(x)), downloads.join(','));
  search.value = ''; search.dispatchEvent(new w.Event('input'));
  store.update(d => { d.boxes = d.boxes.filter(b => b.code !== 'DA-10' && b.code !== 'DA-2'); });
  check.push('档案盒编号自然排序;筛选导出文件名带"筛选"');

  // R33:历史日期补齐先确认,写清日期和新增点位数
  const hist = '2020-01-01';
  store.update(d => { d.inspection.records[hist] = { rows: Core.buildInspectionRows(d.inspection.slots, d.inspection.points.slice(0, 4), []) }; });
  await go('#/inspection?d=' + hist);
  const n0 = store.get().inspection.records[hist].rows.length;
  click(btn('按当前点位补齐')); await sleep(10);
  const dlg = $$('#modal-root .modal').pop();
  assert.ok(dlg && dlg.textContent.includes(hist) && dlg.textContent.includes('新增 1 个点位(屋顶天台),共 4 行'), dlg && dlg.textContent);
  click(btn('取消', dlg)); await sleep(10);
  assert.equal(store.get().inspection.records[hist].rows.length, n0, '取消后不修改历史记录');
  await sleep(COOL);
  click(btn('按当前点位补齐')); await sleep(10);
  click(btn('补齐', $$('#modal-root .modal').pop())); await sleep(20);
  assert.equal(store.get().inspection.records[hist].rows.length, n0 + 4);
  await sleep(COOL);
  click(btn('按当前点位补齐')); await sleep(10);
  assert.equal($('#modal-root .modal'), null, '无需补齐时不弹确认');
  assert.ok($('#toast-root').textContent.includes('无需补齐'));
  click(btn('删除当天记录')); await sleep(10);
  assert.ok($$('#modal-root .modal').pop().textContent.includes('删除抽查记录'));
  click($$('button', $$('#modal-root .modal').pop()).find(b => b.textContent === '删除')); await sleep(20);
  assert.equal(store.get().inspection.records[hist], undefined);
  await go('#/inspection?d=' + Core.nightDate(new Date()));
  check.push('R33 历史日期补齐前确认(日期、点位数、行数),无需补齐时不改动');
}

/* ---------- 中英双语(规范 v1 第 5 节) ---------- */
// 每次 boot 新建一个 jsdom 窗口:seed 为 localStorage 初始内容,lang 模拟浏览器语言(navigator.language)。
// 先执行 <head> 里的防闪烁脚本,再按顺序加载全部脚本。
const headJs = fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/<head>[\s\S]*?<script>([\s\S]*?)<\/script>/)[1];
function boot(seed, lang) {
  const d = new JSDOM(html, { url: 'http://localhost/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const win = d.window;
  win.__errors = []; win.__downloads = [];
  win.addEventListener('error', e => win.__errors.push(e.message));
  win.scrollTo = () => {}; win.print = () => {};
  win.HTMLElement.prototype.scrollIntoView = () => {};
  win.URL.createObjectURL = () => 'blob:x'; win.URL.revokeObjectURL = () => {};
  win.HTMLAnchorElement.prototype.click = function () { win.__downloads.push(this.download); };
  Object.defineProperty(win.navigator, 'language', { value: lang || 'en-US', configurable: true });
  Object.entries(seed || {}).forEach(([k, v]) => win.localStorage.setItem(k, v));
  win.eval(headJs); win.__headLang = win.document.documentElement.getAttribute('lang');
  for (const s of scripts) win.eval(fs.readFileSync(path.join(root, s), 'utf8') + '\n//# sourceURL=' + s);
  return win;
}
const dumpLS = win => { const o = {}; for (let i = 0; i < win.localStorage.length; i++) { const k = win.localStorage.key(i); o[k] = win.localStorage.getItem(k); } return o; };
const CJK = /[\u3400-\u9fff\u3000-\u303f\uff00-\uffef]/;
// 页面上用户能看到的文字:文本节点(不含 script/noscript/style)+ title / aria-label / placeholder + 输入框的值
function visibleCjk(win) {
  const out = [];
  const doc = win.document;
  const walker = doc.createTreeWalker(doc.body, win.NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walker.nextNode())) { if (n.parentElement.closest('script,noscript,style')) continue; if (CJK.test(n.nodeValue)) out.push(n.nodeValue.trim()); }
  for (const el of doc.body.querySelectorAll('*')) {
    if (el.closest('noscript')) continue;
    for (const a of ['title', 'aria-label', 'placeholder']) { const v = el.getAttribute(a); if (v && CJK.test(v)) out.push(el.tagName + '[' + a + ']=' + v); }
    if ((el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && CJK.test(el.value || '')) out.push(el.tagName + '.value=' + el.value);
  }
  if (CJK.test(doc.title)) out.push('title=' + doc.title);
  return out;
}
async function bilingualChecks() {
  const out = [];
  let W = boot(undefined, 'en-US');
  const q = (s, r) => (r || W.document).querySelector(s), qa = (s, r) => [...(r || W.document).querySelectorAll(s)];
  const b = (text, r) => qa('button', r).find(x => x.textContent.trim() === text);
  const nav = async h => { W.location.hash = h; await sleep(40); };
  const lastModal = () => qa('#modal-root .modal').pop();
  await sleep(30);
  // 1. 浏览器是英文、没有保存设置:默认英文,防闪烁脚本先设好 lang
  assert.equal(W.__headLang, 'en', '防闪烁脚本按浏览器语言设 lang');
  assert.equal(W.document.documentElement.lang, 'en');
  assert.equal(W.document.title, 'Property Office Toolbox');
  assert.equal(q('#lang-btn').textContent, '中文'); assert.equal(q('#lang-btn').getAttribute('aria-label'), 'Switch to Chinese');
  assert.equal(q('#theme-btn').textContent, 'Theme: System');
  assert.deepEqual(visibleCjk(W).filter(x => x !== '中文'), [], '空数据首页无中文');
  // 2. 载入英文演示数据,逐页检查没有中文
  click(b('Load demo data')); await sleep(20);
  click(b('Replace and load', q('#modal-root'))); await sleep(40);
  const store = W.PMApp.store, Core = W.PMCore, ym = W.PMApp.today().slice(0, 7);
  assert.deepEqual(store.get().staff.map(s => s.name), ['Zhang San', 'Li Si']);
  assert.ok(store.get().boxes.every(x => /^Example Co\./.test(x.name)));
  assert.equal(store.get().shiftTypes[0].name, '白班', '内置班次名仍按原格式存中文');
  for (const r of ['#/', '#/schedule', '#/attendance', '#/boxes', '#/inspection', '#/data']) {
    await nav(r);
    if (r === '#/inspection') { click(qa('#view button').find(x => /^Create sheet/.test(x.textContent))); await sleep(40); }
    assert.deepEqual(visibleCjk(W).filter(x => x !== '中文'), [], r + ' 英文界面无中文');
  }
  out.push('英文界面 6 个页面无中文(英文演示数据)');
  // 3. 排班表:星期表头、格子简称、读屏文字、图例
  await nav('#/schedule');
  const heads = qa('table.sched thead tr')[1].textContent;
  assert.ok(/^(Mo|Tu|We|Th|Fr|Sa|Su)+$/.test(heads), heads);
  const c1 = q('td.cell[data-day="1"]');
  assert.equal(c1.textContent, 'D'); // Zhang San 1 日白班
  assert.match(c1.getAttribute('aria-label'), /^Zhang San, [A-Z][a-z]{2} 1, (Mon|Tue|Wed|Thu|Fri|Sat|Sun), Day$/);
  assert.ok(q('.legend').textContent.includes('Day (D)'), q('.legend').textContent);
  // 班次类型弹窗:名称框显示英文、没改动时数据不变;改简称后原样显示
  click(b('Shift types')); await sleep(10);
  assert.deepEqual(visibleCjk(W).filter(x => x !== '中文'), [], '班次类型弹窗无中文');
  const nameInp = q('#modal-root input[aria-label="Shift name"]');
  assert.equal(nameInp.value, 'Day');
  nameInp.dispatchEvent(new W.Event('change')); assert.equal(store.get().shiftTypes[0].name, '白班', '没改名不写回');
  const ab = q('#modal-root input.input-abbr'); ab.value = 'Dy'; ab.dispatchEvent(new W.Event('change'));
  click(q('#modal-root .modal-head button')); await sleep(20);
  assert.equal(q('td.cell[data-day="1"]').textContent, 'Dy', '用户设置的简称原样显示');
  store.update(x => { delete x.shiftTypes[0].abbr; });
  // 右键菜单
  q('td.cell[data-day="2"]').dispatchEvent(new W.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }));
  assert.deepEqual(qa('.popmenu button').map(x => x.textContent), ['Day', 'Night', 'Rest', 'Leave', 'Clear']);
  click(b('Leave', q('.popmenu'))); await sleep(10);
  // 导出:文件名随语言
  W.__downloads.length = 0;
  click(b('Export Excel')); await sleep(10);
  assert.ok(W.__downloads.includes('schedule-' + ym + '.xlsx'), W.__downloads.join());
  out.push('英文排班表:星期 Mo–Su、D/N/R/L 简称、读屏文字、右键菜单、导出文件名');
  // 4. 档案盒:状态标签、表单、导入预览、导出文件名
  await nav('#/boxes');
  assert.deepEqual(qa('#view .tag').map(x => x.textContent), ['In storage', 'Checked out', 'Needs fixing', 'Fixed']);
  assert.ok(q('#view .tag.tag-借出'), '状态样式仍按存储值');
  click(b('Edit')); await sleep(10);
  assert.deepEqual(visibleCjk(W).filter(x => x !== '中文'), [], '编辑弹窗无中文');
  q('#modal-root input').value = ''; click(b('Save', lastModal())); await sleep(10);
  assert.ok(q('#modal-root .form-error').textContent.includes('ID is required'));
  assert.equal(q('#modal-root input').getAttribute('aria-invalid'), 'true');
  click(b('Cancel', lastModal())); await sleep(20);
  if (lastModal()) { click(b('Discard and close', lastModal())); await sleep(20); }
  await sleep(COOL);
  click(b('Import')); await sleep(10);
  const ta = q('#modal-root textarea');
  ta.value = 'ID\tName\tStatus\tBorrower\tDate\nEN-1\tSample box\tChecked out\tLi Si\t2026-12-01\nEN-2\t\tFixed\t\t';
  ta.dispatchEvent(new W.Event('input'));
  click(b('Preview', q('#modal-root'))); await sleep(30);
  const prev = q('#modal-root').textContent;
  assert.ok(prev.includes('2 rows: 1 can be imported, 1 have problems') && prev.includes('Columns were matched using the header row.') && prev.includes('Row 3: Name is required'), prev);
  assert.deepEqual(visibleCjk(W).filter(x => x !== '中文'), [], '导入预览无中文');
  click(b('Import', lastModal())); await sleep(20);
  assert.equal(store.get().boxes.find(x => x.code === 'EN-1').status, '借出', '英文状态导入后存原格式');
  W.__downloads.length = 0; await sleep(COOL);
  click(b('Export Excel')); await sleep(10);
  assert.ok(W.__downloads.includes('archive-boxes-' + W.PMApp.today() + '.xlsx'), W.__downloads.join());
  out.push('英文档案盒:状态映射、表单错误标红、英文表头导入、导出文件名');
  // 5. 考勤:微调弹窗、合计行
  await nav('#/attendance');
  assert.ok(q('tfoot').textContent.includes('Total (2 people)'));
  click(b('Adjust')); await sleep(10);
  assert.deepEqual(visibleCjk(W).filter(x => x !== '中文'), [], '微调弹窗无中文');
  q('#modal-root input[type=number]').value = '1'; click(b('Save', lastModal())); await sleep(10);
  assert.ok(W.document.getElementById('toast-root').textContent.includes('A note is required when adjusting'));
  click(b('Cancel', lastModal())); await sleep(20);
  if (lastModal()) { click(b('Discard and close', lastModal())); await sleep(20); }
  // 6. 抽查页:未保存的输入在切换语言时不丢;切到中文后立即重绘
  await nav('#/inspection');
  const t0 = q('#view textarea'); t0.value = 'All clear'; t0.dispatchEvent(new W.Event('input'));
  await sleep(COOL);
  click(q('#lang-btn')); await sleep(30);
  const recs = store.get().inspection.records; const day = Object.keys(recs)[0];
  assert.equal(recs[day].rows[0].situation, 'All clear', '切换语言前先保存了防抖中的输入');
  assert.equal(W.document.documentElement.lang, 'zh-CN');
  assert.equal(W.localStorage.getItem('pm_toolbox:lang'), 'zh');
  assert.equal(q('#lang-btn').textContent, 'EN'); assert.equal(q('#lang-btn').getAttribute('lang'), 'en');
  assert.equal(q('#nav a').textContent, '首页'); assert.equal(W.document.title, '物业办公工具台');
  assert.ok(q('#view h2').textContent === '夜间抽查表' && q('#view textarea').value === 'All clear', '不刷新页面,当前页立即重绘');
  assert.ok(q('#view').textContent.includes('Rooftop'), '用户数据(英文点位)原样显示');
  assert.equal(q('#theme-btn').textContent, '主题:跟随系统');
  out.push('切换语言立即重绘、不丢防抖中的输入;数据原样');
  // 7. 刷新后语言保持
  W = boot(dumpLS(W), 'en-US'); await sleep(30);
  assert.equal(W.document.documentElement.lang, 'zh-CN', '刷新后保持中文(即使浏览器是英文)');
  assert.equal(W.__headLang, 'zh-CN');
  await sleep(COOL); click(q('#lang-btn')); await sleep(30);
  W = boot(dumpLS(W), 'zh-CN'); await sleep(30);
  assert.equal(W.__headLang, 'en'); assert.equal(W.document.documentElement.lang, 'en', '刷新后保持英文(即使浏览器是中文)');
  out.push('刷新后语言保持(防闪烁脚本与 i18n.js 一致)');
  // 8. 旧的中文数据在英文界面:内置值翻译,用户数据原样
  const old = W.PMCore.demoData(W.PMApp.today().slice(0, 7), 'zh');
  W = boot({ 'pm_toolbox_v1': JSON.stringify(old), 'pm_toolbox:lang': 'en' }, 'en-US'); await sleep(30);
  W.location.hash = '#/'; await sleep(40);
  const left = visibleCjk(W).filter(x => x !== '中文');
  const userData = new Set(['张三', '李四', '张三、李四', '李四、张三']);
  assert.deepEqual(left.filter(x => !x.split(/, /).every(p => userData.has(p))), [], '首页只剩用户录入的中文姓名');
  W.location.hash = '#/inspection'; await sleep(40);
  click(qa('#view button').find(x => /^Create sheet/.test(x.textContent))); await sleep(40);
  assert.deepEqual([...W.document.querySelectorAll('table.insp tbody tr td:nth-child(2)')].slice(0, 5).map(x => x.textContent), ['East Gate Booth', 'Garage Entrance', 'B1 Power Room', '3F Fire Exit', 'Rooftop']);
  assert.equal(W.PMApp.store.get().inspection.points[0].name, '东门岗亭', '点位数据不变');
  out.push('旧中文数据在英文界面:内置班次/状态/点位翻译,姓名原样');
  // 9. 浏览器 zh-TW、没有保存设置:中文
  W = boot(undefined, 'zh-TW'); await sleep(30);
  assert.equal(W.__headLang, 'zh-CN'); assert.equal(W.document.documentElement.lang, 'zh-CN');
  assert.ok(W.document.getElementById('view').textContent.includes('首页'));
  assert.ok(visibleCjk(W).length > 5, '检查函数自检:中文界面能扫到中文');
  const errs = W.__errors;
  assert.deepEqual(errs, [], '双语段无脚本错误');
  console.log('双语断言通过:\n- ' + out.join('\n- '));
}
