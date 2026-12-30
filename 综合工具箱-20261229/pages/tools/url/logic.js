// URL 编解码（纯函数）
// component：encodeURIComponent，适合参数值；full：encodeURI，适合整条网址（保留 : / ? & = # 等）。
// 解码时默认把 + 当作空格（表单提交和大多数网站查询串的写法），与综合工具箱网页版一致；可关掉。
// 编码用的 encodeURIComponent 会把 + 编成 %2B，所以默认开着也不影响「编码再解码」的往返。

// 定位第一个解码失败的位置：% 后不是两位十六进制，或一组 %XX 不是合法 UTF-8
function badPercentAt(t) {
  const m = /%(?![0-9A-Fa-f]{2})/.exec(t);
  if (m) return { pos: m.index, why: '% 后面应该是两位十六进制数' };
  const re = /(?:%[0-9A-Fa-f]{2})+/g;
  let g;
  while ((g = re.exec(t))) {
    try {
      decodeURIComponent(g[0]);
    } catch (e) {
      return { pos: g.index, why: '这组 %XX 拼不成合法的 UTF-8 文字' };
    }
  }
  return null;
}

// opts.plusSpace：解码时把 + 当空格，默认 true
function run(text, action, mode, opts = {}) {
  const s = String(text == null ? '' : text);
  if (!s) return { ok: false, message: '请先输入要处理的文本' };
  const enc = mode === 'full' ? encodeURI : encodeURIComponent;
  const dec = mode === 'full' ? decodeURI : decodeURIComponent;
  if (action === 'decode') {
    const src = opts.plusSpace === false ? s : s.replace(/\+/g, ' ');
    try {
      return { ok: true, text: dec(src) };
    } catch (e) {
      const b = badPercentAt(src);
      if (!b) return { ok: false, message: '这段文本不是有效的 URL 编码，可能有不完整的 %XX，或编码的不是 UTF-8 文字' };
      const at = Array.from(src.slice(0, b.pos)).length + 1;
      return { ok: false, message: `这段文本不是有效的 URL 编码：第 ${at} 个字符「${src.substr(b.pos, 9)}」处，${b.why}` };
    }
  }
  try {
    return { ok: true, text: enc(s) };
  } catch (e) {
    return { ok: false, message: '文本里有无法编码的字符（例如残缺的表情符号），请检查后重试' };
  }
}

module.exports = { run, badPercentAt };
