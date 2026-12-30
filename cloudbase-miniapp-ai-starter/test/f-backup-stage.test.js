// 第二轮：备份导入「暂存 → 核对 → 提交」、启动时补完被中断的导入、辅助数据写满提示（docs/review-2026-12.md 第二轮 P1、P2）
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { memory } = require('./helpers');
const { createStorage } = require('../utils/storage');
const { createUsage } = require('../services/usage');
const backup = require('../utils/backup');
const i18n = require('../utils/i18n');

const clone = (x) => JSON.parse(JSON.stringify(x));
const dump = (map) => JSON.stringify([...map].filter(([k]) => !k.startsWith('dl:imp')).sort());

// 来源：要导入的备份
function source() {
  const { storage: st } = memory();
  st.patchSettings({ theme: 'dark', lang: 'zh' });
  const s = st.createSession({ title: '张三的会话' }).data;
  st.saveMessages(s.id, [{ id: 'm1', role: 'user', content: '你好', ts: 1 }, { id: 'm2', role: 'assistant', content: '你好，我是示例', ts: 2 }]);
  const s2 = st.createSession({ title: '第二个' }).data;
  st.saveMessages(s2.id, [{ id: 'm3', role: 'user', content: 'hi', ts: 3 }]);
  st.addFav({ type: 'copy', content: '示例公司文案' });
  st.addGallery({ prompt: 'p', size: '1024x1024', path: 'wxfile://src', persisted: true });
  st.pushRecent({ key: 'tool:json', type: 'tool', title: 'JSON', path: '/pages/tools/json/index' });
  st.setDraft('copy:weekly', { name: '张三' });
  return backup.buildBackup(st);
}

// 目标：本机原有数据，与来源完全不同。会话 id 带随机数，所以只生成一次，之后每次复制同一份
let TARGET = null;
function target() {
  if (!TARGET) TARGET = makeTarget().map;
  return fromMap(new Map(TARGET));
}
function fromMap(map) {
  const adapter = {
    get: (k) => (map.has(k) ? JSON.parse(map.get(k)) : ''),
    set: (k, v) => map.set(k, JSON.stringify(v)),
    remove: (k) => map.delete(k),
    keys: () => [...map.keys()]
  };
  return { map, adapter, storage: createStorage(adapter) };
}

// 进程在「第一次提交写入」之后被杀：之后的写删都不落盘
function killAfterFirstCommit(dst) {
  let journal = false;
  let dead = false;
  return createStorage(Object.assign({}, dst.adapter, {
    set: (k, v) => {
      if (dead) return;
      dst.adapter.set(k, v);
      if (k === 'dl:' + backup.JOURNAL) journal = true;
      else if (journal && !k.startsWith('dl:imp')) dead = true;
    },
    remove: (k) => { if (!dead) dst.adapter.remove(k); }
  }));
}

function makeTarget() {
  const ctx = memory();
  const st = ctx.storage;
  st.patchSettings({ theme: 'light', rounds: 3 });
  const s = st.createSession({ title: '李四的旧会话' }).data;
  st.saveMessages(s.id, [{ id: 'o1', role: 'user', content: '旧消息', ts: 1 }]);
  st.addFav({ type: 'reply', content: '旧收藏' });
  st.setDraft('chat', '没发出去的草稿');
  st.setDraft('copy:notice', { title: '旧草稿' });
  return ctx;
}

test('P1 正常导入：结果正确，暂存和提交日志都不留下', () => {
  const b = source();
  const dst = target();
  const r = backup.applyBackup(dst.storage, clone(b));
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(dst.storage.listSessions().map((s) => s.title).sort(), ['张三的会话', '第二个'].sort());
  assert.strictEqual(dst.storage.getSettings().theme, 'dark');
  assert.strictEqual(dst.storage.getDraft('chat'), null, '备份里没有的旧草稿被清掉');
  assert.ok(![...dst.map.keys()].some((k) => k.startsWith('dl:imp')));
  assert.deepStrictEqual(backup.recoverImport(dst.storage), { action: 'none' });
});

