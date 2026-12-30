// Base64 编解码：UTF-8 安全，直接用 utils/base64（纯函数，不依赖 atob）
// action：encode 标准 | encodeUrl URL 安全（- _，无 =）| decode（自动识别两种写法、可缺 =、可带 data: 前缀）
// 第三轮：错误按原因细分；解出的不是 UTF-8 文字（图片等二进制）时按十六进制显示并注明字节数
const b64 = require('../../../utils/base64');
const { t } = require('../../../utils/i18n');

const HEX_LIMIT = 4096; // 二进制按十六进制显示时最多显示的字节数，再多页面会卡
const hex = (bytes) => bytes.map((b) => (b < 16 ? '0' : '') + b.toString(16)).join(' ');

function run(text, action) {
  const s = String(text == null ? '' : text);
  if (!s.trim()) return { ok: false, message: t('tool_base64.empty') };
  if (action !== 'decode') return { ok: true, text: b64.encode(s, { urlSafe: action === 'encodeUrl' }) };
  let bytes;
  try {
    bytes = b64.decodeBytes(s);
  } catch (e) {
    return { ok: false, reasonKey: (e && e.reasonKey) || '', message: t('tool_base64.decodeFailed', { why: (e && e.reason) || t('fmt.base64Invalid') }) };
  }
  try {
    return { ok: true, text: b64.utf8Decode(bytes), note: t('tool_base64.noteText', { n: bytes.length }) };
  } catch (e) {
    const cut = bytes.length > HEX_LIMIT;
    return {
      ok: true,
      binary: true,
      bytes: bytes.length,
      text: hex(bytes.slice(0, HEX_LIMIT)) + (cut ? ' …' : ''),
      note: t('tool_base64.noteBinary', { n: bytes.length }) + (cut ? t('tool_base64.noteCut', { max: HEX_LIMIT }) : '')
    };
  }
}

module.exports = { run, HEX_LIMIT };
