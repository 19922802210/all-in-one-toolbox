// 大小写与命名风格转换（纯函数）
// 第三轮（对照自用版第二轮 R9 独立实现）拆词规则：
// - 字母（任何文字，含中文、带重音的字母）和数字算词的一部分，其余字符（空格、_ - . / 标点、表情）都是分隔符；
// - 小写或数字后接大写处断开（fooBar、v2Api）；连续大写后接「大写+小写」处断开（XMLHttp → XML Http）；数字归前一个词。
// 小程序的 JS 引擎不一定支持正则的 \p{...}，所以先探测，不支持时用常见文字的码位范围兜底；
// 大小写判断用 toUpperCase/toLowerCase，对所有引擎都一样。新增大驼峰（PascalCase）。
const { t } = require('../../../utils/i18n');

function probeWordChar() {
  try {
    return new RegExp('^[\\p{L}\\p{N}\\p{M}]$', 'u');
  } catch (e) {
    return null;
  }
}
let WORD_CHAR = probeWordChar();
// 兜底：拉丁、希腊、西里尔等有大小写的字母由 isCased 判断；这里补上没有大小写的常见文字、组合符和数字
// eslint-disable-next-line no-misleading-character-class -- 有意按码位范围匹配组合符，不是要匹配整个字
const FALLBACK_WORD = /^(?:[0-9\u0300-\u036f\u0600-\u06ff\u0900-\u097f\u0e00-\u0e7f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uf900-\ufaff\uff10-\uff19]|[\ud840-\ud88f][\udc00-\udfff])$/;

const isUpper = (c) => c !== c.toLowerCase() && c === c.toUpperCase();
const isLower = (c) => c !== c.toUpperCase() && c === c.toLowerCase();
const isCased = (c) => c.toLowerCase() !== c.toUpperCase();
const isDigit = (c) => /^[0-9\uff10-\uff19]$/.test(c);
function isWordChar(c) {
  if (WORD_CHAR) return WORD_CHAR.test(c);
  return isCased(c) || FALLBACK_WORD.test(c);
}

// 仅供测试：模拟不支持 \p{...} 的引擎（on=false）或恢复探测结果
function _useUnicodeProps(on) {
  WORD_CHAR = on ? probeWordChar() : null;
}

// 把一行文字拆成单词
function splitWords(line) {
  const chars = Array.from(String(line));
  const words = [];
  let cur = [];
  const flush = () => { if (cur.length) words.push(cur.join('')); cur = []; };
  for (let i = 0; i < chars.length; i += 1) {
    const c = chars[i];
    if (!isWordChar(c)) { flush(); continue; }
    const prev = cur.length ? cur[cur.length - 1] : '';
    const next = chars[i + 1] || '';
    if (prev && isUpper(c)) {
      // fooBar / v2Api：小写或数字后接大写
      if (isLower(prev) || isDigit(prev)) flush();
      // XMLHttp：连续大写后接「大写+小写」，在最后一个大写前断开
      else if (isUpper(prev) && isLower(next)) flush();
    }
    cur.push(c);
  }
  flush();
  return words;
}

// 首字母大写、其余小写（按码点取首字，避免把生僻字、表情拆成半个）
function cap(w) {
  const a = Array.from(w);
  return a.length ? a[0].toUpperCase() + a.slice(1).join('').toLowerCase() : w;
}

// 每个词首字母大写：词首指行首或前一个字符不是字母、数字、撇号（don't 不会变成 Don'T）；带重音的字母也认
function titleCase(line) {
  const chars = Array.from(String(line).toLowerCase());
  let prev = '';
  return chars.map((c) => {
    const out = (!prev || (!isWordChar(prev) && prev !== "'" && prev !== '’')) && isLower(c) ? c.toUpperCase() : c;
    prev = c;
    return out;
  }).join('');
}

// 名称按界面语言取词（locales 的 tool_case 分区）
const mode = (id, sample) => ({ id, sample, get name() { return t('tool_case.' + id); } });
const MODES = [
  mode('upper', 'HELLO WORLD'),
  mode('lower', 'hello world'),
  mode('title', 'Hello World'),
  mode('camel', 'helloWorld'),
  mode('pascal', 'HelloWorld'),
  mode('snake', 'hello_world'),
  mode('kebab', 'hello-world')
];
const NAMING = ['camel', 'pascal', 'snake', 'kebab'];

// 给页面用的转换方式列表（每次现取，保证是当前语言）
const modeRows = () => MODES.map((m) => ({ id: m.id, name: m.name, sample: m.sample }));

// 单行转换
function convertLine(line, mode) {
  switch (mode) {
    case 'upper': return line.toUpperCase();
    case 'lower': return line.toLowerCase();
    case 'title': return titleCase(line);
    case 'camel': return splitWords(line).map((w, i) => (i === 0 ? w.toLowerCase() : cap(w))).join('');
    case 'pascal': return splitWords(line).map(cap).join('');
    case 'snake': return splitWords(line).map((w) => w.toLowerCase()).join('_');
    case 'kebab': return splitWords(line).map((w) => w.toLowerCase()).join('-');
    default: return line;
  }
}

// 多行文本逐行转换，保留换行
function convert(text, mode) {
  const s = String(text == null ? '' : text);
  if (!s.trim()) return { ok: false, message: t('tool_case.empty') };
  if (!MODES.some((m) => m.id === mode)) return { ok: false, message: t('tool_case.noMode') };
  const out = s.split(/(\r\n|\r|\n)/).map((part, i) => (i % 2 ? part : convertLine(part, mode))).join('');
  if (NAMING.includes(mode) && !out.trim()) return { ok: false, message: t('tool_case.noWords') };
  return { ok: true, text: out };
}

module.exports = { modeRows, MODES, splitWords, convertLine, convert, titleCase, _useUnicodeProps };
