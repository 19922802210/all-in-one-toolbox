/* 核心纯逻辑：日期、倒计时、校验、导入导出、排序筛选、统计 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./i18n.js'));
  else root.Core = factory(root.I18N);
})(typeof self !== 'undefined' ? self : this, function (I18N) {
  var t = I18N.t, tn = I18N.tn;
  // 数据里存代码（sub/free/api、month/year），值是显示文字的字典 key；显示用 label(...)
  var CATEGORIES = { sub: 'cat.sub', free: 'cat.free', api: 'cat.api' };
  var CYCLES = { month: 'cycle.month', year: 'cycle.year' };
  var APP_TAG = 'ai-quota-board';
  var NAME_MAX = 40;
  var MAX_NUM = 1e12;               // 数值上限，防止导入离谱数字
  var MAX_IMPORT_CHARS = 2000000;   // 导入文本上限约 2MB，避免卡死和撑爆 localStorage
  var MAX_IMPORT_ITEMS = 1000;
  var COPY_RE = /(（副本\d*）| \(copy(?: \d+)?\))$/; // 中英两种副本后缀都识别

  function has(obj, k) { return Object.prototype.hasOwnProperty.call(obj, k); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  // 本地日期 yyyy-mm-dd（不用 toISOString，避免 UTC 偏移差一天）
  function toYmd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return toYmd(new Date()); }
  // 严格解析，返回 [y,m,d] 或 null（会拒绝 2026-02-30）
  function parseYmd(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var t = new Date(Date.UTC(y, mo - 1, d));
    if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
    return [y, mo, d];
  }
  // 纯日历日差：to - from
  function diffDays(from, to) {
    var a = parseYmd(from), b = parseYmd(to);
    if (!a || !b) return null;
    return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
  }
  // 倒计时等级：expired 灰 / red ≤3 / yellow ≤7 / notice ≤30 / normal / none
  function countdown(expire, now) {
    var n = diffDays(now || today(), expire);
    if (n === null) return { days: null, level: 'none', text: t('cd.none') };
    if (n < 0) return { days: n, level: 'expired', text: tn('cd.expired', -n) };
    var level = n <= 3 ? 'red' : n <= 7 ? 'yellow' : n <= 30 ? 'notice' : 'normal';
    return { days: n, level: level, text: n === 0 ? t('cd.today') : tn('cd.left', n) };
  }

  // 全角转半角并转小写，用于搜索
  function fold(s) {
    s = String(s == null ? '' : s);
    if (s.normalize) s = s.normalize('NFKC');
    return s.toLowerCase();
  }
  // 严格数字：只接受有限数字或纯数字字符串（支持全角数字）；其他类型（布尔、数组、对象）返回 NaN
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    if (typeof v !== 'string') return NaN;
    var s = fold(v).trim();
    if (!/^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/.test(s)) return NaN;
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }
  // 四舍五入到 2 位小数（用指数记法规避 1.005*100=100.49999 的浮点误差）
  function toCents(n) { return /e/i.test(String(n)) ? Math.round(n * 100) : Math.round(Number(n + 'e2')); }
  function round2(n) { return toCents(n) / 100; }
  function fmtMoney(n) { return round2(n).toFixed(2); }
  function safeUrl(u) { return /^https?:\/\/[^\s]+$/i.test(String(u || '')); }
  var seq = 0;
  function newId() { seq++; return 'p' + Date.now().toString(36) + seq.toString(36) + Math.random().toString(36).slice(2, 5); }
  function empty(v) { return v === undefined || v === null || v === ''; }

  // 校验并规范化一张卡片；返回 {ok,item,errors}
  function normalize(raw) {
    var errors = [];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, errors: [t('err.notObject')] };
    var r = raw;
    function text(k, label) {
      var v = r[k];
      if (empty(v)) return '';
      if (typeof v !== 'string' && typeof v !== 'number') { errors.push(t('err.type', { field: t(label) })); return ''; }
      return String(v).trim();
    }
    function amount(k, label) {
      if (empty(r[k])) return 0;
      var n = num(r[k]);
      if (isNaN(n) || n < 0) { errors.push(t('err.nonNeg', { field: t(label) })); return 0; }
      if (n > MAX_NUM) { errors.push(t('err.tooBig', { field: t(label) })); return 0; }
      return n === 0 ? 0 : n; // 去掉 -0
    }
    var name = text('name', 'field.name');
    if (!name) errors.push(t('err.nameRequired'));
    if (name.length > NAME_MAX) errors.push(t('err.nameTooLong', { max: NAME_MAX }));
    var category = empty(r.category) ? 'sub' : (typeof r.category === 'string' && has(CATEGORIES, r.category) ? r.category : null);
    if (!category) errors.push(t('err.category'));
    var total = amount('total', 'field.total'), used = amount('used', 'field.used'), price = round2(amount('price', 'field.price'));
    var expire = text('expireDate', 'field.expire');
    if (expire && !parseYmd(expire)) errors.push(t('err.date'));
    var cycle = empty(r.cycle) ? 'month' : (typeof r.cycle === 'string' && has(CYCLES, r.cycle) ? r.cycle : null);
    if (!cycle) errors.push(t('err.cycle'));
    var url = text('url', 'field.url');
    if (url && !safeUrl(url)) errors.push(t('err.url'));
    var ar = r.autoRenew, autoRenew = false;
    if (ar === true || ar === 1 || ar === '1' || ar === 'true') autoRenew = true;
    else if (!(empty(ar) || ar === false || ar === 0 || ar === '0' || ar === 'false')) errors.push(t('err.autoRenew'));
    var plan = text('plan', 'field.plan'), unit = text('unit', 'field.unit'), note = text('note', 'field.note');
    var currency = text('currency', 'field.currency').toUpperCase().slice(0, 6) || 'CNY';
    var id = empty(r.id) ? '' : String(typeof r.id === 'string' || typeof r.id === 'number' ? r.id : '');
    if (errors.length) return { ok: false, errors: errors };
    return {
      ok: true, errors: [],
      item: {
        id: id || newId(), name: name, category: category,
        plan: plan.slice(0, 40), total: total, used: used,
        unit: unit.slice(0, 12), expireDate: expire,
        price: price, cycle: cycle, currency: currency,
        autoRenew: autoRenew, note: note.slice(0, 200), url: url
      }
    };
  }
  // 规范化一批（如从 localStorage 读出的数据）；无效条目单独返回，不让界面崩溃
  function sanitizeList(arr) {
    var items = [], dropped = 0, ids = Object.create(null);
    (Array.isArray(arr) ? arr : []).forEach(function (r) {
      var res = normalize(r);
      if (!res.ok) { dropped++; return; }
      if (ids[res.item.id]) res.item.id = newId();
      ids[res.item.id] = 1; items.push(res.item);
    });
    return { items: items, dropped: dropped };
  }

  // 使用率（%）。总量为 0 或未填返回 null；超过 100 时封顶 100，用于进度条
  function usage(item) {
    var u = usageInfo(item);
    return u ? u.bar : null;
  }
  // pct 为真实百分比（可超过 100），bar 封顶 100，over 表示已用超过总量
  function usageInfo(item) {
    if (!item || !(item.total > 0)) return null;
    var pct = Math.round(item.used / item.total * 1000) / 10;
    return { pct: pct, bar: Math.min(100, pct), over: item.used > item.total };
  }

  function exportJson(items, now) {
    return JSON.stringify({ app: APP_TAG, version: 1, exportedAt: now || today(), items: items }, null, 2);
  }

  // 解析导入文本；返回 {ok,error,items,skipped:[{index,errors}]}
  function parseImport(text) {
    var fail = function (msg) { return { ok: false, error: msg, items: [], skipped: [] }; };
    text = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    if (text.length > MAX_IMPORT_CHARS) return fail(t('err.importTooBig', { mb: Math.round(MAX_IMPORT_CHARS / 1e6) }));
    if (!text.trim()) return fail(t('err.importEmpty'));
    var data;
    try { data = JSON.parse(text); } catch (e) { return fail(t('err.json', { msg: e.message })); }
    var arr = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : null);
    if (!arr) return fail(t('err.noArray'));
    if (arr.length > MAX_IMPORT_ITEMS) return fail(t('err.tooMany', { max: MAX_IMPORT_ITEMS, n: arr.length }));
    var items = [], skipped = [];
    arr.forEach(function (r, i) {
      var res = normalize(r);
      if (res.ok) items.push(res.item); else skipped.push({ index: i + 1, errors: res.errors });
    });
    return { ok: true, items: items, skipped: skipped };
  }
  function sameCard(a, b) {
    var keys = ['id', 'name', 'category', 'plan', 'total', 'used', 'unit', 'expireDate', 'price', 'cycle', 'currency', 'autoRenew', 'note', 'url'];
    for (var i = 0; i < keys.length; i++) if (a[keys[i]] !== b[keys[i]]) return false;
    return true;
  }
  // 合并导入：id 与内容完全相同的视为重复，跳过；id 相同但内容不同则分配新 id 追加，绝不覆盖已有数据
  function mergeImportReport(existing, incoming) {
    var byId = Object.create(null); existing.forEach(function (x) { byId[x.id] = x; });
    var out = existing.slice(), added = 0, duplicates = 0;
    incoming.forEach(function (x) {
      var c = Object.assign({}, x), old = byId[c.id];
      if (old && sameCard(old, c)) { duplicates++; return; }
      if (old) c.id = newId();
      byId[c.id] = c; out.push(c); added++;
    });
    return { items: out, added: added, duplicates: duplicates };
  }
  function mergeImport(existing, incoming) { return mergeImportReport(existing, incoming).items; }

  // 复制：新 id；名称加「（副本）」（英文界面为 " (copy)"），已有同名副本时依次编号；总长不超过 40 字
  function duplicate(item, existing) {
    var names = Object.create(null);
    (existing || []).forEach(function (x) { names[x.name] = 1; });
    var base = String(item.name).replace(COPY_RE, '');
    var name;
    for (var n = 1; ; n++) {
      var suffix = n === 1 ? t('card.copySuffix') : t('card.copySuffixN', { n: n });
      name = base.slice(0, NAME_MAX - suffix.length) + suffix;
      if (!names[name]) break;
    }
    return Object.assign({}, item, { id: newId(), name: name });
  }

  function byName(a, b) { return a.name.localeCompare(b.name, 'zh'); }
  function filterSort(items, opt, now) {
    var q = fold(opt.q).trim();
    var out = items.filter(function (x) {
      if (opt.category && opt.category !== 'all' && x.category !== opt.category) return false;
      if (!q) return true;
      return fold(x.name + ' ' + x.plan + ' ' + x.note).indexOf(q) >= 0;
    });
    var by = opt.sort || 'expire';
    out.sort(function (a, b) {
      if (by === 'name') return byName(a, b);
      if (by === 'price') {
        // 不换算汇率：有价格的排前面，先按币种分组，组内按月均价格从高到低；无价格的排最后
        var pa = a.price > 0, pb = b.price > 0;
        if (pa !== pb) return pa ? -1 : 1;
        if (pa && a.currency !== b.currency) return a.currency < b.currency ? -1 : 1;
        return monthlyOf(b) - monthlyOf(a) || byName(a, b);
      }
      // 到期日升序，未设置排最后
      var da = a.expireDate || '9999-99-99', db = b.expireDate || '9999-99-99';
      return da < db ? -1 : da > db ? 1 : byName(a, b);
    });
    return out;
  }
  function monthlyOf(x) { return x.cycle === 'year' ? x.price / 12 : x.price; }

  // 统计：月支出（仅订阅、未过期、按币种分开）、30 天内到期清单
  // 金额按「分」整数累加：月付直接加，年付先合计再除以 12，最后只四舍五入一次，避免逐项舍入累积误差
  function stats(items, now) {
    var t = now || today(), acc = {}, spend = {}, soon = [];
    items.forEach(function (x) {
      var c = countdown(x.expireDate, t);
      if (x.category === 'sub' && c.level !== 'expired' && x.price > 0) {
        var a = acc[x.currency] || (acc[x.currency] = { m: 0, y: 0 });
        var cents = toCents(x.price);
        if (x.cycle === 'year') a.y += cents; else a.m += cents;
      }
      if (c.days !== null && c.days >= 0 && c.days <= 30) soon.push({ item: x, days: c.days, level: c.level });
    });
    Object.keys(acc).sort().forEach(function (k) {
      spend[k] = Math.round((acc[k].m * 12 + acc[k].y) / 12) / 100;
    });
    soon.sort(function (a, b) { return a.days - b.days || byName(a.item, b.item); });
    return { spend: spend, soon: soon };
  }

  // 枚举代码 → 当前语言的显示文字；未知值原样显示
  function catLabel(c) { return has(CATEGORIES, c) ? t(CATEGORIES[c]) : String(c == null ? '' : c); }
  function cycleLabel(c) { return has(CYCLES, c) ? t(CYCLES[c]) : String(c == null ? '' : c); }

  return { CATEGORIES: CATEGORIES, CYCLES: CYCLES, catLabel: catLabel, cycleLabel: cycleLabel, NAME_MAX: NAME_MAX, MAX_IMPORT_CHARS: MAX_IMPORT_CHARS, MAX_IMPORT_ITEMS: MAX_IMPORT_ITEMS,
    toYmd: toYmd, today: today, parseYmd: parseYmd, diffDays: diffDays, countdown: countdown, normalize: normalize,
    sanitizeList: sanitizeList, usage: usage, usageInfo: usageInfo, exportJson: exportJson, parseImport: parseImport,
    mergeImport: mergeImport, mergeImportReport: mergeImportReport, duplicate: duplicate, filterSort: filterSort,
    stats: stats, monthlyOf: monthlyOf, safeUrl: safeUrl, round2: round2, fmtMoney: fmtMoney, fold: fold };
});
