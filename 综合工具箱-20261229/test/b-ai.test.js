const test = require('node:test');
const assert = require('node:assert');
const { memory } = require('./helpers');
const { createUsage } = require('../services/usage');
const { createAi } = require('../services/ai');
const core = require('../services/ai-core');
const { modelStatus, resolveModel } = require('../config/models');

// 构造一个带假 wx 的 ai；handlers 决定 SDK 行为
function make(handlers = {}, extra = {}) {
  const { storage } = memory();
  const usage = createUsage(storage);
  const calls = { generate: [], stream: [] };
  const model = {
    generateText: async (req) => {
      calls.generate.push(req);
      return handlers.generate ? handlers.generate(req) : { choices: [{ message: { content: '你好' } }], usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 } };
    }
  };
  if (handlers.stream !== null) {
    model.streamText = async (req) => {
      calls.stream.push(req);
      return handlers.stream(req);
    };
  }
  const wx = {
    cloud: { extend: { AI: { createModel: () => model } } },
    getAppBaseInfo: () => ({ SDKVersion: '3.17.4' })
  };
  const ai = createAi(Object.assign({ wx, usage }, extra));
  return { ai, usage, calls };
}

// 生成一个按块吐文本的异步迭代器
const textStream = (chunks, opts = {}) => ({
  textStream: {
    [Symbol.asyncIterator]() {
      let i = 0;
      return {
        next: async () => {
          if (opts.hang && i === opts.hangAt) return new Promise(() => {});
          if (opts.failAt === i) throw new Error('boom');
          return i < chunks.length ? { value: chunks[i++], done: false } : { done: true };
        },
        return: async () => { if (opts.onReturn) opts.onReturn(); return { done: true }; }
      };
    }
  }
});
const msgs = [{ role: 'user', content: '你好' }];

test('chat：成功、用量、温度参数去掉重试', async () => {
  let n = 0;
  const { ai, usage, calls } = make({
    generate: async () => {
      if (++n === 1) throw { statusCode: 400, message: 'invalid temperature' };
      return { choices: [{ message: { content: 'ok' } }] };
    }
  });
  const r = await ai.chat({ model: 'hy4-flash', messages: msgs, temperature: 0.7 });
  assert.strictEqual(r.text, 'ok');
  assert.strictEqual(calls.generate[0].temperature, 0.7);
  assert.strictEqual(calls.generate[1].temperature, undefined);
  assert.strictEqual(usage.summary().total.calls, 1);
  await ai.chat({ model: 'hy4-flash', messages: msgs, temperature: 0.7 });
  assert.strictEqual(calls.generate[2].temperature, undefined, '本次启动不再带温度');
});

test('chat：真实用量优先于估算', async () => {
  const { ai } = make();
  const r = await ai.chat({ model: 'hy4', messages: msgs });
  assert.deepStrictEqual([r.usage.totalTokens, r.usage.estimated], [5, false]);
});

test('stream：成功并按块回调、用量为估算', async () => {
  const { ai, usage } = make({ stream: () => textStream(['你', '好', '啊']) });
  const seen = [];
  const t = ai.stream({ model: 'hy4-flash', messages: msgs, onText: (d, full) => seen.push(full) });
  const r = await t.done;
  assert.strictEqual(r.text, '你好啊');
  assert.deepStrictEqual([r.stopped, r.degraded, r.usage.estimated], [false, false, true]);
  assert.strictEqual(seen[seen.length - 1], '你好啊');
  assert.strictEqual(usage.summary().total.calls, 1);
});

test('stream：停止后保留已生成文本并调用 iterator.return', async () => {
  let returned = false;
  const { ai } = make({ stream: () => textStream(['甲', '乙'], { hang: true, hangAt: 2, onReturn: () => { returned = true; } }) });
  let t;
  t = ai.stream({ model: 'hy4-flash', messages: msgs, onText: (d, full) => { if (full === '甲乙') t.stop(); } });
  const r = await t.done;
  assert.deepStrictEqual([r.text, r.stopped], ['甲乙', true]);
  assert.ok(returned);
});

test('stream：没有 streamText 时降级为 chat 并标记 degraded', async () => {
  const { ai, calls } = make({ stream: null });
  let reason = '';
  const r = await ai.stream({ model: 'hy4-flash', messages: msgs, onDegrade: (x) => { reason = x; } }).done;
  assert.deepStrictEqual([r.degraded, r.text, reason], [true, '你好', 'no-stream']);
  assert.strictEqual(calls.generate.length, 1);
});

