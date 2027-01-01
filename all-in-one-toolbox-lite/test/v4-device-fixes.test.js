// 真机 v4 问题回归（简洁版）：图片自动压缩、多模态传图、文档云函数部署提示、进后台不打断
const test = require('node:test');
const assert = require('node:assert');
const { setupPage, cleanup, send, textStream } = require('./helpers');
const ai = require('../services/ai');
const core = require('../services/ai-core');
const { estimateMessages } = require('../utils/token');

const MB = 1024 * 1024;

test('ai-core：buildMessages 用 userContent 多模态数组；空 userText 不覆盖 system；token 只算文字', async () => {
  const content = [{ type: 'text', text: '看图' }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + 'A'.repeat(100000) } }];
  const msgs = core.buildMessages({ systemPrompt: 'S', history: [], userText: '', userContent: content });
  assert.deepStrictEqual(msgs.map((m) => m.role), ['system', 'user']);
  assert.strictEqual(msgs[0].content, 'S');
  assert.strictEqual(msgs[1].content, content);
  const est = estimateMessages([{ role: 'user', content }]);
  assert.ok(est > 0 && est < 200, 'est=' + est);

  const sent = [];
  ai.setMock({ stream: (data) => { sent.push(data); return textStream(['好']); } });
  const { inst } = setupPage();
  try {
    inst.attachment = { kind: 'image', sourcePath: 'wxfile://tmp/p.jpg', mime: 'image/jpeg', data: 'data:image/jpeg;base64,AAAA' };
    await send(inst, '看图');
    assert.strictEqual(sent.length, 1);
    const last = sent[0].messages[sent[0].messages.length - 1];
    assert.ok(Array.isArray(last.content));
    assert.strictEqual(last.content[1].image_url.url, 'data:image/jpeg;base64,AAAA');
  } finally { cleanup(); }
});

test('页面：选图超过 2 MB 自动压缩后再读取为附件', async () => {
  const { inst, log } = setupPage();
  try {
    const calls = [];
    const sizes = { 'wxfile://tmp/big.jpg': 5 * MB };
    global.wx.compressImage = (o) => {
      calls.push(o.quality);
      const out = 'cmp:' + o.quality;
      sizes[out] = MB;
      o.success({ tempFilePath: out });
    };
    const origFs = global.wx.getFileSystemManager;
    global.wx.getFileSystemManager = () => {
      const fs = origFs();
      fs.getFileInfo = ({ filePath, success, fail }) => (sizes[filePath] !== undefined ? success({ size: sizes[filePath] }) : fail && fail());
      return fs;
    };
    log.actionSheetIndex = 1; // 拍照
    log.chooseMediaFiles = [{ tempFilePath: 'wxfile://tmp/big.jpg', size: 5 * MB }];
    log.readData = 'YWJj';
    await inst.onAttachment();
    assert.deepStrictEqual(calls, [80]);
    assert.strictEqual(inst.attachment.kind, 'image');
    assert.strictEqual(inst.attachment.sourcePath, 'cmp:80');
    assert.strictEqual(inst.attachment.mime, 'image/jpeg');
    assert.strictEqual(inst.attachment.data, 'data:image/jpeg;base64,YWJj');
    assert.strictEqual(log.toasts.length, 0);
  } finally { cleanup(); }
});

test('页面：小程序进后台（onLeave）不打断正在进行的生成，页面卸载（onUnload）才停止并保存', async () => {
  ai.setMock({ stream: () => textStream(['甲', '乙', '丙'], { hangAt: 2 }) });
  const { inst } = setupPage();
  try {
    inst.setData({ input: '长文', canSend: true });
    const p = inst.onSend();
    await new Promise((r) => setTimeout(r, 150));
    inst.onLeave();
    await new Promise((r) => setTimeout(r, 30));
    assert.strictEqual(inst.data.generating, true, '进后台仍在生成');
    inst.onUnload();
    await p;
    const { storage } = require('../utils/storage');
    const msgs = storage.getMessages();
    assert.strictEqual(msgs[1].stopped, true);
    assert.strictEqual(msgs[1].content, '甲乙');
  } finally { cleanup(); }
});

test('页面：文档云函数未部署时提示部署 document-bridge', async () => {
  const { inst, log } = setupPage();
  try {
    log.cloudCall = (o) => o.fail({ errMsg: 'cloud function not found' });
    await inst.confirmParseDoc({ name: 'a.pdf', path: 'wxfile://tmp/a.pdf', size: 100 });
    assert.ok(log.toasts.some((t) => /document-bridge/.test(t) && /部署/.test(t)), JSON.stringify(log.toasts));
    assert.strictEqual(inst.attachment, null);
  } finally { cleanup(); }
});
