// 二维码（纯函数）：用 utils/qrcode.js（qrcode-generator 1.4.4，MIT）生成矩阵，页面负责画到 canvas
const qrcode = require('../../../utils/qrcode');

// 库默认按单字节处理，中文会乱码；必须改成 UTF-8（spec-review #6）
qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];

const { t } = require('../../../utils/i18n');

// 名称按界面语言取词（locales 的 tool_qrcode 分区）
const levelItem = (id) => ({ id, get name() { return t('tool_qrcode.level' + id); } });
const LEVELS = [levelItem('L'), levelItem('M'), levelItem('Q'), levelItem('H')];
const levelRows = () => LEVELS.map((l) => ({ id: l.id, name: l.name }));
const LONG_TEXT = 1000; // 超过这个字符数给出提示
const CAPACITY = { L: 2953, M: 2331, Q: 1663, H: 1273 }; // 版本 40 按字节模式的容量（字节）

// 文本过长的提示（不阻止生成）
function lengthWarning(text) {
  const n = Array.from(String(text || '')).length;
  return n > LONG_TEXT ? t('tool_qrcode.long', { n, max: LONG_TEXT }) : '';
}

// 生成矩阵：{ ok, size, modules(二维布尔数组), version, bytes }
// 第三轮（对照自用版第二轮 R14 独立实现）：
// - 库的 UTF-8 转换遇到不成对的代理（残缺的表情）会把下一个字符一起吞掉，先替换成 U+FFFD；
// - 先按 UTF-8 字节数预检容量，提示里给出字节数和该等级上限；生成时的其他异常如实报告，不再一律说「内容太长」。
const fixSurrogates = (s) => s.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(^|[^\ud800-\udbff])[\udc00-\udfff]/g, (m, p) => (p || '') + '\ufffd');
const tooLong = (bytes, lv) => t('tool_qrcode.tooLong', { n: bytes, lv, max: CAPACITY[lv] });

function makeMatrix(text, level = 'M') {
  const raw = String(text == null ? '' : text);
  if (!raw.trim()) return { ok: false, message: t('tool_qrcode.empty') };
  const s = fixSurrogates(raw);
  const lv = LEVELS.some((l) => l.id === level) ? level : 'M';
  const bytes = qrcode.stringToBytes(s).length;
  if (bytes > CAPACITY[lv]) return { ok: false, tooLong: true, bytes, message: tooLong(bytes, lv) };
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
    if (/overflow/i.test(msg)) return { ok: false, tooLong: true, bytes, message: tooLong(bytes, lv) };
    return { ok: false, message: t('tool_qrcode.genFailed', { msg }) };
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

module.exports = { levelRows, LEVELS, LONG_TEXT, CAPACITY, lengthWarning, makeMatrix, layout, darkRects, fixSurrogates };
