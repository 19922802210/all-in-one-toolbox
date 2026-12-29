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
