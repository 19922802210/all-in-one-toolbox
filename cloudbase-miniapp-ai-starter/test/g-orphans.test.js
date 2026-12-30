// 第三轮 R17：写入画廊失败后清理本机生成的文件，但不删正在显示（含预览中）的图
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { memory } = require('./helpers');
const orphans = require('../utils/orphans');
const backup = require('../utils/backup');
const L = require('../pages/image/logic');

test('orphans：记录、释放、启动清理；画廊里用到的文件不删，只认 wxfile://', () => {
  const { storage } = memory();
  const removed = [];
  const rm = (p) => removed.push(p);
  assert.strictEqual(orphans.mark(storage, '/assets/demo/demo-1.png').ok, false);
  assert.strictEqual(orphans.mark(storage, 'https://x/y.png').ok, false);
  orphans.mark(storage, 'wxfile://a.png');
  orphans.mark(storage, 'wxfile://b.png');
  orphans.mark(storage, 'wxfile://a.png'); // 重复只记一次
  assert.deepStrictEqual(orphans.list(storage), ['wxfile://b.png', 'wxfile://a.png']);
  // 释放：删文件并移出清单
  assert.strictEqual(orphans.release(storage, 'wxfile://a.png', rm), true);
  assert.deepStrictEqual(removed, ['wxfile://a.png']);
  assert.deepStrictEqual(orphans.list(storage), ['wxfile://b.png']);
  // 画廊里其实有这个文件：只移出清单，不删
  storage.addGallery({ prompt: 'p', size: '1024x1024', path: 'wxfile://b.png', persisted: true });
  assert.strictEqual(orphans.release(storage, 'wxfile://b.png', rm), false);
  assert.deepStrictEqual(removed, ['wxfile://a.png']);
  assert.deepStrictEqual(orphans.list(storage), []);
  // 启动清理
  ['wxfile://b.png', 'wxfile://c.png', 'wxfile://d.png'].forEach((p) => orphans.mark(storage, p));
  assert.deepStrictEqual(orphans.sweep(storage, rm), { removed: 2, kept: 1 });
  assert.deepStrictEqual(removed, ['wxfile://a.png', 'wxfile://c.png', 'wxfile://d.png']);
  assert.deepStrictEqual(orphans.list(storage), []);
  assert.deepStrictEqual(orphans.sweep(storage, rm), { removed: 0, kept: 0 });
  // 删文件抛错不影响清理
  orphans.mark(storage, 'wxfile://e.png');
  assert.deepStrictEqual(orphans.sweep(storage, () => { throw new Error('gone'); }), { removed: 1, kept: 0 });
  // 清单有上限，坏数据被过滤
  for (let i = 0; i < orphans.MAX + 5; i += 1) orphans.mark(storage, `wxfile://n${i}.png`);
  assert.strictEqual(orphans.list(storage).length, orphans.MAX);
  storage.set(orphans.KEY, ['wxfile://ok.png', 3, null, 'http://x']);
  assert.deepStrictEqual(orphans.list(storage), ['wxfile://ok.png']);
});

test('orphans：只删清单里的文件，不碰本机其他已保存文件；清空全部数据时保留清单', () => {
  const { storage } = memory();
  const removed = [];
  storage.addGallery({ prompt: 'p', size: '1024x1024', path: 'wxfile://keep.png', persisted: true });
  orphans.mark(storage, 'wxfile://orphan.png');
  storage.clear('all-data');
  assert.strictEqual(storage.listGallery().length, 0);
  assert.deepStrictEqual(orphans.list(storage), ['wxfile://orphan.png']);
  orphans.sweep(storage, (p) => removed.push(p));
  assert.deepStrictEqual(removed, ['wxfile://orphan.png']);
});

