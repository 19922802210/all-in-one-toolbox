// 对话内画图对话框：mock ai.image 驱动真实页面对象
const test = require('node:test');
const assert = require('node:assert');
const { setupPage, cleanup, tap, textStream } = require('./helpers');
const ai = require('../services/ai');
const { storage } = require('../utils/storage');

const PNG_DATA = 'data:image/png;base64,QUJD';
const waitFor = async (fn, ms = 500) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (fn()) return true;
    await new Promise((r) => setTimeout(r, 5));
  }
  return fn();
};

function mockImage(handler) {
  const calls = [];
  ai.setMock({
    image: async (req) => {
      calls.push(req);
      if (handler) return handler(req, calls.length);
      return { choices: [{ delta: { image: { url: PNG_DATA, width: 1024, height: 1024 } } }] };
    }
  });
  return calls;
}

const boot = () => setupPage();

test('画图对话框：打开后显示风格与尺寸；空提示词被拦；输入/风格/尺寸生效', async () => {
  const calls = mockImage();
  const { inst, log } = boot();
  try {
    inst.onOpenImage();
    assert.strictEqual(inst.data.sheet, 'image');
    assert.strictEqual(inst.data.imgStyles.length, 8);
    assert.strictEqual(inst.data.imgSizes.length, 5);
    assert.strictEqual(inst.data.imgSizes.find((s) => s.ratio === '1:1').selected, true);
    await inst.onImgGenerate();
    assert.ok(log.toasts.includes('先写一句想要的画面吧'));
    assert.strictEqual(calls.length, 0);

    tap(inst, 'onImgInput', {}, { detail: { value: '示例公司开业海报' } });
    assert.strictEqual(inst.data.imgCanGenerate, true);
    tap(inst, 'onImgPickStyle', { key: 'poster' });
    assert.strictEqual(inst.data.imgStyleKey, 'poster');
    tap(inst, 'onImgPickStyle', { key: 'poster' });
    assert.strictEqual(inst.data.imgStyleKey, '', '再点一次取消风格');
    tap(inst, 'onImgPickStyle', { key: 'poster' });
    tap(inst, 'onImgPickSize', { ratio: '3:4' });
    assert.strictEqual(inst.data.imgSizes.find((s) => s.ratio === '3:4').selected, true);
    assert.strictEqual(inst.data.imgRatio, '3:4');
    assert.strictEqual(calls.length, 0);
  } finally { cleanup(); }
});

test('画图生成成功：请求带风格词与尺寸，图片写到本机 chatimg_*.png，助手消息带图片与提示词', async () => {
  const calls = mockImage();
  const { inst, log } = boot();
  try {
    inst.onOpenImage();
    inst.onImgInput({ detail: { value: '示例公司开业海报' } });
    inst.onImgPickStyle({ currentTarget: { dataset: { key: 'poster' } } });
    inst.onImgPickSize({ currentTarget: { dataset: { ratio: '3:4' } } });
    await inst.onImgGenerate();
    assert.strictEqual(calls.length, 1);
    assert.strictEqual(calls[0].model, 'hy-image-v3.5-preview');
    assert.strictEqual(calls[0].size, '960x1280');
    assert.match(calls[0].messages[0].content[0].text, /海报设计风格/);
    assert.strictEqual(inst.data.sheet, '');
    assert.strictEqual(inst.data.imgPrompt, '');
    assert.strictEqual(inst.data.imgGenerating, false);
    assert.strictEqual(inst.data.locks.image, false);
    assert.strictEqual(inst.data.messages.length, 1);
    const m = inst.data.messages[0];
    assert.strictEqual(m.role, 'assistant');
    assert.strictEqual(m.kind, 'image');
    assert.strictEqual(m.isImage, true);
    assert.match(m.imagePath, /^wxfile:\/\/usr\/chatimg_[a-z0-9]+\.png$/);
    assert.strictEqual(m.imageSrc, m.imagePath);
    assert.match(m.content, /海报设计风格/);
    assert.strictEqual(m.imageRemote, false);
    assert.strictEqual(log.written[0].encoding, 'base64');
    assert.strictEqual(log.written[0].data, 'QUJD');
    assert.ok(log.toasts.includes('图片已生成'));
    const stored = storage.getMessages();
    assert.strictEqual(stored.length, 1);
    assert.strictEqual(stored[0].kind, 'image');
    assert.strictEqual(stored[0].imagePath, m.imagePath);
    assert.strictEqual(stored[0].size, '960x1280');
    assert.ok(!JSON.stringify(stored).includes('QUJD'), 'base64 不落盘');
  } finally { cleanup(); }
});