test('stream：请求已发出但没有 textStream 时报 E_STREAM_SHAPE，不再调 chat（避免重复计费）', async () => {
  const { ai, calls } = make({ stream: () => ({}) });
  let degraded = '';
  await assert.rejects(ai.stream({ model: 'hy4-flash', messages: msgs, onDegrade: (x) => { degraded = x; } }).done, (e) => e.code === 'E_STREAM_SHAPE' && e.retryable === true);
  assert.strictEqual(calls.stream.length, 1);
  assert.strictEqual(calls.generate.length, 0, '已发出的请求不能再用 chat 重发');
  assert.strictEqual(degraded, '');
});

test('stream：textStream 不可迭代（普通对象）同样不重发', async () => {
  const { ai, calls } = make({ stream: () => ({ textStream: { next: async () => ({ done: true }) } }) });
  await assert.rejects(ai.stream({ model: 'hy4-flash', messages: msgs }).done, (e) => e.code === 'E_STREAM_SHAPE');
  assert.strictEqual(calls.generate.length, 0);
});

test('stream：mock.stream 为 null 视为请求前就确定没有流式接口，才降级', async () => {
  const { ai } = make();
  ai.setMock({ stream: null, chat: () => ({ choices: [{ message: { content: '整段' } }] }) });
  const r = await ai.stream({ model: 'hy4-flash', messages: msgs }).done;
  assert.deepStrictEqual([r.degraded, r.text], [true, '整段']);
});

test('stream：首块之后空闲超时，保留已收到内容并标记 interrupted、记一次用量', async () => {
  let returned = false;
  const { ai, usage } = make({ stream: () => textStream(['甲', '乙'], { hang: true, hangAt: 2, onReturn: () => { returned = true; } }) });
  const t0 = Date.now();
  const r = await ai.stream({ model: 'hy4-flash', messages: msgs, idleMs: 40 }).done;
  assert.ok(Date.now() - t0 < 2000);
  assert.strictEqual(r.text, '甲乙');
  assert.strictEqual(r.interrupted, true);
  assert.strictEqual(r.stopped, false);
  assert.strictEqual(r.error.code, 'E_IDLE');
  assert.ok(returned, '超时后关闭迭代器');
  assert.strictEqual(usage.summary().total.calls, 1);
});

test('stream：块间间隔小于 idleMs 不会误判中断；停止时清掉空闲计时器', async () => {
  const slowStream = () => ({
    textStream: {
      [Symbol.asyncIterator]() {
        let i = 0;
        return { next: () => new Promise((res) => setTimeout(() => res(i < 3 ? { value: String(i++), done: false } : { done: true }), 15)) };
      }
    }
  });
  const { ai } = make({ stream: slowStream });
  const r = await ai.stream({ model: 'hy4-flash', messages: msgs, idleMs: 200 }).done;
  assert.deepStrictEqual([r.text, r.interrupted, r.error], ['012', false, undefined]);

  const timers = new Set();
  const b = make({ stream: () => textStream(['甲'], { hang: true, hangAt: 1 }) }, {
    setTimeout: (fn, ms) => { const h = setTimeout(() => { timers.delete(h); fn(); }, ms); timers.add(h); return h; },
    clearTimeout: (h) => { clearTimeout(h); timers.delete(h); }
  });
  let task;
  task = b.ai.stream({ model: 'hy4-flash', messages: msgs, idleMs: 60000, timeoutMs: 60000, onText: () => task.stop() });
  const r2 = await task.done;
  assert.strictEqual(r2.stopped, true);
  await new Promise((res) => setTimeout(res, 120));
  assert.strictEqual(timers.size, 0, '停止后不留空闲计时器');
});

test('stream/chat：发出后客户端超时记一次「超时」调用，不计 Token', async () => {
  const a = make({ stream: () => new Promise(() => {}) });
  await assert.rejects(a.ai.stream({ model: 'hy4-flash', messages: msgs, timeoutMs: 20 }).done, (e) => e.code === 'E_TIMEOUT');
  const s = a.usage.summary().total;
  assert.deepStrictEqual([s.calls, s.timeouts, s.tokens], [1, 1, 0]);
  const b = make({ generate: () => new Promise(() => {}) });
  await assert.rejects(b.ai.chat({ model: 'hy4-flash', messages: msgs, timeoutMs: 20 }), (e) => e.code === 'E_TIMEOUT');
  assert.strictEqual(b.usage.summary().total.timeouts, 1);
});

