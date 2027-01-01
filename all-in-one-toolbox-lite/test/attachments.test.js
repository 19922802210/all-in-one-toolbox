// 附件与图片缓存：图片附件、文档解析、预览保存相册、删除/新对话清理
const test = require('node:test');
const assert = require('node:assert');
const { setupPage, cleanup, tap, send, textStream, memory } = require('./helpers');
const ai = require('../services/ai');
const { storage } = require('../utils/storage');
const imageStore = require('../pages/chat/image-store');
const A = require('../pages/chat/attachments');

const reqLog = [];
const mockStream = (chunks) => (data) => { reqLog.push(data); return textStream(chunks); };
const boot = (opts) => { reqLog.length = 0; return setupPage(opts); };

test('图片附件：选择图片、读取 base64、发送给多模态模型并在本机留缩略图', async () => {
  ai.setMock({ stream: mockStream(['图片收到了']) });
  const { inst, log } = boot();
  try {
    log.actionSheetIndex = 0; // 选择图片
    log.chooseMediaFiles = [{ tempFilePath: 'wxfile://tmp/photo.jpg', size: 1024 }];
    log.readData = 'YWJj';
    await inst.onAttachment();
    assert.deepStrictEqual(log.actionSheetItems, ['选择图片', '拍照', '选择文件']);
    assert.strictEqual(inst.attachment.kind, 'image');
    assert.strictEqual(inst.attachment.mime, 'image/jpeg');
    assert.strictEqual(inst.attachment.data, 'data:image/jpeg;base64,YWJj');
    assert.strictEqual(inst.data.attachmentName, '图片已选，发送时随对话保存到本机');

    await send(inst, '描述这张图');
    const user = inst.data.messages[0];
    assert.match(user.imagePath, /^wxfile:\/\/usr\/chatimg_[a-z0-9]+\.jpg$/);
    assert.strictEqual(log.copied[0][0], 'wxfile://tmp/photo.jpg');
    assert.strictEqual(user.text, '描述这张图');
    assert.strictEqual(user.content, '描述这张图\n' + A.MARKER);
    assert.strictEqual(reqLog.length, 1);
    const lastMsg = reqLog[0].messages[reqLog[0].messages.length - 1];
    assert.strictEqual(lastMsg.content[1].image_url.url, 'data:image/jpeg;base64,YWJj');
    assert.strictEqual(reqLog[0].model, 'hy4-flash');
    assert.strictEqual(inst.data.attachmentName, '');
    const stored = storage.getMessages();
    assert.strictEqual(stored[0].imagePath, user.imagePath);
    assert.ok(!JSON.stringify(stored).includes('base64'), 'base64 不落盘');

    // 复制用户消息时不带图片标记
    tap(inst, 'onCopy', { id: user.id });
    await new Promise((r) => setImmediate(r));
    assert.strictEqual(log.clip, '描述这张图');
  } finally { cleanup(); }
});

test('图片附件：模型不支持图片时拦截并提示切换；切到混元 4 后可发', async () => {
  ai.setMock({ stream: mockStream(['好']) });
  const { inst, log } = boot();
  try {
    inst.onPickModel({ currentTarget: { dataset: { id: 'deepseek-v4.1-flash', disabled: false } } });
    assert.strictEqual(inst.data.model, 'deepseek-v4.1-flash');
    log.actionSheetIndex = 1; // 拍照
    log.chooseMediaFiles = [{ tempFilePath: 'wxfile://tmp/shot.png', size: 2048 }];
    log.readData = 'YWJj';
    await inst.onAttachment();
    assert.strictEqual(inst.attachment.mime, 'image/png');
    await send(inst, '看图');
    assert.ok(log.toasts.some((t) => /混元 4/.test(t)));
    assert.strictEqual(reqLog.length, 0);
    assert.strictEqual(inst.data.input, '看图', '被拦下时不清空输入');
    inst.onPickModel({ currentTarget: { dataset: { id: 'hy4', disabled: false } } });
    await send(inst, '看图');
    assert.strictEqual(reqLog.length, 1);
    assert.strictEqual(reqLog[0].model, 'hy4');
  } finally { cleanup(); }
});

test('图片附件：超过 2 MB、格式不支持、读取失败都给出提示', async () => {
  const { inst, log } = boot();
  try {
    await inst.prepareImage({ tempFilePath: 'wxfile://tmp/big.jpg', size: 3 * 1024 * 1024 });
    assert.ok(log.toasts.some((t) => /2 MB/.test(t)));
    await inst.prepareImage({ tempFilePath: 'wxfile://tmp/photo.heic', size: 100 });
    assert.ok(log.toasts.some((t) => /JPG/.test(t)));
    log.readError = true;
    await inst.prepareImage({ tempFilePath: 'wxfile://tmp/photo.webp', size: 100 });
    assert.ok(log.toasts.some((t) => /读取失败/.test(t)));
    assert.strictEqual(inst.attachment, null);
  } finally { cleanup(); }
});

