const { test } = require('node:test');
const assert = require('node:assert/strict');
const a = require('../pages/chat/attachments');
const logic = require('../pages/chat/logic');

test('attachment types, languages and limits are explicit', () => {
  assert.equal(a.language({ getAppBaseInfo: () => ({ language: 'en_US' }) }), 'en');
  assert.deepEqual(Object.keys(a.labels('en')).sort(), Object.keys(a.labels('zh')).sort());
  assert.equal(a.isText('memo.txt'), true);
  assert.equal(a.isText('memo.pdf'), false);
  assert.equal(a.imageMime('photo.jpg'), 'image/jpeg');
  assert.equal(a.imageMime('photo.heic'), '');
  assert.equal(a.supportsImage('hy4-flash'), true);
  assert.equal(a.supportsImage('deepseek-v4.1-flash'), false);
});

test('text is sent as text and image bytes are not persisted', async () => {
  assert.match(a.compose('question', { kind: 'text', name: 'a.txt', data: 'hello' }).stored, /hello/);
  const image = a.compose('question', { kind: 'image', data: 'data:image/jpeg;base64,abc' });
  assert.ok(a.hasImageMarker(image.stored));
  assert.ok(!image.stored.includes('base64'));
  let request;
  const session = logic.generateReply({ ai: { stream: (opts) => { request = opts; return { done: Promise.resolve({ text: 'ok' }), stop() {} }; } }, model: 'hy4', history: [], userText: image.stored, userContent: image.content });
  await session.result;
  assert.equal(request.messages.at(-1).content[1].image_url.url, 'data:image/jpeg;base64,abc');
});

