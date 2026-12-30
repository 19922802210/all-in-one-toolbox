// 时间戳转换（纯函数）
// 判断规则（按绝对值）：< 1e11 视为秒（约 11 位以内，到公元 5138 年）；< 1e14 视为毫秒（13 位左右）；
// < 1e17 视为微秒（16 位左右，常见于 Python/Go/数据库）；再大视为纳秒（19 位左右）。
// 代价：1973 年 3 月以前的毫秒时间戳会被当成秒，公元 5138 年以后的毫秒时间戳会被当成微秒。
// 第三轮（对照自用版第二轮 R12、R13 独立实现）：换算按十进制字符串移动小数点再向下取整，不经过浮点；
// 日期转时间戳接受本工具自己输出的 ISO 写法（小数秒、Z、+08:00）。
const { t } = require('../../../utils/i18n');

const MAX_MS = 8.64e15; // Date 能表示的最大毫秒数

const pad = (n, w = 2) => String(n).padStart(w, '0');
const UNIT_TO_MS = { s: 1000, ms: 1, us: 1e-3, ns: 1e-6 };
const UNIT_KEYS = { s: 'tool_timestamp.unitSec', ms: 'tool_timestamp.unitMs', us: 'tool_timestamp.unitUs', ns: 'tool_timestamp.unitNs' };
const unitName = (unit) => t(UNIT_KEYS[unit] || UNIT_KEYS.ms);
const SHIFT = { s: 3, ms: 0, us: -3, ns: -6 }; // 换算成毫秒时小数点右移的位数

// 解析时间戳文本，返回 { ok, ms, unit } 或 { ok:false, message }
function parseTimestamp(text) {
  const s = String(text == null ? '' : text).trim();
  if (!s) return { ok: false, message: t('tool_timestamp.empty') };
  if (!/^-?\d+(\.\d+)?$/.test(s)) return { ok: false, message: t('tool_timestamp.notNumber') };
  const a = Math.abs(Number(s));
  const unit = a < 1e11 ? 's' : a < 1e14 ? 'ms' : a < 1e17 ? 'us' : 'ns';
  if (!Number.isFinite(a) || a * UNIT_TO_MS[unit] > MAX_MS + 1) return { ok: false, message: t('tool_timestamp.tooBig') };
  const ms = toMs(s, SHIFT[unit]);
  if (Math.abs(ms) > MAX_MS) return { ok: false, message: t('tool_timestamp.tooBig') };
  return { ok: true, ms, unit };
}

// 按十进制字符串移动小数点换算成毫秒，再向下取整。
// 浮点乘法再四舍五入会把 1700000000123999 微秒显示成 .124 秒、把 1.001 秒算成 1000.9999…；
// 时间戳的惯例是截断，所以向下取整（负数也向更早取整）。19 位纳秒也不经过浮点。
function toMs(text, shift) {
  const neg = text[0] === '-';
  const body = neg ? text.slice(1) : text;
  const parts = body.split('.');
  const digits = parts[0] + (parts[1] || '');
  const point = parts[0].length + shift; // 小数点在 digits 里的新位置
  let whole;
  let rest;
  if (point <= 0) { whole = '0'; rest = digits; }
  else if (point >= digits.length) { whole = digits + '0'.repeat(point - digits.length); rest = ''; }
  else { whole = digits.slice(0, point); rest = digits.slice(point); }
  let ms = Number(whole);
  if (neg) {
    ms = -ms;
    if (/[1-9]/.test(rest)) ms -= 1;
  }
  return ms === 0 ? 0 : ms; // 去掉 -0
}

// 本地时间格式化：YYYY-MM-DD HH:mm:ss
function formatLocal(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

// UTC 时间（ISO 8601）
function formatUtc(ms) {
  return new Date(ms).toISOString();
}

// 时间戳 -> 各种展示
function describe(ms) {
  return {
    local: formatLocal(ms),
    utc: formatUtc(ms),
    seconds: String(Math.floor(ms / 1000)),
    milliseconds: String(ms),
    // 毫秒部分单独给出，秒级显示会丢掉它
    millisPart: pad(((ms % 1000) + 1000) % 1000, 3)
  };
}

// 日期时间文本 -> 毫秒。支持 2025-01-02、2025/1/2 3:04、2025-01-02T03:04:05，
// 以及本工具自己输出的 ISO 写法：可带最多 9 位小数秒（只取到毫秒，多余的截掉），可带时区 Z、+08:00、+0800。
// 带时区按该时区解释，不带时区按本机时区解释；返回的 zone 说明按哪个时区算的（已是当前界面语言）
const DT = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T]+(\d{1,2}):(\d{1,2})(?::(\d{1,2})(?:\.(\d{1,9}))?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i;
function parseDateTime(text) {
  const s = String(text == null ? '' : text).trim();
  if (!s) return { ok: false, message: t('tool_timestamp.emptyDate') };
  const m = s.match(DT);
  if (!m) return { ok: false, message: t('tool_timestamp.badFormat') };
  const [y, mo, d, h, mi, se] = [m[1], m[2], m[3], m[4] || 0, m[5] || 0, m[6] || 0].map(Number);
  const msPart = Number(((m[7] || '') + '000').slice(0, 3));
  const zone = m[8];
  const notExist = { ok: false, message: t('tool_timestamp.notExist') };
  if (zone) {
    if (mo < 1 || mo > 12 || h > 23 || mi > 59 || se > 59) return notExist;
    const date = new Date(0);
    date.setUTCFullYear(y, mo - 1, d);
    if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return notExist;
    date.setUTCHours(h, mi, se, msPart);
    let offsetMin = 0;
    let label = 'UTC';
    if (zone.toUpperCase() !== 'Z') {
      const z = /^([+-])(\d{2}):?(\d{2})$/.exec(zone);
      const oh = Number(z[2]);
      const om = Number(z[3]);
      if (oh > 14 || om > 59) return { ok: false, message: t('tool_timestamp.badZone') };
      offsetMin = (z[1] === '-' ? -1 : 1) * (oh * 60 + om);
      label = `UTC${z[1]}${z[2]}:${z[3]}`;
    }
    return { ok: true, ms: date.getTime() - offsetMin * 60000, zone: label };
  }
  const date = new Date(y, mo - 1, d, h, mi, se, msPart);
  date.setFullYear(y); // 0-99 年会被 Date 当成 19xx，这里纠正
  const same = date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d &&
    date.getHours() === h && date.getMinutes() === mi && date.getSeconds() === se;
  if (!same) return notExist;
  return { ok: true, ms: date.getTime(), zone: t('tool_timestamp.zoneLocal') };
}

module.exports = { parseTimestamp, formatLocal, formatUtc, describe, parseDateTime, toMs, unitName, MAX_MS };
