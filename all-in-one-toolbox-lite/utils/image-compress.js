// 图片超过上限时先压缩再使用：够小或当前环境不支持压缩时原样返回
const DEFAULT_MAX = 2 * 1024 * 1024;
const QUALITIES = [80, 65, 50, 35, 25, 15, 10, 5];
const SCALE_WIDTHS = [1600, 1280, 1024, 800];

function getSize(w, path) {
  return new Promise((resolve) => {
    const fs = w && w.getFileSystemManager && w.getFileSystemManager();
    const ok = (res) => resolve(Number(res && res.size) || 0);
    const no = () => resolve(0);
    try {
      if (fs && fs.getFileInfo) fs.getFileInfo({ filePath: path, success: ok, fail: no });
      else if (w && w.getFileInfo) w.getFileInfo({ filePath: path, success: ok, fail: no });
      else resolve(0);
    } catch (_) { resolve(0); }
  });
}

function compressOnce(w, path, quality, width) {
  return new Promise((resolve) => {
    if (!w || !w.compressImage) return resolve('');
    const opts = { src: path, quality, success: (res) => resolve((res && res.tempFilePath) || ''), fail: () => resolve('') };
    if (width) opts.compressedWidth = width;
    try { w.compressImage(opts); } catch (_) { resolve(''); }
  });
}

function imageWidth(w, path) {
  return new Promise((resolve) => {
    if (!w || !w.getImageInfo) return resolve(0);
    try { w.getImageInfo({ src: path, success: (res) => resolve(Number(res && res.width) || 0), fail: () => resolve(0) }); } catch (_) { resolve(0); }
  });
}

// 返回 { path, size, compressed }：size 为 0 表示无法获知大小（此时调用方不按超限拦截）
async function compressToLimit(w, path, size, maxBytes = DEFAULT_MAX) {
  const start = Number(size) || 0;
  if (!path || (start > 0 && start <= maxBytes)) return { path, size: start, compressed: false };
  if (!w || !w.compressImage) return { path, size: start, compressed: false };
  let first = '', best = '', bestSize = 0;
  const consider = async (out) => {
    if (!out) return false;
    if (!first) first = out;
    const s = await getSize(w, out);
    if (!s) return false;
    if (!best || s < bestSize) { best = out; bestSize = s; }
    return s <= maxBytes;
  };
  // 先只降质量
  for (let i = 0; i < QUALITIES.length; i++) {
    const out = await compressOnce(w, path, QUALITIES[i]);
    if (await consider(out)) return { path: out, size: bestSize, compressed: true };
  }
  // 质量降到底仍超限（例如大尺寸 PNG）：再按宽度等比缩小
  const width = await imageWidth(w, path);
  for (let i = 0; i < SCALE_WIDTHS.length; i++) {
    const target = width ? Math.min(SCALE_WIDTHS[i], width) : SCALE_WIDTHS[i];
    const out = await compressOnce(w, path, 70, target);
    if (await consider(out)) return { path: out, size: bestSize, compressed: true };
  }
  if (best) return { path: best, size: bestSize, compressed: true };
  if (first) return { path: first, size: 0, compressed: true };
  return { path, size: start, compressed: false };
}

module.exports = { DEFAULT_MAX, QUALITIES, SCALE_WIDTHS, compressToLimit };
