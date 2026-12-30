// 评审 2026-12：生图超时后的迟到结果与防误重试、入库失败仍显示图片（docs/review-2026-12.md R2、R3）
const test = require('node:test');
const assert = require('node:assert');
const { memory } = require('./helpers');
const { createAi } = require('../services/ai');
const L = require('../pages/image/logic');

const PNG = { url: 'https://img.example.com/late.png', width: 1024, height: 1024 };
const ok = () => ({ choices: [{ delta: { image: PNG } }] });
const delay = (ms, v) => new Promise((r) => setTimeout(() => r(v), ms));

function mkAi(generate) {
  const records = [];
  const calls = [];
  const wx = {
    getAppBaseInfo: () => ({ SDKVersion: '3.17.4' }),
    cloud: { extend: { AI: { createModel: () => ({ generateText: (req) => { calls.push(req); return generate(req); } }) } } },
    downloadFile: ({ success }) => success({ statusCode: 200, tempFilePath: 'tmp://1' }),
    getFileSystemManager: () => ({ saveFile: ({ success }) => success({ savedFilePath: 'wxfile://late.png' }) })
  };
  return { ai: createAi({ wx, usage: { record: (r) => records.push(r) }, isDemo: () => false }), records, calls };
}

test('R2 ai.image 超时：错误带 waitLate，迟到的结果照常返回并记用量', async () => {
  const a = mkAi(() => delay(60, ok()));
  let err;
  await a.ai.image({ prompt: 'p', timeoutMs: 20 }).catch((e) => { err = e; });
  assert.strictEqual(err.code, 'E_TIMEOUT');
  assert.strictEqual(a.records.length, 0, '超时那一刻还没结果，不记用量');
  const img = await err.waitLate();
  assert.strictEqual(img.url, PNG.url);
  assert.strictEqual(a.records.length, 1, '迟到返回后记一次用量');
  assert.strictEqual(err.waitLate(), err.waitLate(), '多次调用共用同一个等待');
});

test('R2 ai.image 超时后原请求一直不返回或失败：waitLate 得到 null', async () => {
  const never = mkAi(() => new Promise(() => {}));
  const e1 = await never.ai.image({ prompt: 'p', timeoutMs: 10, lateMs: 20 }).catch((e) => e);
  assert.strictEqual(await e1.waitLate(), null);
  const fail = mkAi(() => delay(30).then(() => { throw new Error('quota exceeded'); }));
  const e2 = await fail.ai.image({ prompt: 'p', timeoutMs: 10 }).catch((e) => e);
  assert.strictEqual(await e2.waitLate(), null);
  // 非超时错误没有 waitLate
  const bad = mkAi(() => Promise.reject(new Error('quota exceeded')));
  const e3 = await bad.ai.image({ prompt: 'p' }).catch((e) => e);
  assert.strictEqual(e3.code, 'E_QUOTA');
  assert.strictEqual(e3.waitLate, undefined);
});

test('R2 L.generate 超时：lateTask 在迟到时入库并回调 onLate', async () => {
  const { storage } = memory();
  const a = mkAi(() => delay(50, ok()));
  let lateResult;
  const err = await L.generate({ ai: a.ai, storage, prompt: '示例海报', size: '1024x1024', timeoutMs: 15, onLate: (r) => { lateResult = r; } }).catch((e) => e);
  assert.strictEqual(err.code, 'E_TIMEOUT');
  assert.strictEqual(storage.listGallery().length, 0);
  const r = await err.lateTask;
  assert.strictEqual(r.item.path, 'wxfile://late.png');
  assert.strictEqual(storage.listGallery().length, 1);
  assert.strictEqual(lateResult, r);
  assert.strictEqual(a.calls.length, 1, '没有重发请求');
});

test('R3 L.generate 写入画廊失败：不抛错，返回图片、保存结果和 recordError', async () => {
  const { adapter, storage: base } = memory();
  const { createStorage } = require('../utils/storage');
  const failing = createStorage(Object.assign({}, adapter, { set: (k, v) => { if (k === 'dl:gallery') throw new Error('full'); adapter.set(k, v); } }));
  const a = mkAi(() => ok());
  const r = await L.generate({ ai: a.ai, storage: failing, prompt: 'p', size: '1024x1024' });
  assert.strictEqual(r.item, null);
  assert.strictEqual(r.recordError.code, 'E_STORAGE');
  assert.ok(r.recordError.message);
  assert.strictEqual(r.saved.persisted, true);
  assert.strictEqual(L.displaySrc(r), 'wxfile://late.png');
  assert.strictEqual(L.displaySrc({ saved: { persisted: false }, image: PNG }), PNG.url);
  assert.strictEqual(base.listGallery().length, 0);
});

// ---------- 页面（真实页面对象 + 假 wx，Node 模拟，不是真机） ----------

