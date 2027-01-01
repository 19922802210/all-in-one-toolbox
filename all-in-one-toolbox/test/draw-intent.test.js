// 对话里直接说「画一张… / 生成图片…」：意图识别 + 直接调混元生图并插入图片消息；布局与汇率文案回归
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const L = require('../pages/chat/logic');
const aiService = require('../services/ai');
const i18n = require('../utils/i18n');

const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('生图意图：中英文说法命中，提问做法/提示词/功能名不命中', () => {
  ['帮我画一张橘猫', '画一只猫', '生成图片：雨后的江南小镇', '生成一张海报', '来张壁纸', '绘制一个logo', 'draw a cat', 'generate an image of a sunset', 'paint me a castle'].forEach((s) => {
    assert.strictEqual(L.detectDrawIntent(s), true, s);
  });
  ['怎么画一只猫', '如何生成图片', '帮我写一段生图提示词', '画图怎么用', '画图', 'how to draw a cat', 'write a prompt for an image', 'draw a conclusion', '帮我写一份周报', '你好', ''].forEach((s) => {
    assert.strictEqual(L.detectDrawIntent(s), false, s);
  });
});

function setupChat() {
  i18n.setLang('zh');
  const store = new Map();
  const log = { toasts: [], album: [], previews: [], written: [] };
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
      writeFile: (o) => { log.written.push(o.filePath); o.success(); },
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
  inst.onLoad({});
  inst.onShow();
  return { inst, log, store };
}

function cleanup() {
  aiService.setMock(null);
  i18n.setLang('zh');
  delete global.Page;
  delete global.getApp;
  delete global.wx;
}

test('对话页：不开画图开关直接说「帮我画一张橘猫」也会调生图并把图片发回对话', async () => {
  const { inst, log } = setupChat();
  const prompts = [];
  const streamCalls = [];
  aiService.setMock({
    image: async (req) => { prompts.push(req.messages[0].content[0].text); return { choices: [{ delta: { image: { url: 'data:image/png;base64,AAAA', width: 1, height: 1 } } }] }; },
    stream: () => { streamCalls.push(1); throw new Error('should not stream'); }
  });
  try {
    assert.strictEqual(inst.data.drawMode, false);
    inst.setData({ input: '帮我画一张橘猫', canSend: true });
    await inst.onSend();
    await new Promise((r) => setImmediate(r));
    assert.strictEqual(streamCalls.length, 0);
    assert.strictEqual(prompts.length, 1);
    assert.match(prompts[0], /橘猫/);
    const msgs = inst.list;
    assert.strictEqual(msgs.length, 2);
    assert.strictEqual(msgs[0].role, 'user');
    assert.strictEqual(msgs[0].content, '帮我画一张橘猫');
    const last = msgs[msgs.length - 1];
    assert.strictEqual(last.role, 'assistant');
    assert.strictEqual(last.generated, true);
    assert.match(last.imagePath, /^\/user\/chatimg_[a-z0-9]+\.png$/);
    assert.strictEqual(inst.data.input, '');
    assert.strictEqual(inst.data.generating, false);
    // 重新生成仍走生图并复用同一提示词
    await inst.onRegen({ currentTarget: { dataset: { id: last.id } } });
    await new Promise((r) => setImmediate(r));
    assert.strictEqual(prompts.length, 2);
    assert.strictEqual(prompts[1], prompts[0]);
    assert.ok(log.written.length >= 2);
  } finally { cleanup(); }
});

test('对话页：问「怎么画」不触发生图，仍走文本生成', async () => {
  const { inst } = setupChat();
  const calls = { image: 0, stream: 0 };
  aiService.setMock({
    image: async () => { calls.image += 1; return { choices: [{ delta: { image: { url: 'data:image/png;base64,AAAA' } } }] }; },
    stream: () => {
      calls.stream += 1;
      let done = false;
      return { textStream: { [Symbol.asyncIterator]() { return { next: async () => (done ? { done: true } : ((done = true), { value: '先这样画', done: false })), return: async () => ({ done: true }) }; } } };
    }
  });
  try {
    inst.setData({ input: '怎么画一只橘猫', canSend: true });
    await inst.onSend();
    await new Promise((r) => setImmediate(r));
    assert.strictEqual(calls.image, 0);
    assert.strictEqual(calls.stream, 1);
    const last = inst.list[inst.list.length - 1];
    assert.strictEqual(last.role, 'assistant');
    assert.ok(!last.imagePath);
  } finally { cleanup(); }
});

