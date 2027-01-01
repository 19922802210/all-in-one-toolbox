// 真机 v4 问题回归：图片自动压缩、多模态传图、生图远程地址兜底、文档云函数部署提示、进后台不打断
// Node 模拟（假 wx + 假模型），不代表真机渲染、真实混元调用与云函数实际部署
const test = require('node:test');
const assert = require('node:assert');
const aiService = require('../services/ai');
const core = require('../services/ai-core');
const vision = require('../services/vision');
const documents = require('../services/documents');
const { estimateMessages, contentText } = require('../utils/token');
const i18n = require('../utils/i18n');
const L = require('../pages/chat/logic');

const MB = 1024 * 1024;
const REMOTE = 'https://aigc-output-image-1326893053.cos.ap-guangzhou.myqcloud.com/out.png';

const textStream = (chunks, opts = {}) => ({
  textStream: {
    [Symbol.asyncIterator]() {
      let i = 0;
      return {
        next: async () => {
          if (opts.hangAt === i) return new Promise(() => {});
          return i < chunks.length ? { value: chunks[i++], done: false } : { done: true };
        },
        return: async () => ({ done: true })
      };
    }
  }
});

// ---------- 纯逻辑 ----------

test('ai-core：buildMessages 把 userContent 多模态数组作为最后一条 user 消息，空 userText 时仍保留 system', () => {
  const content = [{ type: 'text', text: '看这张图' }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAAA' } }];
  const msgs = core.buildMessages({ systemPrompt: 'S', history: [{ role: 'user', content: '旧问' }, { role: 'assistant', content: '旧答' }], userText: '', userContent: content });
  assert.deepStrictEqual(msgs.map((m) => m.role), ['system', 'user', 'assistant', 'user']);
  const last = msgs[msgs.length - 1];
  assert.strictEqual(last.content, content);
  assert.deepStrictEqual(content, [{ type: 'text', text: '看这张图' }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAAA' } }]);
  // 只有文字时行为不变
  const plain = core.buildMessages({ systemPrompt: 'S', history: [], userText: '你好' });
  assert.deepStrictEqual(plain.map((m) => m.content), ['S', '你好']);
  // 历史里的多模态消息原样带上
  const hist = [{ role: 'user', content }, { role: 'assistant', content: '答' }];
  const withHist = core.buildMessages({ systemPrompt: 'S', history: hist, userText: '继续' });
  assert.strictEqual(withHist[1].content, content);
  assert.strictEqual(withHist[withHist.length - 1].content, '继续');
});

test('token：estimateMessages 只估算多模态里的文字，不把 base64 算成 token', () => {
  const big = [{ type: 'text', text: '看图' }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + 'A'.repeat(200000) } }];
  assert.strictEqual(contentText(big), '看图 ');
  const est = estimateMessages([{ role: 'user', content: big }]);
  assert.ok(est > 0 && est < 200, 'est=' + est);
  const plain = estimateMessages([{ role: 'user', content: '看图' }]);
  assert.ok(est >= plain && est <= plain + 4);
});

test('generateReply：userContent 原样进入请求，不会被空 userText 覆盖 system', async () => {
  const sent = [];
  const ai = { stream: (opts) => { sent.push(opts); return { done: Promise.resolve({ text: '好', model: opts.model }), stop() {} }; } };
  const content = [{ type: 'text', text: '看图' }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAAA' } }];
  const out = await L.generateReply({ ai, model: 'hy4-flash', systemPrompt: 'S', history: [], userText: '', userContent: content }).result;
  assert.strictEqual(out.content, '好');
  assert.strictEqual(sent[0].messages[0].role, 'system');
  assert.strictEqual(sent[0].messages[0].content, 'S');
  assert.strictEqual(sent[0].messages[sent[0].messages.length - 1].content, content);
});

test('decodeMessages：远程生图带 imageSrc/imageRemote，并可点保存菜单', () => {
  const list = L.decorateMessages([{ id: 'a', role: 'assistant', content: '猫', imagePath: '', imageUrl: REMOTE, generated: true }]);
  assert.strictEqual(list[0].imageSrc, REMOTE);
  assert.strictEqual(list[0].imageRemote, true);
  const local = L.decorateMessages([{ id: 'b', role: 'assistant', content: '猫', imagePath: '/user/chatimg_1.png' }]);
  assert.strictEqual(local[0].imageSrc, '/user/chatimg_1.png');
  assert.strictEqual(local[0].imageRemote, false);
  assert.ok(L.menuItems({ role: 'assistant', content: '猫', imagePath: '', imageUrl: REMOTE }).some((i) => i.key === 'save'));
  assert.strictEqual(L.hostOf(REMOTE), 'aigc-output-image-1326893053.cos.ap-guangzhou.myqcloud.com');
  const miss = L.downloadFailText('downloadFile:fail url not in domain list', REMOTE);
  assert.strictEqual(miss.key, 'chat.domainMissing');
  assert.strictEqual(miss.params.host, 'aigc-output-image-1326893053.cos.ap-guangzhou.myqcloud.com');
  assert.strictEqual(L.downloadFailText('downloadFile:fail timeout', REMOTE).key, 'chat.downloadFailed');
});

test('vision.pickImage：拍照/选图超过 2 MB 自动压缩后再返回', async () => {
  const calls = [];
  const sizes = { 'wxfile://tmp/big.jpg': 5 * MB };
  const w = {
    chooseMedia: (o) => o.success({ tempFiles: [{ tempFilePath: 'wxfile://tmp/big.jpg', size: 5 * MB }] }),
    getImageInfo: (o) => o.success({ width: 4000 }),
    getFileSystemManager: () => ({ getFileInfo: ({ filePath, success, fail }) => (sizes[filePath] !== undefined ? success({ size: sizes[filePath] }) : fail && fail()) }),
    compressImage: (o) => {
      calls.push(o.quality);
      const out = 'wxfile://tmp/c' + o.quality + '.jpg';
      sizes[out] = 1 * MB;
      o.success({ tempFilePath: out });
    }
  };
  const r = await vision.pickImage(w, 'camera');
  assert.deepStrictEqual(calls, [80]);
  assert.strictEqual(r.path, 'wxfile://tmp/c80.jpg');
  assert.strictEqual(r.compressed, true);
  assert.strictEqual(r.size, 1 * MB);
});

test('documents：云函数未部署识别为 E_DOC_DEPLOY，格式不对为 E_DOC_FILE（含老版 DOC）', async () => {
  const w = { cloud: { callFunction: (o) => o.fail({ errMsg: 'FunctionName parameter could not be found' }) } };
  await assert.rejects(documents.parse(w, { name: 'a.docx', path: 'p', size: 10 }), (e) => e.code === 'E_DOC_DEPLOY');
  const w2 = { cloud: { callFunction: (o) => o.fail({ errMsg: 'request:fail timeout' }) } };
  await assert.rejects(documents.parse(w2, { name: 'a.pdf', path: 'p', size: 10 }), (e) => e.code === 'E_DOC_CALL');
  await assert.rejects(documents.parse(w, { name: 'old.doc', path: 'p', size: 10 }), (e) => e.code === 'E_DOC_FILE');
});

// ---------- 页面流程 ----------

function setupChat() {
  const store = new Map();
  const log = { toasts: [], album: [], previews: [], downloadCalls: [], readPaths: [], sizes: {}, compressCalls: [], downloadFail: null, downloadPath: '/tmp/dl.png' };
  const app = { globalData: { theme: 'light', pendingPrompt: null }, themeListeners: [], langListeners: [], refreshTheme() { return 'light'; } };
  global.getApp = () => app;
  const fs = () => ({
    readFile: (o) => { log.readPaths.push(o.filePath); o.success({ data: 'AAAA' }); },
    writeFile: (o) => { log.written = o.filePath; o.success(); },
    copyFile: (o) => o.success && o.success(),
    unlink: (o) => o.success && o.success(),
    getFileInfo: ({ filePath, success, fail }) => (log.sizes[filePath] !== undefined ? success({ size: log.sizes[filePath] }) : fail && fail()),
    saveFile: (o) => o.success({ savedFilePath: 'wxfile://saved.png' }),
    removeSavedFile: (o) => o.success && o.success()
  });
  global.wx = {
    env: { USER_DATA_PATH: '/user' },
    getStorageSync: (k) => (store.has(k) ? JSON.parse(store.get(k)) : ''),
    setStorageSync: (k, v) => store.set(k, JSON.stringify(v)),
    removeStorageSync: (k) => store.delete(k),
    getStorageInfoSync: () => ({ keys: [...store.keys()] }),
    setNavigationBarColor() {}, setBackgroundColor() {}, setBackgroundTextStyle() {}, setNavigationBarTitle() {},
    onAppHide() {}, offAppHide() {},
    getImageInfo: (o) => o.success({ width: 4000 }),
    compressImage: (o) => {
      log.compressCalls.push({ quality: o.quality, width: o.compressedWidth || 0 });
      const out = 'wxfile://tmp/c' + o.quality + (o.compressedWidth ? 'w' + o.compressedWidth : '') + '.jpg';
      if (log.sizes[out] === undefined) log.sizes[out] = MB;
      o.success({ tempFilePath: out });
    },
    getFileSystemManager: fs,
    downloadFile: (o) => {
      log.downloadCalls.push(o.url);
      if (log.downloadFail) o.fail({ errMsg: log.downloadFail });
      else o.success({ statusCode: 200, tempFilePath: log.downloadPath });
    },
    previewImage: (o) => log.previews.push(o.current),
    saveImageToPhotosAlbum: (o) => { log.album.push(o.filePath); o.success(); },
    showToast: (o) => log.toasts.push(o.title),
    showModal: (o) => { if (o.success) o.success({ confirm: true }); },
    showActionSheet: (o) => o.success({ tapIndex: 0 }),
    chooseMedia: (o) => o.success({ tempFiles: [{ tempFilePath: 'wxfile://tmp/big.jpg', size: 5 * MB }] }),
    setClipboardData: (o) => o.success && o.success()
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
      if (sel === '#aio-loading') return { open() {}, close() {} };
      if (sel === '#aio-menu') return { open: async () => null };
      return null;
    }
  });
  inst.onLoad({});
  inst.onShow();
  return { inst, log, store };
}

