/* 纯逻辑：不依赖 DOM，可在 Node 中测试 */
(function (root) {
  'use strict';
  // 界面提示走 i18n.js 的字典；Node 单测里 require，浏览器里由 i18n.js 先挂到 window.I18N
  var I18N = typeof module !== 'undefined' && module.exports ? require('./i18n.js') : root.I18N;
  var t = I18N.t;

  var SERVICES = ['Logo', '品牌识别', '海报', '其他'];
  // 英文名用于报价文案
  var SERVICE_EN = { 'Logo': 'Logo Design', '品牌识别': 'Brand Identity', '海报': 'Poster Design', '其他': 'Custom Design' };
  /* 数据里存的是中文枚举值（服务类型/作品分类、订单状态），格式不变；界面显示时按下面的映射查字典，
     未知值原样显示 */
  var SERVICE_CODE = { 'Logo': 'logo', '品牌识别': 'brand', '海报': 'poster', '其他': 'misc' };
  var STATUS_CODE = { '待付款': 'unpaid', '进行中': 'inProgress', '待交付': 'toDeliver', '已完成': 'done', '已取消': 'cancelled' };
  function svcLabel(s) { return has(SERVICE_CODE, s) ? t('svc.' + SERVICE_CODE[s]) : String(s); }
  function statusLabel(s) { return has(STATUS_CODE, s) ? t('status.' + STATUS_CODE[s]) : String(s); }
  // 默认设置：单价为每个交付物；stdDays 为标准交付天数
  var DEFAULT_PRICES = {
    currency: 'USD', includedRevisions: 2, revisionRate: 10, rushRate: 30,
    items: {
      'Logo': { unit: 150, stdDays: 5 },
      '品牌识别': { unit: 600, stdDays: 10 },
      '海报': { unit: 100, stdDays: 3 },
      '其他': { unit: 80, stdDays: 3 }
    }
  };
  var BACKUP_VERSION = 1;

  function has(o, k) { return o != null && Object.prototype.hasOwnProperty.call(o, k); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  // 空字符串、null、非数字都视为无效（Number('') === 0 是常见陷阱）
  function toNum(v) {
    if (v === null || v === undefined || (typeof v === 'string' && v.trim() === '') || typeof v === 'boolean') return NaN;
    var n = Number(v); return isFinite(n) ? n : NaN;
  }
  function round2(x) { return Math.round((x + Number.EPSILON) * 100) / 100; }
  // 先按分取整消除浮点误差（如 112.49999999），再取整到 5
  function round5(x) { return Math.round(round2(x) / 5) * 5; }

  /* 金额格式：千分位；整数不带小数，非整数保留 2 位 */
  function fmtMoney(n) {
    n = toNum(n); if (isNaN(n)) return '0';
    var neg = n < 0; n = round2(Math.abs(n));
    var s = Number.isInteger(n) ? String(n) : n.toFixed(2);
    var parts = s.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + parts.join('.');
  }
  // 币种只接受 3 位大写字母代码（ISO 4217 形式），保证与英文文案一致，也避免把任意字符串写进页面
  function isValidCurrency(c) { return typeof c === 'string' && /^[A-Z]{3}$/.test(c); }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  /* 设置规范化：缺失或非法字段回退为默认值，保证 items 含全部服务类型 */
  function normalizePrices(p) {
    var d = clone(DEFAULT_PRICES);
    if (!p || typeof p !== 'object') return d;
    var nn = function (v, def) { var n = toNum(v); return isNaN(n) || n < 0 ? def : n; };
    d.currency = isValidCurrency(p.currency) ? p.currency : d.currency;
    d.includedRevisions = Math.floor(nn(p.includedRevisions, d.includedRevisions));
    d.revisionRate = nn(p.revisionRate, d.revisionRate);
    d.rushRate = nn(p.rushRate, d.rushRate);
    SERVICES.forEach(function (s) {
      var it = p.items && p.items[s];
      if (!it || typeof it !== 'object') return;
      d.items[s].unit = nn(it.unit, d.items[s].unit);
      var sd = nn(it.stdDays, d.items[s].stdDays);
      d.items[s].stdDays = sd >= 1 ? Math.floor(sd) : d.items[s].stdDays;
    });
    return d;
  }

  /* 报价计算
     base = 单价 × 数量
     revisionFee = max(0, 修改次数 - 含修改次数) × 修改费率% × base
     rush = 勾选加急 或 交付天数 < 标准天数（两者只算一次，不叠加）
     total = (base + revisionFee) × (rush ? 1 + 加急% : 1)，按分取整
     区间 = [total × 0.9, total × 1.2]，取整到 5；total > 0 时下限至少 5，上限不小于下限
     输入修正（会在 warnings 中提示）：
       数量：空/非法/< 1 按 1；小数向上取整（不少报）
       修改次数：空按 0；负数按 0；小数向上取整
       天数：空/非法按标准天数；< 1 按 1；小数向下取整（不少报） */
  function calcQuote(input, prices) {
    var p = normalizePrices(prices);
    var it = p.items[input.service] || p.items['其他'];
    var warnings = [];

    var qty = toNum(input.qty);
    if (isNaN(qty) || qty < 1) { if (!(input.qty === '' || input.qty == null)) warnings.push(t('warn.qtyMin')); qty = 1; }
    else if (!Number.isInteger(qty)) { qty = Math.ceil(qty); warnings.push(t('warn.qtyInt', { n: qty })); }

    var revisions = toNum(input.revisions);
    if (isNaN(revisions)) revisions = 0;
    else if (revisions < 0) { revisions = 0; warnings.push(t('warn.revNeg')); }
    else if (!Number.isInteger(revisions)) { revisions = Math.ceil(revisions); warnings.push(t('warn.revInt', { n: revisions })); }

    var days = toNum(input.days);
    if (isNaN(days)) days = it.stdDays;
    else if (days < 1) { days = 1; warnings.push(t('warn.daysMin')); }
    else if (!Number.isInteger(days)) { days = Math.floor(days); warnings.push(t('warn.daysInt', { n: days })); }

    var base = it.unit * qty;
    var extra = Math.max(0, revisions - p.includedRevisions);
    var revisionFee = round2(extra * p.revisionRate / 100 * base);
    var manualRush = !!input.rush, autoRush = days < it.stdDays;
    var rush = manualRush || autoRush;
    var total = round2((base + revisionFee) * (rush ? 1 + p.rushRate / 100 : 1));
    var low = round5(total * 0.9), high = round5(total * 1.2);
    if (total > 0) { low = Math.max(5, low); high = Math.max(low, high); }
    else warnings.push(t('warn.zeroPrice'));
    return {
      service: input.service, qty: qty, revisions: revisions, days: days, stdDays: it.stdDays,
      rush: rush, manualRush: manualRush, autoRush: autoRush,
      includedRevisions: p.includedRevisions, currency: p.currency,
      base: base, extraRevisions: extra, revisionFee: revisionFee, total: total,
      low: low, high: high, warnings: warnings
    };
  }

  /* 英文报价文案；未填客户昵称时用 "Hi there," 避免把 {name} 原样发出去 */
  function quoteText(q, prices, name) {
    var p = normalizePrices(prices), c = p.currency;
    var inc = q.includedRevisions != null ? q.includedRevisions : p.includedRevisions;
    var rev;
    if (q.extraRevisions > 0) rev = plural(q.revisions, 'revision round') + ' (' + inc + ' included + ' + q.extraRevisions + ' extra)';
    else if (inc > 0) rev = plural(inc, 'revision round') + ' included';
    else rev = 'No revisions included';
    var L = [];
    L.push('Hi ' + (name ? name : 'there') + ',');
    L.push('');
    L.push('Thank you for reaching out! Here is my quote:');
    L.push('');
    L.push('- Service: ' + (SERVICE_EN[q.service] || q.service));
    L.push('- Deliverables: ' + q.qty);
    L.push('- Revisions: ' + rev);
    L.push('- Delivery time: ' + plural(q.days, 'day') + (q.rush ? ' (rush delivery)' : ''));
    L.push('- Estimated price: ' + c + ' ' + fmtMoney(q.low) + ' - ' + fmtMoney(q.high));
    L.push('');
    L.push('The final price depends on the details of your brief. I will start as soon as you confirm the details.');
    L.push('');
    L.push('Best regards');
    return L.join('\n');
  }

  /* 变量替换：{name}、{project}；单次扫描，替换值里的 {name}、$& 等不会被再次解释；
     vars 中缺失或为空则保留原占位符；只认 vars 自身属性（{constructor} 等不会被替换） */
  function fillVars(text, vars) {
    return String(text).replace(/\{(\w+)\}/g, function (m, k) {
      return has(vars, k) && vars[k] != null && String(vars[k]) !== '' ? String(vars[k]) : m;
    });
  }

  // 本地日期（与 <input type=date> 的值同为本地日历日），不用 toISOString 以免时区差一天
  function todayStr(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  var ORDER_STATUS = ['待付款', '进行中', '待交付', '已完成', '已取消'];
  function isClosed(o) { return o.status === '已完成' || o.status === '已取消'; }
  // 逾期：未完成且未取消，截止日早于今天；截止日当天不算逾期（当天 24 点前交付都算按时）
  function isOverdue(order, today) {
    if (!order || !order.due || isClosed(order)) return false;
    return order.due < (today || todayStr());
  }
  function isDueToday(order, today) {
    return !!(order && order.due && !isClosed(order) && order.due === (today || todayStr()));
  }
  /* 排序：逾期 > 进行中的（截止日近的在前，无截止日在后）> 已完成/已取消；同组再按创建时间新的在前 */
  function sortOrders(list, today) {
    today = today || todayStr();
    var rank = function (o) { return isOverdue(o, today) ? 0 : isClosed(o) ? 2 : 1; };
    return list.slice().sort(function (a, b) {
      return rank(a) - rank(b) || (a.due || '9999-99-99').localeCompare(b.due || '9999-99-99') || (b.t || 0) - (a.t || 0);
    });
  }

  /* ---------- 数据校验（导入备份与读取本地存储共用） ---------- */
  var SAFE_IMG = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+=*$/;
  function isSafeImg(s) { return typeof s === 'string' && SAFE_IMG.test(s); }
  var SAFE_ID = /^[A-Za-z0-9_-]{1,40}$/;
  function str(v, max) { return typeof v === 'string' ? v.trim().slice(0, max) : (typeof v === 'number' ? String(v).slice(0, max) : ''); }
  function isDate(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); }

  function normalizeWork(w, genId) {
    if (!w || typeof w !== 'object') return null;
    var title = str(w.title, 40); if (!title) return null;
    return {
      id: SAFE_ID.test(w.id) ? w.id : genId(), title: title,
      cat: SERVICES.indexOf(w.cat) >= 0 ? w.cat : '其他', note: str(w.note, 200),
      img: isSafeImg(w.img) ? w.img : '', t: isFinite(w.t) ? Number(w.t) : 0
    };
  }
  function normalizeOrder(o, genId) {
    if (!o || typeof o !== 'object') return null;
    var name = str(o.name, 30), project = str(o.project, 40), amount = toNum(o.amount);
    if (!name || !project || isNaN(amount) || amount < 0) return null;
    return {
      id: SAFE_ID.test(o.id) ? o.id : genId(), name: name, project: project, amount: round2(amount),
      cur: isValidCurrency(o.cur) ? o.cur : '',
      status: ORDER_STATUS.indexOf(o.status) >= 0 ? o.status : '进行中',
      due: isDate(o.due) ? o.due : '', t: isFinite(o.t) ? Number(o.t) : 0
    };
  }
  function normalizeTpls(t) {
    var r = {};
    if (!t || typeof t !== 'object') return r;
    DEFAULT_TEMPLATES.forEach(function (d) { if (has(t, d.id) && typeof t[d.id] === 'string') r[d.id] = t[d.id].slice(0, 5000); });
    return r;
  }
  function normalizeList(arr, fn, genId) {
    var out = [], dropped = 0, seen = {};
    (Array.isArray(arr) ? arr : []).forEach(function (x) {
      var n = fn(x, genId);
      if (!n) { dropped++; return; }
      if (seen[n.id]) n.id = genId(); // 重复 id 会让编辑/删除串到别的记录
      seen[n.id] = true; out.push(n);
    });
    return { list: out, dropped: dropped };
  }
  /* 校验备份：结构、版本；逐条清洗，丢弃无效记录并计数 */
  function normalizeBackup(d, genId) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return { ok: false, error: t('bk.notBackup') };
    if (d.app !== 'freelance-kit') return { ok: false, error: t('bk.otherApp') };
    var v = d.version == null ? 1 : d.version;
    if (!Number.isInteger(v) || v < 1) return { ok: false, error: t('bk.badVersion') };
    if (v > BACKUP_VERSION) return { ok: false, error: t('bk.newer', { v: v }) };
    if (!Array.isArray(d.works) || !Array.isArray(d.orders)) return { ok: false, error: t('bk.missing') };
    var w = normalizeList(d.works, normalizeWork, genId), o = normalizeList(d.orders, normalizeOrder, genId);
    return {
      ok: true, dropped: w.dropped + o.dropped,
      data: { works: w.list, orders: o.list, tpls: normalizeTpls(d.tpls), prices: normalizePrices(d.prices) }
    };
  }

  var DEFAULT_TEMPLATES = [
    { id: 'confirm', body: 'Hi {name},\n\nThank you for choosing me for "{project}"! I\'m happy to confirm your order.\n\nTo get started, please send me any reference materials, brand assets or examples you like. I will share the first draft according to the agreed schedule.\n\nBest regards' },
    { id: 'brief', body: 'Hi {name},\n\nBefore I start "{project}", could you please confirm a few details?\n\n1. Preferred style, colors and any references\n2. Where the design will be used (print, web, social media)\n3. Required file formats and sizes\n4. Any text or logo files you want included\n\nOnce I have these, I will get started right away.\n\nBest regards' },
    { id: 'draft', body: 'Hi {name},\n\nThe first draft of "{project}" is ready. Please find it attached.\n\nTake your time to review it and let me know what you think. I\'m happy to make adjustments within the agreed number of revisions.\n\nBest regards' },
    { id: 'revision', body: 'Hi {name},\n\nThank you for your feedback on "{project}". A quick note on revisions: your package includes a set number of revision rounds, and any additional rounds are billed separately at the agreed rate.\n\nIt would help if you could send all your changes in one message so I can handle them together. I will send the updated version as soon as possible.\n\nBest regards' },
    { id: 'delay', body: 'Hi {name},\n\nI\'m sorry, but I need a little more time to finish "{project}" to the quality you expect, so it will be slightly later than the original deadline.\n\nI will send you an updated delivery date within 24 hours and keep you posted on progress. Thank you for your patience and understanding.\n\nBest regards' },
    { id: 'final', body: 'Hi {name},\n\nThe final files for "{project}" are attached, in all the formats we agreed on.\n\nIt was a pleasure working with you! If you have any trouble opening the files, just let me know.\n\nBest regards' },
    { id: 'review', body: 'Hi {name},\n\nThank you again for working with me on "{project}". If you have a moment, I would appreciate your honest feedback about your experience. It helps me keep improving my service.\n\nIf you need anything else in the future, feel free to reach out.\n\nBest regards' },
    { id: 'decline', body: 'Hi {name},\n\nThank you very much for thinking of me for "{project}". Unfortunately, my schedule is fully booked at the moment, so I\'m not able to take it on.\n\nI wish you the best with your project, and please feel free to contact me again in the future.\n\nBest regards' }
  ];

  // 模板标题是界面文字，按当前语言从字典取（tpl.title.<id>）；正文是发给客户的英文，不随界面语言变化
  DEFAULT_TEMPLATES.forEach(function (d) {
    Object.defineProperty(d, 'title', { enumerable: true, get: function () { return t('tpl.title.' + d.id); } });
  });

  var api = { SERVICES: SERVICES, SERVICE_EN: SERVICE_EN, DEFAULT_PRICES: DEFAULT_PRICES, ORDER_STATUS: ORDER_STATUS,
    BACKUP_VERSION: BACKUP_VERSION, DEFAULT_TEMPLATES: DEFAULT_TEMPLATES, calcQuote: calcQuote, quoteText: quoteText,
    fillVars: fillVars, isOverdue: isOverdue, isDueToday: isDueToday, sortOrders: sortOrders, todayStr: todayStr,
    round5: round5, fmtMoney: fmtMoney, isValidCurrency: isValidCurrency, toNum: toNum, normalizePrices: normalizePrices,
    normalizeWork: normalizeWork, normalizeOrder: normalizeOrder, normalizeTpls: normalizeTpls, normalizeList: normalizeList,
    normalizeBackup: normalizeBackup, isSafeImg: isSafeImg, svcLabel: svcLabel, statusLabel: statusLabel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FK = api;
})(typeof window !== 'undefined' ? window : globalThis);