test('persist：写入画廊失败时把本机文件记进清单并返回 orphan；演示图、远程图不记', async () => {
  const mk = (saved) => ({ saveImage: async () => saved });
  const failing = () => {
    const ctx = memory();
    const st = Object.assign({}, ctx.storage, { addGallery: () => ({ ok: false, code: 'E_STORAGE', message: 'full' }) });
    return { st, base: ctx.storage };
  };
  const img = { url: 'https://img.example.com/a.png', width: 1, height: 1 };
  const a = failing();
  const r = await L.persist({ ai: mk({ path: 'wxfile://new.png', persisted: true }), storage: a.st, prompt: 'p', size: '1024x1024', image: img, now: () => 1 });
  assert.strictEqual(r.item, null);
  assert.strictEqual(r.orphan, 'wxfile://new.png');
  assert.deepStrictEqual(orphans.list(a.base), ['wxfile://new.png']);
  const b = failing();
  const remote = await L.persist({ ai: mk({ path: img.url, persisted: false, reason: 'quota' }), storage: b.st, prompt: 'p', size: '1024x1024', image: img, now: () => 1 });
  assert.strictEqual(remote.orphan, '');
  const demo = await L.persist({ ai: mk({ path: '/assets/demo/demo-1.png', persisted: true, demo: true }), storage: b.st, prompt: 'p', size: '1024x1024', image: { url: '/assets/demo/demo-1.png', demo: true }, now: () => 1 });
  assert.strictEqual(demo.orphan, '');
  assert.deepStrictEqual(orphans.list(b.base), []);
  // 成功入库时不记
  const c = memory();
  const okRes = await L.persist({ ai: mk({ path: 'wxfile://in.png', persisted: true }), storage: c.storage, prompt: 'p', size: '1024x1024', image: img, now: () => 1 });
  assert.ok(okRes.item);
  assert.deepStrictEqual(orphans.list(c.storage), []);
});

// ---------- 页面（真实页面对象 + 假 wx，Node 模拟，不是真机） ----------
const aiSingleton = require('../services/ai');

function setupPage() {
  const store = new Map();
  const log = { toasts: [], removed: [], preview: [], saveSeq: 0 };
  const ctl = { galleryFail: true };
  global.getApp = () => ({ globalData: { theme: 'light', pendingPrompt: null }, themeListeners: [], refreshTheme() { return 'light'; } });
  global.wx = {
    getStorageSync: (k) => (store.has(k) ? JSON.parse(store.get(k)) : ''),
    setStorageSync: (k, v) => { if (ctl.galleryFail && k === 'dl:gallery') throw new Error('full'); store.set(k, JSON.stringify(v)); },
    removeStorageSync: (k) => store.delete(k),
    getStorageInfoSync: () => ({ keys: [...store.keys()] }),
    setNavigationBarColor() {}, setBackgroundColor() {}, setBackgroundTextStyle() {}, setNavigationBarTitle() {},
    onAppHide() {}, offAppHide() {},
    getAppBaseInfo: () => ({ SDKVersion: '3.17.4' }),
    cloud: { extend: { AI: { createModel: () => ({ generateText: () => ({ choices: [{ delta: { image: { url: 'https://img.example.com/x.png', width: 1024, height: 1024 } } }] }) }) } } },
    showModal: (o) => o.success({ confirm: true }),
    previewImage: (o) => log.preview.push(o.urls[0]),
    downloadFile: (o) => o.success({ statusCode: 200, tempFilePath: 'tmp://dl.png' }),
    getFileSystemManager: () => ({
      saveFile: ({ success }) => { log.saveSeq += 1; success({ savedFilePath: `wxfile://p${log.saveSeq}.png` }); },
      removeSavedFile: ({ filePath }) => log.removed.push(filePath)
    })
  };
  let def;
  global.Page = (d) => { def = d; };
  [require.resolve('../pages/image/index'), require.resolve('../utils/page')].forEach((f) => delete require.cache[f]);
  require('../pages/image/index');
  const inst = Object.assign({}, def, {
    data: JSON.parse(JSON.stringify(def.data)),
    setData(p) { Object.keys(p).forEach((k) => (k.startsWith('locks.') ? (this.data.locks[k.slice(6)] = p[k]) : (this.data[k] = p[k]))); },
    getTabBar: () => ({ setData() {} }),
    selectComponent(sel) { return sel === '#dl-toast' ? { show: (o) => log.toasts.push(o.text) } : null; }
  });
  inst.onLoad({});
  inst.onShow();
  inst.onInput({ detail: { value: '张三的海报' } });
  const list = () => orphans.list(require('../utils/storage').storage);
  return { inst, log, ctl, list };
}
const cleanup = () => { aiSingleton.setDemo(null); delete global.Page; delete global.getApp; delete global.wx; };

