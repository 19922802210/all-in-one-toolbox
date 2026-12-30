// 评审 2026-12：流式不重发、空闲超时（docs/review-2026-12.md R1、R4）
const test = require('node:test');
const assert = require('node:assert');
const { memory } = require('./helpers');
const { createUsage } = require('../services/usage');
const { createAi } = require('../services/ai');
const L = require('../pages/chat/logic');

function make(handlers = {}) {
  const { storage } = memory();
  const usage = createUsage(storage);
  const calls = { generate: [], stream: [] };
  const model = {
    generateText: async (req) => { calls.generate.push(req); return { choices: [{ message: { content: '整段' } }] }; }
  };
  if (handlers.stream !== null) model.streamText = async (req) => { calls.stream.push(req); return handlers.stream(req); };
  const wx = { cloud: { extend: { AI: { createModel: () => model } } }, getAppBaseInfo: () => ({ SDKVersion: '3.17.4' }) };
  return { ai: createAi({ wx, usage, isDemo: () => false }), usage, calls };
}

// chunks 吐完后：hang=true 永远不再返回；gapMs 每块之间的间隔
const stream = (chunks, { hang = false, gapMs = 0, onReturn } = {}) => ({
  textStream: {
    [Symbol.asyncIterator]() {
      let i = 0;
      return {
        next: () => {
          if (i >= chunks.length) return hang ? new Promise(() => {}) : Promise.resolve({ done: true });
          const v = { value: chunks[i++], done: false };
          return gapMs ? new Promise((r) => setTimeout(() => r(v), gapMs)) : Promise.resolve(v);
        },
        return: async () => { if (onReturn) onReturn(); return { done: true }; }
      };
    }
  }
});
const msgs = [{ role: 'user', content: '你好' }];

test('R1 请求前确定没有 streamText：走整段返回，只调用一次 chat', async () => {
  const { ai, calls } = make({ stream: null });
  const r = await ai.stream({ model: 'hy4-flash', messages: msgs }).done;
  assert.strictEqual(r.degraded, true);
  assert.deepStrictEqual([calls.stream.length, calls.generate.length], [0, 1]);
});

test('R1 请求已发出、返回的 textStream 不可迭代：不降级不重发，报 E_NO_STREAM', async () => {
  for (const shape of [{}, { textStream: {} }, { textStream: 'abc' }, null]) {
    const { ai, calls } = make({ stream: () => shape });
    let degraded = false;
    await assert.rejects(ai.stream({ model: 'hy4-flash', messages: msgs, onDegrade: () => { degraded = true; } }).done, (e) => e.code === 'E_NO_STREAM');
    assert.deepStrictEqual([calls.stream.length, calls.generate.length, degraded], [1, 0, false]);
  }
});

test('R1 chat 页：返回形状异常时气泡显示 E_NO_STREAM，可手动重试', async () => {
  const { ai } = make({ stream: () => ({}) });
  const patch = await L.generateReply({ ai, model: 'hy4-flash', systemPrompt: '', history: [], userText: '你好', rounds: 6, temperature: 0.7 }).result;
  assert.strictEqual(patch.error.code, 'E_NO_STREAM');
  assert.strictEqual(patch.error.retryable, true);
  assert.strictEqual(patch.degraded, false);
});

test('R4 首块后空闲超时：保留已收到内容、标记 interrupted、关闭迭代器、记用量', async () => {
  let returned = false;
  const { ai, usage } = make({ stream: () => stream(['甲', '乙'], { hang: true, onReturn: () => { returned = true; } }) });
  const seen = [];
  const r = await ai.stream({ model: 'hy4-flash', messages: msgs, idleMs: 40, onText: (d, full) => seen.push(full) }).done;
  assert.strictEqual(r.text, '甲乙');
  assert.strictEqual(r.interrupted, true);
  assert.strictEqual(r.error.code, 'E_TIMEOUT');
  assert.strictEqual(r.stopped, false);
  assert.ok(returned, '超时后调用 iterator.return');
  assert.strictEqual(seen[seen.length - 1], '甲乙', '超时前的内容已推给界面');
  assert.strictEqual(usage.summary().total.calls, 1, '请求已发出，按估算记一次用量');
});

test('R4 首块是空字符串后卡住：没有任何内容时整体报 E_TIMEOUT', async () => {
  const { ai } = make({ stream: () => stream([''], { hang: true }) });
  await assert.rejects(ai.stream({ model: 'hy4-flash', messages: msgs, idleMs: 30 }).done, (e) => e.code === 'E_TIMEOUT');
});

test('R4 块间隔小于 idleMs 时正常完成，不误判中断', async () => {
  const { ai } = make({ stream: () => stream(['a', 'b', 'c', 'd'], { gapMs: 20 }) });
  const r = await ai.stream({ model: 'hy4-flash', messages: msgs, idleMs: 200 }).done;
  assert.strictEqual(r.text, 'abcd');
  assert.strictEqual(r.interrupted, undefined);
  assert.strictEqual(r.error, undefined);
});

test('R4 中断后的补丁与存储：带 interrupted 与 error，内容保留', async () => {
  const { ai } = make({ stream: () => stream(['半句'], { hang: true }) });
  const task = ai.stream({ model: 'hy4-flash', messages: msgs, idleMs: 30 });
  const patch = L.resultToPatch(await task.done);
  assert.deepStrictEqual([patch.content, patch.interrupted, patch.error.code], ['半句', true, 'E_TIMEOUT']);
  const stored = L.toStored(Object.assign({ id: 'm', role: 'assistant', ts: 1 }, patch));
  assert.strictEqual(stored.interrupted, true);
  // 停止不算中断
  assert.strictEqual(L.resultToPatch({ text: 'x', stopped: true }).interrupted, undefined);
});

test('R4 chat 页模板：中断提示存在，部分内容可复制、不与重试重复', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const wxml = fs.readFileSync(path.join(__dirname, '../pages/chat/index.wxml'), 'utf8');
  assert.ok(wxml.includes('wx:if="{{item.interrupted}}">{{t.interrupted}}'));
  assert.ok(wxml.includes("(!item.error || item.content)"));
  const { t } = require('../utils/i18n');
  assert.ok(t('chat.interrupted', null, 'zh').startsWith('已中断'));
  assert.ok(/^Interrupted/.test(t('chat.interrupted', null, 'en')));
});