test('布局与样式：表情按钮改小 view、输入框占主宽、尺寸说明固定小圆圈、页面撑满且导航贴底', () => {
  const chatWxml = read('pages/chat/index.wxml');
  const chatWxss = read('pages/chat/index.wxss');
  assert.ok(!/<button[^>]*emoji-toggle/.test(chatWxml), '表情按钮不再用 button，避免小程序默认宽度');
  assert.match(chatWxml, /<view class="emoji-toggle press"/);
  const emojiRule = /\.emoji-toggle \{([^}]*)\}/.exec(chatWxss);
  assert.ok(emojiRule, '存在 .emoji-toggle 规则');
  assert.match(emojiRule[1], /flex-shrink: 0;/);
  assert.match(emojiRule[1], /width: 56rpx;/);
  assert.match(emojiRule[1], /height: 88rpx;/);
  assert.match(chatWxss, /\.input \{[^}]*flex: 1 1 0;[^}]*min-width: 0;/);
  assert.match(chatWxss, /\.draw-toggle \{[^}]*flex-shrink: 0;/);

  const imageWxml = read('pages/image/index.wxml');
  const imageWxss = read('pages/image/index.wxss');
  assert.ok(!/<button[^>]*size-help/.test(imageWxml), '尺寸说明不再用 button');
  assert.match(imageWxml, /<view class="size-help[^"]*"[^>]*bindtap="onSizeHelp"/);
  const sizeRule = /\.size-help \{([^}]*)\}/.exec(imageWxss);
  assert.ok(sizeRule, '存在 .size-help 规则');
  assert.match(sizeRule[1], /width: 38rpx;/);
  assert.match(sizeRule[1], /height: 38rpx;/);
  assert.match(sizeRule[1], /min-width: 38rpx;/);
  assert.match(sizeRule[1], /max-width: 38rpx;/);
  assert.match(sizeRule[1], /border-radius: 50%;/);

  const appWxss = read('app.wxss');
  assert.match(appWxss, /\.page \{[^}]*display: flex;[^}]*flex-direction: column;[^}]*min-height: 100vh;/);
  assert.match(appWxss, /\.page-inner \{[^}]*flex: 1 0 auto;/);
  assert.match(appWxss, /@media \(prefers-color-scheme: dark\) \{ page \{ background: #15110E; \} \}/);
  const tabWxss = read('custom-tab-bar/index.wxss');
  assert.match(tabWxss, /\.bar \{[^}]*position: fixed;[^}]*bottom: 0;/);
  assert.match(tabWxss, /env\(safe-area-inset-bottom\)/);
  const liteApp = read('../all-in-one-toolbox-lite/app.wxss');
  assert.match(liteApp, /\.page \{[^}]*display: flex;[^}]*flex-direction: column;/);
});

test('货币汇率失败提示：说明是微信 request 合法域名白名单问题，代码请求地址不变', () => {
  const zh = read('locales/zh/tools.js');
  const en = read('locales/en/tools.js');
  ['noNetwork', 'staleCache', 'noRates'].forEach((k) => {
    const m = new RegExp('tool_currency[\\s\\S]*?' + k + ": '([^']*)'").exec(zh);
    assert.ok(m && /request 合法域名/.test(m[1]) && /https:\/\/api\.frankfurter\.dev/.test(m[1]), 'zh.' + k);
    const e = new RegExp('tool_currency[\\s\\S]*?' + k + ": '([^']*)'").exec(en);
    assert.ok(e && /request allowed domains/.test(e[1]) && /https:\/\/api\.frankfurter\.dev/.test(e[1]), 'en.' + k);
  });
  assert.match(read('pages/tools/currency/index.js'), /const URL = 'https:\/\/api\.frankfurter\.dev\/v1\/latest';/);
});
