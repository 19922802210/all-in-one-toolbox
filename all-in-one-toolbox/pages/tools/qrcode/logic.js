// 二维码（纯函数）：用 utils/qrcode.js（qrcode-generator 1.4.4，MIT）生成矩阵，页面负责画到 canvas
const qrcode = require('../../../utils/qrcode');

// 库默认按单字节处理，中文会乱码；必须改成 UTF-8（spec-review #6）
qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];

const LEVELS = [
  { id: 'L', name: 'L 约 7%' },
  { id: 'M', name: 'M 约 15%' },
  { id: 'Q', name: 'Q 约 25%' },
  { id: 'H', name: 'H 约 30%' }
];
const LONG_TEXT = 1000; // 超过这个字符数给出提示
const CAPACITY = { L: 2953, M: 2331, Q: 1663, H: 1273 }; // 版本 40 按字节模式的容量

// 文本过长的提示（不阻止生成）
function lengthWarning(text) {
  const n = Array.from(String(text || '')).length;
  return n > LONG_TEXT ? `内容有 ${n} 个字符，超过 ${LONG_TEXT}，二维码会非常密，手机可能扫不出来，建议缩短` : '';
}

// 生成矩阵：{ ok, size, modules(二维布尔数组), version }
// 2026-12 第二轮（与网页版对齐）：
// - 库的 UTF-8 转换遇到不成对的代理（残缺的表情）会把下一个字符一起吞掉，先替换成 U+FFFD；
// - 先按字节数预检容量；生成时的其他异常如实报告，不再一律说「内容太长」。
const fixSurrogates = (s) => s.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(^|[^\ud800-\udbff])[\udc00-\udfff]/g, (m, p) => (p || '') + '\ufffd');
const tooLong = (bytes, lv) => `内容太长：约 ${bytes} 字节，超过 ${lv} 级的容量（最多约 ${CAPACITY[lv]} 字节，一个汉字占 3 字节）。请缩短内容，或把纠错等级调低（L 容量最大）`;

function makeMatrix(text, level = 'M') {
  const raw = String(text == null ? '' : text);
  if (!raw.trim()) return { ok: false, message: '请先输入要生成二维码的内容' };
  const s = fixSurrogates(raw);
  const lv = LEVELS.some((l) => l.id === level) ? level : 'M';
  const bytes = qrcode.stringToBytes(s).length;
  if (bytes > CAPACITY[lv]) return { ok: false, message: tooLong(bytes, lv) };
  try {
    const qr = qrcode(0, lv); // 0 = 自动选择版本
    qr.addData(s);
    qr.make();
    const size = qr.getModuleCount();
    const modules = [];
    for (let r = 0; r < size; r += 1) {
      const row = [];
      for (let c = 0; c < size; c += 1) row.push(qr.isDark(r, c));
      modules.push(row);
    }
    return { ok: true, size, modules, version: (size - 17) / 4, bytes, warning: lengthWarning(s) };
  } catch (e) {
    const msg = String((e && e.message) || e);
    if (/overflow/i.test(msg)) return { ok: false, message: tooLong(bytes, lv) };
    return { ok: false, message: `生成失败：${msg}` };
  }
}

// 计算在 canvasPx 像素的正方形里怎么画：留 4 格白边，格子取整数像素以保持边缘清晰
function layout(size, canvasPx, quiet = 4) {
  const cell = Math.max(1, Math.floor(canvasPx / (size + quiet * 2)));
  const used = cell * size;
  const offset = Math.floor((canvasPx - used) / 2);
  return { cell, offset, used };
}

// 把矩阵转成要填充的矩形列表 [x, y, w, h]；同一行连续的黑格合并，减少绘制次数
function darkRects(modules, canvasPx, quiet = 4) {
  const size = modules.length;
  const { cell, offset } = layout(size, canvasPx, quiet);
  const rects = [];
  for (let r = 0; r < size; r += 1) {
    let c = 0;
    while (c < size) {
      if (!modules[r][c]) { c += 1; continue; }
      let end = c;
      while (end + 1 < size && modules[r][end + 1]) end += 1;
      rects.push([offset + c * cell, offset + r * cell, (end - c + 1) * cell, cell]);
      c = end + 1;
    }
  }
  return rects;
}

module.exports = { LEVELS, LONG_TEXT, CAPACITY, lengthWarning, makeMatrix, layout, darkRects, fixSurrogates };
