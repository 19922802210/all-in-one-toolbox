const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/core.js');
const { createStore, KEY } = require('../js/store.js');

function fakeStorage(init) {
  const m = Object.assign({}, init);
  return { m, getItem: k => (k in m ? m[k] : null), setItem(k, v) { if (this.full) throw new Error('quota'); m[k] = v; } };
}

test('首次启动为空数据并可写入', () => {
  const st = fakeStorage(); const s = createStore(st, { now: () => 1000 });
  assert.equal(s.get().staff.length, 0);
  s.update(d => d.staff.push({ id: 's1', name: '张三' }));
  assert.equal(JSON.parse(st.m[KEY]).staff[0].name, '张三');
  assert.equal(s.get().meta.lastChangeAt, 1000);
  assert.equal(s.needReminder(), true);
  s.markBackedUp();
  assert.equal(s.needReminder(), false);
});

test('重新创建可读回', () => {
  const st = fakeStorage(); const s = createStore(st);
  s.update(d => d.boxes.push({ id: 'b', code: 'A', name: 'n', status: '在库' }));
  const s2 = createStore(st);
  assert.equal(s2.get().boxes.length, 1);
});

test('损坏数据不覆盖原值,进入内存模式', () => {
  const st = fakeStorage({ [KEY]: '{坏的' });
  const s = createStore(st);
  assert.equal(s.state().mode, 'memory');
  s.update(d => d.staff.push({ id: 'x', name: '李四' }));
  assert.equal(st.m[KEY], '{坏的');
});

test('写入失败降级为内存模式', () => {
  const st = fakeStorage(); const s = createStore(st); st.full = true;
  const ok = s.update(d => d.staff.push({ id: 'x', name: '李四' }));
  assert.equal(ok, false); assert.equal(s.state().mode, 'memory');
  assert.equal(s.get().staff.length, 1);
});

test('无 storage 时内存模式', () => {
  const s = createStore(null);
  assert.equal(s.state().mode, 'memory');
  assert.equal(s.update(d => d.staff.push({ id: 'x', name: '张三' })), true);
});

test('导入校验失败不改动现有数据', () => {
  const st = fakeStorage(); const s = createStore(st);
  s.update(d => d.staff.push({ id: 's1', name: '张三' }));
  const r = s.replaceAll({ version: 1, staff: 'x' });
  assert.equal(r.ok, false); assert.equal(s.get().staff.length, 1);
  const good = C.demoData('2026-12');
  assert.equal(s.replaceAll(good).ok, true);
  assert.equal(s.get().staff.length, 2); assert.equal(s.get().boxes.length, 4);
});

test('清空后为空数据并保留主题', () => {
  const st = fakeStorage(); const s = createStore(st);
  s.update(d => { d.staff.push({ id: 's1', name: '张三' }); d.meta.theme = 'dark'; });
  s.clearAll();
  assert.equal(s.get().staff.length, 0); assert.equal(s.get().meta.theme, 'dark');
  assert.equal(JSON.parse(st.m[KEY]).staff.length, 0);
});

test('订阅通知', () => {
  const s = createStore(fakeStorage()); let n = 0; const off = s.subscribe(() => n++);
  s.update(() => {}); off(); s.update(() => {});
  assert.equal(n, 1);
});

/* ---------- 2026-12 评审补充 ---------- */
test('评审:导入时写盘失败则回滚,现有数据和存储都不变', () => {
  const st = fakeStorage(); const s = createStore(st);
  s.update(d => d.staff.push({ id: 's1', name: '张三' }));
  const before = st.m[KEY];
  st.full = true;
  const r = s.replaceAll(C.demoData('2026-12'), { fromBackupFile: true });
  assert.equal(r.ok, false); assert.match(r.errors[0], /未生效/);
  assert.equal(s.get().staff.length, 1); assert.equal(s.get().boxes.length, 0);
  assert.equal(st.m[KEY], before);
  st.full = false;
  assert.equal(s.replaceAll(C.demoData('2026-12'), { fromBackupFile: true }).ok, true);
  assert.equal(s.needReminder(), false, '来自备份文件的导入不立即提醒备份');
});

test('评审:损坏数据另存一份,导入备份覆盖主键后仍可找回', () => {
  const st = fakeStorage({ [KEY]: '{坏的' });
  const s = createStore(st, { now: () => 42 });
  assert.equal(s.state().brokenKey, KEY + '_broken_42');
  assert.equal(st.m[KEY + '_broken_42'], '{坏的');
  assert.match(s.state().error, /另存为/);
  assert.equal(s.replaceAll(C.demoData('2026-12')).ok, true);
  assert.equal(s.state().mode, 'local');
  assert.equal(st.m[KEY + '_broken_42'], '{坏的');
});

test('评审:导入后清理悬空引用', () => {
  const s = createStore(fakeStorage());
  const o = C.demoData('2026-12'); o.schedule['2026-12'].s1[3] = 'ghost';
  s.replaceAll(o);
  assert.equal(s.get().schedule['2026-12'].s1[3], undefined);
});

test('评审:reload 读取其他标签页写入的数据', () => {
  const st = fakeStorage(); const a = createStore(st), b = createStore(st);
  b.update(d => d.staff.push({ id: 's2', name: '李四' }));
  assert.equal(a.get().staff.length, 0);
  let n = 0; a.subscribe(() => n++);
  a.reload();
  assert.equal(a.get().staff.length, 1); assert.equal(n, 1);
});

test('第二轮 R31:markBackedUp 可传入导出时刻,确认前的改动仍算未备份', () => {
  const mem = { m: {}, getItem(k) { return k in this.m ? this.m[k] : null; }, setItem(k, v) { this.m[k] = String(v); }, removeItem(k) { delete this.m[k]; } };
  let t = 1000;
  const st = createStore(mem, { now: () => t });
  st.update(d => { d.staff.push({ id: 'a', name: '张三' }); });
  assert.equal(st.needReminder(), true);
  const exportedAt = t; t = 2000;
  st.update(d => { d.staff[0].name = '李四'; }); // 导出后、确认前又改了
  st.markBackedUp(exportedAt);
  assert.equal(st.get().meta.lastBackupAt, 1000);
  assert.ok(st.get().meta.lastChangeAt > st.get().meta.lastBackupAt);
  t = 2000 + 8 * 86400000;
  assert.equal(st.needReminder(), true);
});
