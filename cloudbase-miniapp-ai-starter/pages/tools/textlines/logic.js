// 文本去重 / 排序（按行处理，纯函数）
// 第三轮（对照自用版第二轮 R11 独立实现）：末尾的一个换行不算一行；数字按大小排序（第2条 排在 第10条 前面），
// 复用一个 Intl.Collator，不在每次比较时新建。
const { t } = require('../../../utils/i18n');

function makeCollator() {
  try {
    return typeof Intl !== 'undefined' && Intl.Collator ? new Intl.Collator('zh-Hans-CN', { numeric: true }) : null;
  } catch (e) {
    return null;
  }
}
let COLLATOR = makeCollator();

// 仅供测试：模拟没有 Intl.Collator 的引擎（on=false）或恢复
function _useCollator(on) {
  COLLATOR = on ? makeCollator() : null;
}

// 环境不支持 Intl.Collator 时的退路：把连续数字当成整数比较，其余按 localeCompare，再不行按码点
const CHUNK = /(\d+)|(\D+)/g;
function fallbackCompare(a, b) {
  const xa = String(a).match(CHUNK) || [];
  const xb = String(b).match(CHUNK) || [];
  for (let i = 0; i < Math.min(xa.length, xb.length); i += 1) {
    const p = xa[i];
    const q = xb[i];
    if (p === q) continue;
    if (/^\d/.test(p) && /^\d/.test(q)) {
      const u = p.replace(/^0+(?=\d)/, '');
      const v = q.replace(/^0+(?=\d)/, '');
      if (u.length !== v.length) return u.length - v.length;
      if (u !== v) return u < v ? -1 : 1;
      continue;
    }
    try {
      const r = p.localeCompare(q, 'zh');
      if (r) return r;
    } catch (e) {
      return p < q ? -1 : 1;
    }
  }
  return xa.length - xb.length;
}

// 比较函数：中文按拼音，数字按大小
function compare(a, b) {
  return COLLATOR ? COLLATOR.compare(a, b) : fallbackCompare(a, b);
}

// opts: { trim, removeEmpty, dedupe, ignoreCase, sort: 'none' | 'asc' | 'desc' }
function process(text, opts = {}) {
  const s = String(text == null ? '' : text);
  if (!s.trim()) return { ok: false, message: t('tool_textlines.empty') };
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

module.exports = { process, compare, fallbackCompare, _useCollator };