test('画图：生成中显示 loading 且重复点击只请求一次', async () => {
  let release;
  const calls = mockImage(() => new Promise((resolve) => { release = () => resolve({ choices: [{ delta: { image: { url: PNG_DATA } } }] }); }));
  const { inst } = boot();
  try {
    inst.onOpenImage();
    inst.onImgInput({ detail: { value: '一只猫' } });
    const p1 = inst.onImgGenerate();
    const p2 = inst.onImgGenerate();
    assert.strictEqual(inst.data.imgGenerating, true);
    assert.strictEqual(inst.data.locks.image, true);
    assert.strictEqual(calls.length, 1);
    await p2;
    release();
    await p1;
    assert.strictEqual(inst.data.imgGenerating, false);
    assert.strictEqual(inst.data.locks.image, false);
    assert.strictEqual(inst.data.messages.length, 1);
  } finally { cleanup(); }
});

test('画图进行中：发送、新对话、删除消息都被拦并提示稍候', async () => {
  let release;
  mockImage(() => new Promise((resolve) => { release = () => resolve({ choices: [{ delta: { image: { url: PNG_DATA } } }] }); }));
  const { inst, log } = boot();
  try {
    inst.onOpenImage();
    inst.onImgInput({ detail: { value: '一只猫' } });
    const p = inst.onImgGenerate();
    inst.setData({ input: '同时发文字', canSend: true });
    assert.strictEqual(inst.onSend(), undefined);
    await inst.onNewChat();
    await tap(inst, 'onDeleteMessage', { id: 'x' });
    assert.ok(log.toasts.filter((x) => /正在生成图片/.test(x)).length >= 2);
    release();
    await p;
    assert.strictEqual(inst.data.messages.length, 1);
    assert.strictEqual(inst.data.input, '同时发文字', '被拦下的文字输入还在');
  } finally { cleanup(); }
});

test('画图失败：错误按 ai-core 归一化并本地化显示；重试成功', async () => {
  let fail = true;
  const calls = mockImage(() => {
    if (fail) throw new Error('network error');
    return { choices: [{ delta: { image: { url: PNG_DATA } } }] };
  });
  const { inst } = boot();
  try {
    inst.onOpenImage();
    inst.onImgInput({ detail: { value: '一只猫' } });
    await inst.onImgGenerate();
    assert.strictEqual(calls.length, 1);
    assert.strictEqual(inst.data.imgError.code, 'E_NET');
    assert.match(inst.data.imgErrorText, /网络不通/);
    assert.match(inst.data.imgErrorText, /E_NET/);
    assert.strictEqual(inst.data.imgGenerating, false);
    assert.strictEqual(inst.data.sheet, 'image');
    assert.strictEqual(inst.data.messages.length, 0);
    fail = false;
    await inst.onImgGenerate();
    assert.strictEqual(inst.data.imgError, null);
    assert.strictEqual(inst.data.imgErrorText, '');
    assert.strictEqual(inst.data.messages.length, 1);
    assert.strictEqual(inst.data.sheet, '');
  } finally { cleanup(); }
});

