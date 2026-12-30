// JSON 格式化 / 压缩 / 校验（纯函数）
// 不同 JS 引擎的 JSON.parse 报错信息不一致，所以这里自带一个严格校验器来定位错误的行和列。
// 第三轮（对照自用版第二轮 R4–R8 独立实现，文案走语言包）：
// - 开头的 BOM（U+FEFF，记事本另存的文件常带）自动去掉并提示；
// - 重复的键原样保留，并提示键名和行号（很多程序读取时只留最后一个）；
// - 尾逗号指向逗号本身；单引号、注释、前导 0、NaN/Infinity、全角空格、中文标点、没加引号的属性名都有专门提示；
// - 列号按字符计（一个表情算 1 列），并给出出错位置附近的原文；
// - 格式化按原文重排空白，不经过 JSON.parse/stringify：大整数、重复的键、\u 转义都原样保留；
// - 缩进可选 2 空格、4 空格或 Tab；数字用粘连正则就地匹配，不对每个数字取「剩余全文」的子串。

const { t } = require('../../../utils/i18n');

const WS = ' \t\n\r';
const NUM = /-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/y;
const NON_STD = /^(NaN|-?Infinity|undefined)/;
const CN_PUNCT = '，：“”‘’［］｛｝';
const MAX_DUPS = 5;

// 出错处的第一个字符（按码点取，表情不会被拆成半个）
const charAt = (s, i) => Array.from(s.slice(i, i + 2))[0];

// 遇到不该出现的字符时，尽量说清楚是什么问题。expectKey 是「这里本来需要什么」的文案 key（带 {d}）
function explain(s, i, expectKey) {
  const c = s[i];
  if (c === undefined) return t('tool_json.expEnd');
  if (c === "'") return t('tool_json.expSingleQuote');
  if (c === '/' && (s[i + 1] === '/' || s[i + 1] === '*')) return t('tool_json.expComment');
  if (c === '\u3000') return t('tool_json.expFullSpace');
  if (c === '\ufeff') return t('tool_json.expBom');
  if (CN_PUNCT.includes(c)) return t('tool_json.expCnPunct', { c });
  const ns = NON_STD.exec(s.slice(i, i + 9));
  if (ns) return t('tool_json.expNonStd', { w: ns[1] });
  return t(expectKey, { d: t('tool_json.unexpectedChar', { c: charAt(s, i) }) });
}

