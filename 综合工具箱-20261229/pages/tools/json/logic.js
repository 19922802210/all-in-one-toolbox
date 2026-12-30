// JSON 格式化 / 压缩 / 校验（纯函数）
// 不同 JS 引擎的 JSON.parse 报错信息不一致，所以这里自带一个严格校验器来定位错误的行和列。
// 2026-12 第二轮（与网页版个人工具集对齐）：
// - 开头的 BOM（U+FEFF，记事本另存的文件常带）自动去掉并提示；
// - 重复的键原样保留，并提示键名和行号（很多程序读取时只留最后一个）；
// - 尾逗号指向逗号本身；单引号、注释、前导 0、NaN/Infinity、全角空格、中文标点、没加引号的属性名都有专门的中文提示；
// - 列号按字符计（一个表情算 1 列），并给出出错位置附近的原文；
// - 数字用粘连正则就地匹配，不再对每个数字取一次「剩余全文」的子串。Node（V8）里子串不复制，实测没有差别；
//   改掉是为了不依赖各端引擎的这项优化（真机未测）。

const WS = ' \t\n\r';
const NUM = /-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/y;
const MAX_DUPS = 5;

// 遇到不该出现的字符时，尽量说清楚是什么问题
function explain(s, i, expected) {
  const c = s[i];
  if (c === undefined) return '文本意外结束，可能少了右括号或引号';
  if (c === "'") return 'JSON 的字符串和属性名要用双引号「"」，不能用单引号';
  if (c === '/' && (s[i + 1] === '/' || s[i + 1] === '*')) return 'JSON 不支持注释，请删掉 // 或 /* */ 注释';
  if (c === '\u3000') return '这里有一个全角空格，请换成普通空格或删掉';
  if (c === '\ufeff') return '这里有一个看不见的 BOM 字符（U+FEFF），请删掉';
  if ('，：“”‘’［］｛｝'.includes(c)) return `这里是中文标点「${c}」，JSON 要用英文标点`;
  if (/^(NaN|-?Infinity|undefined)/.test(s.slice(i, i + 9))) return `JSON 不支持 ${/^(NaN|-?Infinity|undefined)/.exec(s.slice(i, i + 9))[1]}，可以改成 null 或字符串`;
  return `${expected}，出现了意外的字符「${Array.from(s.slice(i, i + 2))[0]}」`;
}

// 校验文本，返回 { ok:true, duplicates:[{ key, pos }] } 或 { ok:false, pos, reason }
function validate(text) {
  const s = String(text);
  let i = 0;
  const duplicates = [];
  const fail = (reason, pos = i) => { const e = { pos, reason }; throw e; };
  const skip = () => { while (i < s.length && WS.includes(s[i])) i += 1; };

  function parseString() {
    const start = i;
    i += 1; // 开头的引号
    while (i < s.length) {
      const c = s[i];
      if (c === '"') { i += 1; return start; }
      if (c === '\\') {
        const n = s[i + 1];
        if (n === 'u') {
          if (!/^[0-9a-fA-F]{4}$/.test(s.slice(i + 2, i + 6))) fail('\\u 后面需要 4 位十六进制数', i);
          i += 6;
        } else if (n !== undefined && '"\\/bfnrt'.includes(n)) i += 2;
        else fail('不认识的转义写法，反斜杠后只能是 " \\ / b f n r t u', i);
      } else if (c < ' ') fail(c === '\n' || c === '\r' ? '字符串里不能直接换行，请写成 \\n' : '字符串里不能直接写控制字符（如 Tab），请写成 \\t 等转义', i);
      else i += 1;
    }
    fail('字符串没有结束的引号', start);
    return start;
  }

  function parseNumber() {
    NUM.lastIndex = i;
    const m = NUM.exec(s);
    if (!m) {
      if (s.startsWith('-Infinity', i)) fail(explain(s, i, ''), i);
      fail(s[i] === '-' ? '负号后面需要数字' : '数字写法不对', i);
    }
    if (m[1] === '0' && /[0-9]/.test(s[i + m[0].length] || '') && !m[2] && !m[3]) fail('数字不能以 0 开头（例如 01），需要的话写成字符串 "01"', i);
    if (s[i + m[0].length] === '.') fail('小数点后面需要数字', i + m[0].length);
    i += m[0].length;
  }

  function parseValue(depth) {
    if (depth > 500) fail('嵌套层数太多（超过 500 层）');
    skip();
    const c = s[i];
    if (c === '{') {
      i += 1; skip();
      if (s[i] === '}') { i += 1; return; }
      const seen = new Set();
      for (;;) {
        skip();
        if (s[i] !== '"') {
          if (/[A-Za-z_$]/.test(s[i] || '')) fail('属性名必须用双引号括起来');
          fail(explain(s, i, '这里需要用双引号括起来的属性名'));
        }
        const start = parseString();
        const key = JSON.parse(s.slice(start, i));
        if (seen.has(key)) { if (duplicates.length < MAX_DUPS) duplicates.push({ key, pos: start }); duplicates.total = (duplicates.total || 0) + 1; }
        else seen.add(key);
        skip();
        if (s[i] !== ':') fail(explain(s, i, '属性名后面需要冒号「:」'));
        i += 1; parseValue(depth + 1); skip();
        if (s[i] === ',') {
          const comma = i;
          i += 1; skip();
          if (s[i] === '}') fail('最后一项后面多了一个逗号「,」，请删掉', comma);
          continue;
        }
        if (s[i] === '}') { i += 1; return; }
        fail(explain(s, i, '这里需要逗号「,」或右花括号「}」'));
      }
    } else if (c === '[') {
      i += 1; skip();
      if (s[i] === ']') { i += 1; return; }
      for (;;) {
        parseValue(depth + 1); skip();
        if (s[i] === ',') {
          const comma = i;
          i += 1; skip();
          if (s[i] === ']') fail('最后一项后面多了一个逗号「,」，请删掉', comma);
          continue;
        }
        if (s[i] === ']') { i += 1; return; }
        fail(explain(s, i, '这里需要逗号「,」或右方括号「]」'));
      }
    } else if (c === '"') parseString();
    else if (c === '-' || (c >= '0' && c <= '9')) parseNumber();
    else if (s.startsWith('true', i)) i += 4;
    else if (s.startsWith('false', i)) i += 5;
    else if (s.startsWith('null', i)) i += 4;
    else fail(explain(s, i, '这里需要一个值（字符串、数字、对象、数组、true、false 或 null）'));
  }

  try {
    parseValue(0); skip();
    if (i < s.length) fail(explain(s, i, '内容在这里应该已经结束'));
    return { ok: true, duplicates, duplicateCount: duplicates.total || 0 };
  } catch (e) {
    if (e && typeof e.pos === 'number') return { ok: false, pos: e.pos, reason: e.reason };
    return { ok: false, pos: i, reason: '无法解析' };
  }
}

