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
  if (mode === 'check') return { ok: true, text: '', message: 'JSON 合法' + summary(value) };
  const out = mode === 'minify' ? JSON.stringify(value) : JSON.stringify(value, null, indent === 4 ? 4 : 2);
  return { ok: true, text: out, message: (mode === 'minify' ? '已压缩' : '已格式化') + summary(value) };
}

// 顶层类型与规模
function summary(value) {
  if (Array.isArray(value)) return `（数组，${value.length} 项）`;
  if (value && typeof value === 'object') return `（对象，${Object.keys(value).length} 个属性）`;
  return '（单个值）';
}

module.exports = { validate, lineCol, run };
