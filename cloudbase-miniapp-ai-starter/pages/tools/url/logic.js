// URL 编解码（纯函数）
// component：encodeURIComponent，适合参数值；full：encodeURI，适合整条网址（保留 : / ? & = # 等）。
// 解码时默认把 + 当作空格（表单提交和大多数网站查询串的写法），可以关掉。
// 编码用的 encodeURIComponent 会把 + 编成 %2B，所以默认开着也不影响「编码再解码」的往返。

const { t } = require('../../../utils/i18n');

// 找第一个解码失败的位置：% 后不是两位十六进制，或一组 %XX 拼不成合法 UTF-8。返回 { pos, why } 或 null
function badPercentAt(text) {
  const m = /%(?![0-9A-Fa-f]{2})/.exec(text);
  if (m) return { pos: m.index, why: 'whyHex' };
  const re = /(?:%[0-9A-Fa-f]{2})+/g;
  let g;
  while ((g = re.exec(text))) {
    try {
      decodeURIComponent(g[0]);
    } catch (e) {
      return { pos: g.index, why: 'whyUtf8' };
    }
  }
  return null;
}

// opts.plusSpace：解码时把 + 当空格，默认 true
function run(text, action, mode, opts = {}) {
  const s = String(text == null ? '' : text);
  if (!s) return { ok: false, message: t('tool_url.empty') };
  const enc = mode === 'full' ? encodeURI : encodeURIComponent;
  const dec = mode === 'full' ? decodeURI : decodeURIComponent;
  if (action === 'decode') {
    const src = opts.plusSpace === false ? s : s.replace(/\+/g, ' ');
    try {
      return { ok: true, text: dec(src) };
    } catch (e) {
      const b = badPercentAt(src);
      if (!b) return { ok: false, message: t('tool_url.badEncoding') };
      // 位置按字符计（表情算 1 个），给出出错处开头的一小段原文
      const at = Array.from(src.slice(0, b.pos)).length + 1;
      return { ok: false, message: t('tool_url.badAt', { n: at, frag: src.substr(b.pos, 9), why: t('tool_url.' + b.why) }) };
    }
  }
  try {
    return { ok: true, text: enc(s) };
  } catch (e) {
    return { ok: false, message: t('tool_url.cannotEncode') };
  }
}

module.exports = { run, badPercentAt };
