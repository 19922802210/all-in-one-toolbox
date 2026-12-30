/* 核心纯逻辑:日期、倒计时、校验、导入导出、排序筛选、汇总 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./i18n.js'));
  else root.Core = factory(root.I18N);
})(typeof self !== 'undefined' ? self : this, function (I18N) {
  var t = I18N.t, tn = I18N.tn;
  var APP_TAG = 'domain-cloud-ledger';
  // 数据里存代码（domain/cloud、vps/desktop/free、month/year），值是显示文字的字典 key；显示用 label(...)
  var KINDS = { domain: 'tab.domain', cloud: 'tab.cloud' };
  var CLOUD_TYPES = { vps: 'type.vps', desktop: 'type.desktop', free: 'type.free' };
  var CYCLES = { month: 'cycle.month', year: 'cycle.year' };
  var MAX_PRICE = 1e9;                    // 单条费用上限
  var MAX_IMPORT_CHARS = 2 * 1024 * 1024; // 导入文本上限(约 2MB)
  var MAX_IMPORT_ITEMS = 2000;            // 单次导入条数上限
  var YEAR_MIN = 1900, YEAR_MAX = 2999;
  // 用于判断"内容完全相同"的字段(不含 id)
  var FIELDS = ['kind', 'name', 'registrar', 'regDate', 'expireDate', 'autoRenew', 'dns', 'purpose', 'type', 'spec', 'price', 'cycle', 'currency', 'note'];

  var hasOwn = Object.prototype.hasOwnProperty;
  // 只认自有键,避免 constructor/toString 等原型链上的键通过枚举校验
  function has(map, k) { return typeof k === 'string' && hasOwn.call(map, k); }
  function nfkc(s) { return typeof s.normalize === 'function' ? s.normalize('NFKC') : s; }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  // 本地日期 yyyy-mm-dd(不用 toISOString,避免 UTC 偏移差一天)
  function toYmd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return toYmd(new Date()); }
  // 严格解析,返回 [y,m,d] 或 null;年份限 1900–2999
  function parseYmd(s) {
    if (typeof s !== 'string') return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (y < YEAR_MIN || y > YEAR_MAX) return null;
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
    if (n === null) return { days: null, level: 'none', text: t('cd.none') };
    if (n < 0) return { days: n, level: 'expired', text: tn('cd.expired', -n) };
    var level = n <= 3 ? 'red' : n <= 7 ? 'yellow' : n <= 30 ? 'notice' : 'normal';
    return { days: n, level: level, text: n === 0 ? t('cd.today') : tn('cd.left', n) };
  }

  function blank(v) { return v === undefined || v === null || (typeof v === 'string' && v.trim() === ''); }
  // 只接受有限数字或纯数字字符串(支持全角数字);true、[5]、{} 一律无效
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    if (typeof v === 'string') {
      var s = nfkc(v).trim();
      return /^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(s) ? Number(s) : NaN;
    }
    return NaN;
  }
  // 换算成"分"的整数;用十进制移位规避 1.005*100 = 100.49999 的浮点误差
  function toCents(n) {
    var s = String(n);
    return /e/i.test(s) ? Math.round(n * 100) : Math.round(Number(s + 'e2'));
  }
  var seq = 0;
  function newId() { seq++; return 'r' + Date.now().toString(36) + seq.toString(36) + Math.random().toString(36).slice(2, 5); }
  // 文本字段:只接受字符串或数字,超长报错(不静默截断);label 为字段名的字典 key
  function text(v, max, label, errors) {
    if (v === undefined || v === null) return '';
    if (typeof v !== 'string' && typeof v !== 'number') { errors.push(t('err.text', { field: t(label) })); return ''; }
    var s = String(v).trim();
    if (s.length > max) errors.push(t('err.tooLong', { field: t(label), max: max }));
    return s;
  }
  // 布尔字段:只接受 true/false、1/0、"true"/"false"、"1"/"0";留空视为否
  function bool(v, label, errors) {
    if (blank(v) || v === false || v === 0) return false;
    if (v === true || v === 1) return true;
    if (typeof v === 'string') {
      var s = v.trim().toLowerCase();
      if (s === 'true' || s === '1') return true;
      if (s === 'false' || s === '0') return false;
    }
    errors.push(t('err.bool', { field: t(label) }));
    return false;
  }

  // 域名规范化与校验。支持中文/IDN 域名与 punycode;统一小写;去掉末尾的点;
  // 全角句点(。.)视为点。返回 {ok,name,ascii,error};ascii 为 punycode 形式,用于判重。
  var LABEL_RE = /^[a-z0-9\u00a1-\uffff](?:[a-z0-9\u00a1-\uffff-]{0,61}[a-z0-9\u00a1-\uffff])?$/;
  function domainInfo(input) {
    if (typeof input !== 'string') return { ok: false, error: t('err.domainText') };
    var s = nfkc(input).replace(/[\u3002\uff61]/g, '.').trim().toLowerCase();
    if (!s) return { ok: false, error: t('err.domainRequired') };
    if (/[\/\\?#@:\s*_,]/.test(s)) return { ok: false, error: t('err.domainFormat') };
    if (s.slice(-1) === '.') s = s.slice(0, -1);
    if (s.length > 253) return { ok: false, error: t('err.domainLong') };
    var labels = s.split('.');
    if (labels.length < 2) return { ok: false, error: t('err.domainLevels') };
    for (var i = 0; i < labels.length; i++) {
      if (!LABEL_RE.test(labels[i])) return { ok: false, error: t('err.domainLabel', { i: i + 1, label: labels[i] }) };
    }
    if (/^\d+$/.test(labels[labels.length - 1])) return { ok: false, error: t('err.domainTld') };
    var ascii = s;
    if (/[^\x00-\x7f]/.test(s)) {
      if (typeof URL !== 'function') return { ok: true, name: s, ascii: s };
      try { ascii = new URL('http://' + s + '/').hostname; } catch (e) { return { ok: false, error: t('err.punycode') }; }
      if (ascii.length > 253 || ascii.split('.').some(function (l) { return !l || l.length > 63; })) return { ok: false, error: t('err.punycodeLong') };
    }
    return { ok: true, name: s, ascii: ascii };
  }
  // 判重键:域名用 punycode 小写形式
  function domainKey(x) { var d = domainInfo(x.name); return d.ok ? d.ascii : String(x.name).toLowerCase(); }

  // 校验并规范化一条记录;返回 {ok,item,errors,warnings}
  // opt.loose:读取本地旧数据时使用,域名格式不规范只给警告、保留原文,其他错误照常拒绝
  function normalize(raw, opt) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, errors: [t('err.notObject')], warnings: [] };
    var r = raw, errors = [], warnings = [], loose = !!(opt && opt.loose);
    var kind = r.kind;
    if (!has(KINDS, kind)) return { ok: false, errors: [t('err.kind')], warnings: [] };
    var expire = text(r.expireDate, 10, 'field.expire', errors);
    if (expire && !parseYmd(expire)) errors.push(t('err.date', { field: t('field.expire'), min: YEAR_MIN, max: YEAR_MAX }));
    var priceLabel = kind === 'domain' ? 'field.annualFee' : 'field.cost', price = 0;
    if (!blank(r.price)) {
      var n = num(r.price);
      if (isNaN(n) || n < 0 || n > MAX_PRICE) errors.push(t('err.price', { field: t(priceLabel), max: MAX_PRICE }));
      else price = toCents(n) / 100;
    }
    var cur = blank(r.currency) ? 'CNY' : typeof r.currency === 'string' ? nfkc(r.currency).trim().toUpperCase() : '';
    if (!/^[A-Z]{3}$/.test(cur)) errors.push(t('err.currency'));
    var autoRenew = bool(r.autoRenew, 'field.autoRenew', errors);
    var note = text(r.note, 200, 'field.note', errors);
    var id = (typeof r.id === 'string' || typeof r.id === 'number') && /^[\w-]{1,64}$/.test(String(r.id)) ? String(r.id) : newId();
    var base = { id: id, kind: kind, name: '', expireDate: expire, price: price, currency: cur, autoRenew: autoRenew, note: note };
    if (kind === 'domain') {
      var d = domainInfo(r.name);
      if (d.ok) base.name = d.name;
      else if (loose && typeof r.name === 'string' && r.name.trim() && r.name.trim().length <= 253) { base.name = r.name.trim(); warnings.push(d.error); }
      else errors.push(d.error);
      var reg = text(r.regDate, 10, 'field.regDate', errors);
      if (reg && !parseYmd(reg)) errors.push(t('err.date', { field: t('field.regDate'), min: YEAR_MIN, max: YEAR_MAX }));
      else if (reg && parseYmd(expire) && diffDays(reg, expire) < 0) errors.push(t('err.regAfter'));
      base.registrar = text(r.registrar, 40, 'field.registrar', errors); base.regDate = reg;
      base.dns = text(r.dns, 40, 'field.dns', errors); base.purpose = text(r.purpose, 60, 'field.purpose', errors); base.cycle = 'year';
    } else {
      var nErr = errors.length, platform = text(blank(r.name) ? r.platform : r.name, 40, 'field.platform', errors);
      if (!platform && errors.length === nErr) errors.push(t('err.platformRequired')); // 平台字段本身已报错时不再重复报必填
      var type = blank(r.type) ? 'vps' : r.type;
      if (!has(CLOUD_TYPES, type)) errors.push(t('err.type'));
      var cycle = blank(r.cycle) ? 'month' : r.cycle;
      if (!has(CYCLES, cycle)) errors.push(t('err.cycle'));
      base.name = platform; base.type = type; base.spec = text(r.spec, 60, 'field.spec', errors); base.cycle = cycle;
    }
    if (errors.length) return { ok: false, errors: errors, warnings: warnings };
    return { ok: true, errors: [], warnings: warnings, item: base };
  }

  // 读取本地数据时逐条校验:无效条目剔除(由调用方备份原文),重复 id 换新
  function sanitizeList(arr) {
    var items = [], dropped = [], warned = [], ids = Object.create(null), reIds = 0;
    (Array.isArray(arr) ? arr : []).forEach(function (r, i) {
      var res = normalize(r, { loose: true });
      if (!res.ok) { dropped.push({ index: i + 1, errors: res.errors, raw: r, loose: true }); return; }
      if (ids[res.item.id]) { res.item.id = newId(); reIds++; }
      ids[res.item.id] = 1; items.push(res.item);
      if (res.warnings.length) warned.push({ name: res.item.name, warnings: res.warnings });
    });
    return { items: items, dropped: dropped, warned: warned, reIds: reIds };
  }
  // 台账中重复的域名(按 punycode 小写判重),返回名称列表
  function duplicateDomains(items) {
    var seen = Object.create(null), dup = [];
    items.forEach(function (x) {
      if (x.kind !== 'domain') return;
      var k = domainKey(x);
      if (seen[k] === 1) dup.push(x.name);
      seen[k] = (seen[k] || 0) + 1;
    });
    return dup;
  }
  // 编辑/新增时检查域名是否与其他条目重复(排除自身 id)
  function findDomain(items, name, exceptId) {
    var d = domainInfo(name); if (!d.ok) return null;
    for (var i = 0; i < items.length; i++) {
      var x = items[i];
      if (x.kind === 'domain' && x.id !== exceptId && domainKey(x) === d.ascii) return x;
    }
    return null;
  }

  function sameContent(a, b) { return FIELDS.every(function (f) { return a[f] === b[f]; }); }

  function exportJson(items, now) {
    return JSON.stringify({ app: APP_TAG, version: 1, exportedAt: now || today(), items: items }, null, 2);
  }
  // 解析导入文本;返回 {ok,error,items,skipped}
  function parseImport(input) {
    var fail = function (msg) { return { ok: false, error: msg, items: [], skipped: [] }; };
    if (typeof input !== 'string') return fail(t('err.importText'));
    if (input.length > MAX_IMPORT_CHARS) return fail(t('err.importTooBig'));
    var src = input.replace(/^\uFEFF/, '');
    if (!src.trim()) return fail(t('err.importEmpty'));
    var data;
    try { data = JSON.parse(src); } catch (e) { return fail(t('err.json', { msg: e.message })); }
    var arr = Array.isArray(data) ? data : (data && typeof data === 'object' && Array.isArray(data.items) ? data.items : null);
    if (!arr) return fail(t('err.noArray'));
    if (arr.length > MAX_IMPORT_ITEMS) return fail(t('err.tooMany', { max: MAX_IMPORT_ITEMS, n: arr.length }));
    var items = [], skipped = [];
    arr.forEach(function (r, i) {
      var res = normalize(r);
      if (res.ok) items.push(res.item); else skipped.push({ index: i + 1, errors: res.errors, raw: r });
    });
    return { ok: true, items: items, skipped: skipped };
  }
  // 合并导入,从不覆盖已有条目:
  // - 域名:同名(按 punycode 小写判重)已存在则跳过;内容完全相同计 same,不同计 conflict
  // - 云资源:id 相同且内容完全相同则跳过(same);id 相同内容不同则换新 id 追加
  function mergeImport(existing, incoming) {
    var ids = Object.create(null), keys = Object.create(null);
    existing.forEach(function (x) { ids[x.id] = x; if (x.kind === 'domain') keys[domainKey(x)] = x; });
    var out = existing.slice(), added = 0, same = 0, conflict = 0, renamed = 0;
    incoming.forEach(function (x) {
      var c = Object.assign({}, x);
      if (c.kind === 'domain') {
        var old = keys[domainKey(c)];
        if (old) { if (sameContent(old, c)) same++; else conflict++; return; }
      } else if (ids[c.id] && sameContent(ids[c.id], c)) { same++; return; }
      if (ids[c.id]) { c.id = newId(); renamed++; }
      ids[c.id] = c; if (c.kind === 'domain') keys[domainKey(c)] = c;
      out.push(c); added++;
    });
    return { items: out, added: added, same: same, conflict: conflict, renamed: renamed };
  }

  function searchText(x) {
    var parts = [x.name, x.registrar, x.dns, x.purpose, x.spec, x.note];
    if (x.kind === 'domain') parts.push(domainKey(x));
    return nfkc(parts.join(' ')).toLowerCase();
  }
  // 按类型筛选 + 搜索 + 排序;到期日升序,未设置排最后
  function filterSort(items, opt) {
    opt = opt || {};
    var q = nfkc(String(opt.q || '')).trim().toLowerCase().slice(0, 100);
    var out = items.filter(function (x) {
      if (opt.kind && x.kind !== opt.kind) return false;
      return !q || searchText(x).indexOf(q) >= 0;
    });
    var by = opt.sort || 'expire';
    var byName = function (a, b) { return String(a.name).localeCompare(String(b.name), 'zh') || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); };
    out.sort(function (a, b) {
      if (by === 'name') return byName(a, b);
      var da = a.expireDate || '9999-99-99', db = b.expireDate || '9999-99-99';
      return da < db ? -1 : da > db ? 1 : byName(a, b);
    });
    return out;
  }

  // 年化费用:月付×12,年付×1(结果保留两位小数)
  function annualCost(x) { var c = toCents(x.price); return (x.cycle === 'month' ? c * 12 : c) / 100; }
  // 汇总。
  // - 30/90 天清单:0 ≤ 剩余天数 ≤ 30/90,含今天到期和正好第 30/90 天;不含已过期与未设到期日
  // - 年化费用:统计未过期(含今天到期)且费用 > 0 的条目,含未设到期日的;按"分"整数累加,最后一次换算
  //   annualNoRenew 为其中未开自动续费的部分
  function summary(items, now) {
    var t = now || today(), within30 = [], within90 = [], cents = {}, noRenew = {};
    var expired = 0, counted = 0, zeroPrice = 0, free = 0, noDate = 0;
    items.forEach(function (x) {
      var c = countdown(x.expireDate, t);
      if (c.days === null) noDate++;
      if (c.level === 'expired') { expired++; return; }
      if (c.days !== null) {
        if (c.days <= 30) within30.push({ item: x, days: c.days, level: c.level });
        if (c.days <= 90) within90.push({ item: x, days: c.days, level: c.level });
      }
      var p = toCents(x.price);
      if (!(p > 0)) { zeroPrice++; if (x.type === 'free') free++; return; }
      var a = x.cycle === 'month' ? p * 12 : p;
      cents[x.currency] = (cents[x.currency] || 0) + a; counted++;
      if (!x.autoRenew) noRenew[x.currency] = (noRenew[x.currency] || 0) + a;
    });
    var cmp = function (a, b) { return a.days - b.days || String(a.item.name).localeCompare(String(b.item.name), 'zh'); };
    within30.sort(cmp); within90.sort(cmp);
    var toMoney = function (m) { var o = {}; Object.keys(m).sort().forEach(function (k) { o[k] = m[k] / 100; }); return o; };
    return { within30: within30, within90: within90, annual: toMoney(cents), annualNoRenew: toMoney(noRenew),
      expired: expired, counted: counted, zeroPrice: zeroPrice, free: free, noDate: noDate };
  }

  // 枚举显示文字：已知代码按当前语言翻译，未知值原样显示
  function label(map, k) { return has(map, k) ? t(map[k]) : String(k === undefined || k === null ? '' : k); }
  // 重新按当前语言生成某条无效记录的错误信息（切换语言后重绘提示用）
  function errorsOf(entry) { return entry && 'raw' in entry ? normalize(entry.raw, { loose: !!entry.loose }).errors : (entry && entry.errors) || []; }

  return { KINDS: KINDS, label: label, errorsOf: errorsOf, CLOUD_TYPES: CLOUD_TYPES, CYCLES: CYCLES, MAX_IMPORT_CHARS: MAX_IMPORT_CHARS, MAX_IMPORT_ITEMS: MAX_IMPORT_ITEMS,
    toYmd: toYmd, today: today, parseYmd: parseYmd, diffDays: diffDays, countdown: countdown, num: num, toCents: toCents,
    domainInfo: domainInfo, domainKey: domainKey, normalize: normalize, sanitizeList: sanitizeList, duplicateDomains: duplicateDomains,
    findDomain: findDomain, sameContent: sameContent, exportJson: exportJson, parseImport: parseImport, mergeImport: mergeImport,
    filterSort: filterSort, summary: summary, annualCost: annualCost };
});
