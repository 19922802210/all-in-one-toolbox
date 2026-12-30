// Base64 编解码：UTF-8 安全，直接用 utils/base64（纯函数，不依赖 atob）
// action：encode 标准 | encodeUrl URL 安全（- _，无 =）| decode（自动识别两种写法、可缺 =、可带 data: 前缀）
const b64 = require('../../../utils/base64');

const hex = (bytes) => bytes.map((b) => (b < 16 ? '0' : '') + b.toString(16)).join(' ');
const HEX_LIMIT = 4096; // 二进制按十六进制显示时最多显示的字节数，再多页面会卡

function run(text, action) {
  const s = String(text == null ? '' : text);
  if (!s.trim()) return { ok: false, message: '请先输入要处理的文本' };
  if (action !== 'decode') return { ok: true, text: b64.encode(s, { urlSafe: action === 'encodeUrl' }) };
  let bytes;
  try {
    bytes = b64.decodeBytes(s);
  } catch (e) {
    return { ok: false, message: `解码失败：${(e && e.reason) || '不是有效的 Base64 文本'}` };
  }
  try {
    return { ok: true, text: b64.utf8Decode(bytes), note: `共 ${bytes.length} 字节，按 UTF-8 解码` };
  } catch (e) {
    const shown = bytes.slice(0, HEX_LIMIT);
    return {
      ok: true,
      binary: true,
      text: hex(shown) + (bytes.length > HEX_LIMIT ? ' …' : ''),
      note: `解码结果不是 UTF-8 文字（可能是图片等二进制数据），已按十六进制显示，共 ${bytes.length} 字节${bytes.length > HEX_LIMIT ? `，只显示前 ${HEX_LIMIT} 字节` : ''}`
    };
  }
}

module.exports = { run };
