// 日期间隔计算（纯函数）。全部按 UTC 日历日计算，避免夏令时和时区带来的 23/25 小时问题。
const DAY = 86400000;

// 解析 YYYY-MM-DD（日期选择器格式，也接受 / 分隔），返回 { y, m, d, t } 或 null
function parseDate(text) {
  const m = String(text == null ? '' : text).trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1000) return null;
  const t = Date.UTC(y, mo - 1, d);
  const dt = new Date(t);
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return { y, m: mo, d, t };
}

const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m 为 1-12

// 给日期加 n 个月，日期超出当月末时取月末（1 月 31 日 + 1 个月 = 2 月末）。
// 「开始日加整月」作锚点：锚点晚于终点就少算一个月，余下按天。与综合工具箱网页版 daterange.diff 相同，
// 2026-12 第二轮（L16）对 2023–2025 年 232 个日期两两组合（含/不含结束日共 107648 组）逐一比对过，结果一致
function addMonths(p, n) {
  const idx = p.y * 12 + (p.m - 1) + n;
  const y = Math.floor(idx / 12);
  const m = (idx % 12 + 12) % 12 + 1;
  const d = Math.min(p.d, daysInMonth(y, m));
  return { y, m, d, t: Date.UTC(y, m - 1, d) };
}

// 从 a（含）到 b（不含）之间周一到周五的天数，a <= b
function countWorkdays(aT, bT) {
  const total = Math.round((bT - aT) / DAY);
  let n = Math.floor(total / 7) * 5;
  const rest = total % 7;
  const startDow = new Date(aT).getUTCDay(); // 0 周日
  for (let i = 0; i < rest; i += 1) {
    const dow = (startDow + i) % 7;
    if (dow !== 0 && dow !== 6) n += 1;
  }
  return n;
}

// includeEnd：把结束日也算进去（天数 +1，工作日含结束日）
function diff(startText, endText, opts = {}) {
  if (!String(startText || '').trim() || !String(endText || '').trim()) return { ok: false, message: '请选择开始日期和结束日期' };
  const s = parseDate(startText);
  const e = parseDate(endText);
  if (!s || !e) return { ok: false, message: '日期格式不对，请用 2025-01-02 这样的写法（年份 1000 年以后）' };
  const reversed = s.t > e.t;
  const [a, b] = reversed ? [e, s] : [s, e];
  const end = opts.includeEnd ? b.t + DAY : b.t; // 区间 [a, end)
  const days = Math.round((end - a.t) / DAY);
  // 月、年差：先取整月，再算剩余天数（按日历月）。含结束日时终点取结束日的次日，
  // 这样 1 月 1 日到 1 月 31 日（含）是「1 个月 0 天」，而不是「0 个月 31 天」
  const endDay = new Date(end);
  const stop = opts.includeEnd ? { y: endDay.getUTCFullYear(), m: endDay.getUTCMonth() + 1, d: endDay.getUTCDate(), t: end } : b;
  let months = (stop.y - a.y) * 12 + (stop.m - a.m);
  if (addMonths(a, months).t > stop.t) months -= 1;
  const rem = Math.round((stop.t - addMonths(a, months).t) / DAY);
  return {
    ok: true,
    reversed,
    days,
    weeks: Math.floor(days / 7),
    weekDays: days % 7,
    years: Math.floor(months / 12),
    months: months % 12,
    totalMonths: months,
    remainDays: rem,
    workdays: countWorkdays(a.t, end)
  };
}

// 展示用文字
function toText(r, startText, endText) {
  const lines = [
    `${startText} 到 ${endText}${r.reversed ? '（开始晚于结束，已按相反顺序计算）' : ''}`,
    `相差 ${r.days} 天`,
    `约 ${r.weeks} 周 ${r.weekDays} 天`,
    `${r.years} 年 ${r.months} 个月 ${r.remainDays} 天`,
    `工作日 ${r.workdays} 天（周一至周五，未排除法定节假日）`
  ];
  return lines.join('\n');
}

module.exports = { parseDate, addMonths, countWorkdays, diff, toText };
