// 对话主流程：假 wx + 真实页面对象（Node 模拟，不是真机）
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { setupPage, cleanup, tap, send, textStream } = require('./helpers');
const ai = require('../services/ai');
const { storage } = require('../utils/storage');

const reqLog = [];
const mockStream = (chunks, opts) => (data) => {
  reqLog.push(data);
  return typeof chunks === 'function' ? chunks(data) : textStream(chunks, opts);
};

const boot = (opts) => {
  reqLog.length = 0;
  return setupPage(opts);
};

const waitFor = async (fn, ms = 800) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (fn()) return true;
    await new Promise((r) => setTimeout(r, 5));
  }
  return fn();
};

test('页面：首次进入为空状态，有快捷提问，默认模型显示中文名', () => {
  const { inst } = boot();
  try {
    assert.strictEqual(inst.data.state, 'empty');
    assert.ok(inst.data.suggestions.length >= 4);
    assert.strictEqual(inst.data.model, 'hy4-flash');
    assert.strictEqual(inst.data.modelName, '混元 4 Flash');
    assert.strictEqual(inst.data.generating, false);
    assert.strictEqual(inst.data.messages.length, 0);
  } finally { cleanup(); }
});

test('页面：发送后流式落库，请求带系统提示词，输入与草稿清空', async () => {
  ai.setMock({ stream: mockStream(['你', '好呀']) });
  const { inst, log } = boot();
  try {
    await send(inst, '  帮我写周报  ');
    assert.strictEqual(inst.data.state, 'ready');
    assert.deepStrictEqual(inst.data.messages.map((m) => [m.role, m.content]), [['user', '帮我写周报'], ['assistant', '你好呀']]);
    assert.strictEqual(inst.data.generating, false);
    assert.strictEqual(inst.data.input, '');
    assert.strictEqual(reqLog.length, 1);
    assert.strictEqual(reqLog[0].messages[0].role, 'system');
    assert.deepStrictEqual(reqLog[0].messages.slice(1).map((m) => m.content), ['帮我写周报']);
    assert.strictEqual(reqLog[0].model, 'hy4-flash');
    const stored = storage.getMessages();
    assert.strictEqual(stored.length, 2);
    assert.strictEqual(stored[1].content, '你好呀');
    assert.ok(!storage.getDraft('chat'));
    assert.ok(!log.toasts.length);
  } finally { cleanup(); }
});

test('页面：空输入忽略；生成中重复点发送只请求一次（$lock）', async () => {
  let release;
  ai.setMock({ stream: (data) => { reqLog.push(data); return textStream(['好']); } });
  const { inst } = boot();
  try {
    await send(inst, '   ');
    assert.strictEqual(reqLog.length, 0);
    inst.setData({ input: '你好', canSend: true });
    const p1 = inst.onSend();
    const p2 = inst.onSend();
    inst.onSend();
    await Promise.all([p1, p2]);
    assert.strictEqual(reqLog.length, 1);
    void release;
  } finally { cleanup(); }
});

test('页面：点停止保留已生成内容并标记已停止', async () => {
  ai.setMock({ stream: mockStream(['甲', '乙', '丙'], { hangAt: 2 }) });
  const { inst } = boot();
  try {
    inst.setData({ input: '写点什么', canSend: true });
    const p = inst.onSend();
    await waitFor(() => inst.data.messages.length >= 2);
    await new Promise((r) => setTimeout(r, 120));
    assert.strictEqual(inst.data.generating, true);
    inst.onStop();
    await p;
    const last = inst.data.messages[1];
    assert.strictEqual(last.stopped, true);
    assert.strictEqual(last.content, '甲乙');
    assert.strictEqual(inst.data.generating, false);
  } finally { cleanup(); }
});

test('页面：失败显示本地化错误并可重试，重试后替换错误回复', async () => {
  let n = 0;
  ai.setMock({ stream: (data) => { reqLog.push(data); n += 1; if (n === 1) throw new Error('quota exceeded'); return textStream(['好了']); } });
  const { inst, log } = boot();
  try {
    await send(inst, '你好');
    let last = inst.data.messages[1];
    assert.strictEqual(last.error.code, 'E_QUOTA');
    assert.match(last.errText, /额度用完了/);
    assert.match(last.errText, /E_QUOTA/);
    await inst.onRegen({ currentTarget: { dataset: { id: last.id } } });
    assert.strictEqual(inst.data.messages.length, 2);
    last = inst.data.messages[1];
    assert.strictEqual(last.content, '好了');
    assert.ok(!last.error);
    assert.strictEqual(reqLog.length, 2);
    assert.ok(!log.toasts.some((t) => /quota/.test(t)));
  } finally { cleanup(); }
});