// 字符位置 -> 行列（从 1 开始）。列按字符计，表情、生僻字算 1 列
function lineCol(text, pos) {
  const before = String(text).slice(0, pos);
  const lines = before.split(/\r\n|\r|\n/);
  return { line: lines.length, column: Array.from(lines[lines.length - 1]).length + 1 };
}

// 出错位置附近的原文（同一行内前后各最多 15 个字符），出错处用 ▶ 标出，方便在手机上找
function excerpt(text, pos) {
  const s = String(text);
  const nl = (c) => c === '\n' || c === '\r';
  let a = pos;
  while (a > 0 && pos - a < 15 && !nl(s[a - 1])) a -= 1;
  let b = pos;
  while (b < s.length && b - pos < 15 && !nl(s[b])) b += 1;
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
    const t = m[0];
    if (t[0] === '"') continue;
    const n = Number(t);
    if (!Number.isFinite(n)) return true;
    if (/^-?\d+$/.test(t) && !Number.isSafeInteger(n)) return true;
    if (n === 0 && /[1-9]/.test(t.split(/[eE]/)[0])) return true;
  }
  return false;
}

// 统一入口：mode 为 'format' | 'minify' | 'check'；indent 为 2、4 或 'tab'
function run(text, mode = 'format', indent = 2) {
  let s = String(text == null ? '' : text);
  if (!s.trim()) return { ok: false, message: '请先输入或粘贴 JSON' };
  const notes = [];
  if (s.charCodeAt(0) === 0xfeff) {
    s = s.slice(1);
    notes.push('已去掉开头看不见的 BOM 字符（U+FEFF）');
  }
  const v = validate(s);
  if (!v.ok) {
    const { line, column } = lineCol(s, v.pos);
    return { ok: false, line, column, excerpt: excerpt(s, v.pos), message: `第 ${line} 行第 ${column} 列：${v.reason}。附近原文：${excerpt(s, v.pos)}` };
  }
  let value;
  try {
    value = JSON.parse(s);
  } catch (e) {
    return { ok: false, message: '这段文本不是合法的 JSON' };
  }
  if (v.duplicateCount) {
    const list = v.duplicates.map((d) => `「${d.key}」（第 ${lineCol(s, d.pos).line} 行）`).join('、');
    notes.push(`有 ${v.duplicateCount} 处重复的键：${list}${v.duplicateCount > v.duplicates.length ? ' 等' : ''}，已全部原样保留；很多程序读取时只保留最后一个`);
  }
  if (hasUnsafeNumber(s)) notes.push('含超出 JS 精度的数字，已按原文保留');
  const note = notes.length ? '；' + notes.join('；') : '';
  if (mode === 'check') return { ok: true, text: '', message: 'JSON 合法' + summary(value) + note };
  const unit = mode === 'minify' ? 0 : indent === 'tab' ? '\t' : indent === 4 ? 4 : 2;
  const out = reformat(s, unit);
  return { ok: true, text: out, message: (mode === 'minify' ? '已压缩' : '已格式化') + summary(value) + note };
}

// 顶层类型与规模
function summary(value) {
  if (Array.isArray(value)) return `（数组，${value.length} 项）`;
  if (value && typeof value === 'object') return `（对象，${Object.keys(value).length} 个属性）`;
  return '（单个值）';
}

module.exports = { validate, lineCol, excerpt, run, reformat, hasUnsafeNumber };
