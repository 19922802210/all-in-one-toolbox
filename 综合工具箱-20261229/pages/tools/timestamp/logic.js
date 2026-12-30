// 时间戳转换（纯函数）
// 判断规则（按绝对值）：< 1e11 视为秒（约 11 位以内，到公元 5138 年）；< 1e14 视为毫秒（13 位左右）；
// < 1e17 视为微秒（16 位左右，常见于 Python/Go/数据库）；再大视为纳秒（19 位左右）。
// 代价：1973 年 3 月以前的毫秒时间戳会被当成秒，公元 5138 年以后的毫秒时间戳会被当成微秒。
const MAX_MS = 8.64e15; // Date 能表示的最大毫秒数

const pad = (n, w = 2) => String(n).padStart(w, '0');
const UNIT_TO_MS = { s: 1000, ms: 1, us: 1e-3, ns: 1e-6 };
const UNIT_NAMES = { s: '秒', ms: '毫秒', us: '微秒', ns: '纳秒' };

// 解析时间戳文本，返回 { ok, ms, unit } 或 { ok:false, message }
function parseTimestamp(text) {
  const s = String(text == null ? '' : text).trim();
  if (!s) return { ok: false, message: '请先输入时间戳' };
  if (!/^-?\d+(\.\d+)?$/.test(s)) return { ok: false, message: '时间戳只能是数字，例如 1700000000 或 1700000000000' };
  const n = Number(s);
  const a = Math.abs(n);
  const unit = a < 1e11 ? 's' : a < 1e14 ? 'ms' : a < 1e17 ? 'us' : 'ns';
  const ms = Math.round(n * UNIT_TO_MS[unit]);
  if (Math.abs(ms) > MAX_MS) return { ok: false, message: '数字太大，超出了可表示的日期范围' };
  return { ok: true, ms, unit };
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

// 日期时间文本 -> 毫秒。支持 2025-01-02、2025/1/2 3:04、2025-01-02T03:04:05；按本地时区解释
function parseDateTime(text) {
  const s = String(text == null ? '' : text).trim();
  if (!s) return { ok: false, message: '请先输入日期时间' };
  const m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/);
  if (!m) return { ok: false, message: '格式不对，请写成 2025-01-02 03:04:05（时间可省略）' };
  const [y, mo, d, h, mi, se] = [m[1], m[2], m[3], m[4] || 0, m[5] || 0, m[6] || 0].map(Number);
  const date = new Date(y, mo - 1, d, h, mi, se);
  date.setFullYear(y); // 0-99 年会被 Date 当成 19xx，这里纠正
  const same = date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d &&
    date.getHours() === h && date.getMinutes() === mi && date.getSeconds() === se;
  if (!same) return { ok: false, message: '这个日期时间不存在，请检查月份、日期和时分秒' };
  return { ok: true, ms: date.getTime() };
}

module.exports = { parseTimestamp, formatLocal, formatUtc, describe, parseDateTime, MAX_MS, UNIT_NAMES };