test('stream：首包超时只报 E_TIMEOUT，不降级、不重发', async () => {
  const { ai, calls } = make({ stream: () => new Promise(() => {}) });
  await assert.rejects(ai.stream({ model: 'hy4-flash', messages: msgs, timeoutMs: 30 }).done, (e) => e.code === 'E_TIMEOUT');
  assert.strictEqual(calls.generate.length, 0);
  assert.strictEqual(calls.stream.length, 1);
});

test('stream：额度错误原样抛出，不降级', async () => {
  const { ai, calls } = make({ stream: () => { throw new Error('quota exceeded'); } });
  await assert.rejects(ai.stream({ model: 'hy4-flash', messages: msgs }).done, (e) => e.code === 'E_QUOTA');
  assert.strictEqual(calls.generate.length, 0);
});

test('stream：流结束没有文本报 E_EMPTY', async () => {
  const { ai } = make({ stream: () => textStream([]) });
  await assert.rejects(ai.stream({ model: 'hy4-flash', messages: msgs }).done, (e) => e.code === 'E_EMPTY');
});

test('stream：中途失败保留已有文本，不重发', async () => {
  const { ai, calls } = make({ stream: () => textStream(['甲', '乙'], { failAt: 2 }) });
  const r = await ai.stream({ model: 'hy4-flash', messages: msgs }).done;
  assert.strictEqual(r.text, '甲乙');
  assert.ok(r.error);
  assert.strictEqual(calls.stream.length, 1);
  assert.strictEqual(calls.generate.length, 0);
});

test('stream：温度被拒绝时去参重试一次', async () => {
  let n = 0;
  const { ai, calls } = make({ stream: () => { if (++n === 1) throw { statusCode: 400, message: 'temperature not support' }; return textStream(['好']); } });
  const r = await ai.stream({ model: 'hy4-flash', messages: msgs, temperature: 0.5 }).done;
  assert.strictEqual(r.text, '好');
  assert.strictEqual(calls.stream[0].data.temperature, 0.5);
  assert.strictEqual(calls.stream[1].data.temperature, undefined);
});

test('image：成功、记用量；超时 E_TIMEOUT；onSlow 触发', async () => {
  const img = { choices: [{ delta: { image: { url: 'https://x.test/a.png', width: 8, height: 8 } } }] };
  const a = make({ generate: async () => img });
  const r = await a.ai.image({ prompt: '一只猫' });
  assert.strictEqual(r.url, 'https://x.test/a.png');
  assert.strictEqual(a.usage.summary().total.images, 1);
  assert.strictEqual(a.calls.generate[0].size, '1024x1024');

  const b = make({ generate: () => new Promise(() => {}) });
  await assert.rejects(b.ai.image({ prompt: 'x', timeoutMs: 30 }), (e) => e.code === 'E_IMAGE_TIMEOUT' && e.retryable === false);

  // 注入定时器验证 onSlow 在 90 秒触发
  const timers = [];
  const c = make({ generate: () => new Promise(() => {}) }, { setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimeout: () => {} });
  let slow = false;
  c.ai.image({ prompt: 'x', onSlow: () => { slow = true; } }).catch(() => {});
  await new Promise((r) => setImmediate(r));
  const t = timers.find((x) => x.ms === 90000);
  assert.ok(t);
  t.fn();
  assert.ok(slow);
});

test('image：基础库低于 3.17.4 报 E_SDK_MISSING', async () => {
  const { ai } = make();
  const old = createAi({ wx: { cloud: { extend: { AI: { createModel: () => ({}) } } }, getAppBaseInfo: () => ({ SDKVersion: '3.10.0' }) }, usage: { record() {} } });
  assert.strictEqual(old.support().image, false);
  await assert.rejects(old.image({ prompt: 'x' }), (e) => e.code === 'E_SDK_MISSING');
  assert.strictEqual(ai.support().image, true);
});

test('support：没有 wx.cloud.extend 时 text 为 false', () => {
  const ai = createAi({ wx: {}, usage: { record() {} } });
  assert.strictEqual(ai.support().text, false);
});

