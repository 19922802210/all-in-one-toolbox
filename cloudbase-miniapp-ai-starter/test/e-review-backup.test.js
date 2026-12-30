// 评审 2026-12：备份深度校验与过滤、回滚结果检查（docs/review-2026-12.md R5、R6）
const test = require('node:test');
const assert = require('node:assert');
const { memory } = require('./helpers');
const { createStorage, LIMITS } = require('../utils/storage');
const backup = require('../utils/backup');
const B = require('../pages/backup/logic');

function seeded() {
  const ctx = memory();
  const st = ctx.storage;
  st.patchSettings({ theme: 'dark', customPrompts: [{ id: 'c1', name: '客服', text: '你是示例公司的客服' }] });
  const s = st.createSession({ title: '张三' }).data;
  st.saveMessages(s.id, [{ id: 'm1', role: 'user', content: '你好', ts: 1 }, { id: 'm2', role: 'assistant', content: '好', ts: 2, error: { code: 'E_NET', message: '断网', retryable: true } }]);
  st.addFav({ type: 'copy', content: '示例公司' });
  st.addGallery({ prompt: 'p', size: '1024x1024', path: 'wxfile://1', persisted: true });
  st.pushRecent({ key: 'tool:json', type: 'tool', title: 'JSON', path: '/pages/tools/json/index' });
  st.setDraft('copy:weekly', { a: '1' });
  st.setDraft('chat', ''); // 空草稿导出为 null
  return ctx;
}
const clone = (x) => JSON.parse(JSON.stringify(x));

test('R6 正常导出的备份：零跳过，摘要不出现跳过行', () => {
  const good = backup.buildBackup(seeded().storage);
  const r = backup.validateBackup(clone(good));
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.summary.skipped, 0);
  assert.ok(!B.summaryLines(r.summary).some((l) => l.includes('跳过')));
});

test('R6 内层异常条目被逐项过滤并计数', () => {
  const b = clone(backup.buildBackup(seeded().storage));
  const sid = b.data.sessions[0].id;
  const d = b.data;
  d.settings.theme = 'purple';
  d.settings.rounds = '8';
  d.settings.customPrompts.push({ id: 'c2', name: 3, text: 'x' });
  d.settings.evil = 'x';
  d.sessions.push({ id: '../x', title: 't', updatedAt: 1 }, { id: sid, title: '重复', updatedAt: 2 }, { id: 's_ok', title: 5, updatedAt: 1 });
  d.messages[sid].push({ role: 'system', content: '越权' }, { role: 'user', content: 42 }, { role: 'user', content: 'ok', evil: true }, { role: 'assistant', content: 'e', error: 'boom' });
  d.favs.push({ id: 'f_x', type: 'unknown', content: 'a' }, { id: 'f_y', type: 'reply', content: '   ' }, { id: 'f_z', type: 'copy', content: '示例公司' });
  d.gallery.push({ id: 'g_x', prompt: 'p2', ts: 1, path: 'https://evil.example/x.png', remoteUrl: 'https://evil.example/x.png' }, { id: 'g_bad', prompt: 1, ts: 1 });
  d.recent.push({ key: 'r1', type: 'tool', title: 't', path: 'https://evil.example' }, { key: 'r2', type: 'tool', title: 't', path: '/pages/tools/url/index' });
  d.usage = { total: { calls: 'many' }, byModel: {} };
  d.drafts['../x'] = 'a';
  d.drafts.big = 'x'.repeat(LIMITS.draft + 10);

  const r = backup.validateBackup(b);
  assert.strictEqual(r.ok, true);
  const by = r.summary.skippedBy;
  assert.deepStrictEqual(
    [by.settings, by.sessions, by.messages, by.favs, by.gallery, by.recent, by.usage, by.drafts],
    [3, 3, 3, 3, 1, 1, 1, 2]
  );
  assert.strictEqual(r.summary.skipped, 17);
  assert.ok(B.summaryLines(r.summary).includes('有 17 条格式异常的数据会被跳过'));

  // 清洗后的数据：只留白名单字段，画廊不带路径
  assert.strictEqual(r.data.settings.theme, undefined);
  assert.strictEqual(r.data.settings.evil, undefined);
  assert.strictEqual(r.data.settings.customPrompts.length, 1);
  assert.strictEqual(r.data.sessions.length, 1);
  const msgs = r.data.messages[sid];
  assert.deepStrictEqual(msgs.map((m) => m.content), ['你好', '好', 'ok']);
  assert.strictEqual(msgs[2].evil, undefined);
  const g = r.data.gallery.find((x) => x.id === 'g_x');
  assert.deepStrictEqual([g.path, g.remoteUrl, g.missingFile], [undefined, undefined, true]);
  assert.deepStrictEqual(r.data.recent.map((x) => x.key), ['tool:json', 'r2']);
  assert.strictEqual(r.data.usage, null);
});

test('R6 超出上限的条目截断并计数；外层类型错误仍整体拒绝', () => {
  const b = clone(backup.buildBackup(seeded().storage));
  for (let i = 0; i < LIMITS.recent + 3; i++) b.data.recent.push({ key: 'k' + i, type: 'tool', title: 't', path: '/pages/tools/json/index' });
  const r = backup.validateBackup(b);
  assert.strictEqual(r.data.recent.length, LIMITS.recent);
  assert.strictEqual(r.summary.skippedBy.recent, 4);
  for (const key of ['sessions', 'favs', 'gallery', 'recent']) {
    const bad = clone(b);
    bad.data[key] = { not: 'array' };
    assert.strictEqual(backup.validateBackup(bad).ok, false, key);
  }
  const badMsgs = clone(b);
  badMsgs.data.messages = [];
  assert.strictEqual(backup.validateBackup(badMsgs).ok, false);
});

