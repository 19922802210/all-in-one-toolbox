// Base64 编解码：UTF-8 安全，直接用 utils/base64（纯函数，不依赖 atob）
const b64 = require('../../../utils/base64');

function run(text, action) {
  const s = String(text == null ? '' : text);
  if (!s.trim()) return { ok: false, message: '请先输入要处理的文本' };
  try {
    return { ok: true, text: action === 'decode' ? b64.decode(s) : b64.encode(s) };
  } catch (e) {
    if (e && e.code === 'E_BASE64') return { ok: false, message: '解码失败：Base64 只能包含字母、数字、+、/，末尾可有 =；也可能原文是图片等二进制数据，不是 UTF-8 文字' };
    return { ok: false, message: '解码后不是有效的 UTF-8 文字，可能原文是图片或其他二进制数据' };
  }
}

module.exports = { run };
