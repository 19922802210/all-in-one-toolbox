// 纯函数、存储与生成流程（不驱动页面）
const test = require('node:test');
const assert = require('node:assert');
const { memory, textStream } = require('./helpers');
const L = require('../pages/chat/logic');
const A = require('../pages/chat/attachments');
const i18n = require('../utils/i18n');
const markdown = require('../utils/markdown');
const base64 = require('../utils/base64');
const { estimateTokens } = require('../utils/token');
const { createUsage } = require('../services/usage');
const { createAi } = require('../services/ai');
const { MODELS, DEFAULT_MODEL, modelStatus, resolveModel } = require('../config/models');
const { STYLES, SIZES } = require('../config/image-options');

test('消息：创建、追加、替换、删除不改原数组；超 200 条丢最旧', () => {
  const a = L.createMessage('user', '你好');
  const base = [a];
  const b = L.appendMessage(base, L.createMessage('assistant', ''));
  assert.strictEqual(base.length, 1);
  assert.strictEqual(b.length, 2);
  const c = L.replaceMessage(b, b[1].id, { content: '在的' });
  assert.strictEqual(c[1].content, '在的');
  assert.strictEqual(b[1].content, '');
  assert.strictEqual(L.removeMessage(c, a.id).length, 1);
  assert.notStrictEqual(a.id, b[1].id);
  const list = Array.from({ length: 203 }, (_, i) => ({ id: 'm' + i, role: 'user', content: 'x', ts: i }));
  const r = L.trimMessages(list);
  assert.strictEqual(r.list.length, 200);
  assert.strictEqual(r.trimmed, 3);
  assert.strictEqual(r.dropped.length, 3);
  assert.strictEqual(r.list[0].id, 'm3');
  assert.strictEqual(L.trimMessages(list.slice(0, 5)).trimmed, 0);
});

test('消息：toStored 只保留持久化字段；图片字段保留；用户消息标记可剥离', () => {
  const s = L.toStored({ id: 'a', role: 'assistant', content: 'c', ts: 1, streaming: true, imageSrc: 'x', stopped: true, degraded: false });
  assert.deepStrictEqual(s, { id: 'a', role: 'assistant', content: 'c', ts: 1, stopped: true });
  const img = L.toStored({ id: 'b', role: 'assistant', kind: 'image', content: '猫', prompt: '猫', size: '1024x1024', imagePath: 'wxfile://usr/chatimg_a.png', ts: 2 });
  assert.strictEqual(img.kind, 'image');
  assert.strictEqual(img.imagePath, 'wxfile://usr/chatimg_a.png');
  assert.strictEqual(L.stripMarker('描述一下\n' + L.IMAGE_MARKER), '描述一下');
  assert.strictEqual(L.stripMarker('只有文字'), '只有文字');
  const d = L.decorateMessages([{ id: 'u1', role: 'user', content: '看这个\n' + L.IMAGE_MARKER, imagePath: 'wxfile://usr/chatimg_x.jpg', ts: 1 }]);
  assert.strictEqual(d[0].text, '看这个');
  assert.strictEqual(d[0].imageSrc, 'wxfile://usr/chatimg_x.jpg');
  assert.strictEqual(d[0].isImage, false);
});

test('重新生成：裁掉该助手回复及其后内容，取回对应提问', () => {
  const m = [
    { id: 'u1', role: 'user', content: '问1' }, { id: 'a1', role: 'assistant', content: '答1' },
    { id: 'u2', role: 'user', content: '问2' }, { id: 'a2', role: 'assistant', content: '', error: { code: 'E_NET' } }
  ];
  const r = L.trimForRegenerate(m, 'a2');
  assert.deepStrictEqual(r.kept.map((x) => x.id), ['u1', 'a1', 'u2']);
  assert.deepStrictEqual(r.history.map((x) => x.id), ['u1', 'a1']);
  assert.strictEqual(r.userText, '问2');
  assert.strictEqual(L.trimForRegenerate(m, 'u1'), null);
  assert.strictEqual(L.trimForRegenerate(m, 'nope'), null);
  assert.strictEqual(L.trimForRegenerate([{ id: 'a', role: 'assistant', content: 'x' }], 'a'), null);
});

test('发送条件与输入框高度', () => {
  assert.strictEqual(L.canSend('  \n', false), false);
  assert.strictEqual(L.canSend('你好', true), false);
  assert.strictEqual(L.canSend('你好', false), true);
  assert.strictEqual(L.inputHeight(1), 48);
  assert.strictEqual(L.inputHeight(3), 144);
  assert.strictEqual(L.inputHeight(99), 240);
  assert.strictEqual(L.inputHeight('x'), 48);
});