const aiSingleton = require('../services/ai');

function setupPage(opts) {
  const store = new Map();
  const log = { toasts: [], confirms: [], confirm: true, calls: 0, preview: [] };
  global.getApp = () => ({ globalData: { theme: 'light', pendingPrompt: null }, themeListeners: [], refreshTheme() { return 'light'; } });
  global.wx = {
    getStorageSync: (k) => (store.has(k) ? JSON.parse(store.get(k)) : ''),
    setStorageSync: (k, v) => { if (opts.galleryFail && k === 'dl:gallery') throw new Error('full'); store.set(k, JSON.stringify(v)); },
    removeStorageSync: (k) => store.delete(k),
    getStorageInfoSync: () => ({ keys: [...store.keys()] }),
    setNavigationBarColor() {}, setBackgroundColor() {}, setBackgroundTextStyle() {}, setNavigationBarTitle() {},
    onAppHide() {}, offAppHide() {},
    getAppBaseInfo: () => ({ SDKVersion: '3.17.4' }),
    cloud: { extend: { AI: { createModel: () => ({ generateText: () => { log.calls++; return opts.generate(log.calls); } }) } } },
    showModal: (o) => { log.confirms.push(o.title); o.success({ confirm: log.confirm }); },
    previewImage: (o) => log.preview.push(o.urls[0]),
    downloadFile: (o) => o.success({ statusCode: 200, tempFilePath: 'tmp://dl.png' }),
    getFileSystemManager: () => ({ saveFile: ({ success }) => success({ savedFilePath: 'wxfile://p.png' }), removeSavedFile() {} })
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
  return { inst, log };
}
const cleanup = () => { aiSingleton.setDemo(null); delete global.Page; delete global.getApp; delete global.wx; };

test('R3 页面：写入画廊失败时照常显示图片并提示保存失败，可预览', async () => {
  aiSingleton.setDemo(false);
  const env = setupPage({ galleryFail: true, generate: () => ok() });
  try {
    await env.inst.onGenerate();
    assert.strictEqual(env.inst.data.latest.src, 'wxfile://p.png');
    assert.strictEqual(env.inst.data.gallery.length, 0);
    assert.strictEqual(env.inst.data.genError, null);
    assert.ok(env.log.toasts.some((x) => x.startsWith('图片已生成，但没能写入画廊')));
    env.inst.onPreviewLatest();
    assert.deepStrictEqual(env.log.preview, ['wxfile://p.png']);
  } finally { cleanup(); }
});

test('R2 页面：超时给出明确提示；原请求未返回前重试要确认；迟到的图自动入库', async () => {
  aiSingleton.setDemo(false);
  let release;
  const first = new Promise((r) => { release = () => r(ok()); });
  const env = setupPage({ generate: (n) => (n === 1 ? first : ok()) });
  try {
    env.inst.imageTimeoutMs = 15;
    await env.inst.onGenerate();
    assert.strictEqual(env.inst.data.genError.retryable, false);
    assert.ok(env.inst.data.genError.text.includes('服务端可能仍在生成'));
    assert.ok(env.inst.lateTask, '在等原请求');

    // 用户取消确认：不发新请求
    env.log.confirm = false;
    await env.inst.onGenerate();
    assert.deepStrictEqual(env.log.confirms, ['上一张可能还在生成']);
    assert.strictEqual(env.log.calls, 1);

    // 原请求迟到返回：自动入库、提示、清掉标记
    const task = env.inst.lateTask;
    release();
    await task;
    await new Promise((r) => setImmediate(r));
    assert.strictEqual(env.inst.data.gallery.length, 1);
    assert.strictEqual(env.inst.lateTask, null);
    assert.strictEqual(env.inst.data.genError, null);
    assert.ok(env.log.toasts.includes('超时的那张图已返回，已加入画廊'));

    // 之后再生成不再询问
    env.inst.imageTimeoutMs = undefined;
    await env.inst.onGenerate();
    assert.strictEqual(env.log.confirms.length, 1);
    assert.strictEqual(env.log.calls, 2);
    assert.strictEqual(env.inst.data.gallery.length, 2);
  } finally { cleanup(); }
});

test('R2 页面：用户确认后仍可重试', async () => {
  aiSingleton.setDemo(false);
  let release;
  const first = new Promise((r) => { release = () => r(ok()); });
  const env = setupPage({ generate: (n) => (n === 1 ? first : ok()) });
  try {
    env.inst.imageTimeoutMs = 15;
    await env.inst.onGenerate();
    env.inst.imageTimeoutMs = undefined;
    env.log.confirm = true;
    await env.inst.onGenerate();
    assert.strictEqual(env.log.calls, 2);
    assert.strictEqual(env.inst.data.gallery.length, 1);
    release();
    await env.inst.lateTask;
  } finally { cleanup(); }
});