const cleanup = () => { aiService.setMock(null); i18n.setLang('zh'); delete global.Page; delete global.getApp; delete global.wx; };

test('页面：拍照/选图超过 2 MB 自动压缩后再读取为附件；压完仍超限才提示换图', async () => {
  i18n.setLang('zh');
  const { inst, log } = setupChat();
  try {
    log.sizes['wxfile://tmp/big.jpg'] = 5 * MB;
    await inst.readImage({ tempFilePath: 'wxfile://tmp/big.jpg', size: 5 * MB });
    assert.ok(log.compressCalls.length > 0);
    assert.strictEqual(inst.attachment.kind, 'image');
    assert.strictEqual(inst.attachment.sourcePath, 'wxfile://tmp/c80.jpg');
    assert.strictEqual(inst.attachment.mime, 'image/jpeg');
    assert.strictEqual(inst.attachment.data, 'data:image/jpeg;base64,AAAA');
    assert.deepStrictEqual(log.readPaths, [inst.attachment.sourcePath]);

    // 压缩能力缺失且原图超限：仍然提示换一张，不读取
    inst.attachment = null;
    const saved = wx.compressImage;
    wx.compressImage = undefined;
    const before = log.toasts.length;
    await inst.readImage({ tempFilePath: 'wxfile://tmp/big.jpg', size: 5 * MB });
    assert.strictEqual(inst.attachment, null);
    assert.ok(log.toasts.slice(before).some((t) => /2 MB/.test(t)));
    wx.compressImage = saved;
  } finally { cleanup(); }
});

