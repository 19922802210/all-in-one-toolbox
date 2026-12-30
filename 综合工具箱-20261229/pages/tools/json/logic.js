// JSON 格式化 / 压缩 / 校验（纯函数）
// 不同 JS 引擎的 JSON.parse 报错信息不一致，所以这里自带一个严格校验器来定位错误的行和列。

const WS = ' \t\n\r';

// 校验文本，返回 { ok:true } 或 { ok:false, pos, reason }
function validate(text) {
  const s = String(text);
  let i = 0;
  const fail = (reason, pos = i) => { const e = { pos, reason }; throw e; };
  const skip = () => { while (i < s.length && WS.includes(s[i])) i += 1; };
  const describeChar = (c) => (c === undefined ? '文本意外结束' : `出现了意外的字符「${c}」`);

  function parseString() {
    i += 1; // 开头的引号
    while (i < s.length) {
      const c = s[i];
      if (c === '"') { i += 1; return; }
      if (c === '\\') {
        const n = s[i + 1];
        if (n === 'u') {
          if (!/^[0-9a-fA-F]{4}$/.test(s.slice(i + 2, i + 6))) fail('\\u 后面需要 4 位十六进制数', i);
          i += 6;
        } else if ('"\\/bfnrt'.includes(n) && n !== undefined) i += 2;
        else fail('不认识的转义写法', i);
      } else if (c < ' ') fail('字符串里不能直接换行或写控制字符', i);
      else i += 1;
    }
    fail('字符串没有结束的引号', s.length);
  }

  function parseNumber() {
    const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(s.slice(i));
    if (!m) fail('数字写法不对', i);
    i += m[0].length;
  }

  function parseValue(depth) {
    if (depth > 500) fail('嵌套层数太多');
    skip();
    const c = s[i];
    if (c === '{') {
      i += 1; skip();
      if (s[i] === '}') { i += 1; return; }
      for (;;) {
        skip();
        if (s[i] !== '"') fail('对象的属性名必须用双引号括起来，' + describeChar(s[i]));
        parseString(); skip();
        if (s[i] !== ':') fail('属性名后面需要冒号「:」，' + describeChar(s[i]));
        i += 1; parseValue(depth + 1); skip();
        if (s[i] === ',') { i += 1; continue; }
        if (s[i] === '}') { i += 1; return; }
        fail('这里需要逗号「,」或右花括号「}」，' + describeChar(s[i]));
      }
    } else if (c === '[') {
      i += 1; skip();
      if (s[i] === ']') { i += 1; return; }
      for (;;) {
        parseValue(depth + 1); skip();
        if (s[i] === ',') { i += 1; continue; }
        if (s[i] === ']') { i += 1; return; }
        fail('这里需要逗号「,」或右方括号「]」，' + describeChar(s[i]));
      }
    } else if (c === '"') parseString();
    else if (c === '-' || (c >= '0' && c <= '9')) parseNumber();
    else if (s.startsWith('true', i)) i += 4;
    else if (s.startsWith('false', i)) i += 5;
    else if (s.startsWith('null', i)) i += 4;
    else fail(describeChar(c));
  }

  try {
    parseValue(0); skip();
    if (i < s.length) fail('内容在这里应该已经结束，' + describeChar(s[i]));
    return { ok: true };
  } catch (e) {
    if (e && typeof e.pos === 'number') return { ok: false, pos: e.pos, reason: e.reason };
    return { ok: false, pos: i, reason: '无法解析' };
  }
}

// 字符位置 -> 行列（从 1 开始）
function lineCol(text, pos) {
  const before = String(text).slice(0, pos);
  const lines = before.split(/\r\n|\r|\n/);
  return { line: lines.length, column: lines[lines.length - 1].length + 1 };
}

// 按原文重排空白：数字、字符串原样照抄，不经过 JSON.parse/stringify，
// 这样超过 2^53 的整数、1e400、重复的键、\u 转义都不会被改掉。indent 为 0 时压缩。
// 只对已通过 validate 的文本调用
function reformat(s, indent) {
  let out = '';
  let depth = 0;
  let i = 0;
  const nl = () => (indent ? '\n' + ' '.repeat(indent * depth) : '');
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

// 统一入口：mode 为 'format' | 'minify' | 'check'；indent 为 2 或 4
function run(text, mode = 'format', indent = 2) {
  const s = String(text == null ? '' : text);
  if (!s.trim()) return { ok: false, message: '请先输入或粘贴 JSON' };
  const v = validate(s);
  if (!v.ok) {
    const { line, column } = lineCol(s, v.pos);
    return { ok: false, line, column, message: `第 ${line} 行第 ${column} 列：${v.reason}` };
  }
  let value;
  try {
    value = JSON.parse(s);
  } catch (e) {
    return { ok: false, message: '这段文本不是合法的 JSON' };
  }
  const note = hasUnsafeNumber(s) ? '；含超出 JS 精度的数字，已按原文保留' : '';
  if (mode === 'check') return { ok: true, text: '', message: 'JSON 合法' + summary(value) + note };
  const out = reformat(s, mode === 'minify' ? 0 : indent === 4 ? 4 : 2);
  return { ok: true, text: out, message: (mode === 'minify' ? '已压缩' : '已格式化') + summary(value) + note };
}

// 顶层类型与规模
function summary(value) {
  if (Array.isArray(value)) return `（数组，${value.length} 项）`;
  if (value && typeof value === 'object') return `（对象，${Object.keys(value).length} 个属性）`;
  return '（单个值）';
}

module.exports = { validate, lineCol, run, reformat, hasUnsafeNumber };
