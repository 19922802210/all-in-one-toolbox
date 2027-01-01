// 拍照识字 / 拍照翻译：纯逻辑 + 假 wx 页面流程（Node 模拟，不代表真机渲染与真实模型调用）
const test = require('node:test');
const assert = require('node:assert');
const vision = require('../services/vision');
const i18n = require('../utils/i18n');

// ---------- 纯逻辑 ----------

test('vision：识别格式与默认目标语言', () => {
  assert.strictEqual(vision.mimeOf('a/b/c.jpg'), 'image/jpeg');
  assert.strictEqual(vision.mimeOf('x.JPEG'), 'image/jpeg');
  assert.strictEqual(vision.mimeOf('x.png'), 'image/png');
  assert.strictEqual(vision.mimeOf('x.webp'), 'image/webp');
  assert.strictEqual(vision.mimeOf('x.gif'), '');
  assert.strictEqual(vision.defaultTarget('zh'), 'en');
  assert.strictEqual(vision.defaultTarget('en'), 'zh');
  assert.strictEqual(vision.targetLabel('ja'), '日本語');
  assert.strictEqual(vision.targetLabel('nope'), 'English');
});

test('vision：中英文提示词包含目标语言', () => {
  assert.match(vision.ocrPrompt('zh'), /识别/);
  assert.match(vision.ocrPrompt('en'), /plain text/i);
  assert.match(vision.translatePrompt('zh', 'ja'), /日本語/);
  assert.match(vision.translatePrompt('en', 'zh'), /中文/);
});

test('vision：readDataUrl 读取 base64 并校验大小与格式', async () => {
  const mk = (data, fail) => ({ getFileSystemManager: () => ({ readFile: (o) => (fail ? o.fail() : o.success({ data })) }) });
  const url = await vision.readDataUrl(mk('AAAA'), 'a.png');
  assert.strictEqual(url, 'data:image/png;base64,AAAA');
  await assert.rejects(vision.readDataUrl(mk('AAAA'), 'a.gif'), (e) => e.code === 'E_IMAGE_FORMAT');
  await assert.rejects(vision.readDataUrl(mk('A'.repeat(4 * 1024 * 1024)), 'a.jpg'), (e) => e.code === 'E_IMAGE_LARGE');
  await assert.rejects(vision.readDataUrl(mk('', true), 'a.jpg'), (e) => e.code === 'E_READ');
});

test('vision：ask 把图片和提示词作为一条多模态消息发送', async () => {
  const calls = [];
  const ai = { chat: async (opts) => { calls.push(opts); return { text: '  识别结果  ' }; } };
  const out = await vision.ask(ai, { dataUrl: 'data:image/png;base64,AAAA', prompt: 'P' });
  assert.strictEqual(out, '识别结果');
  assert.strictEqual(calls[0].model, 'hy4-flash');
  assert.deepStrictEqual(calls[0].messages[0].content[0], { type: 'text', text: 'P' });
  assert.strictEqual(calls[0].messages[0].content[1].image_url.url, 'data:image/png;base64,AAAA');
  await assert.rejects(vision.ask({ chat: async () => ({ text: '   ' }) }, { dataUrl: 'x', prompt: 'p' }), (e) => e.code === 'E_EMPTY');
});

// ---------- 页面流程 ----------

const aiService = require('../services/ai');

function setupPage(file, extra = {}) {
  const log = { toasts: [], album: [], previews: [], modal: [] };
  const store = new Map();
  const app = { globalData: { theme: 'light', pendingPrompt: null }, themeListeners: [], langListeners: [], refreshTheme() { return 'light'; } };
  global.getApp = () => app;
  global.wx = Object.assign({
    env: { USER_DATA_PATH: '/user' },
    getStorageSync: (k) => (store.has(k) ? JSON.parse(store.get(k)) : ''),
    setStorageSync: (k, v) => store.set(k, JSON.stringify(v)),
    removeStorageSync: (k) => store.delete(k),
    getStorageInfoSync: () => ({ keys: [...store.keys()] }),
    setNavigationBarColor() {}, setBackgroundColor() {}, setBackgroundTextStyle() {}, setNavigationBarTitle() {},
    onAppHide() {}, offAppHide() {},
    getFileSystemManager: () => ({
      readFile: (o) => o.success({ data: 'AAAA' }),
      writeFile: (o) => { log.written = o.filePath; o.success && o.success(); },
      copyFile: (o) => o.success && o.success(),
      unlink: (o) => o.success && o.success()
    }),
    chooseMedia: (o) => o.success({ tempFiles: [{ tempFilePath: '/tmp/a.png', size: 100 }] }),
    previewImage: (o) => log.previews.push(o.current),
    saveImageToPhotosAlbum: (o) => { log.album.push(o.filePath); if (log.albumDenied) o.fail({ errMsg: 'saveImageToPhotosAlbum:fail auth deny' }); else o.success(); },
    showToast: (o) => log.toasts.push(o.title),
    setClipboardData: (o) => { log.clip = o.data; o.success(); }
  }, extra);
  let def;
  global.Page = (d) => { def = d; };
  [file, require.resolve('../utils/page')].forEach((f) => delete require.cache[f]);
  require(file);
  const inst = Object.assign({}, def, {
    data: JSON.parse(JSON.stringify(def.data)),
    setData(p) { Object.keys(p).forEach((k) => { if (k.startsWith('locks.')) { this.data.locks[k.slice(6)] = p[k]; return; } this.data[k] = p[k]; }); },
    selectComponent(sel) {
      if (sel === '#aio-toast') return { show: (o) => log.toasts.push(o.text) };
      if (sel === '#aio-loading') return { open() {}, close() {} };
      return null;
    }
  });
  return { inst, log, app };
}