// 校验文本，返回 { ok:true, duplicates:[{ key, pos }], duplicateCount } 或 { ok:false, pos, reason }
function validate(text) {
  const s = String(text);
  let i = 0;
  const duplicates = [];
  let duplicateCount = 0;
  const fail = (reason, pos = i) => { const e = { pos, reason }; throw e; };
  const skip = () => { while (i < s.length && WS.includes(s[i])) i += 1; };

  // 返回开头引号的位置
  function parseString() {
    const start = i;
    i += 1; // 开头的引号
    while (i < s.length) {
      const c = s[i];
      if (c === '"') { i += 1; return start; }
      if (c === '\\') {
        const n = s[i + 1];
        if (n === 'u') {
          if (!/^[0-9a-fA-F]{4}$/.test(s.slice(i + 2, i + 6))) fail(t('tool_json.errUnicode'), i);
          i += 6;
        } else if (n !== undefined && '"\\/bfnrt'.includes(n)) i += 2;
        else fail(t('tool_json.errEscape'), i);
      } else if (c < ' ') fail(c === '\n' || c === '\r' ? t('tool_json.errNewline') : t('tool_json.errControl'), i);
      else i += 1;
    }
    fail(t('tool_json.errStringEnd'), start);
    return start;
  }

  function parseNumber() {
    NUM.lastIndex = i;
    const m = NUM.exec(s);
    if (!m) {
      if (s.startsWith('-Infinity', i)) fail(explain(s, i, 'tool_json.needValue'), i);
      fail(s[i] === '-' ? t('tool_json.errMinus') : t('tool_json.errNumber'), i);
    }
    if (m[1] === '0' && /[0-9]/.test(s[i + m[0].length] || '') && !m[2] && !m[3]) fail(t('tool_json.errLeadingZero'), i);
    if (s[i + m[0].length] === '.') fail(t('tool_json.errDecimal'), i + m[0].length);
    i += m[0].length;
  }

  function parseValue(depth) {
    if (depth > 500) fail(t('tool_json.errDepth'));
    skip();
    const c = s[i];
    if (c === '{') {
      i += 1; skip();
      if (s[i] === '}') { i += 1; return; }
      const seen = new Set();
      for (;;) {
        skip();
        if (s[i] !== '"') {
          if (/[A-Za-z_$]/.test(s[i] || '') && !NON_STD.test(s.slice(i, i + 9))) fail(t('tool_json.errKeyBare'));
          fail(explain(s, i, 'tool_json.errKeyQuote'));
        }
        const start = parseString();
        // 按解码后的键名查重："\u0061" 与 "a" 算同一个键
        const key = JSON.parse(s.slice(start, i));
        if (seen.has(key)) {
          duplicateCount += 1;
          if (duplicates.length < MAX_DUPS) duplicates.push({ key, pos: start });
        } else seen.add(key);
        skip();
        if (s[i] !== ':') fail(explain(s, i, 'tool_json.errColon'));
        i += 1; parseValue(depth + 1); skip();
        if (s[i] === ',') {
          const comma = i;
          i += 1; skip();
          if (s[i] === '}') fail(t('tool_json.errTrailingComma'), comma);
          continue;
        }
        if (s[i] === '}') { i += 1; return; }
        fail(explain(s, i, 'tool_json.errCommaObj'));
      }
    } else if (c === '[') {
      i += 1; skip();
      if (s[i] === ']') { i += 1; return; }
      for (;;) {
        parseValue(depth + 1); skip();
        if (s[i] === ',') {
          const comma = i;
          i += 1; skip();
          if (s[i] === ']') fail(t('tool_json.errTrailingComma'), comma);
          continue;
        }
        if (s[i] === ']') { i += 1; return; }
        fail(explain(s, i, 'tool_json.errCommaArr'));
      }
    } else if (c === '"') parseString();
    else if (c === '-' || (c >= '0' && c <= '9')) parseNumber();
    else if (s.startsWith('true', i)) i += 4;
    else if (s.startsWith('false', i)) i += 5;
    else if (s.startsWith('null', i)) i += 4;
    else fail(explain(s, i, 'tool_json.needValue'));
  }

  try {
    parseValue(0); skip();
    if (i < s.length) fail(explain(s, i, 'tool_json.errTrailing'));
    return { ok: true, duplicates, duplicateCount };
  } catch (e) {
    if (e && typeof e.pos === 'number') return { ok: false, pos: e.pos, reason: e.reason };
    return { ok: false, pos: i, reason: t('tool_json.errParse') };
  }
}

// 字符位置 -> 行列（从 1 开始）。列按字符计，表情、生僻字算 1 列
function lineCol(text, pos) {
  const before = String(text).slice(0, pos);
  const lines = before.split(/\r\n|\r|\n/);
  return { line: lines.length, column: Array.from(lines[lines.length - 1]).length + 1 };
}

// 出错位置附近的原文（同一行内前后各最多 15 个 UTF-16 单元），出错处用 ▶ 标出，方便在手机上找
function excerpt(text, pos) {
  const s = String(text);
  const nl = (c) => c === '\n' || c === '\r';
  let a = pos;
  while (a > 0 && pos - a < 15 && !nl(s[a - 1])) a -= 1;
  let b = pos;
  while (b < s.length && b - pos < 15 && !nl(s[b])) b += 1;
  // 不在代理对中间截断
  if (a > 0 && /[\udc00-\udfff]/.test(s[a] || '')) a += 1;
  if (b < s.length && /[\udc00-\udfff]/.test(s[b] || '')) b += 1;
  const head = a > 0 && !nl(s[a - 1]) ? '…' : '';
  const tail = b < s.length && !nl(s[b]) ? '…' : '';
  return head + s.slice(a, pos) + '▶' + s.slice(pos, b) + tail;
}