test('P1 备份里的空字符串草稿不会让读回核对失败', () => {
  const b = clone(source());
  b.data.drafts.chat = '';
  const dst = target();
  const r = backup.applyBackup(dst.storage, b);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(dst.storage.getDraft('chat'), null);
});

test('P1 暂存读回不一致时放弃，原数据不变', () => {
  const b = source();
  const dst = target();
  const before = dump(dst.map);
  const liar = createStorage(Object.assign({}, dst.adapter, {
    get: (k) => (k === 'dl:imp~favs' ? [] : dst.adapter.get(k))
  }));
  const r = backup.applyBackup(liar, clone(b));
  assert.deepStrictEqual([r.ok, r.untouched], [false, true]);
  assert.ok(r.error.includes('favs'));
  assert.strictEqual(dump(dst.map), before);
  assert.ok(![...dst.map.keys()].some((k) => k.startsWith('dl:imp')));
});

test('P1 在导入的每一次写或删之后被系统杀掉，重启补完后只会是完整旧数据或完整新数据', () => {
  const b = source();
  // 完整新数据：不中断时的结果
  const ref = target();
  assert.strictEqual(backup.applyBackup(ref.storage, clone(b)).ok, true);
  const NEW = dump(ref.map);
  const OLD = dump(target().map);
  // 先数一共有多少次写删
  const probe = target();
  let total = 0;
  backup.applyBackup(createStorage(Object.assign({}, probe.adapter, {
    set: (k, v) => { total += 1; probe.adapter.set(k, v); },
    remove: (k) => { total += 1; probe.adapter.remove(k); }
  })), clone(b));
  assert.ok(total > 20, '样例数据应有足够多的中断点');

  const seen = { old: 0, new: 0 };
  for (let cut = 0; cut <= total; cut += 1) {
    const dst = target();
    let ops = 0;
    // 第 cut 次之后的写删都不生效（进程已被杀，后面的操作没有落盘）
    const dying = createStorage(Object.assign({}, dst.adapter, {
      set: (k, v) => { if (ops++ < cut) dst.adapter.set(k, v); },
      remove: (k) => { if (ops++ < cut) dst.adapter.remove(k); }
    }));
    backup.applyBackup(dying, clone(b));
    // 重启：用同一份存储重新创建，先补完
    const again = createStorage(dst.adapter);
    backup.recoverImport(again);
    const now = dump(dst.map);
    assert.ok(now === OLD || now === NEW, `第 ${cut} 步中断后数据是半套`);
    assert.ok(![...dst.map.keys()].some((k) => k.startsWith('dl:imp')), `第 ${cut} 步中断后暂存没清干净`);
    seen[now === NEW ? 'new' : 'old'] += 1;
  }
  assert.ok(seen.old > 0 && seen.new > 0);
});

test('P1 只有暂存没有提交日志：说明在暂存阶段被打断，删掉暂存，原数据不变', () => {
  const dst = target();
  const before = dump(dst.map);
  dst.storage.set(backup.STAGE + 'settings', { theme: 'dark' });
  dst.storage.set(backup.STAGE + 'sessions', []);
  assert.deepStrictEqual(backup.recoverImport(dst.storage), { action: 'cleaned' });
  assert.strictEqual(dump(dst.map), before);
  assert.ok(![...dst.map.keys()].some((k) => k.startsWith('dl:imp')));
});

test('P1 提交日志残留但暂存已搬完：只删日志，不删导入后新建的数据', () => {
  const dst = target();
  dst.storage.set(backup.JOURNAL, { v: 1, ts: 1, keys: ['settings'] });
  const before = dump(dst.map);
  assert.deepStrictEqual(backup.recoverImport(dst.storage), { action: 'resumed' });
  assert.strictEqual(dump(dst.map), before, '会话等不在日志里的键都还在');
  assert.strictEqual(dst.storage.get(backup.JOURNAL, null), null);
});

