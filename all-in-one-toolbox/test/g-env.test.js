// 环境 ID 本地配置 / env ID comes from the local config
const test = require('node:test');
const assert = require('node:assert');
const env = require('../utils/env');
const ai = require('../services/ai');

test('没有 config.js 时读到占位，算未配置 / no config.js → not configured', () => {
  const r = env.read((p) => { if (p === '../config.js') throw new Error('nope'); return { envId: 'your-env-id-here' }; });
  assert.deepStrictEqual(r, { envId: '', configured: false, source: 'config.example.js' });
});
test('config.js 里填了环境 ID 就使用它 / config.js value is used', () => {
  const r = env.read(() => ({ envId: ' demo-env-1a2b3c ' }));
  assert.deepStrictEqual(r, { envId: 'demo-env-1a2b3c', configured: true, source: 'config.js' });
});
test('格式不对的环境 ID 算未配置 / malformed IDs are not configured', () => {
  for (const v of ['', 'your-env-id-here', 'has space', '中文环境', 'https://x.y', 'ab', 7]) assert.strictEqual(env.isConfigured(v), false, String(v));
});
test('未配置时 AI 给出明确提示，不去调云端 / AI explains instead of calling the cloud', async () => {
  const fakeWx = { cloud: { extend: { AI: { createModel() { throw new Error('should not be called'); } } } }, getSystemInfoSync: () => ({ SDKVersion: '3.17.4' }) };
  const a = ai.createAi({ wx: fakeWx, envConfigured: false });
  const s = a.support();
  assert.strictEqual(s.text, false);
  assert.match(s.reason, /config\.example\.js/);
});
