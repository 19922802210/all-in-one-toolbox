// 文本去重 / 排序（按行处理，纯函数）

// 比较函数：中文按拼音，数字按大小（第2条 排在 第10条 前面）。复用一个 Intl.Collator，
// 大列表不会每次比较都新建；环境不支持时退回 localeCompare，再不行按码点比较。
let COLLATOR = null;
try {
  COLLATOR = typeof Intl !== 'undefined' && Intl.Collator ? new Intl.Collator('zh-Hans-CN', { numeric: true }) : null;
} catch (e) {
  COLLATOR = null;
}
function compare(a, b) {
  if (COLLATOR) return COLLATOR.compare(a, b);
  try {
    return a.localeCompare(b, 'zh');
  } catch (e) {
    return a < b ? -1 : a > b ? 1 : 0;
  }
}

// opts: { trim, removeEmpty, dedupe, ignoreCase, sort: 'none' | 'asc' | 'desc' }
function process(text, opts = {}) {
  const s = String(text == null ? '' : text);
  if (!s.trim()) return { ok: false, message: '请先输入要处理的文本，每行一条' };
  let lines = s.split(/\r\n|\r|\n/);
  // 末尾的一个换行不算一行（与字数统计一致），否则「处理前 N 行」会多 1，结果末尾也会多一个空行
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  const before = lines.length;
  if (opts.trim) lines = lines.map((l) => l.trim());
  if (opts.removeEmpty) lines = lines.filter((l) => l.trim() !== '');
  if (opts.dedupe) {
    // 保留首次出现的顺序
    const seen = new Set();
    lines = lines.filter((l) => {
      const k = opts.ignoreCase ? l.toLowerCase() : l;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  if (opts.sort === 'asc') lines = lines.slice().sort(compare);
  else if (opts.sort === 'desc') lines = lines.slice().sort((a, b) => compare(b, a));
  return { ok: true, lines, text: lines.join('\n'), before, after: lines.length, removed: before - lines.length };
}

module.exports = { process, compare };
