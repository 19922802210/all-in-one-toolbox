const test = require('node:test');
const assert = require('node:assert');
const { memory } = require('./helpers');
const { createStorage } = require('../utils/storage');
const backup = require('../utils/backup');

function filled() {
  const ctx = memory();
  const s = ctx.storage.createSession({ title: '张三' }).data;
  ctx.storage.saveMessages(s.id, [{ role: 'user', content: '你好', ts: 1 }]);
  ctx.storage.addFav({ type: 'copy', content: '示例公司' });
  ctx.storage.addGallery({ prompt: 'p', path: 'wxfile://1' });
  ctx.storage.setDraft('copy:weekly', { a: '1' });
  return ctx;
}

test('备份往返', () => {
  const src = filled();
  const data = JSON.parse(JSON.stringify(backup.buildBackup(src.storage)));
  assert.strictEqual(data.data.gallery[0].path, undefined);
  assert.strictEqual(data.data.gallery[0].missingFile, true);
  const dst = memory();
  assert.deepStrictEqual(backup.applyBackup(dst.storage, data), { ok: true });
  assert.strictEqual(dst.storage.listSessions()[0].title, '张三');
  assert.strictEqual(dst.storage.getDraft('copy:weekly').a, '1');
  assert.strictEqual(dst.storage.listFavs().length, 1);
  // 同机导入保留本地图片路径
  backup.applyBackup(src.storage, data);
  assert.strictEqual(src.storage.listGallery()[0].path, 'wxfile://1');
});

test('备份校验与回滚', () => {
  const src = filled();
  const good = backup.buildBackup(src.storage);
  for (const bad of [null, {}, { app: 'x', data: {} }, Object.assign({}, good, { schema: 9 }), Object.assign({}, good, { data: Object.assign({}, good.data, { sessions: null }) })]) {
    assert.strictEqual(backup.validateBackup(bad).ok, false);
  }
  // 数组里的坏条目被过滤，不整体拒绝
  const v = backup.validateBackup(Object.assign({}, good, { data: Object.assign({}, good.data, { sessions: [null].concat(good.data.sessions) }) }));
  assert.deepStrictEqual([v.ok, v.summary.sessions, v.summary.dropped], [true, 1, 1]);
  const dst = filled();
  const before = JSON.stringify([...dst.map].sort());
  let n = 0;
  const broken = createStorage(Object.assign({}, dst.adapter, { set: (k, v) => { if (++n === 3) throw new Error('full'); dst.adapter.set(k, v); } }));
  assert.strictEqual(backup.applyBackup(broken, good).ok, false);
  assert.strictEqual(JSON.stringify([...dst.map].sort()), before);
});

test('备份校验：损坏、超大、字段类型错误', () => {
  const good = backup.buildBackup(filled().storage);
  assert.ok(backup.validateBackup(good).ok);
  assert.strictEqual(backup.validateBackup(good).summary.sessions, 1);
  const big = JSON.parse(JSON.stringify(good));
  big.data.favs = [{ id: 'f_1', type: 'reply', content: 'a'.repeat(5 * 1024 * 1024) }];
  assert.strictEqual(backup.validateBackup(big).ok, false);
  const wrong = JSON.parse(JSON.stringify(good));
  wrong.data.favs = 'x';
  assert.strictEqual(backup.validateBackup(wrong).ok, false);
  assert.strictEqual(backup.applyBackup(memory().storage, { app: 'x' }).ok, false);
});

test('导出到文件：不支持分享时返回 ok:false 供页面改用复制', async () => {
  global.wx = {};
  try {
    const r = await backup.exportToFile({ exportedAt: 1 });
    assert.strictEqual(r.ok, false);
  } finally {
    delete global.wx;
  }
});

// ---- 2026-12 评审补充 ----

function goodBackup() {
  return JSON.parse(JSON.stringify(backup.buildBackup(filled().storage)));
}

