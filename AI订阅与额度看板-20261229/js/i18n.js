/* 中英双语字典与取词函数 / Bilingual dictionary and lookup
 * - dict.zh / dict.en 两边 key 必须完全一致（test/i18n.test.js 检查）
 * - t(key, vars)：{name} 变量替换；tn(base, n, vars)：按单复数取 base.one / base.other
 * - 语言选择存 localStorage 的 ai-quota-board:lang；没有保存时按 navigator.language（zh* 用中文，其他英文）
 * - 非浏览器环境（Node 单测）默认中文，保持原有断言不变
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.I18N = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var LANG_KEY = 'ai-quota-board:lang';
  var dict = {
    zh: {
      'app.title': 'AI 订阅与额度看板',
      'btn.add': '+ 新增平台',
      'btn.demo': '载入演示数据',
      'btn.import': '导入 JSON',
      'btn.export': '导出 JSON',
      'btn.cancel': '取消',
      'btn.save': '保存',
      'btn.doImport': '导入',
      'btn.edit': '编辑',
      'btn.copy': '复制',
      'btn.delete': '删除',
      'btn.confirmDelete': '确认',
      'btn.clearFilter': '清除搜索和筛选',
      'btn.reload': '重新加载',
      'btn.importBackup': '导入 JSON 备份',
      'lang.toggle': 'EN',
      'lang.toggleAria': '切换到英文',
      'lang.switched': '已切换到中文',
      'theme.auto': '跟随系统',
      'theme.light': '浅色',
      'theme.dark': '深色',
      'theme.btn': '主题：{name}',
      'theme.aria': '切换主题，当前：{name}',
      'theme.toast': '主题：{name}',
      'theme.saveFail': '无法保存主题设置，本次仅临时生效',
      'aria.stats': '统计',
      'aria.search': '搜索',
      'aria.catFilter': '分类筛选',
      'aria.sort': '排序',
      'aria.impFile': '选择 JSON 文件',
      'ph.search': '搜索名称、套餐、备注',
      'ph.unit': '如 次、万字、美元',
      'ph.import': '[{"name":"示例AI","category":"sub","expireDate":"2027-01-15","price":20,"currency":"USD"}]',
      'filter.all': '全部类别',
      'sort.expire': '按到期日',
      'sort.name': '按名称',
      'sort.price': '按价格（同币种月均）',
      'cat.sub': '订阅',
      'cat.free': '免费额度',
      'cat.api': 'API',
      'cycle.month': '月付',
      'cycle.year': '年付',
      'state.loading': '加载中…',
      'state.emptyFiltered': '没有符合搜索或筛选条件的平台',
      'state.empty': '还没有平台。点「新增平台」或「载入演示数据」开始。',
      'state.loadFail': '加载失败：{msg}',
      'form.add': '新增平台',
      'form.edit': '编辑平台',
      'form.name': '名称*',
      'form.category': '类别',
      'form.plan': '套餐',
      'form.unit': '额度单位',
      'form.total': '总量',
      'form.used': '已用',
      'form.expire': '到期日',
      'form.price': '续费价格',
      'form.cycle': '计费周期',
      'form.currency': '币种',
      'form.url': '官网链接',
      'form.note': '备注',
      'form.autoRenew': '自动续费（仅记录，不会真的扣费）',
      'imp.title': '粘贴 JSON 批量导入',
      'imp.hint': '支持本工具导出的文件内容，或卡片数组。导入是追加，不会覆盖现有卡片；与现有卡片完全相同的会跳过。单次最多 1000 张、2MB。',
      'imp.fileTooBig': '文件过大（超过 {mb}MB），请拆分后再导入',
      'imp.readFail': '读取文件失败',
      'imp.noValid': '没有可导入的有效卡片',
      'imp.allDup.one': '没有新卡片：{n} 张与现有卡片完全相同，已跳过',
      'imp.allDup.other': '没有新卡片：{n} 张与现有卡片完全相同，已跳过',
      'imp.done.one': '已导入 {n} 张',
      'imp.done.other': '已导入 {n} 张',
      'imp.dupSkipped.one': '，重复 {n} 张已跳过',
      'imp.dupSkipped.other': '，重复 {n} 张已跳过',
      'imp.invalidSkipped': '，无效 {n} 张已跳过',
      'imp.skipLine': '第 {n} 条：{errors}',
      'imp.skipMore': '……共 {n} 条无效',
      'list.sep': '、',
      'stats.spend': '月度订阅支出（各币种分开，年付按 1/12）',
      'stats.noSpend': '暂无付费订阅',
      'stats.soon': '30 天内到期（{n}）',
      'stats.noSoon': '没有即将到期的项目',
      'stats.usage': '额度使用率',
      'stats.noUsage': '没有设置总量的项目',
      'stats.usageRow': '{name} {pct}%',
      'stats.usageRowOver': '{name} {pct}%（已超额）',
      'stats.soonToday': '今天到期',
      'stats.soonDays.one': '{n} 天',
      'stats.soonDays.other': '{n} 天',
      'cd.none': '未设置到期日',
      'cd.today': '今天到期',
      'cd.left.one': '还剩 {n} 天',
      'cd.left.other': '还剩 {n} 天',
      'cd.expired.one': '已过期 {n} 天',
      'cd.expired.other': '已过期 {n} 天',
      'card.plan': '套餐：{plan}',
      'card.unset': '未填',
      'card.date': '（{date}）',
      'card.quota': '额度：{used} / {total}{unit}（{pct}%）',
      'card.quotaOver': '额度：{used} / {total}{unit}（{pct}%，已超额）',
      'card.usedOnly': '已用：{used}{unit}（未填总量）',
      'card.priceMonth': '续费：{cur} {price} / 月',
      'card.priceYear': '续费：{cur} {price} / 年',
      'card.autoOn': '自动续费：是（仅记录）',
      'card.autoOff': '自动续费：否（仅记录）',
      'card.note': '备注：{note}',
      'card.site': '官网',
      'card.copySuffix': '（副本）',
      'card.copySuffixN': '（副本{n}）',
      'confirm.delete': '确认删除「{name}」？',
      'toast.copied': '已复制',
      'toast.deleted': '已删除',
      'toast.saved': '已保存',
      'toast.savedAsNew': '原卡片已在其他标签页被删除，已另存为新卡片',
      'toast.nothingToExport': '还没有数据可导出',
      'toast.exported.one': '已导出 {n} 张',
      'toast.exported.other': '已导出 {n} 张',
      'toast.demoExists': '演示数据已在列表中',
      'toast.demoLoaded': '已载入演示数据',
      'toast.synced': '其他标签页修改了数据，已同步',
      'banner.memory': '浏览器存储不可用或已写满，最近的修改只保存在本页内存，刷新会丢失。请先导出 JSON 备份。',
      'banner.corrupt': '检测到本地数据损坏，列表显示为空。',
      'banner.corruptBackup': '原始内容已备份到 localStorage 的 {key} 键。',
      'banner.corruptNoBackup': '备份失败，请先不要新增，以免覆盖原数据。',
      'banner.dropped.one': '本地数据中有 {n} 条无效记录，已忽略。',
      'banner.dropped.other': '本地数据中有 {n} 条无效记录，已忽略。',
      'banner.droppedBackup': '原始内容已备份到 {key} 键。',
      'field.name': '名称',
      'field.total': '总量',
      'field.used': '已用',
      'field.price': '价格',
      'field.expire': '到期日',
      'field.url': '官网链接',
      'field.plan': '套餐',
      'field.unit': '单位',
      'field.note': '备注',
      'field.currency': '币种',
      'err.notObject': '条目不是对象',
      'err.type': '{field}类型错误',
      'err.nonNeg': '{field}需为非负数',
      'err.tooBig': '{field}过大',
      'err.nameRequired': '名称必填',
      'err.nameTooLong': '名称不能超过 {max} 字',
      'err.category': '类别无效',
      'err.date': '到期日应为 yyyy-mm-dd 格式的有效日期',
      'err.cycle': '计费周期无效',
      'err.url': '官网链接须以 http:// 或 https:// 开头',
      'err.autoRenew': '自动续费应为 true 或 false',
      'err.importTooBig': '内容过大（超过 {mb}MB），请拆分后再导入',
      'err.importEmpty': '请先粘贴 JSON 或选择文件',
      'err.json': 'JSON 格式错误：{msg}',
      'err.noArray': '未找到卡片数组（应为数组，或含 items 的对象）',
      'err.tooMany': '一次最多导入 {max} 张，当前 {n} 张'
    },
    en: {
      'app.title': 'AI Subscriptions & Quotas',
      'btn.add': '+ Add platform',
      'btn.demo': 'Load demo data',
      'btn.import': 'Import JSON',
      'btn.export': 'Export JSON',
      'btn.cancel': 'Cancel',
      'btn.save': 'Save',
      'btn.doImport': 'Import',
      'btn.edit': 'Edit',
      'btn.copy': 'Duplicate',
      'btn.delete': 'Delete',
      'btn.confirmDelete': 'Delete',
      'btn.clearFilter': 'Clear search and filter',
      'btn.reload': 'Reload',
      'btn.importBackup': 'Import JSON backup',
      'lang.toggle': '中文',
      'lang.toggleAria': 'Switch to Chinese',
      'lang.switched': 'Switched to English',
      'theme.auto': 'System',
      'theme.light': 'Light',
      'theme.dark': 'Dark',
      'theme.btn': 'Theme: {name}',
      'theme.aria': 'Change theme, current: {name}',
      'theme.toast': 'Theme: {name}',
      'theme.saveFail': "Couldn't save the theme setting. It applies to this visit only.",
      'aria.stats': 'Summary',
      'aria.search': 'Search',
      'aria.catFilter': 'Filter by category',
      'aria.sort': 'Sort',
      'aria.impFile': 'Choose a JSON file',
      'ph.search': 'Search name, plan, note',
      'ph.unit': 'e.g. requests, tokens, USD',
      'ph.import': '[{"name":"Example AI","category":"sub","expireDate":"2027-01-15","price":20,"currency":"USD"}]',
      'filter.all': 'All categories',
      'sort.expire': 'Due date',
      'sort.name': 'Name',
      'sort.price': 'Price (monthly, by currency)',
      'cat.sub': 'Subscription',
      'cat.free': 'Free quota',
      'cat.api': 'API',
      'cycle.month': 'Monthly',
      'cycle.year': 'Yearly',
      'state.loading': 'Loading…',
      'state.emptyFiltered': 'No platforms match your search or filter',
      'state.empty': 'No platforms yet. Add one or load the demo data to get started.',
      'state.loadFail': "Couldn't load: {msg}",
      'form.add': 'Add platform',
      'form.edit': 'Edit platform',
      'form.name': 'Name*',
      'form.category': 'Category',
      'form.plan': 'Plan',
      'form.unit': 'Quota unit',
      'form.total': 'Total',
      'form.used': 'Used',
      'form.expire': 'Due date',
      'form.price': 'Renewal price',
      'form.cycle': 'Billing cycle',
      'form.currency': 'Currency',
      'form.url': 'Website',
      'form.note': 'Note',
      'form.autoRenew': 'Auto-renew (for your records only, nothing is charged)',
      'imp.title': 'Paste JSON to import',
      'imp.hint': 'Paste a file exported by this tool, or an array of cards. Imported cards are added to your list and never replace existing ones; exact duplicates are skipped. Up to 1,000 cards or 2\u00a0MB at a time.',
      'imp.fileTooBig': 'File is too large (over {mb}\u00a0MB). Split it and import the parts.',
      'imp.readFail': "Couldn't read the file",
      'imp.noValid': 'No valid cards to import',
      'imp.allDup.one': 'Nothing new: {n} card is identical to an existing one and was skipped',
      'imp.allDup.other': 'Nothing new: {n} cards are identical to existing ones and were skipped',
      'imp.done.one': 'Imported {n} card',
      'imp.done.other': 'Imported {n} cards',
      'imp.dupSkipped.one': ', skipped {n} duplicate',
      'imp.dupSkipped.other': ', skipped {n} duplicates',
      'imp.invalidSkipped': ', skipped {n} invalid',
      'imp.skipLine': 'Item {n}: {errors}',
      'imp.skipMore': '…{n} invalid in total',
      'list.sep': '; ',
      'stats.spend': 'Monthly subscription spend (per currency, yearly\u00a0÷\u00a012)',
      'stats.noSpend': 'No paid subscriptions',
      'stats.soon': 'Due within 30 days ({n})',
      'stats.noSoon': 'Nothing due soon',
      'stats.usage': 'Quota usage',
      'stats.noUsage': 'No platforms with a total set',
      'stats.usageRow': '{name} {pct}%',
      'stats.usageRowOver': '{name} {pct}% (over limit)',
      'stats.soonToday': 'Today',
      'stats.soonDays.one': '{n} day',
      'stats.soonDays.other': '{n} days',
      'cd.none': 'No due date',
      'cd.today': 'Due today',
      'cd.left.one': '{n} day left',
      'cd.left.other': '{n} days left',
      'cd.expired.one': 'Expired {n} day ago',
      'cd.expired.other': 'Expired {n} days ago',
      'card.plan': 'Plan: {plan}',
      'card.unset': 'Not set',
      'card.date': ' ({date})',
      'card.quota': 'Quota: {used} / {total}{unit} ({pct}%)',
      'card.quotaOver': 'Quota: {used} / {total}{unit} ({pct}%, over limit)',
      'card.usedOnly': 'Used: {used}{unit} (no total set)',
      'card.priceMonth': 'Renews at {cur} {price} / month',
      'card.priceYear': 'Renews at {cur} {price} / year',
      'card.autoOn': 'Auto-renew: on (record only)',
      'card.autoOff': 'Auto-renew: off (record only)',
      'card.note': 'Note: {note}',
      'card.site': 'Website',
      'card.copySuffix': ' (copy)',
      'card.copySuffixN': ' (copy {n})',
      'confirm.delete': 'Delete "{name}"? This can\'t be undone.',
      'toast.copied': 'Duplicated',
      'toast.deleted': 'Deleted',
      'toast.saved': 'Saved',
      'toast.savedAsNew': 'The original card was deleted in another tab, so this was saved as a new card',
      'toast.nothingToExport': 'Nothing to export yet',
      'toast.exported.one': 'Exported {n} card',
      'toast.exported.other': 'Exported {n} cards',
      'toast.demoExists': 'Demo data is already in the list',
      'toast.demoLoaded': 'Demo data loaded',
      'toast.synced': 'Updated with changes from another tab',
      'banner.memory': "Browser storage is unavailable or full. Recent changes are kept only in this page's memory and will be lost on refresh. Export a JSON backup first.",
      'banner.corrupt': 'Local data is corrupted, so the list is shown empty.',
      'banner.corruptBackup': 'The original content was backed up to the localStorage key {key}.',
      'banner.corruptNoBackup': "Backup failed. Don't add anything yet, or the original data may be overwritten.",
      'banner.dropped.one': '{n} invalid record in local data was ignored.',
      'banner.dropped.other': '{n} invalid records in local data were ignored.',
      'banner.droppedBackup': 'The original content was backed up to the key {key}.',
      'field.name': 'Name',
      'field.total': 'Total',
      'field.used': 'Used',
      'field.price': 'Price',
      'field.expire': 'Due date',
      'field.url': 'Website',
      'field.plan': 'Plan',
      'field.unit': 'Unit',
      'field.note': 'Note',
      'field.currency': 'Currency',
      'err.notObject': 'Item is not an object',
      'err.type': '{field} has an invalid type',
      'err.nonNeg': '{field} must be zero or a positive number',
      'err.tooBig': '{field} is too large',
      'err.nameRequired': 'Name is required',
      'err.nameTooLong': 'Name can be at most {max} characters',
      'err.category': 'Invalid category',
      'err.date': 'Due date must be a valid date in yyyy-mm-dd format',
      'err.cycle': 'Invalid billing cycle',
      'err.url': 'Website must start with http:// or https://',
      'err.autoRenew': 'Auto-renew must be true or false',
      'err.importTooBig': 'Content is too large (over {mb}\u00a0MB). Split it and import the parts.',
      'err.importEmpty': 'Paste some JSON or choose a file first',
      'err.json': 'Invalid JSON: {msg}',
      'err.noArray': 'No card array found (expected an array, or an object with items)',
      'err.tooMany': 'You can import up to {max} cards at a time; this has {n}'
    }
  };

  // 演示数据里随语言变化的文字（全部是假平台名）；数值字段在 app.js 里
  // Language-specific text for the demo cards (all fictional); numbers live in app.js
  var demo = {
    zh: [
      { name: '星河对话（演示）', plan: 'Pro 月付', unit: '次', note: '假数据' },
      { name: '墨云写作（演示）', plan: '年度会员', unit: '万字' },
      { name: '青岚绘图（演示）', plan: '免费版', unit: '张' },
      { name: '云帆接口（演示）', plan: '预付费', unit: '美元' },
      { name: '旧版助手（演示）', plan: '基础' }
    ],
    en: [
      { name: 'Galaxy Chat (demo)', plan: 'Pro monthly', unit: 'requests', note: 'Fake data' },
      { name: 'Inkcloud Writer (demo)', plan: 'Annual member', unit: 'k words' },
      { name: 'Bluehaze Draw (demo)', plan: 'Free tier', unit: 'images' },
      { name: 'Sailcloud API (demo)', plan: 'Prepaid', unit: 'USD' },
      { name: 'Legacy Helper (demo)', plan: 'Basic' }
    ]
  };

  var isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';
  function detect() {
    var s = null;
    if (isBrowser) { try { s = window.localStorage.getItem(LANG_KEY); } catch (e) {} }
    if (s === 'zh' || s === 'en') return s;
    if (!isBrowser) return 'zh';
    var nav = '';
    try { nav = String(navigator.language || (navigator.languages && navigator.languages[0]) || ''); } catch (e) {}
    return /^zh/i.test(nav) ? 'zh' : 'en';
  }
  var lang = detect();

  function t(key, vars) {
    var s = dict[lang][key];
    if (s === undefined) s = dict.zh[key];
    if (s === undefined) return key;
    if (vars) s = s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] !== undefined ? String(vars[k]) : m; });
    return s;
  }
  // 单复数：n 为 1 时取 .one，否则 .other；vars 默认带上 n
  function tn(base, n, vars) {
    var v = Object.assign({ n: n }, vars || {});
    return t(base + (Math.abs(n) === 1 ? '.one' : '.other'), v);
  }
  // persist=false 时只切换内存中的语言（测试用）；存储失败返回 false，本次仍然生效
  function setLang(l, persist) {
    lang = l === 'en' ? 'en' : 'zh';
    var ok = true;
    if (persist !== false && isBrowser) { try { window.localStorage.setItem(LANG_KEY, lang); } catch (e) { ok = false; } }
    if (isBrowser) document.documentElement.setAttribute('lang', htmlLang());
    return ok;
  }
  function getLang() { return lang; }
  function htmlLang() { return lang === 'en' ? 'en' : 'zh-CN'; }

  // 把 data-i18n* 属性的静态文字换成当前语言
  function apply(rootEl) {
    var r = rootEl || document;
    var each = function (attr, fn) { Array.prototype.forEach.call(r.querySelectorAll('[' + attr + ']'), function (el) { fn(el, t(el.getAttribute(attr))); }); };
    each('data-i18n', function (el, s) { el.textContent = s; });
    each('data-i18n-ph', function (el, s) { el.setAttribute('placeholder', s); });
    each('data-i18n-title', function (el, s) { el.setAttribute('title', s); });
    each('data-i18n-aria', function (el, s) { el.setAttribute('aria-label', s); });
    if (!rootEl) { document.title = t('app.title'); document.documentElement.setAttribute('lang', htmlLang()); }
  }

  return { LANG_KEY: LANG_KEY, dict: dict, demo: demo, t: t, tn: tn, setLang: setLang, getLang: getLang, htmlLang: htmlLang, apply: apply, detect: detect };
});
