/* 核心纯逻辑:日期、倒计时、校验、导入导出、排序筛选、汇总 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var APP_TAG = 'domain-cloud-ledger';
  var KINDS = { domain: '域名', cloud: '云资源' };
  var CLOUD_TYPES = { vps: 'VPS', desktop: '云电脑', free: '免费额度' };
  var CYCLES = { month: '月付', year: '年付' };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  // 本地日期 yyyy-mm-dd(不用 toISOString,避免 UTC 偏移差一天)
  function toYmd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return toYmd(new Date()); }
  // 严格解析,返回 [y,m,d] 或 null
  function parseYmd(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var t = new Date(Date.UTC(y, mo - 1, d));
    if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
    return [y, mo, d];
  }
  // 纯日历日差 to - from
  function diffDays(from, to) {
    var a = parseYmd(from), b = parseYmd(to);
    if (!a || !b) return null;
    return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
  }
  // 倒计时等级:expired / red ≤3 / yellow ≤7 / notice ≤30 / normal / none
  function countdown(expire, now) {
    var n = diffDays(now || today(), expire);
    if (n === null) return { days: null, level: 'none', text: '未设置到期日' };
    if (n < 0) return { days: n, level: 'expired', text: '已过期 ' + (-n) + ' 天' };
    var level = n <= 3 ? 'red' : n <= 7 ? 'yellow' : n <= 30 ? 'notice' : 'normal';
    return { days: n, level: level, text: n === 0 ? '今天到期' : '还剩 ' + n + ' 天' };
  }

  function blank(v) { return v === undefined || v === null || v === ''; }
  function num(v) { var n = Number(v); return isFinite(n) ? n : NaN; }
  var seq = 0;
  function newId() { seq++; return 'r' + Date.now().toString(36) + seq.toString(36) + Math.random().toString(36).slice(2, 5); }
  function str(v, max) { return String(v === undefined || v === null ? '' : v).trim().slice(0, max); }

  // 校验并规范化一条记录;返回 {ok,item,errors}
  function normalize(raw) {
    var r = raw || {}, errors = [];
    var kind = r.kind;
    if (!KINDS[kind]) { return { ok: false, errors: ['记录类型(kind)无效,应为 domain 或 cloud'] }; }
    var expire = str(r.expireDate, 10);
    if (expire && !parseYmd(expire)) errors.push('到期日格式应为 yyyy-mm-dd 的有效日期');
    var price = blank(r.price) ? 0 : num(r.price);
    if (isNaN(price) || price < 0) errors.push((kind === 'domain' ? '年费' : '费用') + '需为非负数');
    var base = {
      id: r.id ? String(r.id) : newId(), kind: kind, expireDate: expire, price: price,
      currency: str(r.currency || 'CNY', 6).toUpperCase() || 'CNY',
      autoRenew: r.autoRenew === true || r.autoRenew === 'true', note: str(r.note, 200)
    };
    if (kind === 'domain') {
      var name = str(r.name, 80);
      if (!name) errors.push('域名必填');
      var reg = str(r.regDate, 10);
      if (reg && !parseYmd(reg)) errors.push('注册日格式应为 yyyy-mm-dd 的有效日期');
      if (reg && expire && parseYmd(reg) && parseYmd(expire) && diffDays(reg, expire) < 0) errors.push('到期日不能早于注册日');
      if (errors.length) return { ok: false, errors: errors };
      base.name = name; base.registrar = str(r.registrar, 40); base.regDate = reg;
      base.dns = str(r.dns, 40); base.purpose = str(r.purpose, 60); base.cycle = 'year';
    } else {
      var platform = str(r.name || r.platform, 40);
      if (!platform) errors.push('平台必填');
      var type = blank(r.type) ? 'vps' : r.type;
      if (!CLOUD_TYPES[type]) errors.push('类型无效');
      var cycle = blank(r.cycle) ? 'month' : r.cycle;
      if (!CYCLES[cycle]) errors.push('计费周期无效');
      if (errors.length) return { ok: false, errors: errors };
      base.name = platform; base.type = type; base.spec = str(r.spec, 60); base.cycle = cycle;
    }
    return { ok: true, errors: [], item: base };
  }

  function exportJson(items, now) {
    return JSON.stringify({ app: APP_TAG, version: 1, exportedAt: now || today(), items: items }, null, 2);
  }
  // 解析导入文本;返回 {ok,error,items,skipped}
  function parseImport(text) {
    var data;
    try { data = JSON.parse(text); } catch (e) { return { ok: false, error: 'JSON 格式错误:' + e.message, items: [], skipped: [] }; }
    var arr = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : null);
    if (!arr) return { ok: false, error: '未找到记录数组(应为数组或含 items 的对象)', items: [], skipped: [] };
    var items = [], skipped = [];
    arr.forEach(function (r, i) {
      var res = normalize(r);
      if (res.ok) items.push(res.item); else skipped.push({ index: i + 1, errors: res.errors });
    });
    return { ok: true, items: items, skipped: skipped };
  }
  // 合并导入:id 冲突分配新 id,不覆盖已有数据
  function mergeImport(existing, incoming) {
    var ids = {}; existing.forEach(function (x) { ids[x.id] = 1; });
    var out = existing.slice();
    incoming.forEach(function (x) {
      var c = Object.assign({}, x);
      if (ids[c.id]) c.id = newId();
      ids[c.id] = 1; out.push(c);
    });
    return out;
  }

  // 按类型筛选 + 搜索 + 排序;到期日升序,未设置排最后
  function filterSort(items, opt) {
    var q = str(opt.q, 100).toLowerCase();
    var out = items.filter(function (x) {
      if (opt.kind && x.kind !== opt.kind) return false;
      if (!q) return true;
      return [x.name, x.registrar, x.dns, x.purpose, x.spec, x.note].join(' ').toLowerCase().indexOf(q) >= 0;
    });
    var by = opt.sort || 'expire';
    out.sort(function (a, b) {
      if (by === 'name') return a.name.localeCompare(b.name, 'zh');
      var da = a.expireDate || '9999-99-99', db = b.expireDate || '9999-99-99';
      return da < db ? -1 : da > db ? 1 : a.name.localeCompare(b.name, 'zh');
    });
    return out;
  }

  // 年度费用:月付×12,年付×1;仅统计未过期且费用>0;按币种分开
  function annualCost(x) { return x.cycle === 'month' ? x.price * 12 : x.price; }
  function summary(items, now) {
    var t = now || today(), within30 = [], within90 = [], annual = {}, expired = 0;
    items.forEach(function (x) {
      var c = countdown(x.expireDate, t);
      if (c.level === 'expired') expired++;
      if (c.days !== null && c.days >= 0) {
        if (c.days <= 30) within30.push({ item: x, days: c.days, level: c.level });
        if (c.days <= 90) within90.push({ item: x, days: c.days, level: c.level });
      }
      if (c.level !== 'expired' && x.price > 0) {
        annual[x.currency] = Math.round(((annual[x.currency] || 0) + annualCost(x)) * 100) / 100;
      }
    });
    var cmp = function (a, b) { return a.days - b.days; };
    within30.sort(cmp); within90.sort(cmp);
    return { within30: within30, within90: within90, annual: annual, expired: expired };
  }

  return { KINDS: KINDS, CLOUD_TYPES: CLOUD_TYPES, CYCLES: CYCLES, toYmd: toYmd, today: today, parseYmd: parseYmd,
    diffDays: diffDays, countdown: countdown, normalize: normalize, exportJson: exportJson, parseImport: parseImport,
    mergeImport: mergeImport, filterSort: filterSort, summary: summary, annualCost: annualCost };
});