test('模型：4 个模型、默认 hy4-flash、显示名随语言变化、下线判断', () => {
  i18n.setLang('zh');
  assert.strictEqual(MODELS.length, 4);
  assert.strictEqual(DEFAULT_MODEL, 'hy4-flash');
  assert.strictEqual(MODELS[0].name, '混元 4 Flash');
  i18n.setLang('en');
  assert.strictEqual(MODELS[0].name, 'Hunyuan 4 Flash');
  i18n.setLang('zh');
  const before = Date.parse('2027-01-01T00:00:00+08:00');
  assert.strictEqual(modelStatus('hy4', before), 'ok');
  assert.strictEqual(modelStatus('deepseek-v4.1-flash', before), 'soon');
  assert.strictEqual(modelStatus('deepseek-v4.1-flash', Date.parse('2027-02-01T00:00:00+08:00')), 'retired');
  assert.strictEqual(modelStatus('unknown', before), 'retired');
  assert.deepStrictEqual(resolveModel('hy4', before), { model: 'hy4', replaced: false });
  assert.deepStrictEqual(resolveModel('deepseek-v4.1-flash-1017', Date.parse('2027-02-01T00:00:00+08:00')), { model: 'hy4-flash', replaced: true });
  const rows = L.modelOptions('hy4', before);
  assert.strictEqual(rows.length, 4);
  assert.strictEqual(rows.find((r) => r.id === 'hy4').selected, true);
  assert.match(rows.find((r) => r.id === 'deepseek-v4.1-flash').note, /即将下线/);
  assert.strictEqual(rows.find((r) => r.id === 'deepseek-v4.1-flash').disabled, false);
  const later = L.modelOptions('hy4', Date.parse('2027-02-01T00:00:00+08:00'));
  assert.strictEqual(later.find((r) => r.id === 'deepseek-v4.1-flash').disabled, true);
  assert.strictEqual(later.find((r) => r.id === 'deepseek-v4.1-flash-1017').note, '已下线');
});

test('主题与语言选项、快捷提问随语言变化', () => {
  i18n.setLang('zh');
  const th = L.themeOptions('dark');
  assert.deepStrictEqual(th.map((o) => o.value), ['system', 'light', 'dark']);
  assert.deepStrictEqual(th.map((o) => o.label), ['跟随系统', '浅色', '深色']);
  assert.strictEqual(th[2].selected, true);
  const la = L.langOptions('auto');
  assert.deepStrictEqual(la.map((o) => o.value), ['auto', 'zh', 'en']);
  assert.deepStrictEqual(la.map((o) => o.label), ['跟随系统', '中文', 'English']);
  assert.ok(L.suggestions().length >= 4);
  assert.strictEqual(L.suggestions()[0].label, '写周报');
  i18n.setLang('en');
  assert.deepStrictEqual(L.themeOptions('light').map((o) => o.label), ['System', 'Light', 'Dark']);
  assert.deepStrictEqual(L.langOptions('zh').map((o) => o.label), ['System', '中文', 'English']);
  assert.strictEqual(L.suggestions()[0].label, 'Weekly report');
  i18n.setLang('zh');
});

test('画图：提示词校验、风格拼接与取消、尺寸', () => {
  i18n.setLang('zh');
  assert.deepStrictEqual(L.validatePrompt('   '), { ok: false, key: 'image.errEmpty' });
  assert.strictEqual(L.validatePrompt('x'.repeat(501)).ok, false);
  assert.strictEqual(L.validatePrompt('x'.repeat(501)).key, 'image.errTooLong');
  assert.deepStrictEqual(L.validatePrompt('  一只猫  '), { ok: true, text: '一只猫' });
  assert.strictEqual(L.toggleStyle('', 'poster'), 'poster');
  assert.strictEqual(L.toggleStyle('poster', 'poster'), '');
  assert.strictEqual(L.composePrompt('一只猫', ''), '一只猫');
  assert.match(L.composePrompt('一只猫', 'poster'), /^一只猫，海报设计风格/);
  assert.strictEqual(L.clampPrompt('字'.repeat(600)).length, 500);
  assert.strictEqual(L.styleRows('water').find((s) => s.key === 'water').selected, true);
  assert.strictEqual(STYLES.length, 8);
  assert.strictEqual(SIZES.length, 5);
  assert.strictEqual(L.sizeFor('3:4'), '960x1280');
  assert.strictEqual(L.sizeFor('nope'), '1024x1024');
  assert.strictEqual(L.sizeRows('16:9').find((s) => s.ratio === '16:9').selected, true);
  i18n.setLang('en');
  assert.strictEqual(L.styleRows('')[0].name, 'Photo');
  assert.match(L.composePrompt('a cat', 'photo'), /Realistic photography/);
  i18n.setLang('zh');
});