test('R6 条目全部异常时拒绝导入，不用空数据覆盖本机', () => {
  const b = clone(backup.buildBackup(memory().storage));
  b.data.sessions = [{ id: 'x' }];
  b.data.favs = [1, 2];
  const r = backup.validateBackup(b);
  assert.strictEqual(r.ok, false);
  assert.deepStrictEqual(r.errors, ['备份里的条目全部格式异常，已拒绝导入']);
  // 只有设置、没有任何条目的合法备份仍可导入
  assert.strictEqual(backup.validateBackup(clone(backup.buildBackup(memory().storage))).ok, true);
});

test('R6 导入写入的是清洗后的数据', () => {
  const b = clone(backup.buildBackup(seeded().storage));
  b.data.gallery[0].path = 'https://evil.example/x.png';
  b.data.messages[b.data.sessions[0].id].push({ role: 'user', content: 'ok', evil: 1 });
  const dst = memory();
  assert.strictEqual(backup.applyBackup(dst.storage, b).ok, true);
  assert.strictEqual(dst.storage.listGallery()[0].path, undefined);
  const msgs = dst.storage.getMessages(dst.storage.listSessions()[0].id);
  assert.strictEqual(msgs[msgs.length - 1].evil, undefined);
  assert.strictEqual(dst.storage.getSettings().theme, 'dark');
});

test('R5 提交途中写入失败且回滚也失败：返回 rollbackFailed 和没能恢复的 key', () => {
  // 第二轮改为「暂存 → 核对 → 提交」：暂存阶段失败不会动原数据，所以这里让提交阶段（日志已写）失败
  const good = backup.buildBackup(seeded().storage);
  const dst = seeded();
  let journal = false;
  let commits = 0;
  let rollingBack = false;
  const broken = createStorage(Object.assign({}, dst.adapter, {
    set: (k, v) => {
      if (k === 'dl:' + backup.JOURNAL) journal = true;
      else if (journal && !k.startsWith('dl:imp') && !rollingBack && ++commits === 2) { rollingBack = true; throw new Error('full'); }
      else if (rollingBack && k === 'dl:favs') throw new Error('full'); // 回滚时 favs 也写不进去
      dst.adapter.set(k, v);
    }
  }));
  const r = backup.applyBackup(broken, good);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.untouched, undefined);
  assert.strictEqual(r.rollbackFailed, true);
  assert.deepStrictEqual(r.failedKeys, ['favs']);
  assert.ok(r.error.includes('有 1 项数据没能恢复'));
  assert.ok(B.failTexts(B.runImport(broken, good)).result.length > 0);
  // 其他 key 已恢复，暂存和日志都清掉了
  assert.strictEqual(dst.storage.listSessions()[0].title, '张三');
  assert.ok(!dst.storage.allKeys().some((k) => k.startsWith('imp')));
  // 存储恢复正常后可以再次导入
  rollingBack = false;
  journal = false;
  commits = -100;
  const res = B.runImport(broken, good);
  assert.strictEqual(res.ok, true, '存储恢复正常后可以再次导入');
});

test('R5 提交途中失败、回滚成功时不带 rollbackFailed；暂存阶段失败时原数据一个键都没动', () => {
  const good = backup.buildBackup(seeded().storage);
  const dst = seeded();
  const before = JSON.stringify([...dst.map].sort());
  let journal = false;
  let failed = false;
  const once = createStorage(Object.assign({}, dst.adapter, {
    set: (k, v) => {
      if (k === 'dl:' + backup.JOURNAL) journal = true;
      else if (journal && !failed && !k.startsWith('dl:imp')) { failed = true; throw new Error('full'); }
      dst.adapter.set(k, v);
    }
  }));
  const r = backup.applyBackup(once, good);
  assert.deepStrictEqual([r.ok, r.rollbackFailed, r.untouched], [false, undefined, undefined]);
  assert.strictEqual(JSON.stringify([...dst.map].sort()), before);
  assert.ok(B.failTexts(r).result.startsWith('导入失败，已恢复原数据'));

  // 暂存第 2 个键就写不进去：原数据完全不变，结果说明「原数据没有改动」
  const dst2 = seeded();
  const before2 = JSON.stringify([...dst2.map].sort());
  let n = 0;
  const writes = [];
  const full = createStorage(Object.assign({}, dst2.adapter, {
    set: (k, v) => { writes.push(k); if (++n === 2) throw new Error('full'); dst2.adapter.set(k, v); },
    remove: (k) => { writes.push('-' + k); dst2.adapter.remove(k); }
  }));
  const r2 = backup.applyBackup(full, good);
  assert.deepStrictEqual([r2.ok, r2.untouched], [false, true]);
  assert.ok(r2.error.startsWith('存储空间不足：导入时要临时多占一份'));
  assert.ok(writes.every((k) => k.replace(/^-/, '').startsWith('dl:imp')), '只碰过暂存键');
  assert.strictEqual(JSON.stringify([...dst2.map].sort()), before2);
  n = 1; // 下一次写入又失败
  const txt = B.failTexts(B.runImport(full, good));
  assert.ok(txt.result.startsWith('导入失败，原数据没有改动'));
  assert.strictEqual(txt.toast, '导入失败，原数据没有改动');
});