test('下线模型：retireAt 之后 ai 内换成 hy4-flash 并回调提示，不发旧模型', async () => {
  const after = Date.parse('2027-01-22T00:00:00+08:00') + 1000;
  assert.strictEqual(modelStatus('deepseek-v4.1-flash', after), 'retired');
  assert.strictEqual(modelStatus('deepseek-v4.1-flash', after - 10 * 24 * 3600 * 1000), 'soon');
  assert.strictEqual(modelStatus('deepseek-v4.1-flash-1017', 0), 'ok');
  assert.deepStrictEqual(resolveModel('deepseek-v4.1-flash-1017', after), { model: 'hy4-flash', replaced: true });
  assert.deepStrictEqual(resolveModel('not-exist', 0), { model: 'hy4-flash', replaced: true });

  const { ai, calls } = make({ stream: () => textStream(['好']) }, { now: () => after });
  const notes = [];
  const r = await ai.chat({ model: 'deepseek-v4.1-flash', messages: msgs, onModelReplaced: (a, b) => notes.push([a, b]) });
  assert.strictEqual(r.model, 'hy4-flash');
  assert.strictEqual(calls.generate[0].model, 'hy4-flash');
  assert.deepStrictEqual(notes, [['deepseek-v4.1-flash', 'hy4-flash']]);
  const s = await ai.stream({ model: 'deepseek-v4.1-flash-1017', messages: msgs, onModelReplaced: (a, b) => notes.push([a, b]) }).done;
  assert.strictEqual(s.model, 'hy4-flash');
  assert.strictEqual(calls.stream[0].data.model, 'hy4-flash');
  assert.strictEqual(notes.length, 2);
});

test('mock：默认假数据与注入失败', async () => {
  const { ai } = make();
  ai.setMock(true);
  assert.ok((await ai.chat({ model: 'hy4-flash', messages: msgs })).text.includes('张三'));
  const s = await ai.stream({ model: 'hy4-flash', messages: msgs }).done;
  assert.ok(s.text.includes('示例回复'));
  ai.setMock({ chat: () => { throw new Error('quota exceeded'); } });
  await assert.rejects(ai.chat({ model: 'hy4-flash', messages: msgs }), (e) => e.code === 'E_QUOTA');
  ai.setMock(null);
});

test('normalizeError：状态码优先', () => {
  const code = (e) => core.normalizeError(e).code;
  assert.strictEqual(code({ statusCode: 401 }), 'E_AUTH');
  assert.strictEqual(code({ status: 403 }), 'E_AUTH');
  assert.strictEqual(code({ code: 422 }), 'E_MODERATION');
  assert.strictEqual(code({ code: 429, message: 'quota exceeded' }), 'E_RATE');
  assert.strictEqual(code({ statusCode: 400 }), 'E_PARAM');
  assert.strictEqual(code({ statusCode: 503 }), 'E_SERVER');
});

test('normalizeError：不误判（generateText 含 rate、offline 网络、env/resource/exceed）', () => {
  const code = (m) => core.normalizeError(new Error(m)).code;
  assert.strictEqual(code('TypeError: generateText is not iterable'), 'E_UNKNOWN');
  assert.strictEqual(code('operate failed'), 'E_UNKNOWN');
  assert.strictEqual(code('network offline'), 'E_NET');
  assert.strictEqual(code('you are offline'), 'E_UNKNOWN');
  assert.strictEqual(code('request:fail timeout'), 'E_TIMEOUT');
  assert.strictEqual(code('request:fail url not in domain list'), 'E_NET');
  assert.strictEqual(code('resource loaded'), 'E_UNKNOWN');
  assert.strictEqual(code('env var missing'), 'E_UNKNOWN');
  assert.strictEqual(code('exceed the line'), 'E_UNKNOWN');
});

test('normalizeError：各类文字特征与顺序', () => {
  const code = (m) => core.normalizeError(new Error(m)).code;
  assert.strictEqual(code('rate limit reached'), 'E_RATE');
  assert.strictEqual(code('Too many requests'), 'E_RATE');
  assert.strictEqual(code('quota exceeded'), 'E_QUOTA');
  assert.strictEqual(code('额度已用完'), 'E_QUOTA');
  assert.strictEqual(code('model xx not found'), 'E_MODEL_OFFLINE');
  assert.strictEqual(code('model has been retired'), 'E_MODEL_OFFLINE');
  assert.strictEqual(code('内容审核未通过'), 'E_MODERATION');
  assert.strictEqual(code('createModel is not a function'), 'E_SDK_MISSING');
  assert.strictEqual(code('Cannot read property \'AI\' of undefined'), 'E_SDK_MISSING');
  assert.strictEqual(code('Internal Server Error'), 'E_SERVER');
  assert.strictEqual(code('timeout and network'), 'E_TIMEOUT');
  assert.strictEqual(code('invalid temperature'), 'E_PARAM');
  assert.strictEqual(core.normalizeError(core.coded('E_EMPTY', 'x')).code, 'E_EMPTY');
  const e = core.normalizeError(new Error('quota exceeded'));
  assert.deepStrictEqual([e.name, e.retryable], ['AiError', false]);
  assert.strictEqual(core.normalizeError(e), e);
});