test('备份清洗：内层字段类型错误的条目被过滤，导入后各读取接口不崩溃', () => {
  const b = goodBackup();
  const sid = b.data.sessions[0].id;
  b.data.settings = { theme: 'neon', model: 42, rounds: 'x', temperature: 0.3, customPrompts: [{ id: 'c1', name: '好', text: '内容' }, { id: 1 }, null, 'x'] };
  b.data.sessions.push({ id: sid }, { id: 'S_BAD' }, 'str', { id: 's_ok2', title: 123, updatedAt: 'x' });
  b.data.messages[sid].push({ role: 'system', content: 'x' }, { role: 'user', content: 5 }, null, { role: 'assistant', content: '好', error: 'boom', stopped: 'yes' });
  b.data.messages.s_ok2 = [{ role: 'user', content: '嗨' }];
  b.data.favs.push({ type: 'copy', content: '' }, { type: 'evil', content: 'x' }, { type: 'reply', content: { a: 1 } }, { type: 'prompt', content: '有效', ts: 'x' });
  b.data.gallery.push({ prompt: 'q', path: 'https://evil.example/x.png', missingFile: false, persisted: true, size: '"><x' }, { prompt: 1 });
  b.data.recent = [{ key: 'a', path: 'https://evil.example' }, { key: 'b', path: '/pages/tools/json/index' }, { key: 'c', path: '/pages/../../x' }];
  b.data.usage = { since: 1, total: { calls: '9', tokens: -1, images: 2 }, byModel: { hy4: { calls: 3 }, bad: 1 } };
  b.data.drafts = { chat: 'hi', 'copy:weekly': { a: '1', b: 2 }, '../bad': 'x', big: 'x'.repeat(60 * 1024), n: 5 };

  const v = backup.validateBackup(b);
  assert.strictEqual(v.ok, true);
  const d = v.data;
  assert.deepStrictEqual(d.settings.customPrompts.map((p) => p.id), ['c1']);
  assert.strictEqual(d.settings.theme, undefined);
  assert.strictEqual(d.settings.model, undefined);
  assert.strictEqual(d.settings.rounds, undefined);
  assert.strictEqual(d.settings.temperature, 0.3);
  assert.deepStrictEqual(d.sessions.map((s) => s.id), [sid, 's_ok2']);
  assert.deepStrictEqual([d.sessions[1].title, d.sessions[1].updatedAt], ['新对话', 0]);
  assert.strictEqual(d.messages[sid].length, 2);
  assert.ok(d.messages[sid].every((m) => typeof m.id === 'string' && m.id), '缺 id 的消息补上 id');
  assert.strictEqual(d.messages[sid][1].error, undefined);
  assert.strictEqual(d.messages[sid][1].stopped, undefined);
  assert.strictEqual(d.sessions[0].count, 2);
  assert.deepStrictEqual(d.favs.map((f) => f.content), ['示例公司', '有效']);
  assert.strictEqual(d.favs[1].ts, 0);
  assert.strictEqual(d.gallery.length, 2);
  assert.ok(d.gallery.every((g) => g.missingFile === true && g.path === undefined && g.persisted === false));
  assert.strictEqual(d.gallery[1].size, '1024x1024');
  assert.deepStrictEqual(d.recent.map((r) => r.key), ['b']);
  assert.deepStrictEqual([d.usage.total.calls, d.usage.total.tokens, d.usage.total.images, Object.keys(d.usage.byModel)], [0, 0, 2, ['hy4']]);
  assert.deepStrictEqual(Object.keys(d.drafts).sort(), ['chat', 'copy:weekly']);
  assert.deepStrictEqual(d.drafts['copy:weekly'], { a: '1' });
  assert.ok(v.summary.dropped >= 15);

  // 写入后各读取接口正常
  const dst = memory();
  assert.deepStrictEqual(backup.applyBackup(dst.storage, b), { ok: true });
  const st = dst.storage;
  assert.doesNotThrow(() => {
    st.getSettings().customPrompts.forEach((p) => p.text.slice(0, 1));
    st.listSessions().forEach((s) => st.getMessages(s.id).forEach((m) => m.content.trim()));
    st.listFavs().forEach((f) => f.content.trim());
    st.listGallery();
    st.listRecent();
  });
  assert.strictEqual(st.get('s:S_BAD', null), null);
});

test('备份回滚：写回也失败时如实报告并给出原数据备份文本', () => {
  const dst = filled();
  const good = goodBackup();
  let failing = false;
  const broken = createStorage(Object.assign({}, dst.adapter, {
    set: (k, v) => {
      // 暂存与提交日志都写成了，提交阶段写正式键时空间满了，之后写回也一直失败（第二轮起暂存阶段失败不会动原数据）
      if (dst.map.has('dl:imp~journal') && !k.startsWith('dl:imp~')) failing = true;
      if (failing && k !== 'dl:settings') throw new Error('full');
      dst.adapter.set(k, v);
    }
  }));
  const res = backup.applyBackup(broken, good);
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.rolledBack, false);
  assert.ok(res.lost.length > 0);
  const rescue = JSON.parse(res.rescue);
  assert.strictEqual(rescue.app, 'all-in-one-toolbox');
  assert.strictEqual(rescue.data.sessions[0].title, '张三');
  assert.strictEqual(rescue.data.favs[0].content, '示例公司');
  // 救援文本本身能通过校验，清理空间后可再导入
  assert.strictEqual(backup.validateBackup(rescue).ok, true);
});

test('备份回滚：写回成功时 rolledBack 为 true', () => {
  const dst = filled();
  let n = 0;
  const broken = createStorage(Object.assign({}, dst.adapter, { set: (k, v) => { if (++n === 3) throw new Error('full'); dst.adapter.set(k, v); } }));
  const res = backup.applyBackup(broken, goodBackup());
  assert.deepStrictEqual([res.ok, res.rolledBack], [false, true]);
});

// 改名前导出的旧备份（app 字段为旧名）仍可校验导入
test('旧版备份的 app 字段仍被接受，陌生 app 字段被拒绝', () => {
  const B = require('../utils/backup');
  const mk = (app) => ({ app, schema: 1, appVersion: '1.0.0', exportedAt: '2026-01-01T00:00:00.000Z', data: {} });
  assert.ok(!(B.validateBackup(mk('dinglaoban-toolbox')).errors || []).some((e) => /不是本工具箱/.test(e)));
  assert.ok(!(B.validateBackup(mk('all-in-one-toolbox')).errors || []).some((e) => /不是本工具箱/.test(e)));
  assert.ok((B.validateBackup(mk('other-app')).errors || []).some((e) => /不是本工具箱/.test(e)));
});


test('备份不会包含对话图片本机路径', () => {
  const { storage } = memory();
  const s = storage.createSession({}).data;
  storage.saveMessages(s.id, [{ role: 'user', content: '图', imagePath: 'wxfile://usr/chatimg_a.jpg', ts: 1 }]);
  assert.strictEqual(backup.buildBackup(storage).data.messages[s.id][0].imagePath, undefined);
});