test('P1 补完时空间仍不够：返回 resume-failed 和没写进去的键，暂存保留到下次', () => {
  const b = source();
  const dst = target();
  const dying = killAfterFirstCommit(dst);
  backup.applyBackup(dying, clone(b));
  // 重启后 favs 仍写不进去
  const full = createStorage(Object.assign({}, dst.adapter, {
    set: (k, v) => { if (k === 'dl:favs') throw new Error('full'); dst.adapter.set(k, v); }
  }));
  const r = backup.recoverImport(full);
  assert.strictEqual(r.action, 'resume-failed');
  assert.deepStrictEqual(r.failed, ['favs']);
  assert.ok(dst.storage.get(backup.STAGE + 'favs', null), 'favs 的暂存还在，下次启动继续');
  // 空间恢复后再次启动即可完成
  assert.deepStrictEqual(backup.recoverImport(dst.storage), { action: 'resumed' });
  assert.deepStrictEqual(dst.storage.listFavs().map((f) => f.content), ['示例公司文案']);
});

// 用假 wx 加载 app.js，检查启动顺序：先补完导入，再按导入后的设置定语言，最后提示
function loadApp(map) {
  const ROOT = path.join(__dirname, '..');
  Object.keys(require.cache).forEach((k) => { if (k.startsWith(ROOT) && !k.includes('node_modules') && !k.includes(`${path.sep}test${path.sep}`)) delete require.cache[k]; });
  const calls = { toast: [], modal: [] };
  global.wx = {
    getStorageSync: (k) => (map.has(k) ? JSON.parse(map.get(k)) : ''),
    setStorageSync: (k, v) => map.set(k, JSON.stringify(v)),
    removeStorageSync: (k) => map.delete(k),
    getStorageInfoSync: () => ({ keys: [...map.keys()] }),
    getAppBaseInfo: () => ({ language: 'zh_CN', theme: 'light' }),
    showToast: (o) => calls.toast.push(o),
    showModal: (o) => calls.modal.push(o)
  };
  let def = null;
  global.App = (d) => { def = d; };
  require('../app.js');
  return { def, calls };
}

test('P1 启动时先补完中断的导入，语言按导入后的设置，提示用该语言', (t) => {
  t.after(() => {
    delete global.wx; delete global.App;
    i18n.setLang('zh');
  });
  const b = clone(source());
  b.data.settings.lang = 'en';
  const dst = target();
  const dying = killAfterFirstCommit(dst);
  backup.applyBackup(dying, b);
  assert.ok([...dst.map.keys()].some((k) => k.startsWith('dl:imp')), '确实留下了暂存');

  const { def, calls } = loadApp(dst.map);
  def.onLaunch();
  const st = createStorage(dst.adapter);
  assert.strictEqual(st.getSettings().lang, 'en');
  assert.deepStrictEqual(st.listSessions().map((s) => s.title).sort(), ['张三的会话', '第二个'].sort());
  assert.ok(![...dst.map.keys()].some((k) => k.startsWith('dl:imp')));
  assert.strictEqual(require('../utils/i18n').getLang(), 'en');
  assert.strictEqual(calls.toast.length, 1);
  assert.strictEqual(calls.toast[0].title, 'Your last backup import was interrupted and has now been completed');
});