test('错误文案：按语言包翻译并带错误码；未知错误码回退原 message', () => {
  i18n.setLang('zh');
  const e = { code: 'E_QUOTA', message: 'raw' };
  assert.match(L.errorText(e), /额度用完了/);
  assert.match(L.errorText(e), /（E_QUOTA）/);
  assert.strictEqual(L.errorText({ code: 'E_CUSTOM', message: '自定义错误' }), '自定义错误（E_CUSTOM）');
  assert.strictEqual(L.errorText(null), '');
  i18n.setLang('en');
  assert.match(L.errorText(e), /Quota is used up/);
  assert.match(L.errorText(e), /\(E_QUOTA\)/);
  assert.match(L.errorText({ code: 'E_IMAGE_TIMEOUT', message: '' }), /No image after a long wait/);
  i18n.setLang('zh');
});

test('保存相册辅助：授权拒绝、取消、域名提示', () => {
  assert.strictEqual(L.isAuthDenied('saveImageToPhotosAlbum:fail auth deny'), true);
  assert.strictEqual(L.isAuthDenied('saveImageToPhotosAlbum:fail cancel'), false);
  assert.strictEqual(L.isUserCancel('saveImageToPhotosAlbum:fail cancel'), true);
  assert.strictEqual(L.hostOf('https://img.example.com/a/b.png'), 'img.example.com');
  assert.strictEqual(L.hostOf('data:image/png;base64,xx'), '');
  i18n.setLang('zh');
  const d = L.downloadFailText('downloadFile:fail url not in domain list', 'https://img.example.com/a.png');
  assert.strictEqual(d.key, 'album.domainMissing');
  assert.strictEqual(d.params.host, 'img.example.com');
  assert.strictEqual(L.downloadFailText('downloadFile:fail timeout', 'https://x.test/a.png').key, 'album.downloadFailed');
});

test('附件：类型、大小上限、图片模型限制、内容组装', () => {
  assert.strictEqual(A.MAX_IMAGE, 2 * 1024 * 1024);
  assert.strictEqual(A.MAX_TEXT, 64 * 1024);
  assert.strictEqual(A.isText('memo.txt'), true);
  assert.strictEqual(A.isText('memo.pdf'), false);
  assert.strictEqual(A.imageMime('photo.jpg'), 'image/jpeg');
  assert.strictEqual(A.imageMime('photo.jpeg'), 'image/jpeg');
  assert.strictEqual(A.imageMime('photo.png'), 'image/png');
  assert.strictEqual(A.imageMime('photo.webp'), 'image/webp');
  assert.strictEqual(A.imageMime('photo.heic'), '');
  assert.strictEqual(A.supportsImage('hy4-flash'), true);
  assert.strictEqual(A.supportsImage('hy4'), true);
  assert.strictEqual(A.supportsImage('deepseek-v4.1-flash'), false);
  assert.strictEqual(A.utf8Length('中文a'), 7);
  assert.strictEqual(A.baseName('wxfile://tmp/a/b.jpg'), 'b.jpg');
  const text = A.compose('总结一下', { kind: 'text', name: 'a.txt', data: '正文' });
  assert.strictEqual(text.stored, '总结一下\n\n[a.txt]\n正文');
  assert.strictEqual(text.content, undefined);
  const image = A.compose('描述图片', { kind: 'image', data: 'data:image/jpeg;base64,YQ==' });
  assert.ok(A.hasImageMarker(image.stored));
  assert.ok(!image.stored.includes('base64'));
  assert.strictEqual(image.content[1].image_url.url, 'data:image/jpeg;base64,YQ==');
});

const base = { model: 'hy4-flash', systemPrompt: '你是助手', history: [], userText: '你好', rounds: 6 };

