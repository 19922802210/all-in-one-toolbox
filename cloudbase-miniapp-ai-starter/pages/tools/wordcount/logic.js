// 字数统计（纯函数）
// 第三轮（对照自用版第二轮 R10 独立实现）：字符数按「看到的一个字」（字素簇）计：
// 👨‍👩‍👧（家庭，5 个码点）、🇨🇳（国旗，2 个码点）、👍🏽（带肤色）、e + 组合重音、\r\n 都算 1 个。
// 不依赖 Intl.Segmenter（小程序各端支持情况不一），自己按 Unicode 字素簇的主要规则合并；
// 引擎支持 \p{M} 时用它识别组合符，否则用常见组合符的码位范围。另外统计 UTF-8 字节数。
const { t } = require('../../../utils/i18n');

function probeMark() {
  try {
    return new RegExp('^\\p{M}$', 'u');
  } catch (e) {
    return null;
  }
}
let MARK = probeMark();
// eslint-disable-next-line no-misleading-character-class -- 有意按码位范围匹配组合符，不是要匹配整个字
const MARK_FALLBACK = /^[\u0300-\u036f\u0483-\u0489\u0591-\u05bd\u0610-\u061a\u064b-\u065f\u0900-\u0903\u093a-\u094f\u0e31\u0e34-\u0e3a\u0e47-\u0e4e\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\u302a-\u302f\u3099\u309a\ufe20-\ufe2f]$/;
const ZWJ = '\u200d';
const cp = (c) => c.codePointAt(0);
const isRegional = (c) => cp(c) >= 0x1f1e6 && cp(c) <= 0x1f1ff;
// 跟在前一个字后面、不单独成字的码点：组合符、变体选择符、肤色、标签符、按键框
function isExtend(c) {
  const n = cp(c);
  if ((n >= 0xfe00 && n <= 0xfe0f) || (n >= 0xe0100 && n <= 0xe01ef)) return true; // 变体选择符
  if (n >= 0x1f3fb && n <= 0x1f3ff) return true; // 肤色
  if (n >= 0xe0020 && n <= 0xe007f) return true; // 标签（英格兰等旗帜）
  if (n === 0x20e3) return true; // 按键框 1⃣
  return MARK ? MARK.test(c) : MARK_FALLBACK.test(c);
}

// 仅供测试：模拟不支持 \p{...} 的引擎（on=false）或恢复探测结果
function _useUnicodeProps(on) {
  MARK = on ? probeMark() : null;
}

// 字素簇个数
function graphemeCount(s) {
  const a = Array.from(s);
  let n = 0;
  for (let i = 0; i < a.length; i += 1) {
    n += 1;
    if (a[i] === '\r' && a[i + 1] === '\n') { i += 1; continue; }
    if (isRegional(a[i]) && a[i + 1] && isRegional(a[i + 1])) i += 1; // 国旗：两个区域指示符一对
    for (;;) {
      const next = a[i + 1];
      if (next === undefined) break;
      if (isExtend(next)) { i += 1; continue; }
      if (next === ZWJ) { i += a[i + 2] !== undefined ? 2 : 1; continue; } // ZWJ 把下一个字连进来
      break;
    }
  }
  return n;
}

// 没有组合符、ZWJ、代理对、区域指示符、\r 时可直接用 length（绝大多数纯中文/英文文本）
// eslint-disable-next-line no-misleading-character-class -- 有意按码位范围匹配组合符，不是要匹配整个字
const SIMPLE = /^[^\ud800-\udfff\u0300-\u036f\u0483-\u0489\u0591-\u065f\u0900-\u0e7f\u1ab0-\u1dff\u200d\u20d0-\u20ff\u302a-\u302f\u3099\u309a\ufe00-\ufe2f\r]*$/;
const charCount = (s) => (SIMPLE.test(s) ? s.length : graphemeCount(s));

// UTF-8 字节数；不成对的代理按 U+FFFD 计 3 字节
function utf8Bytes(s) {
  let n = 0;
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length && (s.charCodeAt(i + 1) & 0xfc00) === 0xdc00) { n += 4; i += 1; }
    else n += 3;
  }
  return n;
}

// 汉字：基本区、扩展 A、兼容区，以及扩展 B 到 H（代理对 \ud840-\ud88f）
const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]|[\ud840-\ud88f][\udc00-\udfff]/g;
// 英文词：拉丁字母（含 é ü ñ 等带重音的字母和组合重音）与数字，可带 don't、e-mail 这类写法
const LAT = 'A-Za-z0-9\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u024f\u1e00-\u1eff';
// eslint-disable-next-line no-misleading-character-class -- 有意按码位范围匹配组合符，不是要匹配整个字
const WORD = new RegExp(`[${LAT}][${LAT}\u0300-\u036f]*(?:['’\\-][${LAT}][${LAT}\u0300-\u036f]*)*`, 'g');

function count(text) {
  const s = String(text == null ? '' : text);
  if (!s) return { chars: 0, charsNoSpace: 0, cjk: 0, words: 0, lines: 0, paragraphs: 0, bytes: 0 };
  const chars = charCount(s);
  const charsNoSpace = charCount(s.replace(/\s/g, ''));
  const cjk = (s.match(CJK) || []).length;
  const words = (s.match(WORD) || []).length;
  // 行数：末尾的换行不算新的一行；全是空白时按 0 行
  const lines = s.trim() ? s.replace(/(\r\n|\r|\n)$/, '').split(/\r\n|\r|\n/).length : 0;
  // 段落：以空行分隔的非空块
  const paragraphs = s.split(/(?:\r\n|\r|\n)\s*(?:\r\n|\r|\n)/).filter((p) => p.trim()).length;
  return { chars, charsNoSpace, cjk, words, lines, paragraphs, bytes: utf8Bytes(s) };
}

// 页面展示用的行
function rows(c) {
  return [
    { label: t('tool_wordcount.chars'), value: c.chars },
    { label: t('tool_wordcount.charsNoSpace'), value: c.charsNoSpace },
    { label: t('tool_wordcount.cjk'), value: c.cjk },
    { label: t('tool_wordcount.words'), value: c.words },
    { label: t('tool_wordcount.lines'), value: c.lines },
    { label: t('tool_wordcount.paragraphs'), value: c.paragraphs },
    { label: t('tool_wordcount.bytes'), value: c.bytes || 0 }
  ];
}

// 复制用的文字摘要
function toText(c) {
  return rows(c).map((r) => t('common.kv', { k: r.label, v: r.value })).join('\n');
}

module.exports = { count, rows, toText, graphemeCount, utf8Bytes, _useUnicodeProps };