test('页面：重新生成只对最后一条助手回复有效', async () => {
  ai.setMock({ stream: mockStream(['答']) });
  const { inst } = boot();
  try {
    await send(inst, '问一');
    await send(inst, '问二');
    assert.strictEqual(inst.data.messages.length, 4);
    const first = inst.data.messages[1];
    await inst.onRegen({ currentTarget: { dataset: { id: first.id } } });
    assert.strictEqual(reqLog.length, 2);
    await inst.onRegen({ currentTarget: { dataset: { id: inst.data.messages[3].id } } });
    assert.strictEqual(reqLog.length, 3);
    assert.strictEqual(inst.data.messages.length, 4);
    assert.strictEqual(inst.data.messages[2].content, '问二');
  } finally { cleanup(); }
});

test('页面：流式接口缺失时降级，气泡带降级标记', async () => {
  ai.setMock({ stream: null, chat: () => ({ choices: [{ message: { content: '整段' } }] }) });
  const { inst } = boot();
  try {
    await send(inst, '你好');
    const last = inst.data.messages[1];
    assert.strictEqual(last.degraded, true);
    assert.strictEqual(last.content, '整段');
  } finally { cleanup(); }
});

test('页面：首块之后长时间无新内容，保留已收到部分并标记已中断', async () => {
  ai.setMock({ stream: mockStream(['甲', '乙'], { hangAt: 2 }) });
  const { inst } = boot();
  try {
    inst.streamIdleMs = 60;
    await send(inst, '写点什么');
    const last = inst.data.messages[1];
    assert.strictEqual(last.content, '甲乙');
    assert.strictEqual(last.interrupted, true);
    assert.strictEqual(last.error.code, 'E_IDLE');
    assert.strictEqual(inst.data.generating, false);
    assert.strictEqual(storage.getMessages()[1].interrupted, true);
  } finally { cleanup(); }
});

test('页面：设置里是已下线模型时换成 hy4-flash 并提示', async () => {
  ai.setMock({ stream: mockStream(['好']) });
  const { inst, log, store } = boot();
  try {
    // 在页面初始化前写入一个已下线模型
    cleanup();
    store.set('lite:settings', JSON.stringify({ v: 1, theme: 'system', lang: 'auto', model: 'hy3' }));
    const env = setupPage({ seed: Object.fromEntries(store) });
    ai.setMock({ stream: mockStream(['好']) });
    await send(env.inst, '你好');
    assert.strictEqual(reqLog[0].model, 'hy4-flash');
    assert.ok(env.log.toasts.some((t) => /已下线/.test(t)));
    assert.strictEqual(env.inst.data.model, 'hy4-flash');
    assert.strictEqual(storage.getSettings().model, 'hy4-flash');
    void inst; void log;
  } finally { cleanup(); }
});

test('页面：离开时停止生成并保存已出内容', async () => {
  ai.setMock({ stream: mockStream(['甲', '乙', '丙'], { hangAt: 2 }) });
  const { inst } = boot();
  try {
    inst.setData({ input: '长文', canSend: true });
    const p = inst.onSend();
    await new Promise((r) => setTimeout(r, 150));
    inst.onUnload();
    await p;
    const msgs = storage.getMessages();
    assert.strictEqual(msgs.length, 2);
    assert.strictEqual(msgs[1].stopped, true);
    assert.strictEqual(msgs[1].content, '甲乙');
  } finally { cleanup(); }
});

test('页面：输入草稿落盘，重新进入页面恢复', async () => {
  const env = boot();
  env.inst.onInput({ detail: { value: '没写完的问题' } });
  env.inst.onLeave();
  const seed = Object.fromEntries(env.store);
  cleanup();
  const env2 = setupPage({ seed });
  try {
    assert.strictEqual(env2.inst.data.input, '没写完的问题');
    assert.strictEqual(env2.inst.data.canSend, true);
  } finally { cleanup(); }
});