const cleanup = () => { aiService.setMock(null); delete global.Page; delete global.getApp; delete global.wx; };

test('OCR 页面：选图 → 识别 → 结果 → 复制 → 换一张', async () => {
  i18n.setLang('zh');
  aiService.setMock({ chat: async () => ({ choices: [{ message: { content: '发票号码 123' } }] }) });
  const { inst, log } = setupPage(require.resolve('../pages/ocr/index'));
  inst.onLoad({});
  await inst.onPickAlbum();
  assert.strictEqual(inst.data.state, 'done');
  assert.strictEqual(inst.data.result, '发票号码 123');
  assert.strictEqual(inst.data.imagePath, '/tmp/a.png');
  inst.onCopy();
  assert.strictEqual(log.clip, '发票号码 123');
  inst.onResultInput({ detail: { value: '改过' } });
  assert.strictEqual(inst.data.result, '改过');
  inst.onRetake();
  assert.strictEqual(inst.data.state, 'idle');
  assert.strictEqual(inst.data.result, '');
  cleanup();
});

test('OCR 页面：点图预览并保存到相册；拒绝授权时给出提示', async () => {
  i18n.setLang('zh');
  const { inst, log } = setupPage(require.resolve('../pages/ocr/index'));
  inst.onLoad({});
  inst.setData({ imagePath: '/tmp/a.png' });
  await inst.onPreviewImage();
  assert.deepStrictEqual(log.previews, ['/tmp/a.png']);
  assert.deepStrictEqual(log.album, ['/tmp/a.png']);
  log.albumDenied = true;
  await inst.onPreviewImage();
  assert.ok(log.toasts.includes(i18n.t('common.albumDenied')));
  cleanup();
});

test('OCR 页面：模型失败时显示错误，可重试', async () => {
  i18n.setLang('zh');
  aiService.setMock({ chat: async () => { throw Object.assign(new Error('网络不通'), { code: 'E_NET' }); } });
  const { inst } = setupPage(require.resolve('../pages/ocr/index'));
  inst.onLoad({});
  await inst.onPickCamera();
  assert.strictEqual(inst.data.state, 'error');
  assert.match(inst.data.errorText, /网络不通/);
  aiService.setMock({ chat: async () => ({ choices: [{ message: { content: '重试成功' } }] }) });
  await inst.onRetry();
  assert.strictEqual(inst.data.state, 'done');
  assert.strictEqual(inst.data.result, '重试成功');
  cleanup();
});

test('翻译页面：默认目标语言按界面语言选，切换语言后用新目标重译', async () => {
  i18n.setLang('zh');
  const prompts = [];
  aiService.setMock({ chat: async (opts) => { prompts.push(opts.messages[0].content[0].text); return { choices: [{ message: { content: 'Hello' } }] }; } });
  const { inst } = setupPage(require.resolve('../pages/translate/index'));
  inst.onLoad({});
  assert.strictEqual(inst.data.target, 'en');
  await inst.onPickAlbum();
  assert.strictEqual(inst.data.result, 'Hello');
  assert.match(prompts[0], /English/);
  inst.onPickTarget({ currentTarget: { dataset: { id: 'ja' } } });
  await inst.onRetranslate();
  assert.match(prompts[1], /日本語/);
  assert.strictEqual(prompts.length, 2);
  cleanup();
});

test('翻译页面：英文界面默认译成中文，取消选图不报错', async () => {
  i18n.setLang('en');
  const { inst, log } = setupPage(require.resolve('../pages/translate/index'), {
    chooseMedia: (o) => o.fail({ errMsg: 'chooseMedia:fail cancel' })
  });
  inst.onLoad({});
  assert.strictEqual(inst.data.target, 'zh');
  await inst.onPickAlbum();
  assert.strictEqual(inst.data.state, 'idle');
  assert.strictEqual(log.toasts.length, 0);
  i18n.setLang('zh');
  cleanup();
});

