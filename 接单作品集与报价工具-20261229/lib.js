/* 纯逻辑：不依赖 DOM，可在 Node 中测试 */
(function (root) {
  'use strict';

  var SERVICES = ['Logo', '品牌识别', '海报', '其他'];
  // 英文名用于报价文案
  var SERVICE_EN = { 'Logo': 'Logo Design', '品牌识别': 'Brand Identity', '海报': 'Poster Design', '其他': 'Custom Design' };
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

  function num(v, d) { var n = Number(v); return isFinite(n) ? n : d; }
  function round5(x) { return Math.round(x / 5) * 5; }

  /* 报价计算
     base = 单价 × 数量
     revisionFee = max(0, 修改次数 - 含修改次数) × 修改费率% × base
     rush = 勾选加急 或 交付天数 < 标准天数
     total = (base + revisionFee) × (rush ? 1 + 加急% : 1)
     区间 = [total × 0.9, total × 1.2]，取整到 5 */
  function calcQuote(input, prices) {
    var p = prices || DEFAULT_PRICES;
    var it = p.items[input.service] || p.items['其他'];
    var qty = Math.max(1, Math.floor(num(input.qty, 1)));
    var revisions = Math.max(0, Math.floor(num(input.revisions, 0)));
    var days = Math.max(1, Math.floor(num(input.days, it.stdDays)));
    var base = num(it.unit, 0) * qty;
    var extra = Math.max(0, revisions - num(p.includedRevisions, 0));
    var revisionFee = extra * num(p.revisionRate, 0) / 100 * base;
    var rush = !!input.rush || days < it.stdDays;
    var total = (base + revisionFee) * (rush ? 1 + num(p.rushRate, 0) / 100 : 1);
    return {
      service: input.service, qty: qty, revisions: revisions, days: days, rush: rush,
      base: base, extraRevisions: extra, revisionFee: revisionFee, total: total,
      low: round5(total * 0.9), high: round5(total * 1.2)
    };
  }

  /* 英文报价文案 */
  function quoteText(q, prices, name) {
    var p = prices || DEFAULT_PRICES, c = p.currency || 'USD';
    var L = [];
    L.push('Hi ' + (name || '{name}') + ',');
    L.push('');
    L.push('Thank you for your interest! Here is my quote:');
    L.push('');
    L.push('- Service: ' + (SERVICE_EN[q.service] || q.service));
    L.push('- Deliverables: ' + q.qty);
    L.push('- Revisions: ' + q.revisions + ' (' + p.includedRevisions + ' included' +
      (q.extraRevisions ? ', ' + q.extraRevisions + ' extra' : '') + ')');
    L.push('- Delivery time: ' + q.days + ' day' + (q.days > 1 ? 's' : '') + (q.rush ? ' (rush)' : ''));
    L.push('- Estimated price: ' + c + ' ' + q.low + ' - ' + q.high);
    L.push('');
    L.push('The final price depends on the details of the brief. Work starts after your confirmation and deposit.');
    L.push('');
    L.push('Best regards');
    return L.join('\n');
  }

  /* 变量替换：{name}、{project}；vars 中缺失或为空则保留原占位符 */
  function fillVars(text, vars) {
    return String(text).replace(/\{(\w+)\}/g, function (m, k) {
      return vars && vars[k] ? vars[k] : m;
    });
  }

  function todayStr(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  var ORDER_STATUS = ['待付款', '进行中', '待交付', '已完成', '已取消'];
  // 逾期：未完成且未取消，截止日早于今天（字符串 YYYY-MM-DD 可直接比较）
  function isOverdue(order, today) {
    if (!order || !order.due) return false;
    if (order.status === '已完成' || order.status === '已取消') return false;
    return order.due < (today || todayStr());
  }

  var DEFAULT_TEMPLATES = [
    { id: 'confirm', title: '接单确认', body: 'Hi {name},\n\nThank you for choosing me for "{project}"! I am happy to confirm that I have accepted your order.\n\nTo get started, I will need your deposit and any reference materials you have. I will send you a first draft according to the agreed schedule.\n\nBest regards' },
    { id: 'brief', title: '需求确认', body: 'Hi {name},\n\nBefore I start "{project}", could you please confirm a few details?\n\n1. Preferred style, colors and any references\n2. Where the design will be used (print, web, social media)\n3. Required file formats and sizes\n4. Any text or logo files you want included\n\nOnce confirmed, I will begin right away.\n\nBest regards' },
    { id: 'draft', title: '初稿交付', body: 'Hi {name},\n\nThe first draft of "{project}" is ready! Please find it attached.\n\nPlease review it and let me know your feedback. I am happy to adjust within the agreed number of revisions.\n\nBest regards' },
    { id: 'revision', title: '修改说明', body: 'Hi {name},\n\nThank you for your feedback on "{project}". Just a quick note on revisions: your package includes a set number of revision rounds. Additional rounds beyond that are charged at a small extra fee.\n\nPlease send all changes in one message so I can make them efficiently. I will return the updated version as soon as possible.\n\nBest regards' },
    { id: 'delay', title: '延期说明', body: 'Hi {name},\n\nI am sorry to let you know that "{project}" will be delayed slightly beyond the original deadline. I want to make sure the quality meets your expectations.\n\nI will deliver as soon as possible and will keep you updated on progress. Thank you for your understanding.\n\nBest regards' },
    { id: 'final', title: '交付完成', body: 'Hi {name},\n\nYour final files for "{project}" are ready and attached. They include all agreed formats.\n\nIt was a pleasure working with you! Please let me know if you have any problem opening the files.\n\nBest regards' },
    { id: 'review', title: '催评价', body: 'Hi {name},\n\nI hope you are happy with "{project}"! If you have a moment, I would really appreciate a short review of our work together. It helps my small business a lot.\n\nThank you so much, and I hope to work with you again!\n\nBest regards' },
    { id: 'decline', title: '婉拒接单', body: 'Hi {name},\n\nThank you very much for thinking of me for "{project}". Unfortunately, I am not able to take it on at the moment because my schedule is full.\n\nI wish you the best with your project, and please feel free to contact me again in the future.\n\nBest regards' }
  ];

  var api = { SERVICES: SERVICES, SERVICE_EN: SERVICE_EN, DEFAULT_PRICES: DEFAULT_PRICES, ORDER_STATUS: ORDER_STATUS,
    DEFAULT_TEMPLATES: DEFAULT_TEMPLATES, calcQuote: calcQuote, quoteText: quoteText, fillVars: fillVars,
    isOverdue: isOverdue, todayStr: todayStr, round5: round5 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FK = api;
})(typeof window !== 'undefined' ? window : globalThis);