test('画图超时：显示 E_IMAGE_TIMEOUT 提示；等待过久显示慢提示', async () => {
  const hangCalls = mockImage(() => new Promise(() => {}));
  const { inst, log } = boot();
  try {
    inst.imageTimeoutMs = 20;
    inst.onOpenImage();
    inst.onImgInput({ detail: { value: '慢慢画' } });
    await inst.onImgGenerate();
    assert.strictEqual(hangCalls.length, 1);
    assert.strictEqual(inst.data.imgError.code, 'E_IMAGE_TIMEOUT');
    assert.match(inst.data.imgErrorText, /等了很久还没出图/);
    assert.strictEqual(inst.data.imgGenerating, false);
    assert.strictEqual(inst.data.messages.length, 0);
    void log;
  } finally { cleanup(); }

  const slowCalls = mockImage(() => new Promise((resolve) => setTimeout(() => resolve({ choices: [{ delta: { image: { url: PNG_DATA } } }] }), 40)));
  const env2 = setupPage();
  try {
    env2.inst.imageSlowMs = 10;
    env2.inst.onOpenImage();
    env2.inst.onImgInput({ detail: { value: '慢一点' } });
    const p = env2.inst.onImgGenerate();
    await waitFor(() => env2.inst.data.imgSlow);
    assert.strictEqual(env2.inst.data.imgSlow, true);
    await p;
    assert.strictEqual(env2.inst.data.imgSlow, false);
    assert.strictEqual(env2.inst.data.messages.length, 1);
    assert.strictEqual(slowCalls.length, 1);
  } finally { cleanup(); }
});

test('画图返回远程地址：下载后复制进本机；下载失败保留远程地址并提示', async () => {
  mockImage(() => ({ choices: [{ delta: { image: { url: 'https://img.example.com/x.png' } } }] }));
  const { inst, log } = boot();
  try {
    inst.onOpenImage();
    inst.onImgInput({ detail: { value: '远程图' } });
    await inst.onImgGenerate();
    const m = inst.data.messages[0];
    assert.match(m.imagePath, /^wxfile:\/\/usr\/chatimg_[a-z0-9]+\.png$/);
    assert.ok(!m.imageUrl, '本机保存成功时不保留远程地址');
    assert.strictEqual(log.copied[0][0], 'tmp://dl.png');
    assert.strictEqual(log.copied[0][1], m.imagePath);
  } finally { cleanup(); }

  mockImage(() => ({ choices: [{ delta: { image: { url: 'https://img.example.com/x.png' } } }] }));
  const env2 = setupPage();
  try {
    env2.log.downloadErr = 'downloadFile:fail url not in domain list';
    env2.inst.onOpenImage();
    env2.inst.onImgInput({ detail: { value: '远程图' } });
    await env2.inst.onImgGenerate();
    const m = env2.inst.data.messages[0];
    assert.strictEqual(m.imagePath, '');
    assert.strictEqual(m.imageUrl, 'https://img.example.com/x.png');
    assert.strictEqual(m.imageSrc, 'https://img.example.com/x.png');
    assert.strictEqual(m.imageRemote, true);
    assert.ok(env2.log.toasts.some((t) => /临时地址/.test(t)));
  } finally { cleanup(); }
});

