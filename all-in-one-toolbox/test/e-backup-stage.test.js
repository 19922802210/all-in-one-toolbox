// 2026-12 第二轮：备份导入「暂存 → 核对 → 提交日志 → 提交」与启动时补完（L13），辅助数据写满提示（L15）
const test = require('node:test');
const assert = require('node:assert');
const { createStorage } = require('../utils/storage');
const { createUsage } = require('../services/usage');
const backup = require('../utils/backup');

// 内存存储：值按 JSON 存，和 wx 同步接口一样缺键返回 ''
function mem(init) {
  const map = new Map(init || []);
  const adapter = {
    get: (k) => (map.has(k) ? JSON.parse(map.get(k)) : ''),
    set: (k, v) => map.set(k, JSON.stringify(v)),
    remove: (k) => map.delete(k),
    keys: () => [...map.keys()]
  };
  return { map, adapter, storage: createStorage(adapter) };
}
const dump = (map) => JSON.stringify([...map.entries()].sort());

function original() {
  const ctx = mem();
  const s = ctx.storage.createSession({ title: '原会话张三' }).data;
  ctx.storage.saveMessages(s.id, [{ id: 'm1', role: 'user', content: '原消息', ts: 1 }]);
  ctx.storage.addFav({ type: 'copy', content: '原收藏' });
  ctx.storage.setDraft('copy:weekly', { done: '原草稿' });
  ctx.storage.pushRecent({ key: 'tool:json', type: 'tool', title: 'JSON', path: '/pages/tools/json/index' });
  return ctx;
}
function incoming() {
  const ctx = mem();
  const a = ctx.storage.createSession({ title: '备份会话一' }).data;
  ctx.storage.saveMessages(a.id, [{ id: 'm1', role: 'user', content: '备份消息', ts: 2 }]);
  const b = ctx.storage.createSession({ title: '备份会话二' }).data;
  ctx.storage.saveMessages(b.id, [{ id: 'm2', role: 'assistant', content: '备份回复', ts: 3 }]);
  ctx.storage.addFav({ type: 'reply', content: '备份收藏李四' });
  ctx.storage.setDraft('copy:notice', { title: '备份草稿' });
  ctx.storage.patchSettings({ theme: 'dark', rounds: 3 });
  return JSON.parse(JSON.stringify(backup.buildBackup(ctx.storage)));
}

test('L13 导入成功：结果与新数据一致，不留暂存键和提交日志', () => {
  const dst = original();
  const res = backup.applyBackup(dst.storage, incoming());
  assert.deepStrictEqual(res, { ok: true });
  assert.ok(![...dst.map.keys()].some((k) => k.startsWith('dl:imp~')), '留下了暂存键');
  assert.deepStrictEqual(dst.storage.listSessions().map((s) => s.title).sort(), ['备份会话一', '备份会话二']);
  assert.deepStrictEqual(dst.storage.listFavs().map((f) => f.content), ['备份收藏李四']);
  assert.strictEqual(dst.storage.getDraft('copy:weekly'), null, '旧草稿应被替换掉');
  assert.deepStrictEqual(dst.storage.getDraft('copy:notice'), { title: '备份草稿' });
  assert.strictEqual(dst.storage.getSettings().theme, 'dark');
});

test('L13 暂存阶段空间不足：原数据一个键都不变，提示原数据没有改动', () => {
  const dst = original();
  const before = dump(dst.map);
  let n = 0;
  const broken = createStorage(Object.assign({}, dst.adapter, {
    set: (k, v) => { if (k.startsWith('dl:imp~') && ++n === 3) throw new Error('exceed storage max size'); dst.adapter.set(k, v); }
  }));
  const res = backup.applyBackup(broken, incoming());
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.untouched, true);
  assert.strictEqual(res.rolledBack, true);
  assert.match(res.error, /原数据没有改动/);
  assert.match(res.error, /多占一份/);
  assert.strictEqual(dump(dst.map), before);
});

test('L13 暂存读回与要写的内容不一致：放弃导入，原数据不变', () => {
  const dst = original();
  const before = dump(dst.map);
  const broken = createStorage(Object.assign({}, dst.adapter, {
    get: (k) => (k === 'dl:imp~favs' ? [] : dst.adapter.get(k))
  }));
  const res = backup.applyBackup(broken, incoming());
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.untouched, true);
  assert.match(res.error, /不一致/);
  assert.strictEqual(dump(dst.map), before);
});