// 按原文重排空白：数字、字符串原样照抄，不经过 JSON.parse/stringify，
// 这样超过 2^53 的整数、1e400、重复的键、\u 转义都不会被改掉。indent 为 0 时压缩。
// 只对已通过 validate 的文本调用
function reformat(s, indent) {
  let out = '';
  let depth = 0;
  let i = 0;
  const unit = indent === '\t' ? '\t' : ' '.repeat(indent || 0); // indent 可为 2、4 或 '\t'
  const nl = () => (indent ? '\n' + unit.repeat(depth) : '');
  while (i < s.length) {
    const c = s[i];
    if (WS.includes(c)) { i += 1; continue; }
    if (c === '"') {
      let j = i + 1;
      while (s[j] !== '"') j += s[j] === '\\' ? 2 : 1;
      out += s.slice(i, j + 1);
      i = j + 1;
    } else if (c === '{' || c === '[') {
      const close = c === '{' ? '}' : ']';
      let j = i + 1;
      while (j < s.length && WS.includes(s[j])) j += 1;
      if (s[j] === close) { out += c + close; i = j + 1; continue; }
      depth += 1;
      out += c + nl();
      i += 1;
    } else if (c === '}' || c === ']') {
      depth -= 1;
      out += nl() + c;
      i += 1;
    } else if (c === ',') {
      out += ',' + nl();
      i += 1;
    } else if (c === ':') {
      out += indent ? ': ' : ':';
      i += 1;
    } else {
      let j = i;
      while (j < s.length && !WS.includes(s[j]) && !',:]}'.includes(s[j])) j += 1;
      out += s.slice(i, j);
      i = j;
    }
  }
  return out;
}

// 文本里有没有 JS 数字表示不了的值（超过安全整数的整数、溢出成 Infinity、下溢成 0 的数）
function hasUnsafeNumber(s) {
  const re = /"(?:[^"\\]|\\.)*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
  let m;
  while ((m = re.exec(s))) {
    const x = m[0];
    if (x[0] === '"') continue;
    const n = Number(x);
    if (!Number.isFinite(n)) return true;
    if (/^-?\d+$/.test(x) && !Number.isSafeInteger(n)) return true;
    if (n === 0 && /[1-9]/.test(x.split(/[eE]/)[0])) return true;
  }
  return false;
}

// 重复键的提示：键名、行号，最多列 MAX_DUPS 个
function duplicateNote(s, v) {
  const list = v.duplicates.map((d) => t('tool_json.dupItem', { k: d.key, line: lineCol(s, d.pos).line })).join(t('tool_json.dupSep'));
  return t('tool_json.duplicates', { n: v.duplicateCount, list, more: v.duplicateCount > v.duplicates.length ? t('tool_json.dupMore') : '' });
}

// 统一入口：mode 为 'format' | 'minify' | 'check'；indent 为 2、4 或 'tab'
function run(text, mode = 'format', indent = 2) {
  let s = String(text == null ? '' : text);
  if (!s.trim()) return { ok: false, message: t('tool_json.empty') };
  const notes = [];
  let bom = false;
  if (s.charCodeAt(0) === 0xfeff) {
    s = s.slice(1);
    bom = true;
    notes.push(t('tool_json.bomRemoved'));
  }
  const v = validate(s);
  if (!v.ok) {
    const { line, column } = lineCol(s, v.pos);
    const near = excerpt(s, v.pos);
    return { ok: false, line, column, excerpt: near, bom, message: t('tool_json.position', { line, col: column, reason: v.reason, near }) };
  }
  let value;
  try {
    value = JSON.parse(s);
  } catch (e) {
    return { ok: false, message: t('tool_json.invalid') };
  }
  if (v.duplicateCount) notes.push(duplicateNote(s, v));
  if (hasUnsafeNumber(s)) notes.push(t('tool_json.unsafeNumber'));
  const sep = t('tool_json.noteSep');
  const note = notes.length ? sep + notes.join(sep) : '';
  const extra = { bom, duplicates: v.duplicates, duplicateCount: v.duplicateCount };
  if (mode === 'check') return Object.assign({ ok: true, text: '', message: t('tool_json.valid') + summary(value) + note }, extra);
  const unit = mode === 'minify' ? 0 : indent === 'tab' ? '\t' : indent === 4 ? 4 : 2;
  const out = reformat(s, unit);
  return Object.assign({ ok: true, text: out, message: (mode === 'minify' ? t('tool_json.minified') : t('tool_json.formatted')) + summary(value) + note }, extra);
}

// 顶层类型与规模
function summary(value) {
  if (Array.isArray(value)) return t('tool_json.sumArray', { n: value.length });
  if (value && typeof value === 'object') return t('tool_json.sumObject', { n: Object.keys(value).length });
  return t('tool_json.sumValue');
}

module.exports = { validate, lineCol, excerpt, run, reformat, hasUnsafeNumber };