test('页面：生图存本机失败时用临时地址显示在对话里并提示；保存相册时下载失败提示域名，下载成功存相册', async () => {
  i18n.setLang('zh');
  const { inst, log } = setupChat();
  try {
    aiService.setMock({ image: async () => ({ choices: [{ delta: { image: { url: REMOTE, width: 1, height: 1 } } }] }) });
    log.downloadFail = 'downloadFile:fail url not in domain list';
    inst.onToggleDraw();
    inst.setData({ input: '一只橘猫', canSend: true });
    await inst.onSend();
    await new Promise((r) => setImmediate(r));
    const last = inst.data.messages[inst.data.messages.length - 1];
    assert.strictEqual(last.role, 'assistant');
    assert.strictEqual(last.generated, true);
    assert.strictEqual(last.imagePath, '');
    assert.strictEqual(last.imageUrl, REMOTE);
    assert.strictEqual(last.imageSrc, REMOTE);
    assert.strictEqual(last.imageRemote, true);
    assert.ok(!last.error, '不应显示 E_STORAGE 错误');
    assert.ok(log.toasts.some((t) => /临时地址/.test(t)));
    const mode = inst.list[inst.list.length - 1];
    assert.strictEqual(mode.imagePath, '');
    assert.strictEqual(mode.imageUrl, REMOTE);
    const { storage } = require('../utils/storage');
    const stored = storage.getMessages(inst.data.currentId).pop();
    assert.strictEqual(stored.imageUrl, REMOTE);
    assert.ok(!stored.imagePath, '不保存空的本机路径');

    // 点图：预览远程地址；保存相册需先下载，域名不合法时提示具体 host
    await inst.onPreviewImage({ currentTarget: { dataset: { id: last.id } } });
    assert.strictEqual(log.previews[0], REMOTE);
    assert.strictEqual(log.album.length, 0);
    assert.ok(log.toasts.some((t) => t.includes('aigc-output-image-1326893053.cos.ap-guangzhou.myqcloud.com')));

    // 域名配好后：下载到临时文件再存相册
    log.downloadFail = null;
    await inst.onPreviewImage({ currentTarget: { dataset: { id: last.id } } });
    assert.strictEqual(log.album[0], '/tmp/dl.png');
  } finally { cleanup(); }
});