test('图片消息：点图预览并保存相册；重新生成替换旧图并清理旧文件；复用提示词；删除清理文件', async () => {
  let n = 0;
  const calls = mockImage(() => {
    n += 1;
    return { choices: [{ delta: { image: { url: n === 1 ? PNG_DATA : 'data:image/png;base64,QkNE' } } }] };
  });
  const { inst, log } = boot();
  try {
    inst.onOpenImage();
    inst.onImgInput({ detail: { value: '一只猫' } });
    inst.onImgPickStyle({ currentTarget: { dataset: { key: 'photo' } } });
    inst.onImgPickSize({ currentTarget: { dataset: { ratio: '16:9' } } });
    await inst.onImgGenerate();
    const first = inst.data.messages[0];
    const firstPath = first.imagePath;
    assert.strictEqual(calls[0].size, '1280x720');

    // 点图：预览 + 保存相册
    await tap(inst, 'onTapImage', { id: first.id });
    assert.strictEqual(log.preview[0].current, firstPath);
    assert.deepStrictEqual(log.album, [firstPath]);
    assert.ok(log.toasts.includes('已保存到相册'));

    // 重新生成（同一提示词与尺寸）
    await tap(inst, 'onRegenImage', { id: first.id });
    assert.strictEqual(calls.length, 2);
    assert.strictEqual(calls[1].size, '1280x720');
    assert.strictEqual(calls[1].messages[0].content[0].text, calls[0].messages[0].content[0].text);
    assert.strictEqual(inst.data.messages.length, 1);
    const second = inst.data.messages[0];
    assert.notStrictEqual(second.imagePath, firstPath);
    assert.strictEqual(second.id, first.id);
    assert.ok(log.removedFiles.includes(firstPath));
    assert.ok(log.toasts.includes('图片已重新生成'));
    assert.strictEqual(storage.getMessages()[0].imagePath, second.imagePath);

    // 复用提示词：放回画图输入框并清空风格选择
    tap(inst, 'onReusePrompt', { id: second.id });
    assert.strictEqual(inst.data.sheet, 'image');
    assert.strictEqual(inst.data.imgPrompt, second.prompt);
    assert.strictEqual(inst.data.imgStyleKey, '');
    assert.strictEqual(inst.data.imgCanGenerate, true);
    assert.ok(log.toasts.includes('已放入画图输入框'));
    inst.onCloseSheet();

    // 删除图片消息：确认后删消息并清理本机文件
    log.confirm = true;
    await tap(inst, 'onDeleteMessage', { id: second.id });
    assert.strictEqual(inst.data.messages.length, 0);
    assert.strictEqual(storage.getMessages().length, 0);
    assert.ok(log.removedFiles.includes(second.imagePath));
    assert.ok(log.toasts.includes('已删除'));
  } finally { cleanup(); }
});

test('图片重新生成：失败保留原图并提示错误；非最后一条或非图片消息忽略', async () => {
  let fail = false;
  mockImage(() => {
    if (fail) throw new Error('rate limit');
    return { choices: [{ delta: { image: { url: PNG_DATA } } }] };
  });
  ai.setMock({
    image: async () => {
      if (fail) throw new Error('rate limit');
      return { choices: [{ delta: { image: { url: PNG_DATA } } }] };
    },
    stream: (data) => textStream(['文字回复'])
  });
  const { inst, log } = boot();
  try {
    inst.onOpenImage();
    inst.onImgInput({ detail: { value: '一只猫' } });
    await inst.onImgGenerate();
    const img = inst.data.messages[0];
    const originalPath = img.imagePath;

    // 追加一条文字消息后，图片不再是最后一条，不能重新生成
    inst.setData({ input: '再问一句', canSend: true });
    await inst.onSend();
    assert.strictEqual(inst.data.messages.length, 3);
    await tap(inst, 'onRegenImage', { id: img.id });
    assert.strictEqual(log.removedFiles.length, 0);

    // 删掉后面的文字，再重新生成失败：原图保留
    log.confirm = true;
    await tap(inst, 'onDeleteMessage', { id: inst.data.messages[2].id });
    await tap(inst, 'onDeleteMessage', { id: inst.data.messages[1].id });
    fail = true;
    await tap(inst, 'onRegenImage', { id: img.id });
    assert.strictEqual(inst.data.messages[0].imagePath, originalPath);
    assert.ok(log.toasts.some((t) => /请求太频繁/.test(t) && /E_RATE/.test(t)));
    assert.strictEqual(inst.data.messages[0].imageBusy, false);
  } finally { cleanup(); }
});

test('画图对话框：提示词超长截断；关闭弹层', () => {
  const { inst } = boot();
  try {
    inst.onOpenImage();
    inst.onImgInput({ detail: { value: '字'.repeat(600) } });
    assert.strictEqual(inst.data.imgPrompt.length, 500);
    inst.onCloseSheet();
    assert.strictEqual(inst.data.sheet, '');
    assert.strictEqual(inst.data.imgPrompt.length, 500, '关闭后保留上次输入');
  } finally { cleanup(); }
});
