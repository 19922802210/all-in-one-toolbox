// 大小写与命名风格转换（纯函数）

// 把一行文字拆成单词：识别空格、下划线、短横线，以及 camelCase 的大小写边界
function splitWords(line) {
  return String(line)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[\s_\-]+/)
    .filter(Boolean);
}

const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();

const MODES = [
  { id: 'upper', name: '全大写', sample: 'HELLO WORLD' },
  { id: 'lower', name: '全小写', sample: 'hello world' },
  { id: 'title', name: '首字母大写', sample: 'Hello World' },
  { id: 'camel', name: '驼峰', sample: 'helloWorld' },
  { id: 'snake', name: '下划线', sample: 'hello_world' },
  { id: 'kebab', name: '短横线', sample: 'hello-world' }
];

// 单行转换
function convertLine(line, mode) {
  switch (mode) {
    case 'upper': return line.toUpperCase();
    case 'lower': return line.toLowerCase();
    case 'title': return line.toLowerCase().replace(/(^|[\s\-_.,;:!?"“”()\[\]\/])([a-z])/g, (m, p, c) => p + c.toUpperCase());
    case 'camel': return splitWords(line).map((w, i) => (i === 0 ? w.toLowerCase() : cap(w))).join('');
    case 'snake': return splitWords(line).map((w) => w.toLowerCase()).join('_');
    case 'kebab': return splitWords(line).map((w) => w.toLowerCase()).join('-');
    default: return line;
  }
}

// 多行文本逐行转换，保留换行
function convert(text, mode) {
  const s = String(text == null ? '' : text);
  if (!s.trim()) return { ok: false, message: '请先输入要转换的文字' };
  if (!MODES.some((m) => m.id === mode)) return { ok: false, message: '请选择一种转换方式' };
  return { ok: true, text: s.split(/(\r\n|\r|\n)/).map((part, i) => (i % 2 ? part : convertLine(part, mode))).join('') };
}

module.exports = { MODES, splitWords, convertLine, convert };