function makeAi(handlers = {}) {
  const calls = { stream: [], generate: [] };
  const model = {
    generateText: async (req) => {
      calls.generate.push(req);
      return { choices: [{ message: { content: '整段回复' } }] };
    }
  };
  if (handlers.stream !== null) {
    model.streamText = async (req) => {
      calls.stream.push(req);
      return handlers.stream(req);
    };
  }
  const wx = { cloud: { extend: { AI: { createModel: () => model } } }, getAppBaseInfo: () => ({ SDKVersion: '3.17.4' }) };
  const { storage } = memory();
  return { ai: createAi({ wx, usage: createUsage(storage) }), calls, storage };
}

test('生成：流式成功、请求带系统提示词与历史；图片问题带多模态内容', async () => {
  const { ai, calls } = makeAi({ stream: () => textStream(['你', '好']) });
  const seen = [];
  const history = [{ role: 'user', content: '旧问' }, { role: 'assistant', content: '旧答' }];
  const g = L.generateReply(Object.assign({}, base, { ai, history, onText: (d, full) => seen.push(full) }));
  const patch = await g.result;
  assert.strictEqual(patch.content, '你好');
  assert.strictEqual(patch.stopped, false);
  assert.strictEqual(patch.degraded, false);
  assert.ok(!patch.error);
  assert.strictEqual(seen[seen.length - 1], '你好');
  const sent = calls.stream[0].data;
  assert.deepStrictEqual(sent.messages.map((m) => m.role), ['system', 'user', 'assistant', 'user']);
  assert.strictEqual(sent.messages[0].content, '你是助手');

  let req;
  const img = A.compose('看图', { kind: 'image', data: 'data:image/jpeg;base64,abc' });
  const g2 = L.generateReply({
    ai: { stream: (opts) => { req = opts; return { done: Promise.resolve({ text: 'ok' }), stop() {} }; } },
    model: 'hy4', history: [], userText: img.stored, userContent: img.content
  });
  await g2.result;
  assert.strictEqual(req.messages.at(-1).content[1].image_url.url, 'data:image/jpeg;base64,abc');
});

test('生成：轮数裁剪只带最近 N 轮', async () => {
  const { ai, calls } = makeAi({ stream: () => textStream(['好']) });
  const history = [];
  for (let i = 0; i < 5; i++) history.push({ role: 'user', content: '问' + i }, { role: 'assistant', content: '答' + i });
  await L.generateReply(Object.assign({}, base, { ai, history, rounds: 2 })).result;
  assert.deepStrictEqual(calls.stream[0].data.messages.map((m) => m.content), ['你是助手', '问3', '答3', '问4', '答4', '你好']);
});

test('生成：停止保留已生成部分；没有流式接口时降级；失败归一化为错误补丁', async () => {
  const { ai } = makeAi({ stream: () => textStream(['甲', '乙', '丙'], { hangAt: 2 }) });
  let g;
  g = L.generateReply(Object.assign({}, base, { ai, onText: (d, full) => { if (full.length >= 2) g.stop(); } }));
  const patch = await g.result;
  assert.strictEqual(patch.stopped, true);
  assert.strictEqual(patch.content, '甲乙');

  const deg = makeAi({ stream: null });
  let degraded = '';
  const p2 = await L.generateReply(Object.assign({}, base, { ai: deg.ai, onDegrade: (r) => { degraded = r; } })).result;
  assert.strictEqual(p2.degraded, true);
  assert.strictEqual(p2.content, '整段回复');
  assert.strictEqual(degraded, 'no-stream');
  assert.strictEqual(deg.calls.generate.length, 1);

  const bad = makeAi({ stream: () => { throw new Error('quota exceeded'); } });
  const p3 = await L.generateReply(Object.assign({}, base, { ai: bad.ai })).result;
  assert.strictEqual(p3.content, '');
  assert.strictEqual(p3.error.code, 'E_QUOTA');
  assert.strictEqual(bad.calls.generate.length, 0);

  const mid = makeAi({ stream: () => textStream(['甲', '乙'], { failAt: 2 }) });
  const p4 = await L.generateReply(Object.assign({}, base, { ai: mid.ai })).result;
  assert.strictEqual(p4.content, '甲乙');
  assert.ok(p4.error);
});

test('生成：下线模型换成 hy4-flash 并回调', async () => {
  const { ai, calls } = makeAi({ stream: () => textStream(['好']) });
  let replaced = null;
  await L.generateReply(Object.assign({}, base, { ai, model: 'hy3', onModelReplaced: (a, b) => { replaced = [a, b]; } })).result;
  assert.deepStrictEqual(replaced, ['hy3', 'hy4-flash']);
  assert.strictEqual(calls.stream[0].data.model, 'hy4-flash');
});