test('页面：小程序进后台（onLeave）不打断正在进行的生成，页面卸载（onUnload）才停止并保存', async () => {
  aiService.setMock({ stream: () => textStream(['甲', '乙', '丙'], { hangAt: 2 }) });
  const { inst } = setupChat();
  try {
    inst.setData({ input: '长文', canSend: true });
    const p = inst.onSend();
    await new Promise((r) => setTimeout(r, 150));
    inst.onLeave();
    await new Promise((r) => setTimeout(r, 30));
    assert.strictEqual(inst.data.generating, true, '进后台仍在生成');
    assert.strictEqual(inst.task !== null, true);
    inst.onUnload();
    await p;
    const { storage } = require('../utils/storage');
    const msgs = storage.getMessages(storage.listSessions()[0].id);
    assert.strictEqual(msgs[1].stopped, true);
    assert.strictEqual(msgs[1].content, '甲乙');
  } finally { cleanup(); }
});

test('页面：文档解析遇到未部署的云函数时提示需部署 document-bridge', async () => {
  i18n.setLang('zh');
  const { inst, log } = setupChat();
  try {
    wx.shareFileMessage = () => { throw Error('must not forward'); };
    wx.chooseMessageFile = (o) => o.success({ tempFiles: [{ name: 'report.docx', path: 'wxfile://tmp/report.docx', size: 4096 }] });
    wx.cloud = { callFunction: (o) => o.fail({ errMsg: 'cloud function not found' }) };
    inst.confirmFilePicker();
    for (let i = 0; i < 50 && !log.toasts.some((t) => /document-bridge/.test(t)); i++) await new Promise((r) => setTimeout(r, 5));
    assert.ok(log.toasts.some((t) => /document-bridge/.test(t) && /部署/.test(t)), JSON.stringify(log.toasts));
    assert.strictEqual(inst.attachment, null);
  } finally { cleanup(); }
});