// 模拟小程序在第 i 次写/删之后被系统杀掉：之后的写删都不生效（进程已经没了），
// 再用冻结下来的存储调用 recoverImport，结果必须是「完整的原数据」或「完整的新数据」，不能是半套
test('L13 在导入的任意一步被中断：下次启动 recoverImport 后只会是完整旧数据或完整新数据', () => {
  const data = incoming();
  const base = original(); // ID 和时间戳每次生成都不同，所以固定一份再复制
  const clone = () => mem(base.map);
  const oldState = dump(base.map);
  const fresh = clone();
  backup.applyBackup(fresh.storage, data);
  const newState = dump(fresh.map);
  assert.notStrictEqual(oldState, newState);

  // 先数一下完整导入一共有多少次写删
  let total = 0;
  const counter = clone();
  backup.applyBackup(createStorage(Object.assign({}, counter.adapter, {
    set: (k, v) => { total += 1; counter.adapter.set(k, v); },
    remove: (k) => { total += 1; counter.adapter.remove(k); }
  })), data);
  assert.ok(total > 10);

  const seen = { old: 0, new: 0 };
  for (let cut = 0; cut <= total; cut += 1) {
    const dst = clone();
    let ops = 0;
    const dying = createStorage(Object.assign({}, dst.adapter, {
      set: (k, v) => { ops += 1; if (ops <= cut) dst.adapter.set(k, v); },
      remove: (k) => { ops += 1; if (ops <= cut) dst.adapter.remove(k); }
    }));
    backup.applyBackup(dying, data);
    const r = backup.recoverImport(dst.storage);
    const after = dump(dst.map);
    assert.ok(after === oldState || after === newState, `第 ${cut} 步中断后恢复成了半套数据（${r.action}）`);
    assert.ok(![...dst.map.keys()].some((k) => k.startsWith('dl:imp~')), `第 ${cut} 步：恢复后还有暂存键`);
    seen[after === oldState ? 'old' : 'new'] += 1;
  }
  // 两种结局都出现过：提交日志写成之前中断回到旧数据，之后中断补完成新数据
  assert.ok(seen.old > 0 && seen.new > 0, JSON.stringify(seen));
});

test('L13 recoverImport：没有暂存时什么也不做；只有暂存没有日志时清掉暂存', () => {
  const a = original();
  const before = dump(a.map);
  assert.deepStrictEqual(backup.recoverImport(a.storage), { action: 'none' });
  assert.strictEqual(dump(a.map), before);
  a.storage.set('imp~favs', [{ id: 'f_x', type: 'copy', content: '半截暂存' }]);
  assert.deepStrictEqual(backup.recoverImport(a.storage), { action: 'cleaned' });
  assert.strictEqual(dump(a.map), before);
});

test('L13 recoverImport：补完时空间仍不足就保留日志和暂存，腾出空间后再次启动能补完', () => {
  const data = incoming();
  const dst = original();
  // 在提交日志写成之后、第一次写正式键之前「被杀」
  let killed = false;
  const dying = createStorage(Object.assign({}, dst.adapter, {
    set: (k, v) => { if (!killed) dst.adapter.set(k, v); if (k === 'dl:imp~journal') killed = true; },
    remove: (k) => { if (!killed) dst.adapter.remove(k); }
  }));
  backup.applyBackup(dying, data);
  assert.ok(dst.map.has('dl:imp~journal'));
  let full = true;
  const tight = createStorage(Object.assign({}, dst.adapter, {
    set: (k, v) => { if (full && k === 'dl:favs') throw new Error('exceed storage max size'); dst.adapter.set(k, v); }
  }));
  const r1 = backup.recoverImport(tight);
  assert.strictEqual(r1.action, 'resume-failed');
  assert.deepStrictEqual(r1.failed, ['favs']);
  assert.ok(dst.map.has('dl:imp~journal'), '失败时要保留日志，下次继续');
  assert.ok(dst.map.has('dl:imp~favs'), '失败时要保留暂存');
  full = false;
  assert.deepStrictEqual(backup.recoverImport(tight), { action: 'resumed' });
  assert.deepStrictEqual(tight.listFavs().map((f) => f.content), ['备份收藏李四']);
  assert.ok(![...dst.map.keys()].some((k) => k.startsWith('dl:imp~')));
});

test('L13 再次导入前会先补完上次中断的导入，不会把它的暂存混进来', () => {
  const dst = original();
  dst.storage.set('imp~favs', [{ id: 'f_old', type: 'copy', content: '上次残留', ts: 1 }]);
  const res = backup.applyBackup(dst.storage, incoming());
  assert.strictEqual(res.ok, true);
  assert.deepStrictEqual(dst.storage.listFavs().map((f) => f.content), ['备份收藏李四']);
});