test('图片消息：点缩略图预览并保存到相册；拒绝授权引导去设置；取消静默', async () => {
  ai.setMock({ stream: mockStream(['收到']) });
  const { inst, log } = boot();
  try {
    log.actionSheetIndex = 0;
    log.chooseMediaFiles = [{ tempFilePath: 'wxfile://tmp/photo.jpg', size: 1024 }];
    log.readData = 'YWJj';
    await inst.onAttachment();
    await send(inst, '看图');
    const user = inst.data.messages[0];
    await tap(inst, 'onTapImage', { id: user.id });
    assert.strictEqual(log.preview.length, 1);
    assert.strictEqual(log.preview[0].current, user.imagePath);
    assert.deepStrictEqual(log.preview[0].urls, [user.imagePath]);
    assert.deepStrictEqual(log.album, [user.imagePath]);
    assert.ok(log.toasts.includes('已保存到相册'));

    log.albumErr = 'saveImageToPhotosAlbum:fail auth deny';
    log.modal.length = 0;
    log.confirm = true;
    await tap(inst, 'onSaveImage', { id: user.id });
    assert.strictEqual(log.modal.length, 1);
    assert.strictEqual(log.modal[0].title, '需要相册权限');
    assert.strictEqual(log.openSetting, 1);

    log.albumErr = 'saveImageToPhotosAlbum:fail cancel';
    log.modal.length = 0;
    await tap(inst, 'onSaveImage', { id: user.id });
    assert.strictEqual(log.modal.length, 0);
    assert.ok(!log.toasts.includes('保存失败，请重试'));

    log.albumErr = 'saveImageToPhotosAlbum:fail system error';
    await tap(inst, 'onSaveImage', { id: user.id });
    assert.ok(log.toasts.includes('保存失败，请重试'));
  } finally { cleanup(); }
});

test('图片问题暂不支持重新生成，提示重新选择图片', async () => {
  ai.setMock({ stream: mockStream(['答']) });
  const { inst, log } = boot();
  try {
    inst.attachment = { kind: 'image', sourcePath: 'wxfile://tmp/p.jpg', mime: 'image/jpeg', data: 'data:image/jpeg;base64,YQ==' };
    await send(inst, '看图');
    assert.strictEqual(reqLog.length, 1);
    const last = inst.data.messages[1];
    await inst.onRegen({ currentTarget: { dataset: { id: last.id } } });
    assert.strictEqual(reqLog.length, 1);
    assert.ok(log.toasts.some((t) => /重新选择图片/.test(t)));
  } finally { cleanup(); }
});

test('删除图片消息和新对话都会清理 chatimg_* 缓存文件', async () => {
  ai.setMock({ stream: mockStream(['收到']) });
  const { inst, log } = boot();
  try {
    log.actionSheetIndex = 0;
    log.chooseMediaFiles = [{ tempFilePath: 'wxfile://tmp/photo.jpg', size: 1024 }];
    log.readData = 'YWJj';
    await inst.onAttachment();
    await send(inst, '第一张');
    const firstPath = inst.data.messages[0].imagePath;
    log.confirm = true;
    await tap(inst, 'onDeleteMessage', { id: inst.data.messages[0].id });
    assert.deepStrictEqual(log.removedFiles, [firstPath]);
    assert.strictEqual(storage.getMessages().length, 1);

    await inst.onAttachment();
    await send(inst, '第二张');
    const secondPath = inst.data.messages.find((m) => m.role === 'user').imagePath;
    assert.ok(secondPath);
    log.removedFiles.length = 0;
    await inst.onNewChat();
    assert.ok(log.removedFiles.includes(secondPath));
    assert.strictEqual(storage.getMessages().length, 0);
    assert.strictEqual(inst.data.messages.length, 0);
  } finally { cleanup(); }
});

