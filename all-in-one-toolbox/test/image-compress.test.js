// 图片压缩：超过上限时先降质量、再缩宽度；无压缩能力或压不下来时如实返回
const test = require('node:test');
const assert = require('node:assert');
const ic = require('../utils/image-compress');

const MB = 1024 * 1024;

// 假 wx：sizes 记录每个路径的大小；compressImage 生成新路径并写入 sizeFn 计算的大小
function makeWx({ sizes = {}, width = 4000, sizeFn, hasCompress = true } = {}) {
  const calls = [];
  const map = Object.assign({}, sizes);
  const w = {
    getFileSystemManager: () => ({ getFileInfo: ({ filePath, success, fail }) => (map[filePath] !== undefined ? success({ size: map[filePath] }) : fail && fail()) }),
    getImageInfo: ({ src, success }) => success({ width })
  };
  if (hasCompress) {
    w.compressImage = (o) => {
      calls.push({ src: o.src, quality: o.quality, width: o.compressedWidth || 0 });
      const out = 'cmp:' + o.quality + ':' + (o.compressedWidth || 0);
      map[out] = sizeFn ? sizeFn(o, out) : Math.round(5 * MB * o.quality / 100);
      o.success({ tempFilePath: out });
    };
  }
  return { w, calls, map };
}

test('image-compress：不超过上限原样返回；大小未知时尝试压缩', async () => {
  const a = makeWx({ sizes: { 'a.jpg': 1000 } });
  const r1 = await ic.compressToLimit(a.w, 'a.jpg', 1000, ic.DEFAULT_MAX);
  assert.deepStrictEqual(r1, { path: 'a.jpg', size: 1000, compressed: false });
  assert.strictEqual(a.calls.length, 0);
  // 大小未知（如选图接口没给 size）时仍尝试压缩，压出的大小可读就按它判断
  const r2 = await ic.compressToLimit(a.w, 'unknown.jpg', 0, ic.DEFAULT_MAX);
  assert.strictEqual(r2.compressed, true);
  assert.ok(r2.size > 0 && r2.size <= ic.DEFAULT_MAX);
  // 没有压缩能力时大小未知只能原样返回
  const b = makeWx({ hasCompress: false });
  assert.deepStrictEqual(await ic.compressToLimit(b.w, 'unknown.jpg', 0, ic.DEFAULT_MAX), { path: 'unknown.jpg', size: 0, compressed: false });
});

test('image-compress：超过 2 MB 逐级降质量，取到不超过上限的结果', async () => {
  const a = makeWx({ sizes: { 'big.jpg': 5 * MB } });
  const r = await ic.compressToLimit(a.w, 'big.jpg', 5 * MB, 2 * MB);
  assert.strictEqual(r.compressed, true);
  assert.ok(r.size > 0 && r.size <= 2 * MB);
  assert.strictEqual(r.path, 'cmp:35:0'); // 80→4MB、65→3.25MB、50→2.5MB、35→1.75MB
  assert.deepStrictEqual(a.calls.map((c) => c.quality), [80, 65, 50, 35]);
});

test('image-compress：降质量压不下来时再按宽度缩小', async () => {
  const a = makeWx({ sizes: { 'big.png': 5 * MB }, width: 4000, sizeFn: (o) => (o.compressedWidth ? MB : 3 * MB) });
  const r = await ic.compressToLimit(a.w, 'big.png', 5 * MB, 2 * MB);
  assert.strictEqual(r.compressed, true);
  assert.strictEqual(r.path, 'cmp:70:1600');
  assert.ok(r.size <= 2 * MB);
  assert.ok(a.calls.some((c) => c.width === 1600));
});

test('image-compress：压完仍超限时返回最小结果，由调用方决定提示；无压缩能力原样返回', async () => {
  const a = makeWx({ sizes: { 'huge.jpg': 9 * MB }, sizeFn: (o) => 8 * MB });
  const r = await ic.compressToLimit(a.w, 'huge.jpg', 9 * MB, 2 * MB);
  assert.strictEqual(r.compressed, true);
  assert.strictEqual(r.size, 8 * MB);
  assert.ok(r.path.startsWith('cmp:'));

  const b = makeWx({ hasCompress: false, sizes: { 'big.jpg': 5 * MB } });
  const r2 = await ic.compressToLimit(b.w, 'big.jpg', 5 * MB, 2 * MB);
  assert.deepStrictEqual(r2, { path: 'big.jpg', size: 5 * MB, compressed: false });
});

test('image-compress：压出的文件大小读不到时不按超限拦截', async () => {
  const a = makeWx({ sizes: { 'big.jpg': 5 * MB }, sizeFn: () => 0 });
  const r = await ic.compressToLimit(a.w, 'big.jpg', 5 * MB, 2 * MB);
  assert.strictEqual(r.compressed, true);
  assert.strictEqual(r.size, 0);
});