test('R17 页面：没入库的图在显示期间不删；被下一张替换时删掉上一张，预览中推迟到预览关闭后', async () => {
  aiSingleton.setDemo(false);
  const env = setupPage();
  try {
    await env.inst.onGenerate();
    assert.strictEqual(env.inst.data.latest.src, 'wxfile://p1.png');
    assert.deepStrictEqual(env.log.removed, [], '正在显示的图不能删');
    assert.deepStrictEqual(env.list(), ['wxfile://p1.png']);
    // 打开预览后又生成了一张（同样没入库）：p1 下屏，但预览可能还开着，先不删
    env.inst.onPreviewLatest();
    assert.deepStrictEqual(env.log.preview, ['wxfile://p1.png']);
    await env.inst.onGenerate();
    assert.strictEqual(env.inst.data.latest.src, 'wxfile://p2.png');
    assert.deepStrictEqual(env.log.removed, []);
    // 预览关闭，页面 onShow：现在删 p1，p2 仍在显示不删
    env.inst.onShow();
    assert.deepStrictEqual(env.log.removed, ['wxfile://p1.png']);
    assert.deepStrictEqual(env.list(), ['wxfile://p2.png']);
    // 存储恢复，下一张成功入库：没入库的 p2 下屏后删除
    env.ctl.galleryFail = false;
    await env.inst.onGenerate();
    assert.strictEqual(env.inst.data.latest, null);
    assert.strictEqual(env.inst.data.gallery.length, 1);
    assert.deepStrictEqual(env.log.removed, ['wxfile://p1.png', 'wxfile://p2.png']);
    assert.deepStrictEqual(env.list(), []);
    assert.strictEqual(env.inst.data.gallery[0].src, 'wxfile://p3.png', '入库的图不受影响');
  } finally { cleanup(); }
});

test('R17 页面：卸载时删掉还在显示的那张没入库的图', async () => {
  aiSingleton.setDemo(false);
  const env = setupPage();
  try {
    await env.inst.onGenerate();
    assert.deepStrictEqual(env.log.removed, []);
    env.inst.onUnload();
    assert.deepStrictEqual(env.log.removed, ['wxfile://p1.png']);
    assert.deepStrictEqual(env.list(), []);
  } finally { cleanup(); }
});

// ---------- 启动清理（app.js） ----------
function loadApp(map) {
  const ROOT = path.join(__dirname, '..');
  Object.keys(require.cache).forEach((k) => { if (k.startsWith(ROOT) && !k.includes('node_modules') && !k.includes(`${path.sep}test${path.sep}`)) delete require.cache[k]; });
  const removed = [];
  global.wx = {
    getStorageSync: (k) => (map.has(k) ? JSON.parse(map.get(k)) : ''),
    setStorageSync: (k, v) => map.set(k, JSON.stringify(v)),
    removeStorageSync: (k) => map.delete(k),
    getStorageInfoSync: () => ({ keys: [...map.keys()] }),
    getAppBaseInfo: () => ({ language: 'zh_CN', theme: 'light' }),
    showToast() {}, showModal() {},
    getFileSystemManager: () => ({ removeSavedFile: ({ filePath }) => removed.push(filePath) })
  };
  let def = null;
  global.App = (d) => { def = d; };
  require('../app.js');
  return { def, removed };
}

test('R17 启动：清理孤儿清单里不在画廊的文件；导入补完失败时先不清理', (t) => {
  t.after(() => { delete global.wx; delete global.App; require('../utils/i18n').setLang('zh'); });
  const map = new Map();
  map.set('dl:gallery', JSON.stringify([{ id: 'g1', prompt: 'p', size: '1024x1024', path: 'wxfile://kept.png', persisted: true, ts: 1 }]));
  map.set('dl:orphanFiles', JSON.stringify(['wxfile://kept.png', 'wxfile://gone.png']));
  const a = loadApp(map);
  a.def.onLaunch();
  assert.deepStrictEqual(a.removed, ['wxfile://gone.png']);
  assert.strictEqual(map.has('dl:orphanFiles'), false);

  const map2 = new Map();
  map2.set('dl:' + backup.JOURNAL, JSON.stringify({ v: 1, ts: 1, keys: ['favs'] }));
  map2.set('dl:' + backup.STAGE + 'favs', JSON.stringify([{ id: 'f1', type: 'copy', content: 'x', ts: 1 }]));
  map2.set('dl:orphanFiles', JSON.stringify(['wxfile://later.png']));
  const b = loadApp(map2);
  const realSet = global.wx.setStorageSync;
  global.wx.setStorageSync = (k, v) => { if (k === 'dl:favs') throw new Error('full'); realSet(k, v); };
  b.def.onLaunch();
  assert.deepStrictEqual(b.removed, []);
  assert.ok(map2.has('dl:orphanFiles'), '补完失败时保留清单，下次再清');
});

test('R17 导入备份：孤儿文件清单属于本机，导入后保留', () => {
  const { storage } = memory();
  orphans.mark(storage, 'wxfile://o.png');
  const b = backup.buildBackup(storage);
  const r = backup.applyBackup(storage, b);
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(orphans.list(storage), ['wxfile://o.png']);
  assert.ok(!JSON.stringify(b).includes('orphanFiles'), '清单不进备份');
});