test('存储：设置默认值与非法值修正、消息上限与草稿', () => {
  const { storage } = memory();
  assert.deepStrictEqual(storage.getSettings(), { v: 1, theme: 'system', lang: 'auto', model: 'hy4-flash' });
  storage.patchSettings({ theme: 'dark', lang: 'en', model: 'hy4' });
  assert.strictEqual(storage.getSettings().theme, 'dark');
  assert.strictEqual(storage.getSettings().lang, 'en');
  assert.strictEqual(storage.getSettings().model, 'hy4');
  storage.set('settings', { theme: 'neon', lang: 'xx', model: 7 });
  assert.strictEqual(storage.getSettings().theme, 'system');
  assert.strictEqual(storage.getSettings().lang, 'auto');
  assert.strictEqual(storage.getSettings().model, 'hy4-flash');
  const many = Array.from({ length: 205 }, (_, i) => ({ id: 'm' + i, role: 'user', content: 'x', ts: i }));
  const res = storage.saveMessages(many);
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.trimmed, 5);
  assert.strictEqual(storage.getMessages().length, 200);
  assert.strictEqual(storage.getMessages()[0].id, 'm5');
  assert.strictEqual(storage.clearChat().ok, true);
  assert.deepStrictEqual(storage.getMessages(), []);
  storage.setDraft('chat', '草稿');
  assert.strictEqual(storage.getDraft('chat'), '草稿');
  // 单 key 800 KB 上限：超长内容从最旧的开始丢
  const big = Array.from({ length: 12 }, (_, i) => ({ id: 'b' + i, role: 'user', content: '字'.repeat(100 * 1024), ts: i }));
  const r2 = storage.saveMessages(big);
  assert.strictEqual(r2.ok, true);
  assert.ok(r2.trimmed > 0);
  assert.ok(storage.byteSize(storage.getMessages()) <= 800 * 1024);
  assert.strictEqual(storage.getMessages()[storage.getMessages().length - 1].id, 'b11');
});

test('存储：辅助数据写失败按类 60 秒冷却提示', () => {
  const notes = [];
  let t = 1000;
  const m = memory({ notifyAux: (text, info) => notes.push([text, info.what]), now: () => t });
  m.storage.setDraft('chat', 'x'.repeat(60 * 1024));
  m.storage.setDraft('chat', 'x'.repeat(60 * 1024));
  assert.strictEqual(notes.length, 1);
  t += 61000;
  m.storage.setDraft('chat', 'x'.repeat(60 * 1024));
  assert.strictEqual(notes.length, 2);
});

test('用量：记录调用、超时与晚到结果', () => {
  const { storage } = memory();
  const usage = createUsage(storage);
  usage.record({ model: 'hy4-flash', kind: 'text', promptTokens: 10, completionTokens: 5, estimated: true });
  usage.record({ model: 'hy4-flash', kind: 'text', timedOut: true });
  usage.record({ model: 'hy-image-v3.5-preview', kind: 'image' });
  const mid = usage.summary();
  assert.strictEqual(mid.total.calls, 3);
  assert.strictEqual(mid.total.timeouts, 1);
  usage.record({ model: 'hy-image-v3.5-preview', kind: 'image', resolvedLate: true });
  const s = usage.summary();
  assert.strictEqual(s.total.calls, 3);
  assert.strictEqual(s.total.timeouts, 0, '晚到结果抵消超时计数');
  assert.strictEqual(s.total.tokens, 15);
  assert.strictEqual(s.total.estimatedCalls, 1);
  assert.strictEqual(s.total.images, 2);
});

test('工具函数：Markdown 解析、Base64、Token 估算', () => {
  const blocks = markdown.parse('# 标题\n\n- 一\n- 二\n\n```js\nconst a = 1;\n```\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n[链接](https://example.test/x)');
  assert.deepStrictEqual(blocks.map((b) => b.type), ['heading', 'list', 'code', 'table', 'paragraph']);
  assert.strictEqual(blocks[2].lang, 'js');
  assert.strictEqual(blocks[4].inline[0].t, 'link');
  assert.strictEqual(markdown.parseInline('[x](javascript:alert(1))')[0].t, 'text');
  assert.strictEqual(base64.encode('中文'), '5Lit5paH');
  assert.strictEqual(base64.decode('5Lit5paH'), '中文');
  assert.strictEqual(estimateTokens('中文abcd'), 3);
});