test('文档附件：确认后上传到云开发解析、客户端删除云端文件、文字随消息保存', async () => {
  ai.setMock({ stream: mockStream(['总结好了']) });
  const { inst, log } = boot();
  try {
    log.actionSheetIndex = 2; // 选择文件
    log.chooseFiles = [{ name: 'report.docx', path: 'wxfile://tmp/report.docx', size: 4096 }];
    log.cloudCall = (o) => {
      if (o.data.action === 'prepare') o.success({ result: { cloudPath: 'document-bridge/owner/in-1.docx' } });
      else if (o.data.action === 'parse') { assert.strictEqual(o.data.fileID, 'cloud://env.bucket/document-bridge/owner/in-1.docx'); o.success({ result: { text: '文档正文内容' } }); }
      else o.fail({ errMsg: 'unexpected' });
    };
    let forwarded = 0;
    global.wx.shareFileMessage = () => { forwarded += 1; };
    await inst.onAttachment();
    assert.strictEqual(log.chooseFileType, 'file');
    await new Promise((r) => setTimeout(r, 0));
    assert.strictEqual(log.modal.length, 1);
    assert.strictEqual(log.modal[0].title, '解析文档');
    assert.match(log.modal[0].content, /云开发环境/);
    assert.strictEqual(inst.attachment.kind, 'text');
    assert.strictEqual(inst.attachment.name, 'report.docx');
    assert.strictEqual(inst.attachment.data, '文档正文内容');
    assert.strictEqual(inst.data.attachmentName, '已读取：report.docx');
    assert.deepStrictEqual(log.cloudCalls.map((c) => c.action), ['prepare', 'parse']);
    assert.deepStrictEqual(log.deletedCloud, [['cloud://env.bucket/document-bridge/owner/in-1.docx']]);
    assert.strictEqual(forwarded, 0, '不调用转发接口');
    assert.ok(log.loading.some((x) => x[0] === 'open') && log.loading.some((x) => x[0] === 'close'));

    await send(inst, '总结这份文档');
    assert.strictEqual(reqLog.length, 1);
    const sentText = reqLog[0].messages[reqLog[0].messages.length - 1].content;
    assert.match(sentText, /总结这份文档/);
    assert.match(sentText, /\[report\.docx\]/);
    assert.match(sentText, /文档正文内容/);
    const stored = storage.getMessages();
    assert.match(stored[0].content, /文档正文内容/);
  } finally { cleanup(); }
});

test('文档附件：取消确认不上传；解析失败提示；提取超过 64 KB 拒绝；未部署云函数提示', async () => {
  const { inst, log } = boot();
  try {
    log.actionSheetIndex = 2;
    log.chooseFiles = [{ name: 'a.pdf', path: 'wxfile://tmp/a.pdf', size: 100 }];
    log.confirm = false;
    await inst.onAttachment();
    await new Promise((r) => setTimeout(r, 10));
    assert.strictEqual(log.cloudCalls.length, 0);
    assert.strictEqual(inst.attachment, null);

    log.confirm = true;
    log.cloudCall = (o) => o.fail({ errMsg: 'cloud function not found' });
    await inst.confirmParseDoc({ name: 'a.pdf', path: 'wxfile://tmp/a.pdf', size: 100 });
    assert.ok(log.toasts.some((t) => /文档解析失败/.test(t)));
    assert.strictEqual(inst.attachment, null);

    log.cloudCall = (o) => {
      if (o.data.action === 'prepare') o.success({ result: { cloudPath: 'document-bridge/owner/in-1.xlsx' } });
      else o.success({ result: { text: 'x'.repeat(70 * 1024) } });
    };
    await inst.confirmParseDoc({ name: 'big.xlsx', path: 'wxfile://tmp/big.xlsx', size: 100 });
    assert.ok(log.toasts.some((t) => /64 KB/.test(t)));
    assert.strictEqual(inst.attachment, null);
    assert.strictEqual(log.deletedCloud.length >= 1, true);
  } finally { cleanup(); }
});

test('文件选择：不支持的扩展名弹说明；文本文件直接读取并限制 64 KB 与 UTF-8', async () => {
  const { inst, log } = boot();
  try {
    log.actionSheetIndex = 2;
    log.chooseFiles = [{ name: 'photo.zip', path: 'wxfile://tmp/photo.zip', size: 10 }];
    await inst.onAttachment();
    assert.strictEqual(log.modal[0].title, '选择文件');
    assert.match(log.modal[0].content, /PDF、DOCX、XLSX/);

    log.chooseFiles = [{ name: 'note.txt', path: 'wxfile://tmp/note.txt', size: 10 }];
    log.readData = '你好，文本';
    await inst.onAttachment();
    assert.strictEqual(inst.attachment.kind, 'text');
    assert.strictEqual(inst.attachment.data, '你好，文本');

    log.chooseFiles = [{ name: 'big.txt', path: 'wxfile://tmp/big.txt', size: 70 * 1024 }];
    await inst.onAttachment();
    assert.ok(log.toasts.some((t) => /64 KB/.test(t)));

    log.chooseFiles = [{ name: 'bad.txt', path: 'wxfile://tmp/bad.txt', size: 10 }];
    log.readData = 'abc\ufffd';
    await inst.onAttachment();
    assert.ok(log.toasts.some((t) => /UTF-8/.test(t)));
  } finally { cleanup(); }
});