test('P1 启动时补完失败：弹窗说明还有几项没写进去', (t) => {
  t.after(() => {
    delete global.wx; delete global.App;
    i18n.setLang('zh');
  });
  const map = new Map();
  map.set('dl:' + backup.JOURNAL, JSON.stringify({ v: 1, ts: 1, keys: ['favs'] }));
  map.set('dl:' + backup.STAGE + 'favs', JSON.stringify([{ id: 'f1', type: 'copy', content: 'x', ts: 1 }]));
  const { def, calls } = loadApp(map);
  const realSet = global.wx.setStorageSync;
  global.wx.setStorageSync = (k, v) => { if (k === 'dl:favs') throw new Error('full'); realSet(k, v); };
  def.onLaunch();
  assert.strictEqual(calls.modal.length, 1);
  assert.strictEqual(calls.modal[0].title, '上次导入没有完成');
  assert.ok(calls.modal[0].content.includes('还有 1 项数据没写进去'));
  assert.strictEqual(calls.modal[0].showCancel, false);
});

// ---- P2 辅助数据写满提示 ----

function fullStorage(opts) {
  const ctx = memory();
  let full = false;
  const st = createStorage(Object.assign({}, ctx.adapter, {
    set: (k, v) => { if (full) throw new Error('full'); ctx.adapter.set(k, v); }
  }), opts);
  return { st, fill: (v) => { full = v; } };
}

test('P2 最近使用写满：轻提示一次，60 秒内不重复，之后再提示', () => {
  const notes = [];
  let clock = 1000;
  const { st, fill } = fullStorage({ notifyAux: (text, info) => notes.push([text, info.what, info.code]), now: () => clock });
  fill(true);
  const entry = { key: 'tool:json', type: 'tool', title: 'JSON', path: '/pages/tools/json/index' };
  assert.strictEqual(st.pushRecent(entry).ok, false);
  st.pushRecent(entry);
  clock += 59000;
  st.pushRecent(entry);
  assert.strictEqual(notes.length, 1);
  assert.deepStrictEqual(notes[0], ['存储空间不足，最近使用没能保存，可到「设置」清理历史或画廊', 'recent', 'E_STORAGE']);
  clock += 2000;
  st.pushRecent(entry);
  assert.strictEqual(notes.length, 2);
  fill(false);
  assert.strictEqual(st.pushRecent(entry).ok, true);
  assert.strictEqual(notes.length, 2, '写成功不提示');
});

test('P2 草稿太长和写满分别提示；不同类别各自计时', () => {
  const notes = [];
  const { st, fill } = fullStorage({ notifyAux: (text) => notes.push(text), now: () => 0 });
  assert.strictEqual(st.setDraft('chat', 'x'.repeat(60 * 1024)).code, 'E_TOO_BIG');
  assert.deepStrictEqual(notes, ['草稿太长，没能保存']);
  fill(true);
  st.pushRecent({ key: 'a', type: 'tool', title: 'a', path: '/pages/tools/url/index' });
  assert.strictEqual(notes.length, 2, '最近使用和草稿互不影响');
});

test('P2 用量统计写满：提示一次，英文界面用英文', (t) => {
  t.after(() => i18n.setLang('zh'));
  i18n.setLang('en');
  const notes = [];
  const { st, fill } = fullStorage({ notifyAux: (text) => notes.push(text), now: () => 0 });
  const usage = createUsage(st);
  fill(true);
  assert.strictEqual(usage.record({ model: 'hy4-flash', promptTokens: 1, completionTokens: 1 }).ok, false);
  assert.deepStrictEqual(notes, ['Storage is full, so usage stats could not be saved. Clear history or the gallery in Settings']);
});

test('P2 默认提示走 wx.showToast；提示函数出错不影响调用方', (t) => {
  t.after(() => { delete global.wx; });
  const toasts = [];
  global.wx = { showToast: (o) => toasts.push(o) };
  const { st, fill } = fullStorage();
  fill(true);
  st.setDraft('chat', 'x');
  assert.deepStrictEqual(toasts.map((o) => [o.icon, o.title]), [['none', '存储空间不足，草稿没能保存，可到「设置」清理历史或画廊']]);
  const bad = fullStorage({ notifyAux: () => { throw new Error('boom'); } });
  bad.fill(true);
  assert.strictEqual(bad.st.setDraft('chat', 'x').ok, false);
});