test('对话页：画图模式生成图片消息并保存到本机，重新生成复用同一提示词', async () => {
  i18n.setLang('zh');
  const store = new Map();
  const log = { toasts: [], album: [], previews: [] };
  const app = { globalData: { theme: 'light', pendingPrompt: null }, themeListeners: [], langListeners: [], refreshTheme() { return 'light'; } };
  global.getApp = () => app;
  global.wx = {
    env: { USER_DATA_PATH: '/user' },
    getStorageSync: (k) => (store.has(k) ? JSON.parse(store.get(k)) : ''),
    setStorageSync: (k, v) => store.set(k, JSON.stringify(v)),
    removeStorageSync: (k) => store.delete(k),
    getStorageInfoSync: () => ({ keys: [...store.keys()] }),
    setNavigationBarColor() {}, setBackgroundColor() {}, setBackgroundTextStyle() {}, setNavigationBarTitle() {},
    onAppHide() {}, offAppHide() {},
    getFileSystemManager: () => ({
      writeFile: (o) => { log.written = o.filePath; o.success(); },
      unlink: (o) => o.success(),
      copyFile: (o) => o.success()
    }),
    downloadFile: (o) => o.success({ statusCode: 200, tempFilePath: '/tmp/dl.png' }),
    previewImage: (o) => log.previews.push(o.current),
    saveImageToPhotosAlbum: (o) => { log.album.push(o.filePath); o.success(); },
    showToast: (o) => log.toasts.push(o.title),
    showModal: (o) => o.success({ confirm: true }),
    setClipboardData: (o) => o.success()
  };
  let def;
  global.Page = (d) => { def = d; };
  [require.resolve('../pages/chat/index'), require.resolve('../utils/page')].forEach((f) => delete require.cache[f]);
  require('../pages/chat/index');
  const inst = Object.assign({}, def, {
    data: JSON.parse(JSON.stringify(def.data)),
    setData(p) {
      Object.keys(p).forEach((k) => {
        if (k.startsWith('locks.')) { this.data.locks[k.slice(6)] = p[k]; return; }
        const m = /^(\w+)\[(\d+)\]\.(\w+)$/.exec(k);
        if (m) this.data[m[1]][Number(m[2])][m[3]] = p[k]; else this.data[k] = p[k];
      });
    },
    getTabBar: () => ({ setData() {} }),
    selectComponent(sel) {
      if (sel === '#aio-toast') return { show: (o) => log.toasts.push(o.text) };
      if (sel === '#aio-menu') return { open: async () => null };
      return null;
    }
  });
  const prompts = [];
  aiService.setMock({ image: async (req) => { prompts.push(req.messages[0].content[0].text); return { choices: [{ delta: { image: { url: 'data:image/png;base64,AAAA', width: 1, height: 1 } } }] }; } });
  inst.onLoad({});
  inst.onShow();
  inst.onToggleDraw();
  assert.strictEqual(inst.data.drawMode, true);
  inst.setData({ input: '一只橘猫', canSend: true });
  await inst.onSend();
  await new Promise((r) => setImmediate(r));
  assert.strictEqual(prompts[0], '一只橘猫');
  const last = inst.list[inst.list.length - 1];
  assert.strictEqual(last.role, 'assistant');
  assert.strictEqual(last.generated, true);
  assert.match(last.imagePath, /^\/user\/chatimg_[a-z0-9]+\.png$/);
  assert.strictEqual(inst.data.generating, false);
  // 点图片：预览并保存到相册
  await inst.onPreviewImage({ currentTarget: { dataset: { id: last.id } } });
  assert.deepStrictEqual(log.album, [last.imagePath]);
  // 重新生成复用同一提示词
  await inst.onRegen({ currentTarget: { dataset: { id: last.id } } });
  await new Promise((r) => setImmediate(r));
  assert.strictEqual(prompts.length, 2);
  assert.strictEqual(prompts[1], '一只橘猫');
  // 删除会话会清理生成的聊天图片
  const unlinked = [];
  wx.getFileSystemManager = () => ({ unlink: (o) => { unlinked.push(o.filePath); o.success(); } });
  const sid = inst.data.currentId;
  inst.setData({ messages: inst.data.messages });
  await inst.removeSession(sid);
  assert.ok(unlinked.includes(last.imagePath) || unlinked.some((p) => /chatimg_/.test(p)));
  i18n.setLang('zh');
  cleanup();
});
