/* 纯逻辑模块:无 DOM,浏览器与 node 通用(UMD) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./i18n.js'));
  else root.PMCore = factory(root.I18N);
})(typeof self !== 'undefined' ? self : this, function (I18N) {
  'use strict';
  var t = I18N.t, tn = I18N.tn;

  var DATA_VERSION = 1;
  var BOX_STATUS = I18N.enums.boxStatus.slice(); // 存储值(中文),显示用 statusLabel
  var KINDS = ['work', 'night', 'rest', 'leave'];
  // 兼容旧接口:KIND_NAME / STAT_LABEL 保留中文对象;界面显示改用 kindLabel / statLabel(随语言)
  var KIND_NAME = {}, STAT_LABEL = {};
  KINDS.forEach(function (k) { KIND_NAME[k] = I18N.dict.zh['kind.' + k]; STAT_LABEL[k] = I18N.dict.zh['stat.' + k]; });
  function kindLabel(k) { return KIND_NAME[k] ? t('kind.' + k) : k; }
  function statLabel(k) { return STAT_LABEL[k] ? t('stat.' + k) : k; }
  function statusLabel(s) { return I18N.statusLabel(s); }
  function pointName(n) { return I18N.pointName(n); }
  function shiftName(st) { return st ? I18N.shiftName(st.name) : ''; }
  var STAT_KEYS = ['work', 'night', 'rest', 'leave'];
  var BACKUP_DAYS = 7;
  var NIGHT_CUTOFF_HOUR = 8; // 夜间抽查:凌晨 0 点到 8 点前打开,默认算作前一天晚上的夜班
  var DEFAULT_COLOR = '#b0bec5';

  /* ---------- 通用 ---------- */
  var idSeq = 0;
  function genId(prefix) {
    idSeq += 1;
    return (prefix || 'id') + Date.now().toString(36) + idSeq.toString(36) + Math.floor(Math.random() * 1296).toString(36);
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function isObj(o) { return o !== null && typeof o === 'object' && !Array.isArray(o); }

  /* ---------- 日期(不使用时区相关解析) ---------- */
  function daysInMonth(ym) {
    var p = ym.split('-'); var y = +p[0], m = +p[1];
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
  }
  // 0=周日
  function weekday(ym, d) {
    var p = ym.split('-');
    return new Date(Date.UTC(+p[0], +p[1] - 1, d)).getUTCDay();
  }
  function weekName(ym, d) { return t('wk.' + weekday(ym, d)); }
  // 完整写法:周四 / Thu
  function weekFull(ym, d) { return t('wkf.' + weekday(ym, d)); }
  function shiftMonth(ym, delta) {
    var p = ym.split('-'); var t = (+p[0]) * 12 + (+p[1] - 1) + delta;
    return Math.floor(t / 12) + '-' + pad((t % 12) + 1);
  }
  function prevMonth(ym) { return shiftMonth(ym, -1); }
  function ymOf(dateStr) { return dateStr.slice(0, 7); }
  function dayOf(dateStr) { return +dateStr.slice(8, 10); }
  function fmtDate(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function isDateStr(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var ym = s.slice(0, 7);
    var m = +s.slice(5, 7), d = +s.slice(8, 10);
    return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(ym);
  }
  // 夜间抽查的"当晚"日期:凌晨(0 点到 cutoff 点前)属于前一天开始的夜班
  function nightDate(now, cutoff) {
    var c = cutoff === undefined ? NIGHT_CUTOFF_HOUR : cutoff;
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (now.getHours() < c) d.setDate(d.getDate() - 1);
    return fmtDate(d);
  }
  function isColor(c) { return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c); }
  function isYm(s) { return typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s); }
  // 把多种日期写法规范为 YYYY-MM-DD,失败返回 null;支持 Excel 序列号
  // Excel 序列号带小数表示当天的时刻(如 46385.8 = 当天 19:12),取整数部分才是日期;
  // 用四舍五入会把下午的时间算到第二天。加一个极小量抵消浮点误差。
  function normDate(v) {
    if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'number' && isFinite(v)) {
      if (v < 20000 || v > 80000) return null;
      var t = new Date(Date.UTC(1899, 11, 30) + Math.floor(v + 1e-6) * 86400000);
      return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate());
    }
    var s = String(v).trim();
    if (s === '') return '';
    if (/^\d{5}$/.test(s)) return normDate(+s);
    // 允许带时刻的写法(从 Excel 复制日期时间单元格),时刻部分忽略
    var m = s.match(/^(\d{4})[-\/.年](\d{1,2})[-\/.月](\d{1,2})日?(?:[\sT]+\d{1,2}:\d{2}(?::\d{2})?)?$/);
    if (!m) return null;
    var r = m[1] + '-' + pad(+m[2]) + '-' + pad(+m[3]);
    return isDateStr(r) ? r : null;
  }

  /* ---------- 默认数据 ---------- */
  // 内置班次名存中文(数据格式不变),英文界面显示时翻译
  function defaultShiftTypes() {
    var S = I18N.enums.shifts, color = ['#f6c343', '#7986cb', '#aed581', '#ef9a9a'];
    return S.map(function (x, i) { return { id: x[0], name: x[1], color: color[i], kind: KINDS[i] }; });
  }
  // 默认点位:按界面语言取中文或英文名称(lang 不传时取当前语言)
  function defaultPoints(lang) {
    var l = lang || I18N.getLang();
    return I18N.demo[l === 'en' ? 'en' : 'zh'].points.map(function (n, i) { return { id: 'p' + (i + 1), name: n }; });
  }
  function defaultSlots() { return ['22:00-23:00', '00:00-01:00', '02:00-03:00', '04:00-05:00']; }
  function emptyData(lang) {
    return {
      version: DATA_VERSION,
      staff: [], shiftTypes: defaultShiftTypes(), schedule: {}, adjustments: {},
      boxes: [],
      inspection: { points: defaultPoints(lang), slots: defaultSlots(), records: {} },
      meta: { lastBackupAt: null, lastChangeAt: null, theme: 'auto' }
    };
  }
  // 演示数据:张三、李四、示例公司(英文界面:Zhang San、Li Si、Example Co.),全部是假数据
  function demoData(ym, lang) {
    var l = (lang || I18N.getLang()) === 'en' ? 'en' : 'zh', D = I18N.demo[l];
    var d = emptyData(l);
    d.staff = [{ id: 's1', name: D.staff[0] }, { id: 's2', name: D.staff[1] }];
    var n = daysInMonth(ym);
    var m = {}; m.s1 = {}; m.s2 = {};
    for (var i = 1; i <= n; i++) {
      // 张三:周期 白白夜休;李四:周期 夜休白白(仅为演示)
      m.s1[i] = ['sw', 'sw', 'sn', 'sr'][(i - 1) % 4];
      m.s2[i] = ['sn', 'sr', 'sw', 'sw'][(i - 1) % 4];
    }
    d.schedule[ym] = m;
    d.boxes = D.boxes.map(function (b, i) {
      var st = BOX_STATUS[i];
      return { id: 'b' + (i + 1), code: 'DA-00' + (i + 1), name: b.name, location: b.location, status: st,
        borrower: st === BOX_STATUS[1] ? D.staff[0] : '', borrowDate: st === BOX_STATUS[1] ? ym + '-02' : '', remark: b.remark };
    });
    return d;
  }

  /* ---------- 班次 ---------- */
  function shiftById(types, id) {
    for (var i = 0; i < types.length; i++) if (types[i].id === id) return types[i];
    return null;
  }
  // 班次简称(R29):格子里显示的 1-2 个字。旧数据没有 abbr 字段时取名称首字,与原来的显示一致。
  var ABBR_MAX = 2;
  function chars(s) { return Array.from(String(s)); }
  function isAbbr(a) { return typeof a === 'string' && a.trim() !== '' && chars(a.trim()).length <= ABBR_MAX; }
  // 英文界面下内置班次(白班/夜班/休息/请假)的默认简称为 D/N/R/L;用户设置过的简称原样显示
  function shiftAbbr(st) {
    if (!st) return '';
    if (isAbbr(st.abbr)) return st.abbr.trim();
    var name = String(st.name || '').trim();
    return I18N.shiftAbbrDefault(name) || (chars(name)[0] || '');
  }
  // 显示出来的简称相同的班次分组,返回 [{abbr, names:[...]}](只列有冲突的)
  function abbrConflicts(types) {
    var map = {}, order = [];
    (types || []).forEach(function (st) { var a = shiftAbbr(st); if (!map[a]) { map[a] = []; order.push(a); } map[a].push(shiftName(st)); });
    return order.filter(function (a) { return map[a].length > 1; }).map(function (a) { return { abbr: a, names: map[a] }; });
  }
  // 排班格子的读屏文字,如"张三 12 月 3 日 周四 白班" / "Zhang San, Dec 3, Thu, Day"
  function cellLabel(staffName, ym, day, shift) {
    return t('fmt.cell', { name: staffName, mon: t('mon.' + (+ym.slice(5, 7))), d: day, wk: weekFull(ym, day), shift: shift ? shiftName(shift) : t('c.unassigned') });
  }
  // 点击循环:空 -> 第1个班次 -> ... -> 最后一个 -> 空
  function nextShiftId(types, cur) {
    if (!types.length) return '';
    if (!cur || !shiftById(types, cur)) return types[0].id;
    for (var i = 0; i < types.length; i++) {
      if (types[i].id === cur) return i + 1 < types.length ? types[i + 1].id : '';
    }
    return '';
  }

  /* ---------- 排班统计 ---------- */
  // monthSched: { staffId: { "1": shiftId } }
  function countShifts(monthSched, staffId, types, ym) {
    var row = (monthSched && monthSched[staffId]) || {};
    var n = daysInMonth(ym);
    var r = { byShift: {}, work: 0, night: 0, rest: 0, leave: 0, attend: 0, empty: 0 };
    types.forEach(function (t) { r.byShift[t.id] = 0; });
    for (var d = 1; d <= n; d++) {
      var t = shiftById(types, row[d]);
      if (!t) { r.empty += 1; continue; }
      r.byShift[t.id] += 1;
      r[t.kind] += 1;
    }
    r.attend = r.work + r.night;
    return r;
  }

  // 复制上月:按日号对应;只复制 staffIds 里的人。
  // - 源月有、目标月没有的日号(如 31 日复制到 30 天的月)丢弃,计入 dropped(格数)与 droppedDays;
  // - 目标月有、源月没有的日号(如 28 天的 2 月复制到 3 月的 29-31 日)留空,列在 blankDays;
  // - 传入 types 时,引用了不存在班次的格子不复制,计入 invalid。
  function copyMonthSchedule(fromMonth, staffIds, toYm, types, fromYm) {
    var n = daysInMonth(toYm); var out = {}; var cells = 0, dropped = 0, invalid = 0; var droppedDays = {};
    staffIds.forEach(function (id) {
      var src = (fromMonth && fromMonth[id]) || {}; var row = {};
      Object.keys(src).forEach(function (k) {
        var d = +k, v = src[k];
        if (!v) return;
        if (types && !shiftById(types, v)) { invalid += 1; return; }
        if (!(d >= 1 && d <= n)) { dropped += 1; droppedDays[d] = true; return; }
        row[d] = v; cells += 1;
      });
      out[id] = row;
    });
    var blankDays = [];
    if (fromYm) for (var d = daysInMonth(fromYm) + 1; d <= n; d++) blankDays.push(d);
    return { month: out, cells: cells, dropped: dropped, droppedDays: Object.keys(droppedDays).map(Number).sort(function (a, b) { return a - b; }), blankDays: blankDays, invalid: invalid };
  }
  // 传入 types 时只算引用了现有班次的格子(悬空引用不算"有数据")
  function monthHasData(monthSched, types) {
    if (!monthSched) return false;
    return Object.keys(monthSched).some(function (id) {
      var row = monthSched[id] || {};
      return Object.keys(row).some(function (k) { return row[k] && (!types || shiftById(types, row[k])); });
    });
  }
  // 统计某班次在所有月份被引用的格数
  function shiftUsage(data, shiftId) {
    var used = 0, months = {};
    Object.keys(data.schedule || {}).forEach(function (ym) {
      var m = data.schedule[ym] || {};
      Object.keys(m).forEach(function (sid) { var r = m[sid] || {}; Object.keys(r).forEach(function (k) { if (r[k] === shiftId) { used += 1; months[ym] = true; } }); });
    });
    return { cells: used, months: Object.keys(months).sort() };
  }
  // 删除班次:同时清掉所有月份引用它的格子,避免留下悬空引用
  function removeShiftType(data, shiftId) {
    data.shiftTypes = data.shiftTypes.filter(function (t) { return t.id !== shiftId; });
    var n = 0;
    Object.keys(data.schedule || {}).forEach(function (ym) {
      var m = data.schedule[ym] || {};
      Object.keys(m).forEach(function (sid) { var r = m[sid] || {}; Object.keys(r).forEach(function (k) { if (r[k] === shiftId) { delete r[k]; n += 1; } }); });
    });
    return n;
  }
  // 删除人员:同时删除其各月排班与考勤微调
  function removeStaff(data, staffId) {
    data.staff = data.staff.filter(function (s) { return s.id !== staffId; });
    Object.keys(data.schedule || {}).forEach(function (k) { if (data.schedule[k]) delete data.schedule[k][staffId]; });
    Object.keys(data.adjustments || {}).forEach(function (k) { if (data.adjustments[k]) delete data.adjustments[k][staffId]; });
  }
  // 清理悬空数据:不存在的人员/班次、超出当月天数的日号、非法颜色。返回清理掉的条目数。
  function cleanData(data) {
    var removed = 0;
    var staffIds = {}; (data.staff || []).forEach(function (s) { staffIds[s.id] = true; });
    (data.shiftTypes || []).forEach(function (t) { if (!isColor(t.color)) { t.color = DEFAULT_COLOR; } });
    Object.keys(data.schedule || {}).forEach(function (ym) {
      var m = data.schedule[ym]; if (!isObj(m)) { delete data.schedule[ym]; return; }
      var n = daysInMonth(ym);
      Object.keys(m).forEach(function (sid) {
        if (!staffIds[sid] || !isObj(m[sid])) { removed += isObj(m[sid]) ? Object.keys(m[sid]).length : 1; delete m[sid]; return; }
        var r = m[sid];
        Object.keys(r).forEach(function (k) {
          var d = +k;
          if (!(String(d) === k && d >= 1 && d <= n) || !shiftById(data.shiftTypes, r[k])) { delete r[k]; removed += 1; }
        });
      });
    });
    Object.keys(data.adjustments || {}).forEach(function (ym) {
      var a = data.adjustments[ym]; if (!isObj(a)) { delete data.adjustments[ym]; return; }
      Object.keys(a).forEach(function (sid) { if (!staffIds[sid]) { delete a[sid]; removed += 1; } });
    });
    return removed;
  }

  /* ---------- 考勤 ---------- */
  function validateAdjustment(adj) {
    var errs = []; var any = false;
    STAT_KEYS.forEach(function (k) {
      var v = adj[k];
      if (v === undefined || v === null || v === '' || v === 0) return;
      if (typeof v !== 'number' || !isFinite(v) || Math.floor(v) !== v) errs.push(t('core.adjInt', { label: statLabel(k) }));
      else if (Math.abs(v) > 31) errs.push(t('core.adjRange', { label: statLabel(k) }));
      else any = true;
    });
    if (any && !String(adj.note || '').trim()) errs.push(t('core.adjNote'));
    return { ok: errs.length === 0, errors: errs, hasAdjust: any };
  }
  // 保存微调时一并记下当时的排班自动值(base),之后排班再改时可以发现"微调可能已过时"
  function makeAdjustment(input, auto) {
    var adj = { note: String(input.note || '').trim() };
    STAT_KEYS.forEach(function (k) { adj[k] = +input[k] || 0; });
    adj.base = {}; STAT_KEYS.forEach(function (k) { adj.base[k] = auto[k]; });
    return adj;
  }
  function attendanceRow(data, ym, staff) {
    var auto = countShifts(data.schedule[ym], staff.id, data.shiftTypes, ym);
    var adj = ((data.adjustments || {})[ym] || {})[staff.id] || {};
    var fin = {}; var clamped = false;
    STAT_KEYS.forEach(function (k) { var v = auto[k] + (+adj[k] || 0); if (v < 0) clamped = true; fin[k] = Math.max(0, v); });
    fin.attend = fin.work + fin.night;
    var adjOut = {};
    STAT_KEYS.forEach(function (k) { adjOut[k] = +adj[k] || 0; });
    var adjusted = STAT_KEYS.some(function (k) { return adjOut[k] !== 0; });
    // 微调后排班又改过:自动值与保存微调时的 base 不同(旧数据没有 base,无法判断,视为未变)
    var stale = adjusted && isObj(adj.base) && STAT_KEYS.some(function (k) { return +adj.base[k] !== auto[k]; });
    var total = fin.work + fin.night + fin.rest + fin.leave;
    var warnings = [];
    if (stale) warnings.push(t('core.stale'));
    if (total > daysInMonth(ym)) warnings.push(t('core.overDays', { total: total, days: daysInMonth(ym) }));
    if (adjusted && clamped) warnings.push(t('core.clamped'));
    return {
      staffId: staff.id, name: staff.name,
      auto: { work: auto.work, night: auto.night, rest: auto.rest, leave: auto.leave, attend: auto.attend, empty: auto.empty },
      adj: adjOut, note: adj.note || '', final: fin,
      adjusted: adjusted, stale: stale, warnings: warnings
    };
  }
  function attendance(data, ym) { return data.staff.map(function (s) { return attendanceRow(data, ym, s); }); }
  // 考勤合计行:各人自动值、微调、最终值逐项相加(单位:人天)
  function attendanceTotals(rows) {
    var sum = function (part, keys) { var r = {}; keys.forEach(function (k) { r[k] = rows.reduce(function (a, x) { return a + (+x[part][k] || 0); }, 0); }); return r; };
    var keys = ['work', 'night', 'rest', 'leave', 'attend'];
    return { auto: sum('auto', keys), adj: sum('adj', STAT_KEYS), final: sum('final', keys), count: rows.length };
  }

  // 今日值班:返回 [{shift, names:[]}] 按班次顺序,另含未排班
  function dutyOn(data, dateStr) {
    var ym = ymOf(dateStr), d = dayOf(dateStr);
    var m = data.schedule[ym] || {};
    var groups = data.shiftTypes.map(function (t) { return { shift: t, names: [] }; });
    var none = [];
    data.staff.forEach(function (s) {
      var id = (m[s.id] || {})[d];
      for (var i = 0; i < groups.length; i++) if (groups[i].shift.id === id) { groups[i].names.push(s.name); return; }
      none.push(s.name);
    });
    return { groups: groups, unassigned: none };
  }
  // 凌晨(0 点到 cutoff 点前)时,返回昨晚开始的夜班类班次的值班人员;其他时间返回 null。
  // 排班仍按自然日记录(夜班记在开始的那一天),这里只是在首页多显示一行,不改变排班口径。
  function lastNightDuty(data, now, cutoff) {
    var c = cutoff === undefined ? NIGHT_CUTOFF_HOUR : cutoff;
    if (now.getHours() >= c) return null;
    var date = nightDate(now, c);
    var duty = dutyOn(data, date);
    var groups = duty.groups.filter(function (g) { return g.shift.kind === 'night'; });
    var names = [];
    groups.forEach(function (g) { g.names.forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); }); });
    return { date: date, groups: groups, names: names };
  }
  // 本月各班次总天数
  function monthOverview(data, ym) {
    var totals = {}; data.shiftTypes.forEach(function (t) { totals[t.id] = 0; });
    data.staff.forEach(function (s) {
      var c = countShifts(data.schedule[ym], s.id, data.shiftTypes, ym);
      Object.keys(c.byShift).forEach(function (k) { totals[k] += c.byShift[k]; });
    });
    return { staffCount: data.staff.length, totals: totals };
  }

  /* ---------- 档案盒 ---------- */
  // 规范化:去首尾空格;非"借出"状态不保留借出人和借出日期(否则会出现"在库但有借出人"的矛盾记录)
  function normalizeBox(b) {
    var r = {};
    ['code', 'name', 'location', 'status', 'borrower', 'borrowDate', 'remark'].forEach(function (k) { r[k] = String(b[k] === undefined || b[k] === null ? '' : b[k]).trim(); });
    // 从 Excel 粘贴的单元格可能带换行(R32):备注保留换行,其他单行字段把换行换成一个空格
    ['code', 'name', 'location', 'status', 'borrower', 'borrowDate'].forEach(function (k) { r[k] = r[k].replace(/\s*[\r\n]+\s*/g, ' '); });
    r.remark = r.remark.replace(/\r\n?/g, '\n');
    if (b.id) r.id = b.id;
    if (r.status !== LENT) { r.borrower = ''; r.borrowDate = ''; }
    return r;
  }
  var LENT = BOX_STATUS[1]; // "借出"
  // 返回 [{field, msg}],界面据此标红对应输入框;validateBox 只返回文字(原接口)
  function validateBoxFields(b) {
    var errs = [];
    var add = function (field, key, vars) { errs.push({ field: field, msg: t(key, vars) }); };
    if (!String(b.code || '').trim()) add('code', 'core.boxCode');
    if (!String(b.name || '').trim()) add('name', 'core.boxName');
    if (BOX_STATUS.indexOf(b.status) < 0) add('status', 'core.boxStatus', { list: BOX_STATUS.map(statusLabel).join('/') });
    if (b.status === LENT) {
      if (!String(b.borrower || '').trim()) add('borrower', 'core.boxBorrower');
      if (!b.borrowDate) add('borrowDate', 'core.boxDate');
    }
    if (b.borrowDate && !isDateStr(b.borrowDate)) add('borrowDate', 'core.boxDateFmt');
    return errs;
  }
  function validateBox(b) { return validateBoxFields(b).map(function (e) { return e.msg; }); }
  var HEADER_ALIAS = I18N.enums.headerAlias;
  var FIELD_ORDER = ['code', 'name', 'location', 'status', 'borrower', 'borrowDate', 'remark'];
  var STATUS_ALIAS = I18N.enums.statusAlias;
  // 状态别名:中文按原文匹配;英文不分大小写、空格合并
  function statusFromAlias(s) {
    if (Object.prototype.hasOwnProperty.call(STATUS_ALIAS, s)) return STATUS_ALIAS[s];
    var k = s.toLowerCase().replace(/\s+/g, ' ');
    return Object.prototype.hasOwnProperty.call(STATUS_ALIAS, k) ? STATUS_ALIAS[k] : undefined;
  }

  // 去掉导出时为防公式注入加的前导单引号(见 xlsx-export.js safeText)
  function unescapeCell(v) {
    if (typeof v !== 'string') return v;
    return /^'[=+\-@]/.test(v) ? v.slice(1) : v;
  }
  function cellStr(c) { return String(c === undefined || c === null ? '' : c).replace(/^\uFEFF/, '').trim(); }
  function headerMap(row) {
    var map = {}; var hit = 0;
    row.forEach(function (c, i) {
      var s = cellStr(c).replace(/[\s*]/g, '');
      var lower = s.toLowerCase(); // 英文表头不分大小写(如 ID / Name / Borrow Date)
      FIELD_ORDER.forEach(function (f) { if ((HEADER_ALIAS[f].indexOf(s) >= 0 || HEADER_ALIAS[f].indexOf(lower) >= 0) && map[f] === undefined) { map[f] = i; hit += 1; } });
    });
    return hit >= 2 ? map : null; // 至少命中两列才认为是表头
  }
  // rows: 二维数组(文本解析或 Excel 读出)。返回 {valid, errors:[{line, reason}], total}
  // line 为原始行号(从 1 起,空行也计数),便于对照粘贴内容或 Excel 行号
  // lineNos 可选:每条记录在原文中的起始行号(文本里有带换行的单元格时,记录数和行数不一致)
  function parseBoxRows(rows, lineNos) {
    var out = { valid: [], errors: [], total: 0, header: false };
    var list = [];
    (rows || []).forEach(function (r, i) {
      if (Array.isArray(r) && r.some(function (c) { return cellStr(c) !== ''; })) list.push({ r: r, line: lineNos && lineNos[i] ? lineNos[i] : i + 1 });
    });
    if (!list.length) return out;
    var map = headerMap(list[0].r); var start = 0;
    if (map) { start = 1; out.header = true; } else { map = {}; FIELD_ORDER.forEach(function (f, i) { map[f] = i; }); }
    var seen = {};
    for (var i = start; i < list.length; i++) {
      var r = list[i].r; var line = list[i].line; out.total += 1;
      var get = function (f) { var v = map[f] === undefined ? '' : r[map[f]]; v = v === undefined || v === null ? '' : unescapeCell(v); return typeof v === 'string' ? v.replace(/^\uFEFF/, '') : v; };
      var statusRaw = String(get('status')).trim();
      var status = statusRaw === '' ? BOX_STATUS[0] : statusFromAlias(statusRaw);
      var dateRaw = get('borrowDate'); var date = normDate(dateRaw);
      var box = normalizeBox({
        code: get('code'), name: get('name'), location: get('location'),
        status: status || statusRaw, borrower: get('borrower'), borrowDate: date === null ? String(dateRaw) : date,
        remark: get('remark')
      });
      var errs = validateBox(box);
      if (box.code && seen[box.code]) errs.push(t('core.boxDupLine', { line: seen[box.code] }));
      if (errs.length) out.errors.push({ line: line, reason: errs.join(t('c.sep2')), raw: r.map(function (c) { return String(c).replace(/\s*\n\s*/g, ' '); }).join(' | ') });
      else { seen[box.code] = line; out.valid.push(box); }
    }
    return out;
  }
  // 按 CSV 规则拆一行:支持英文双引号包裹(字段内可含分隔符,"" 表示一个引号)
  function splitLine(line, sep) {
    var out = [], cur = '', q = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (q) {
        if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += ch;
      } else if (ch === '"' && cur.trim() === '') { q = true; cur = ''; }
      else if (sep.test(ch)) { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  }
  // 按 TSV/CSV 规则解析整段文本(R32)。Excel 复制单元格时,内容含换行、制表符或双引号的单元格
  // 会用英文双引号包住,内部的双引号写成两个("")。所以引号内的换行属于同一个单元格,不能先按行拆。
  // 引号只在字段开头(前面只有空格)才算包裹符;字段中间的引号按普通字符。
  // 开头的引号一直到文本末尾都没有配对时(手工输入的半个引号),把它当普通字符重新解析,不吞掉后面所有行。
  // 返回 { rows: 二维数组, lines: 每条记录在原文中的起始行号(从 1 起) }
  function parseDelimited(text, sep) {
    var src = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    var rows = [], lines = [], row = [], cur = '', line = 1, rowLine = 1, literal = {};
    var i = 0, n = src.length;
    while (i < n) {
      var ch = src[i];
      if (ch === '"' && cur.trim() === '' && !literal[i]) {
        // 找配对的结束引号
        var j = i + 1, val = '', closed = false, nl = 0;
        while (j < n) {
          if (src[j] === '"') { if (src[j + 1] === '"') { val += '"'; j += 2; continue; } closed = true; break; }
          if (src[j] === '\n') nl += 1;
          val += src[j]; j += 1;
        }
        if (!closed) { literal[i] = true; continue; }
        cur = val; line += nl; i = j + 1;
        // 结束引号后到下一个分隔符之前的字符(不规范写法)照原样接上
        while (i < n && src[i] !== '\n' && !sep.test(src[i])) { cur += src[i]; i += 1; }
        continue;
      }
      if (ch === '\n') { row.push(cur); rows.push(row); lines.push(rowLine); row = []; cur = ''; line += 1; rowLine = line; i += 1; continue; }
      if (sep.test(ch)) { row.push(cur); cur = ''; i += 1; continue; }
      cur += ch; i += 1;
    }
    row.push(cur); rows.push(row); lines.push(rowLine);
    return { rows: rows, lines: lines };
  }
  // 按 CSV 规则拆一行(保留给单行使用)
  function splitLine(line, sep) { return parseDelimited(String(line).replace(/\n/g, ' '), sep).rows[0]; }
  // 制表符(从 Excel 复制)优先;没有制表符时按英文/中文逗号分隔(CSV)
  function parseBoxText(text) {
    var hasTab = String(text || '').indexOf('\t') >= 0;
    var sep = hasTab ? /\t/ : /[,\uFF0C]/;
    var p = parseDelimited(text, sep);
    return parseBoxRows(p.rows, p.lines);
  }
  // mode: 'skip' | 'overwrite'(按编号)
  function mergeBoxes(existing, incoming, mode) {
    var boxes = existing.slice(); var added = 0, skipped = 0, overwritten = 0;
    incoming.forEach(function (b) {
      var idx = -1;
      for (var i = 0; i < boxes.length; i++) if (boxes[i].code === b.code) { idx = i; break; }
      if (idx < 0) { boxes.push(Object.assign({ id: genId('b') }, normalizeBox(b))); added += 1; }
      else if (mode === 'overwrite') { boxes[idx] = Object.assign({}, normalizeBox(b), { id: boxes[idx].id }); overwritten += 1; }
      else skipped += 1;
    });
    return { boxes: boxes, added: added, skipped: skipped, overwritten: overwritten };
  }
  function filterBoxes(boxes, keyword, status) {
    var k = String(keyword || '').trim().toLowerCase();
    return boxes.filter(function (b) {
      if (status && b.status !== status) return false;
      if (!k) return true;
      return [b.code, b.name, b.location, b.borrower, b.remark].some(function (x) { return String(x || '').toLowerCase().indexOf(k) >= 0; });
    });
  }
  // 编号自然排序:数字段按数值比较,DA-2 排在 DA-10 前面;数值相同时(如 DA-02 和 DA-2)再按原文比较
  function naturalCompare(a, b) {
    var x = String(a || '').toUpperCase().match(/\d+|\D+/g) || [], y = String(b || '').toUpperCase().match(/\d+|\D+/g) || [];
    for (var i = 0; i < Math.min(x.length, y.length); i++) {
      var p = x[i], q = y[i];
      if (p === q) continue;
      var dp = /^\d/.test(p), dq = /^\d/.test(q);
      if (dp && dq) {
        var pp = p.replace(/^0+(?=\d)/, ''), qq = q.replace(/^0+(?=\d)/, '');
        if (pp.length !== qq.length) return pp.length - qq.length;
        if (pp !== qq) return pp < qq ? -1 : 1;
        continue;
      }
      if (dp !== dq) return dp ? -1 : 1; // 数字段排在文字段前
      return p < q ? -1 : 1;
    }
    if (x.length !== y.length) return x.length - y.length;
    var sa = String(a || ''), sb = String(b || '');
    return sa < sb ? -1 : sa > sb ? 1 : 0;
  }
  function sortBoxes(boxes) { return boxes.slice().sort(function (a, b) { return naturalCompare(a.code, b.code); }); }
  function boxStats(boxes) {
    var r = {}; BOX_STATUS.forEach(function (s) { r[s] = 0; });
    boxes.forEach(function (b) { if (r[b.status] !== undefined) r[b.status] += 1; });
    r.total = boxes.length;
    return r;
  }

  /* ---------- 夜间抽查 ---------- */
  function emptyRow(slot, point) { return { slot: slot, point: point, situation: '', action: '', inspector: '' }; }
  // 预填 时间段×点位,合并已有手填内容;已有但不在当前时间段/点位里的行保留在末尾
  function buildInspectionRows(slots, points, existing) {
    var old = existing || []; var used = {}; var rows = [];
    var key = function (s, p) { return s + '\u0001' + p; };
    var map = {}; old.forEach(function (r, i) { if (map[key(r.slot, r.point)] === undefined) map[key(r.slot, r.point)] = i; });
    var seenPt = {}, seenSlot = {};
    // 重名点位/时间段只生成一行,避免同一条已填内容被复制到两行
    var pts = points.filter(function (p) { if (seenPt[p.name]) return false; seenPt[p.name] = true; return true; });
    slots.filter(function (s) { if (seenSlot[s]) return false; seenSlot[s] = true; return true; }).forEach(function (s) {
      pts.forEach(function (p) {
        var i = map[key(s, p.name)];
        if (i !== undefined) { rows.push(Object.assign(emptyRow(s, p.name), old[i])); used[i] = true; }
        else rows.push(emptyRow(s, p.name));
      });
    });
    old.forEach(function (r, i) { if (!used[i]) rows.push(Object.assign(emptyRow(r.slot, r.point), r)); });
    return rows;
  }
  // "按当前点位补齐"的预演(R33):返回补齐后的行,以及会新增多少行、涉及哪些点位和时间段
  function inspectionFillPlan(slots, points, oldRows) {
    var old = oldRows || [];
    var rows = buildInspectionRows(slots, points, old);
    var added = rows.filter(function (r) {
      return !old.some(function (o) { return o.slot === r.slot && o.point === r.point; });
    });
    var pts = [], sls = [];
    added.forEach(function (r) { if (pts.indexOf(r.point) < 0) pts.push(r.point); if (sls.indexOf(r.slot) < 0) sls.push(r.slot); });
    return { rows: rows, addedRows: added.length, addedPoints: pts, addedSlots: sls };
  }
  function inspectionDone(rec) {
    var rows = (rec && rec.rows) || [];
    var done = rows.filter(function (r) { return String(r.situation || '').trim() !== ''; }).length;
    return { done: done, total: rows.length };
  }
  function recentInspections(records, limit) {
    return Object.keys(records || {}).sort().reverse().slice(0, limit || 5).map(function (d) {
      var c = inspectionDone(records[d]); return { date: d, done: c.done, total: c.total };
    });
  }

  /* ---------- 备份 ---------- */
  function validateBackup(o) {
    var e = [];
    if (!isObj(o)) return { ok: false, errors: [t('bk.notObj')] };
    if (typeof o.version !== 'number') e.push(t('bk.noVersion'));
    else if (o.version > DATA_VERSION) e.push(t('bk.tooNew', { v: o.version, max: DATA_VERSION }));
    else if (o.version < 1 || Math.floor(o.version) !== o.version) e.push(t('bk.badVersion'));
    var chk = function (name, isArr) { if (isArr ? !Array.isArray(o[name]) : !isObj(o[name])) e.push(t('bk.field', { name: name })); };
    chk('staff', true); chk('shiftTypes', true); chk('schedule'); chk('boxes', true); chk('inspection');
    if (isObj(o.adjustments) === false && o.adjustments !== undefined) e.push(t('bk.adjType'));
    var isStrId = function (x) { return (typeof x === 'string' && x !== '') || (typeof x === 'number' && isFinite(x)); };
    var dupCheck = function (list, keyFn, label) {
      var seen = {}; list.forEach(function (x) { var k = isObj(x) ? keyFn(x) : undefined; if (k === undefined || k === '') return; if (seen[k]) e.push(t('bk.dup', { label: label, k: k })); seen[k] = true; });
    };
    if (Array.isArray(o.staff)) {
      o.staff.forEach(function (s, i) { if (!isObj(s) || !isStrId(s.id) || !String(s.name || '').trim()) e.push(t('bk.staff', { i: i + 1 })); });
      dupCheck(o.staff, function (s) { return s.id; }, t('bk.lStaff'));
    }
    if (Array.isArray(o.shiftTypes)) {
      if (!o.shiftTypes.length) e.push(t('bk.noShifts'));
      o.shiftTypes.forEach(function (st, i) {
        if (!isObj(st) || !isStrId(st.id) || !String(st.name || '').trim() || KINDS.indexOf(st.kind) < 0) e.push(t('bk.shift', { i: i + 1 }));
        // 简称是第二轮新增的可选字段:旧备份没有这个字段照常导入;有的话必须是 1-2 个字(空字符串视为未设置)
        else if (st.abbr !== undefined && st.abbr !== null && st.abbr !== '' && !isAbbr(st.abbr)) e.push(t('bk.abbr', { i: i + 1 }));
      });
      dupCheck(o.shiftTypes, function (st) { return st.id; }, t('bk.lShift'));
    }
    if (isObj(o.schedule)) Object.keys(o.schedule).forEach(function (ym) {
      var m = o.schedule[ym];
      if (!isYm(ym) || !isObj(m)) { e.push(t('bk.ym', { ym: ym })); return; }
      Object.keys(m).forEach(function (sid) {
        if (!isObj(m[sid])) { e.push(t('bk.schedStaff', { ym: ym, sid: sid })); return; }
        Object.keys(m[sid]).forEach(function (d) { if (typeof m[sid][d] !== 'string') e.push(t('bk.schedDay', { ym: ym, d: d })); });
      });
    });
    if (isObj(o.adjustments)) Object.keys(o.adjustments).forEach(function (ym) {
      var a = o.adjustments[ym];
      if (!isYm(ym) || !isObj(a)) { e.push(t('bk.adjYm', { ym: ym })); return; }
      Object.keys(a).forEach(function (sid) {
        if (!isObj(a[sid])) { e.push(t('bk.adjStaff', { ym: ym, sid: sid })); return; }
        STAT_KEYS.forEach(function (k) { var v = a[sid][k]; if (v !== undefined && (typeof v !== 'number' || !isFinite(v))) e.push(t('bk.adjNum', { ym: ym, label: statLabel(k) })); });
      });
    });
    if (Array.isArray(o.boxes)) {
      o.boxes.forEach(function (b, i) { if (!isObj(b) || BOX_STATUS.indexOf(b.status) < 0 || !String(b.code || '').trim()) e.push(t('bk.box', { i: i + 1 })); });
      dupCheck(o.boxes, function (b) { return String(b.code || '').trim(); }, t('bk.lBox'));
    }
    if (isObj(o.inspection)) {
      var ins = o.inspection;
      if (!Array.isArray(ins.points) || !Array.isArray(ins.slots) || !isObj(ins.records)) e.push(t('bk.insp'));
      else {
        ins.points.forEach(function (p, i) { if (!isObj(p) || !String(p.name || '').trim()) e.push(t('bk.point', { i: i + 1 })); });
        ins.slots.forEach(function (s, i) { if (typeof s !== 'string' || !s.trim()) e.push(t('bk.slot', { i: i + 1 })); });
        Object.keys(ins.records).forEach(function (d) {
          if (!isDateStr(d)) { e.push(t('bk.inspDate', { d: d })); return; }
          var rec = ins.records[d];
          if (!isObj(rec) || !Array.isArray(rec.rows) || rec.rows.some(function (r) { return !isObj(r); })) e.push(t('bk.inspRec', { d: d }));
        });
      }
    }
    if (o.meta !== undefined && !isObj(o.meta)) e.push(t('bk.meta'));
    return { ok: e.length === 0, errors: e.slice(0, 20), total: e.length };
  }
  // 补全缺省字段并清理悬空引用,返回可用数据
  function normalizeData(o) {
    var base = emptyData();
    var r = Object.assign({}, base, o);
    r.adjustments = o.adjustments || {};
    r.meta = Object.assign({}, base.meta, o.meta || {});
    if (['auto', 'light', 'dark'].indexOf(r.meta.theme) < 0) r.meta.theme = 'auto';
    r.version = DATA_VERSION;
    r.staff.forEach(function (s) { s.id = String(s.id); });
    r.shiftTypes.forEach(function (st) { st.id = String(st.id); if (isAbbr(st.abbr)) st.abbr = st.abbr.trim(); else delete st.abbr; });
    if (r.inspection && Array.isArray(r.inspection.points)) r.inspection.points.forEach(function (p) { p.id = p.id ? String(p.id) : genId('p'); p.name = String(p.name).trim(); });
    r.boxes = r.boxes.map(function (b) { var n = normalizeBox(b); n.id = b.id ? String(b.id) : genId('b'); return n; });
    cleanData(r);
    return r;
  }
  function needBackupReminder(meta, now) {
    if (!meta || !meta.lastChangeAt) return false;
    if (!meta.lastBackupAt) return true;
    if (meta.lastChangeAt <= meta.lastBackupAt) return false;
    return now - meta.lastBackupAt > BACKUP_DAYS * 86400000;
  }

  return {
    DATA_VERSION: DATA_VERSION, BOX_STATUS: BOX_STATUS, KINDS: KINDS, KIND_NAME: KIND_NAME, STAT_KEYS: STAT_KEYS, STAT_LABEL: STAT_LABEL, BACKUP_DAYS: BACKUP_DAYS,
    I18N: I18N, t: t, tn: tn, kindLabel: kindLabel, statLabel: statLabel, statusLabel: statusLabel, pointName: pointName, shiftName: shiftName, weekFull: weekFull, validateBoxFields: validateBoxFields,
    NIGHT_CUTOFF_HOUR: NIGHT_CUTOFF_HOUR, DEFAULT_COLOR: DEFAULT_COLOR,
    genId: genId, pad: pad, clone: clone, isObj: isObj, isColor: isColor,
    daysInMonth: daysInMonth, weekday: weekday, weekName: weekName, shiftMonth: shiftMonth, prevMonth: prevMonth, ymOf: ymOf, dayOf: dayOf,
    fmtDate: fmtDate, isDateStr: isDateStr, isYm: isYm, normDate: normDate, nightDate: nightDate,
    defaultShiftTypes: defaultShiftTypes, defaultPoints: defaultPoints, defaultSlots: defaultSlots, emptyData: emptyData, demoData: demoData,
    ABBR_MAX: ABBR_MAX, isAbbr: isAbbr, shiftAbbr: shiftAbbr, abbrConflicts: abbrConflicts, cellLabel: cellLabel, lastNightDuty: lastNightDuty, attendanceTotals: attendanceTotals,
    parseDelimited: parseDelimited, naturalCompare: naturalCompare, sortBoxes: sortBoxes, inspectionFillPlan: inspectionFillPlan,
    shiftById: shiftById, nextShiftId: nextShiftId, countShifts: countShifts, copyMonthSchedule: copyMonthSchedule, monthHasData: monthHasData,
    shiftUsage: shiftUsage, removeShiftType: removeShiftType, removeStaff: removeStaff, cleanData: cleanData,
    validateAdjustment: validateAdjustment, makeAdjustment: makeAdjustment, attendanceRow: attendanceRow, attendance: attendance, dutyOn: dutyOn, monthOverview: monthOverview,
    normalizeBox: normalizeBox, validateBox: validateBox, parseBoxRows: parseBoxRows, parseBoxText: parseBoxText, splitLine: splitLine, unescapeCell: unescapeCell,
    mergeBoxes: mergeBoxes, filterBoxes: filterBoxes, boxStats: boxStats,
    buildInspectionRows: buildInspectionRows, inspectionDone: inspectionDone, recentInspections: recentInspections,
    validateBackup: validateBackup, normalizeData: normalizeData, needBackupReminder: needBackupReminder
  };
});
