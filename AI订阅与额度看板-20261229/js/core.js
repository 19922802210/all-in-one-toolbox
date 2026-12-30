/* 核心纯逻辑:日期、倒计时、校验、导入导出、排序筛选、统计 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var CATEGORIES = { sub: '订阅', free: '免费额度', api: 'API' };
  var CYCLES = { month: '月付', year: '年付' };
  var APP_TAG = 'ai-quota-board';

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  // 本地日期 yyyy-mm-dd(不用 toISOString,避免 UTC 偏移差一天)
  function toYmd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return toYmd(new Date()); }
  // 严格解析,返回 [y,m,d] 或 null(会拒绝 2026-02-30)
  function parseYmd(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var t = new Date(Date.UTC(y, mo - 1, d));
    if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
    return [y, mo, d];
  }
  // 纯日历日差:to - from
  function diffDays(from, to) {
    var a = parseYmd(from), b = parseYmd(to);
    if (!a || !b) return null;
    return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
  }
  // 倒计时等级:expired 灰 / red ≤3 / yellow ≤7 / notice ≤30 / normal / none
  function countdown(expire, now) {
    var n = diffDays(now || today(), expire);
    if (n === null) return { days: null, level: 'none', text: '未设置到期日' };
    if (n < 0) return { days: n, level: 'expired', text: '已过期 ' + (-n) + ' 天' };
    var level = n <= 3 ? 'red' : n <= 7 ? 'yellow' : n <= 30 ? 'notice' : 'normal';
    return { days: n, level: level, text: n === 0 ? '今天到期' : '还剩 ' + n + ' 天' };
  }

  function num(v) { var n = Number(v); return isFinite(n) && v !== '' && v !== null ? n : NaN; }
  function safeUrl(u) { return /^https?:\/\/[^\s]+$/i.test(String(u || '')); }
  var seq = 0;
  function newId() { seq++; return 'p' + Date.now().toString(36) + seq.toString(36) + Math.random().toString(36).slice(2, 5); }

  // 校验并规范化一张卡片;返回 {ok,item,errors}
  function normalize(raw) {
    var errors = [], r = raw || {};
    var name = String(r.name || '').trim();
    if (!name) errors.push('名称必填');
    if (name.length > 40) errors.push('名称不能超过40字');
    var category = CATEGORIES[r.category] ? r.category : (r.category === undefined || r.category === '' ? 'sub' : null);
    if (!category) errors.push('类别无效');
    var total = r.total === undefined || r.total === '' || r.total === null ? 0 : num(r.total);
    var used = r.used === undefined || r.used === '' || r.used === null ? 0 : num(r.used);
    var price = r.price === undefined || r.price === '' || r.price === null ? 0 : num(r.price);
    if (isNaN(total) || total < 0) errors.push('总量需为非负数');
    if (isNaN(used) || used < 0) errors.push('已用需为非负数');
    if (isNaN(price) || price < 0) errors.push('价格需为非负数');
    var expire = String(r.expireDate || '').trim();
    if (expire && !parseYmd(expire)) errors.push('到期日格式应为 yyyy-mm-dd 的有效日期');
    var cycle = r.cycle === undefined || r.cycle === '' ? 'month' : r.cycle;
    if (!CYCLES[cycle]) errors.push('计费周期无效');
    var url = String(r.url || '').trim();
    if (url && !safeUrl(url)) errors.push('官网链接须以 http:// 或 https:// 开头');
    if (errors.length) return { ok: false, errors: errors };
    return {
      ok: true, errors: [],
      item: {
        id: r.id ? String(r.id) : newId(), name: name, category: category,
        plan: String(r.plan || '').trim().slice(0, 40), total: total, used: used,
        unit: String(r.unit || '').trim().slice(0, 12), expireDate: expire,
        price: price, cycle: cycle, currency: String(r.currency || 'CNY').trim().toUpperCase().slice(0, 6) || 'CNY',
        autoRenew: !!r.autoRenew, note: String(r.note || '').trim().slice(0, 200), url: url
      }
    };
  }

  function usage(item) {
    if (!item.total || item.total <= 0) return null;
    return Math.min(100, Math.round(item.used / item.total * 1000) / 10);
  }

  function exportJson(items, now) {
    return JSON.stringify({ app: APP_TAG, version: 1, exportedAt: now || today(), items: items }, null, 2);
  }

  // 解析导入文本;返回 {ok,error,items,skipped:[{index,errors}]}
  function parseImport(text) {
    var data;
    try { data = JSON.parse(text); } catch (e) { return { ok: false, error: 'JSON 格式错误:' + e.message, items: [], skipped: [] }; }
    var arr = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : null);
    if (!arr) return { ok: false, error: '未找到卡片数组(应为数组或含 items 的对象)', items: [], skipped: [] };
    var items = [], skipped = [];
    arr.forEach(function (r, i) {
      var res = normalize(r);
      if (res.ok) items.push(res.item); else skipped.push({ index: i + 1, errors: res.errors });
    });
    return { ok: true, items: items, skipped: skipped };
  }
  // 合并导入:id 冲突则分配新 id,保证不覆盖已有数据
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
  function duplicate(item) {
    return Object.assign({}, item, { id: newId(), name: item.name + '(副本)' });
  }

  function filterSort(items, opt, now) {
    var q = String(opt.q || '').trim().toLowerCase();
    var out = items.filter(function (x) {
      if (opt.category && opt.category !== 'all' && x.category !== opt.category) return false;
      if (!q) return true;
      return (x.name + ' ' + x.plan + ' ' + x.note).toLowerCase().indexOf(q) >= 0;
    });
    var by = opt.sort || 'expire';
    out.sort(function (a, b) {
      if (by === 'name') return a.name.localeCompare(b.name, 'zh');
      if (by === 'price') return monthlyOf(b) - monthlyOf(a) || a.name.localeCompare(b.name, 'zh');
      // 到期日升序,未设置排最后
      var da = a.expireDate || '9999-99-99', db = b.expireDate || '9999-99-99';
      return da < db ? -1 : da > db ? 1 : a.name.localeCompare(b.name, 'zh');
    });
    return out;
  }
  function monthlyOf(x) { return x.cycle === 'year' ? x.price / 12 : x.price; }

  // 统计:月支出(仅订阅、未过期、按币种分开)、30 天内到期清单
  function stats(items, now) {
    var t = now || today(), spend = {}, soon = [];
    items.forEach(function (x) {
      var c = countdown(x.expireDate, t);
      if (x.category === 'sub' && c.level !== 'expired' && x.price > 0) {
        spend[x.currency] = Math.round(((spend[x.currency] || 0) + monthlyOf(x)) * 100) / 100;
      }
      if (c.days !== null && c.days >= 0 && c.days <= 30) soon.push({ item: x, days: c.days, level: c.level });
    });
    soon.sort(function (a, b) { return a.days - b.days; });
    return { spend: spend, soon: soon };
  }

  return { CATEGORIES: CATEGORIES, CYCLES: CYCLES, toYmd: toYmd, today: today, parseYmd: parseYmd, diffDays: diffDays,
    countdown: countdown, normalize: normalize, usage: usage, exportJson: exportJson, parseImport: parseImport,
    mergeImport: mergeImport, duplicate: duplicate, filterSort: filterSort, stats: stats, monthlyOf: monthlyOf, safeUrl: safeUrl };
});
