// 对话里直接说「画一张…」：意图识别 + 直接调生图模型并插入图片消息（Node 模拟）
const test = require('node:test');
const assert = require('node:assert');
const { setupPage, cleanup, send } = require('./helpers');
const L = require('../pages/chat/logic');
const ai = require('../services/ai');
const { storage } = require('../utils/storage');

const PNG_DATA = 'data:image/png;base64,QUJD';

test('生图意图：中英文说法命中，提问做法/提示词/功能名不命中', () => {
  ['帮我画一张橘猫', '画一只猫', '生成图片：雨后的江南小镇', '生成一张海报', '来张壁纸', '绘制一个logo', 'draw a cat', 'generate an image of a sunset', 'paint me a castle'].forEach((s) => {
    assert.strictEqual(L.detectDrawIntent(s), true, s);
  });
  ['怎么画一只猫', '如何生成图片', '帮我写一段生图提示词', '画图怎么用', '画图', 'how to draw a cat', 'write a prompt for an image', 'draw a conclusion', '帮我写一份周报', '你好', ''].forEach((s) => {
    assert.strictEqual(L.detectDrawIntent(s), false, s);
  });
});

test('页面：对话里说「生成图片」直接调生图模型并把图片消息发回对话，不走文本生成', async () => {
  const calls = { image: [], stream: [] };
  ai.setMock({
    image: async (req) => { calls.image.push(req); return { choices: [{ delta: { image: { url: PNG_DATA, width: 1024, height: 1024 } } }] }; },
    stream: () => { calls.stream.push(1); throw new Error('should not stream'); }
  });
  const { inst } = setupPage();
  try {
    await send(inst, '帮我画一张橘猫');
    assert.strictEqual(calls.image.length, 1);
    assert.strictEqual(calls.stream.length, 0);
    assert.strictEqual(inst.data.generating, false);
    assert.strictEqual(inst.data.imgGenerating, false);
    assert.strictEqual(inst.data.imgSlow, false);
    assert.strictEqual(inst.data.input, '');
    const msgs = inst.data.messages;
    assert.strictEqual(msgs.length, 2);
    assert.strictEqual(msgs[0].role, 'user');
    assert.strictEqual(msgs[0].content, '帮我画一张橘猫');
    assert.strictEqual(msgs[1].role, 'assistant');
    assert.strictEqual(msgs[1].kind, 'image');
    assert.strictEqual(msgs[1].isImage, true);
    assert.strictEqual(msgs[1].model, 'hy-image-v3.5-preview');
    assert.match(msgs[1].imagePath, /^wxfile:\/\/usr\/chatimg_[a-z0-9]+\.png$/);
    assert.match(msgs[1].content, /橘猫/);
    const stored = storage.getMessages();
    assert.strictEqual(stored.length, 2);
    assert.strictEqual(stored[1].kind, 'image');
    assert.ok(!JSON.stringify(stored).includes('QUJD'), 'base64 不落盘');
  } finally { cleanup(); }
});

test('页面：问「怎么画」或带附件时不触发生图，仍走文本对话', async () => {
  const calls = { image: [], stream: [] };
  ai.setMock({
    image: async (req) => { calls.image.push(req); return { choices: [{ delta: { image: { url: PNG_DATA } } }] }; },
    stream: () => {
      calls.stream.push(1);
      return { textStream: { [Symbol.asyncIterator]() { let done = false; return { next: async () => (done ? { done: true } : ((done = true), { value: '这样画', done: false })), return: async () => ({ done: true }) }; } } };
    }
  });
  const { inst } = setupPage();
  try {
    await send(inst, '怎么画一只猫');
    await send(inst, '帮我写一份周报');
    assert.strictEqual(calls.image.length, 0);
    assert.strictEqual(calls.stream.length, 2);

    // 带文本附件时说「画一张图」仍按附件问答发送，不直接生图
    inst.attachment = { kind: 'text', name: 'a.txt', data: '资料' };
    inst.setData({ attachmentName: '已读取：a.txt' });
    await send(inst, '基于附件画一张流程图');
    assert.strictEqual(calls.image.length, 0);
    assert.strictEqual(calls.stream.length, 3);
  } finally { cleanup(); }
});

test('页面：生图失败时把错误消息发回对话并提示，输入框已清空', async () => {
  ai.setMock({ image: async () => { throw new Error('quota exceeded'); } });
  const { inst, log } = setupPage();
  try {
    await send(inst, '画一只橘猫');
    assert.strictEqual(inst.data.imgGenerating, false);
    const msgs = inst.data.messages;
    assert.strictEqual(msgs.length, 2);
    assert.strictEqual(msgs[1].role, 'assistant');
    assert.ok(msgs[1].error);
    assert.ok(log.toasts.length >= 1);
    assert.strictEqual(storage.getMessages().length, 2);
  } finally { cleanup(); }
});