test('页面：快捷提问填入输入框，已有内容时换行追加；表情追加与超长拦截', () => {
  const { inst, log } = boot();
  try {
    inst.onSuggestion({ currentTarget: { dataset: { id: 'weekly' } } });
    assert.match(inst.data.input, /周报/);
    inst.onSuggestion({ currentTarget: { dataset: { id: 'translate' } } });
    assert.match(inst.data.input, /周报[\s\S]*\n[\s\S]*翻译/);
    inst.onToggleEmoji();
    assert.strictEqual(inst.data.emojiOpen, true);
    inst.setInput('', false);
    inst.onPickEmoji({ currentTarget: { dataset: { emoji: inst.data.emojis[0] } } });
    assert.strictEqual(inst.data.input, inst.data.emojis[0]);
    inst.setInput('a'.repeat(4000), false);
    inst.onPickEmoji({ currentTarget: { dataset: { emoji: inst.data.emojis[0] } } });
    assert.strictEqual(inst.data.input.length, 4000);
    assert.ok(log.toasts.some((t) => /4000/.test(t)));
    inst.onLineChange({ detail: { lineCount: 3 } });
    assert.strictEqual(inst.data.inputH, 144);
  } finally { cleanup(); }
});

test('页面：复制回复、长按菜单复制/删除消息', async () => {
  ai.setMock({ stream: mockStream(['回复内容']) });
  const { inst, log } = boot();
  try {
    await send(inst, '我的提问');
    const [u, a] = inst.data.messages;
    tap(inst, 'onCopy', { id: a.id });
    await new Promise((r) => setImmediate(r));
    assert.strictEqual(log.clip, '回复内容');
    log.menuKey = 'copy';
    await inst.onLongPress({ currentTarget: { dataset: { id: u.id } } });
    assert.strictEqual(log.clip, '我的提问');
    assert.strictEqual(log.menuOpened.title, '消息操作');
    log.menuKey = 'delete';
    await inst.onLongPress({ currentTarget: { dataset: { id: a.id } } });
    assert.strictEqual(inst.data.messages.length, 1);
    assert.strictEqual(storage.getMessages().length, 1);
    assert.ok(log.toasts.includes('已删除'));
  } finally { cleanup(); }
});

test('页面：删除消息需确认；取消不删；生成中不允许删', async () => {
  ai.setMock({ stream: mockStream(['答']) });
  const { inst, log } = boot();
  try {
    await send(inst, '问');
    const id = inst.data.messages[0].id;
    log.confirm = false;
    await tap(inst, 'onDeleteMessage', { id });
    assert.strictEqual(inst.data.messages.length, 2);
    log.confirm = true;
    await tap(inst, 'onDeleteMessage', { id });
    assert.strictEqual(inst.data.messages.length, 1);
    assert.strictEqual(inst.data.messages[0].role, 'assistant');
    // 生成中删除被拦
    inst.setData({ generating: true });
    await tap(inst, 'onDeleteMessage', { id: inst.data.messages[0].id });
    assert.strictEqual(inst.data.messages.length, 1);
    assert.ok(log.toasts.some((t) => /正在生成/.test(t)));
  } finally { cleanup(); }
});

test('页面：新对话确认后清空消息与草稿；取消保留；空对话提示；生成中拦截', async () => {
  ai.setMock({ stream: mockStream(['答']) });
  const { inst, log } = boot();
  try {
    await send(inst, '第一句');
    inst.onInput({ detail: { value: '草稿' } });
    log.confirm = false;
    await inst.onNewChat();
    assert.strictEqual(inst.data.messages.length, 2);
    log.confirm = true;
    await inst.onNewChat();
    assert.strictEqual(inst.data.messages.length, 0);
    assert.strictEqual(inst.data.state, 'empty');
    assert.strictEqual(storage.getMessages().length, 0);
    assert.strictEqual(inst.data.input, '');
    assert.ok(!storage.getDraft('chat'));
    assert.ok(log.toasts.includes('已开始新对话'));
    log.confirm = true;
    await inst.onNewChat();
    assert.ok(log.toasts.includes('当前没有对话内容'));
    inst.setData({ generating: true });
    await inst.onNewChat();
    assert.ok(log.toasts.some((t) => /正在生成/.test(t)));
  } finally { cleanup(); }
});