test('buildMessages：按轮裁剪、过滤错误消息、末尾未回答的 user 保留', () => {
  const history = [
    { role: 'user', content: 'q1' }, { role: 'assistant', content: 'a1' },
    { role: 'user', content: 'q2' }, { role: 'assistant', content: 'bad', error: true },
    { role: 'user', content: 'q3' }, { role: 'assistant', content: 'a3' }, { role: 'user', content: 'q4' }
  ];
  const out = core.buildMessages({ systemPrompt: 'sys', history, userText: 'now', rounds: 2 });
  assert.deepStrictEqual(out.map((m) => m.content), ['sys', 'q3', 'a3', 'q4', 'now']);
});

test('保证只有 services/ai.js 访问 wx.cloud.extend', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.join(__dirname, '..');
  const hits = [];
  (function walk(dir) {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', '.git', '.kiro', 'test'].includes(f.name)) continue;
      const p = path.join(dir, f.name);
      if (f.isDirectory()) walk(p);
      else if (/\.(js|wxml)$/.test(f.name) && /cloud\.extend/.test(fs.readFileSync(p, 'utf8'))) hits.push(path.relative(root, p).replace(/\\/g, '/'));
    }
  })(root);
  assert.deepStrictEqual(hits, ['services/ai.js']);
});

test('image：超时后继续等原请求，晚到结果交给 onLate，用量不重复计调用', async () => {
  let resolveLate;
  const img = { choices: [{ delta: { image: { url: 'https://x.test/late.png', width: 8, height: 8 } } }] };
  const a = make({ generate: () => new Promise((r) => { resolveLate = () => r(img); }) });
  let late;
  const gotLate = new Promise((r) => { late = r; });
  await assert.rejects(a.ai.image({ prompt: 'x', timeoutMs: 20, onLate: late }), (e) => e.code === 'E_IMAGE_TIMEOUT');
  let s = a.usage.summary().total;
  assert.deepStrictEqual([s.calls, s.timeouts, s.images], [1, 1, 0]);
  resolveLate();
  const r = await gotLate;
  assert.strictEqual(r.url, 'https://x.test/late.png');
  s = a.usage.summary().total;
  assert.deepStrictEqual([s.calls, s.timeouts, s.images], [1, 0, 1], '晚到成功：同一次请求只计一次调用');
  assert.strictEqual(a.calls.generate.length, 1, '没有重发');

  // 原请求最终失败或一直不回来：onLate(null)
  const b = make({ generate: () => new Promise((_, rej) => setTimeout(() => rej(new Error('boom')), 40)) });
  const nul = new Promise((r) => b.ai.image({ prompt: 'x', timeoutMs: 10, onLate: r }).catch(() => {}));
  assert.strictEqual(await nul, null);
  const c = make({ generate: () => new Promise(() => {}) });
  const never = new Promise((r) => c.ai.image({ prompt: 'x', timeoutMs: 10, lateWaitMs: 20, onLate: r }).catch(() => {}));
  assert.strictEqual(await never, null);
});

test('usage：读到坏结构或缺字段时自动修复，不崩溃', () => {
  const { storage } = memory();
  const usage = createUsage(storage);
  storage.set('usage', { total: 'x', byModel: [] });
  assert.doesNotThrow(() => usage.record({ model: 'hy4', promptTokens: 1, completionTokens: 2 }));
  assert.strictEqual(usage.summary().total.tokens, 3);
  storage.set('usage', { since: 1, total: { calls: '9', tokens: -5 }, byModel: { hy4: { calls: 2 }, bad: 3 } });
  const s = usage.summary();
  assert.deepStrictEqual([s.total.calls, s.total.tokens, s.byModel.length], [0, 0, 1]);
});
