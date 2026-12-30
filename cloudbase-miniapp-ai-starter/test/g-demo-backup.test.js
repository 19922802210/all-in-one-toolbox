// 第三轮 R18：备份恢复后演示图仍能显示（演示图是包内资源，恢复时指回包内路径）
const test = require('node:test');
const assert = require('node:assert');
const { memory } = require('./helpers');
const backup = require('../utils/backup');
const demoService = require('../services/demo');
const { DEMO_IMAGES } = require('../config/demo');
const L = require('../pages/image/logic');

const FILES = DEMO_IMAGES.map((d) => d.file);

function seeded() {
  const ctx = memory();
  demoService.seed(ctx.storage, 'zh', 1700000000000);
  // 一张演示模式下生成的图（提示词决定选哪张）和一张真实生成、存在本机的图
  const prompt = '张三的海报，水彩风格';
  ctx.storage.addGallery({ prompt, size: '1024x1024', path: demoService.pickImage(prompt).url, persisted: true, demo: true, ts: 1700000001000 });
  ctx.storage.addGallery({ prompt: '真实的图', size: '1024x1024', path: 'wxfile://real.png', persisted: true, ts: 1700000002000 });
  return ctx.storage;
}

test('R18 导出：演示条目保留包内路径，其余条目不带路径', () => {
  const b = backup.buildBackup(seeded());
  const demo = b.data.gallery.filter((g) => g.demo);
  assert.strictEqual(demo.length, DEMO_IMAGES.length + 1);
  demo.forEach((g) => { assert.ok(FILES.includes(g.path), g.path); assert.strictEqual(g.missingFile, undefined); });
  const real = b.data.gallery.find((g) => !g.demo);
  assert.deepStrictEqual([real.path, real.missingFile], [undefined, true]);
  assert.ok(!JSON.stringify(b).includes('wxfile://'), '本机路径不进备份');
});

test('R18 恢复到另一台手机：演示图照常显示，真实图片仍标「不在本机」', () => {
  const src = seeded();
  const before = new Map(src.listGallery().filter((g) => g.demo).map((g) => [g.id, g.path]));
  const dst = memory().storage;
  const r = backup.applyBackup(dst, JSON.parse(JSON.stringify(backup.buildBackup(src))));
  assert.strictEqual(r.ok, true);
  const shown = L.decorateGallery(dst.listGallery());
  shown.filter((g) => g.demo).forEach((g) => {
    assert.strictEqual(g.status, 'ok', g.prompt);
    assert.strictEqual(g.src, before.get(g.id), '指回原来那张包内图');
    assert.strictEqual(L.albumPlan(g), 'package');
  });
  const real = shown.find((g) => !g.demo);
  assert.strictEqual(real.status, 'missing');
  // 恢复的演示条目仍可被「清除示例数据」一键删除
  assert.strictEqual(demoService.countDemo(dst).images, DEMO_IMAGES.length + 1);
});

test('R18 旧备份（演示条目没有路径）：按示例提示词或演示选图规则找回', () => {
  const b = backup.buildBackup(seeded());
  b.data.gallery.forEach((g) => { if (g.demo) { delete g.path; g.missingFile = true; } });
  const v = backup.validateBackup(b);
  assert.strictEqual(v.ok, true);
  const demo = v.data.gallery.filter((g) => g.demo);
  demo.forEach((g) => { assert.ok(FILES.includes(g.path)); assert.strictEqual(g.missingFile, undefined); assert.strictEqual(g.persisted, true); });
  assert.strictEqual(demo.find((g) => g.prompt === DEMO_IMAGES[2].zh).path, DEMO_IMAGES[2].file);
  assert.strictEqual(demo.find((g) => g.prompt === DEMO_IMAGES[3].en || g.prompt === DEMO_IMAGES[3].zh).path, DEMO_IMAGES[3].file);
  assert.strictEqual(demo.find((g) => g.prompt === '张三的海报，水彩风格').path, demoService.pickImage('张三的海报，水彩风格').url);
});

test('R18 不信任备份里的路径：演示条目只会指向包内演示图，非演示条目一律不带路径', () => {
  const b = backup.buildBackup(memory().storage);
  b.data.gallery = [
    { id: 'g1', prompt: '示例：蓝色海边的咖啡店', size: '1024x1024', ts: 1, demo: true, path: 'https://evil.example.com/x.png' },
    { id: 'g2', prompt: 'x', size: '1024x1024', ts: 2, demo: true, path: '/pages/home/index' },
    { id: 'g3', prompt: 'y', size: '1024x1024', ts: 3, path: '/assets/demo/demo-1.png', persisted: true },
    { id: 'g4', prompt: 'z', size: '1024x1024', ts: 4, demo: false, path: 'wxfile://x.png' }
  ];
  const v = backup.validateBackup(b);
  assert.strictEqual(v.ok, true);
  const by = Object.fromEntries(v.data.gallery.map((g) => [g.id, g]));
  assert.strictEqual(by.g1.path, '/assets/demo/demo-2.png');
  assert.ok(FILES.includes(by.g2.path));
  assert.deepStrictEqual([by.g3.path, by.g3.missingFile], [undefined, true]);
  assert.deepStrictEqual([by.g4.path, by.g4.missingFile], [undefined, true]);
});