test('L13 app 启动时补完中断的导入：成功轻提示，失败弹窗说明', () => {
  const store = new Map();
  const shown = { toast: [], modal: [] };
  global.wx = {
    getStorageSync: (k) => (store.has(k) ? JSON.parse(store.get(k)) : ''),
    setStorageSync: (k, v) => store.set(k, JSON.stringify(v)),
    removeStorageSync: (k) => store.delete(k),
    getStorageInfoSync: () => ({ keys: [...store.keys()] }),
    getAppBaseInfo: () => ({ theme: 'light' }),
    setNavigationBarColor() {}, setBackgroundColor() {}, setBackgroundTextStyle() {},
    showToast: (o) => shown.toast.push(o.title),
    showModal: (o) => shown.modal.push(o)
  };
  let def;
  global.App = (d) => { def = d; };
  try {
    ['../app', '../utils/storage', '../utils/backup', '../utils/theme'].forEach((m) => delete require.cache[require.resolve(m)]);
    require('../app');
    const { storage } = require('../utils/storage');
    storage.set('favs', [{ id: 'f_1', type: 'copy', content: '旧', ts: 1 }]);
    storage.set('imp~favs', [{ id: 'f_2', type: 'copy', content: '新', ts: 2 }]);
    storage.set('imp~settings', { v: 1, theme: 'light' });
    storage.set('imp~journal', { v: 1, ts: 1, keys: ['favs', 'settings'] });
    const app = Object.assign({}, def, { globalData: Object.assign({}, def.globalData), themeListeners: [] });
    app.onLaunch();
    assert.deepStrictEqual(storage.get('favs', []).map((f) => f.content), ['新']);
    assert.match(shown.toast[0], /已自动完成/);
    // 补完失败：弹窗
    storage.set('imp~favs', [{ id: 'f_3', type: 'copy', content: '再新', ts: 3 }]);
    storage.set('imp~journal', { v: 1, ts: 1, keys: ['favs'] });
    const real = global.wx.setStorageSync;
    global.wx.setStorageSync = (k, v) => { if (k === 'dl:favs') throw new Error('exceed storage max size'); return real(k, v); };
    assert.strictEqual(app.recoverImport().action, 'resume-failed');
    assert.match(shown.modal[0].content, /下次打开小程序会继续完成/);
  } finally {
    delete global.App; delete global.wx;
    ['../app', '../utils/storage', '../utils/backup', '../utils/theme'].forEach((m) => delete require.cache[require.resolve(m)]);
  }
});

// ---------- L15 ----------

test('L15 最近使用、草稿写失败时提示；同一类 60 秒内只提示一次', () => {
  const ctx = mem();
  const notes = [];
  let t = 1000;
  const st = createStorage(Object.assign({}, ctx.adapter, { set: () => { throw new Error('exceed storage max size'); } }), {
    notifyAux: (text, info) => notes.push([text, info.what]), now: () => t
  });
  assert.strictEqual(st.pushRecent({ key: 'a', type: 'tool', title: 'A', path: '/pages/tools/json/index' }).ok, false);
  st.pushRecent({ key: 'b', type: 'tool', title: 'B', path: '/pages/tools/url/index' });
  assert.strictEqual(notes.length, 1);
  assert.match(notes[0][0], /存储空间不足，最近使用没能保存/);
  assert.strictEqual(st.setDraft('chat', '你好').ok, false);
  assert.strictEqual(notes.length, 2);
  assert.strictEqual(notes[1][1], '草稿');
  t += 60001;
  st.pushRecent({ key: 'c', type: 'tool', title: 'C', path: '/pages/tools/case/index' });
  assert.strictEqual(notes.length, 3);
});

test('L15 草稿超长单独提示「太长」；写成功不提示', () => {
  const notes = [];
  const st = createStorage(mem().adapter, { notifyAux: (text) => notes.push(text) });
  assert.strictEqual(st.setDraft('chat', 'x'.repeat(60 * 1024)).code, 'E_TOO_BIG');
  assert.match(notes[0], /草稿太长/);
  assert.strictEqual(st.setDraft('chat', '短').ok, true);
  assert.strictEqual(st.pushRecent({ key: 'a', type: 'tool', title: 'A', path: '/pages/tools/json/index' }).ok, true);
  assert.strictEqual(notes.length, 1);
});

test('L15 用量统计写失败时提示，不抛错', () => {
  const notes = [];
  const st = createStorage(Object.assign({}, mem().adapter, { set: () => { throw new Error('full'); } }), { notifyAux: (text) => notes.push(text) });
  const usage = createUsage(st);
  const res = usage.record({ model: 'hy4-flash', promptTokens: 1, completionTokens: 2 });
  assert.strictEqual(res.ok, false);
  assert.match(notes[0], /用量统计没能保存/);
});

test('L15 默认用 wx.showToast 提示；没有 wx 时不报错', () => {
  const titles = [];
  global.wx = { showToast: (o) => titles.push(o.title) };
  try {
    const st = createStorage(Object.assign({}, mem().adapter, { set: () => { throw new Error('full'); } }));
    st.pushRecent({ key: 'a', type: 'tool', title: 'A', path: '/pages/tools/json/index' });
    assert.match(titles[0], /最近使用没能保存/);
  } finally { delete global.wx; }
  const st2 = createStorage(Object.assign({}, mem().adapter, { set: () => { throw new Error('full'); } }));
  assert.doesNotThrow(() => st2.pushRecent({ key: 'a', type: 'tool', title: 'A', path: '/pages/tools/json/index' }));
});