test('远程图片消息：先下载再存相册；域名不合法提示具体域名', async () => {
  const seed = new Map();
  seed.set('lite:chat', JSON.stringify([
    { id: 'img1', role: 'assistant', kind: 'image', content: '猫', prompt: '猫', size: '1024x1024', imageUrl: 'https://img.example.com/cat.png', ts: 1 }
  ]));
  const { inst, log } = boot({ seed: Object.fromEntries(seed) });
  try {
    const m = inst.data.messages[0];
    assert.strictEqual(m.imageSrc, 'https://img.example.com/cat.png');
    assert.strictEqual(m.imageRemote, true);
    await tap(inst, 'onSaveImage', { id: 'img1' });
    assert.deepStrictEqual(log.album, ['tmp://dl.png']);

    log.album.length = 0;
    log.downloadErr = 'downloadFile:fail url not in domain list';
    await tap(inst, 'onSaveImage', { id: 'img1' });
    assert.ok(log.toasts.some((t) => t.includes('img.example.com')));
    assert.strictEqual(log.album.length, 0);
  } finally { cleanup(); }
});

test('image-store：只管理 USER_DATA_PATH/chatimg_*；data URL 写文件；下载失败返回原因；失败清理下次重试', async () => {
  const files = new Map();
  let unlinkCalls = 0;
  let unlinkFail = false;
  const w = {
    env: { USER_DATA_PATH: 'wxfile://usr' },
    getFileSystemManager: () => ({
      writeFile: (o) => { files.set(o.filePath, o.data); o.success(); },
      copyFile: (o) => { files.set(o.destPath, files.get(o.srcPath) || 'x'); o.success(); },
      unlink: (o) => { unlinkCalls += 1; if (unlinkFail) o.fail(); else o.success(); }
    })
  };
  assert.strictEqual(imageStore.owned(w, 'wxfile://usr/chatimg_abc123.png'), true);
  assert.strictEqual(imageStore.owned(w, 'wxfile://usr/chatimg_abc.jpg'), true);
  assert.strictEqual(imageStore.owned(w, 'wxfile://tmp/photo.jpg'), false);
  assert.strictEqual(imageStore.owned(w, 'wxfile://usr/other.png'), false);
  assert.strictEqual(imageStore.owned(w, 'wxfile://usr/chatimg_a.jpg/../other.jpg'), false);
  assert.strictEqual(await imageStore.remove(w, 'wxfile://tmp/photo.jpg'), false);
  assert.strictEqual(await imageStore.remove(w, 'wxfile://usr/other.jpg'), false);

  const saved = await imageStore.saveGenerated(w, 'data:image/png;base64,QUJD');
  assert.match(saved.path, /^wxfile:\/\/usr\/chatimg_[a-z0-9]+\.png$/);
  assert.strictEqual(saved.persisted, true);
  assert.strictEqual(files.get(saved.path), 'QUJD');

  const bad = await imageStore.saveGenerated(w, 'blob:something');
  assert.strictEqual(bad.persisted, false);
  assert.strictEqual(bad.reason, 'format');

  const wDownload = {
    env: { USER_DATA_PATH: 'wxfile://usr' },
    downloadFile: (o) => o.fail({ errMsg: 'downloadFile:fail url not in domain list' }),
    getFileSystemManager: () => ({ copyFile: () => {} })
  };
  const domain = await imageStore.saveGenerated(wDownload, 'https://img.example.com/x.png');
  assert.strictEqual(domain.persisted, false);
  assert.strictEqual(domain.reason, 'domain');
  assert.strictEqual(domain.remoteUrl, 'https://img.example.com/x.png');

  const { storage: memStorage } = memory();
  const p = 'wxfile://usr/chatimg_123.jpg';
  unlinkFail = true;
  const c1 = await imageStore.cleanup(w, memStorage, [p]);
  assert.deepStrictEqual(c1.failed, [p]);
  assert.deepStrictEqual(memStorage.get('chat-image-cleanup', []), [p]);
  unlinkFail = false;
  const c2 = await imageStore.cleanup(w, memStorage);
  assert.deepStrictEqual(c2.failed, []);
  assert.deepStrictEqual(memStorage.get('chat-image-cleanup', []), []);
  assert.strictEqual(unlinkCalls, 2);
});