test('页面：模型选择写入设置；已下线模型不可选；名称随语言变化', () => {
  const { inst, log } = boot();
  try {
    inst.onOpenModel();
    assert.strictEqual(inst.data.sheet, 'model');
    assert.strictEqual(inst.data.models.length, 4);
    inst.onPickModel({ currentTarget: { dataset: { id: 'hy4', disabled: false } } });
    assert.strictEqual(inst.data.model, 'hy4');
    assert.strictEqual(inst.data.modelName, '混元 4');
    assert.strictEqual(storage.getSettings().model, 'hy4');
    assert.strictEqual(inst.data.sheet, '');
    inst.onPickModel({ currentTarget: { dataset: { id: 'deepseek-v4.1-flash', disabled: true } } });
    assert.strictEqual(storage.getSettings().model, 'hy4');
    assert.ok(log.toasts.some((t) => /已下线/.test(t)));
    inst.onCloseSheet();
    assert.strictEqual(inst.data.sheet, '');
  } finally { cleanup(); }
});

test('页面：存储写满时保存消息给出明确提示，不发请求也不留半截消息', async () => {
  ai.setMock({ stream: mockStream(['好']) });
  const { inst, log } = boot();
  try {
    await send(inst, '先发一句');
    assert.strictEqual(reqLog.length, 1);
    const real = global.wx.setStorageSync;
    global.wx.setStorageSync = (k, v) => { if (k === 'lite:chat') throw new Error('exceed storage max size'); return real(k, v); };
    await send(inst, '再来一句');
    assert.ok(log.toasts.some((t) => /存储空间不足/.test(t)));
    assert.strictEqual(inst.data.messages.length, 2);
    assert.strictEqual(inst.data.messages[1].content, '好');
    assert.strictEqual(reqLog.length, 1, '用户消息没保存成功就不发请求');
    assert.strictEqual(inst.data.generating, false);
    assert.strictEqual(inst.data.locks.send, false);
    global.wx.setStorageSync = real;
  } finally { cleanup(); }
});

test('页面：消息超过 200 条时丢弃最旧的并提示', async () => {
  ai.setMock({ stream: mockStream(['好']) });
  const { inst, log, store } = boot();
  try {
    cleanup();
    const seed = new Map();
    const old = Array.from({ length: 200 }, (_, i) => ({ id: 'm' + i, role: i % 2 ? 'assistant' : 'user', content: '旧' + i, ts: i }));
    seed.set('lite:chat', JSON.stringify(old));
    const env = setupPage({ seed: Object.fromEntries(seed) });
    ai.setMock({ stream: mockStream(['好']) });
    await send(env.inst, '新问题');
    assert.ok(env.log.toasts.some((t) => /200/.test(t)));
    assert.strictEqual(storage.getMessages().length, 200);
    assert.strictEqual(env.inst.data.messages.length, 200);
    assert.strictEqual(env.inst.data.messages[199].content, '好');
    void inst; void log; void store;
  } finally { cleanup(); }
});

test('WXML：每个 bind/catch 都有对应方法，wx:for 都有 wx:key，组件已注册，无外链图片', () => {
  const dir = path.join(__dirname, '..', 'pages', 'chat');
  const wxml = fs.readFileSync(path.join(dir, 'index.wxml'), 'utf8');
  const js = fs.readFileSync(path.join(dir, 'index.js'), 'utf8');
  const json = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
  const names = new Set([...wxml.matchAll(/\s(?:bind|catch)[a-z:]*="(\w+)"/g)].map((m) => m[1]));
  assert.ok(names.size >= 15);
  names.forEach((n) => assert.match(js, new RegExp(`\\b${n}\\s*\\(`), `缺少方法 ${n}`));
  const loops = [...wxml.matchAll(/<[^>]*wx:for=[^>]*>/g)].map((m) => m[0]);
  assert.ok(loops.length >= 8);
  loops.forEach((tag) => assert.match(tag, /wx:key/, 'wx:for 缺 wx:key'));
  assert.match(wxml, /class="page \{\{themeClass\}\}"/);
  ['aio-toast', 'aio-menu', 'aio-loading'].forEach((t) => assert.match(wxml, new RegExp(`<${t} id="${t}"`)));
  [...new Set([...wxml.matchAll(/<(aio-[a-z]+)\b/g)].map((m) => m[1]))].forEach((t) => assert.ok(json.usingComponents[t], `未注册组件 ${t}`));
  assert.ok(!/https?:\/\//.test(wxml));
  assert.ok(!/https?:\/\//.test(fs.readFileSync(path.join(dir, 'index.wxss'), 'utf8')));
  assert.strictEqual(fs.readFileSync(path.join(dir, 'index.json'), 'utf8').includes('navigationBarTitleText'), true);
});
