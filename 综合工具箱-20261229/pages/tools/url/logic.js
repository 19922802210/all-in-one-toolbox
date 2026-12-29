// URL 编解码（纯函数）
// component：encodeURIComponent，适合参数值；full：encodeURI，适合整条网址（保留 : / ? & = # 等）。

function run(text, action, mode) {
  const s = String(text == null ? '' : text);
  if (!s) return { ok: false, message: '请先输入要处理的文本' };
  const enc = mode === 'full' ? encodeURI : encodeURIComponent;
  const dec = mode === 'full' ? decodeURI : decodeURIComponent;
  try {
    return { ok: true, text: (action === 'decode' ? dec : enc)(s) };
  } catch (e) {
    if (e instanceof URIError || (e && e.name === 'URIError')) {
      return {
        ok: false,
        message: action === 'decode'
          ? '这段文本不是有效的 URL 编码，可能有不完整的 %XX，或编码的不是 UTF-8 文字'
          : '文本里有无法编码的字符（例如不成对的表情符号），请检查后重试'
      };
    }
    return { ok: false, message: '处理失败，请检查输入' };
  }
}

module.exports = { run };
