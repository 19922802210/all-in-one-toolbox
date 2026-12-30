// 中英双语检查 / Bilingual checks(规范 v1 第 5 节)
// 字典 key 一致、无空串、占位一致;英文无中文;HTML 的 data-i18n* key 都存在、静态中文都有 key;
// JS 源码(去掉注释、正则、字典文件本身)里不再有直接写给用户的中文字符串;t()/tn() 用到的 key 都在字典里;
// 核心逻辑和 Excel 内容在英文下输出英文,中文保持原样;内置枚举显示映射,数据格式不变。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const I18N = require('../js/i18n.js');
const C = require('../js/core.js');
const X = require('../js/xlsx-export.js');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const CJK = /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/; // 中文字符与全角标点
const { zh, en } = I18N.dict;
// 英文字典里允许出现中文的 key:语言切换按钮在英文界面显示目标语言「中文」
const EN_CJK_ALLOW = ['lang.toggle'];
// 扫描的源码文件:js/ 下除字典文件 js/i18n.js 以外的全部脚本
const JS_FILES = fs.readdirSync(path.join(root, 'js')).filter((f) => f.endsWith('.js') && f !== 'i18n.js').map((f) => 'js/' + f);
// 允许留在 JS 源码里的中文字符串(日志、内置枚举映射表的 key 等)。目前为空:内置枚举都放在 i18n.js 的 enums 里
const JS_CJK_ALLOW = [];
const vars = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',');
const setLang = (l) => I18N.setLang(l, false);

test('zh / en 字典 key 完全一致,没有空字符串,{var} 占位一致', () => {
  assert.deepStrictEqual(Object.keys(en).sort(), Object.keys(zh).sort());
  for (const k of Object.keys(zh)) {
    assert.ok(zh[k].trim(), 'zh 空值: ' + k);
    assert.ok(en[k].trim(), 'en 空值: ' + k);
    assert.strictEqual(vars(en[k]), vars(zh[k]), '占位不一致: ' + k);
  }
  for (const k of Object.keys(zh)) {
    if (k.endsWith('.one')) assert.ok(zh[k.replace(/\.one$/, '.other')], '缺 .other: ' + k);
    if (k.endsWith('.other')) assert.ok(zh[k.replace(/\.other$/, '.one')], '缺 .one: ' + k);
  }
  assert.ok(Object.keys(zh).length > 300, '词条数 ' + Object.keys(zh).length);
});

test('en 字典不含中文字符(白名单除外)', () => {
  const bad = Object.keys(en).filter((k) => CJK.test(en[k]) && !EN_CJK_ALLOW.includes(k));
  assert.deepStrictEqual(bad, []);
});

test('演示数据:中英两份条数和字段一致,英文版不含中文', () => {
  const z = I18N.demo.zh, e = I18N.demo.en;
  assert.deepStrictEqual(Object.keys(e).sort(), Object.keys(z).sort());
  for (const k of Object.keys(z)) assert.strictEqual(e[k].length, z[k].length, k);
  assert.deepStrictEqual(e.staff, ['Zhang San', 'Li Si']);
  assert.ok(JSON.stringify(e).includes('Example Co.'));
  assert.ok(!CJK.test(JSON.stringify(e)), JSON.stringify(e));
  // 英文演示数据里只有内置枚举(班次名、档案盒状态)是中文:那是数据格式的一部分,显示时翻译
  const d = C.demoData('2026-12', 'en');
  const allowed = new Set([...I18N.enums.boxStatus, ...I18N.enums.shifts.map((x) => x[1])]);
  const strs = []; JSON.stringify(d, (k, v) => { if (typeof v === 'string') strs.push(v); return v; });
  assert.deepStrictEqual(strs.filter((s) => CJK.test(s) && !allowed.has(s)), []);
  assert.deepStrictEqual(d.inspection.points.map((p) => p.name), e.points);
  assert.strictEqual(C.validateBackup(d).ok, true);
  // 中文演示数据与原来一致
  const dz = C.demoData('2026-12', 'zh');
  assert.deepStrictEqual(dz.staff.map((s) => s.name), ['张三', '李四']);
  assert.strictEqual(dz.boxes[1].borrower, '张三'); assert.strictEqual(dz.boxes[1].status, '借出');
  assert.strictEqual(dz.boxes[0].name, '示例公司 2025 年合同');
});

// ---- HTML ----
const html = read('index.html');
// 极简 HTML 扫描:返回 [{tag, attrs, text, parent}],只用于本项目的静态页面
function scanHtml(src) {
  const body = src.slice(src.indexOf('<body'));
  const VOID = new Set(['input', 'meta', 'link', 'br', 'img', 'hr']);
  const stack = [], texts = [], elems = [];
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z0-9]+)((?:\s+[^\s=>]+(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>|([^<]+)/g;
  let m;
  while ((m = re.exec(body))) {
    if (m[0].startsWith('<!--')) continue;
    if (m[4] !== undefined) { if (m[4].trim()) texts.push({ text: m[4].trim(), parent: stack[stack.length - 1] }); continue; }
    const tag = m[2].toLowerCase();
    if (m[1]) { while (stack.length && stack.pop().tag !== tag); continue; }
    const attrs = {};
    for (const a of m[3].matchAll(/([^\s=>]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) attrs[a[1]] = a[2] ?? a[3] ?? a[4] ?? '';
    const node = { tag, attrs }; elems.push(node);
    if (tag === 'script') { re.lastIndex = body.indexOf('</script>', re.lastIndex) + 9; continue; }
    if (!VOID.has(tag)) stack.push(node);
  }
  return { texts, elems };
}
const { texts, elems } = scanHtml(html);

test('HTML 的 data-i18n* key 都在字典里,且中文兜底文字与 zh 字典一致', () => {
  let n = 0;
  for (const e of elems) for (const a of ['data-i18n', 'data-i18n-ph', 'data-i18n-title', 'data-i18n-aria']) {
    if (!(a in e.attrs)) continue;
    n++;
    const k = e.attrs[a];
    assert.ok(k in zh, '字典缺 key: ' + k);
    const target = { 'data-i18n-ph': 'placeholder', 'data-i18n-title': 'title', 'data-i18n-aria': 'aria-label' }[a];
    if (target) assert.strictEqual(e.attrs[target], zh[k], a + ' 兜底与字典不一致: ' + k);
  }
  for (const x of texts) if (x.parent && x.parent.attrs['data-i18n']) assert.strictEqual(x.text, zh[x.parent.attrs['data-i18n']], '文字兜底与字典不一致: ' + x.text);
  assert.ok(n >= 11, '至少扫到 11 处 data-i18n*,实际 ' + n);
  assert.strictEqual(/<title>([^<]*)<\/title>/.exec(html)[1], zh['app.title']);
});

test('HTML 里所有静态中文文字和属性都有对应的 data-i18n*(或标了 data-i18n-js 由脚本填写)', () => {
  const bad = [];
  for (const x of texts) {
    if (!CJK.test(x.text)) continue;
    const p = x.parent || { attrs: {} };
    if (!('data-i18n' in p.attrs) && !('data-i18n-js' in p.attrs)) bad.push(x.text);
  }
  for (const e of elems) for (const [attr, key] of [['placeholder', 'data-i18n-ph'], ['title', 'data-i18n-title'], ['aria-label', 'data-i18n-aria']]) {
    if (e.attrs[attr] && CJK.test(e.attrs[attr]) && !(key in e.attrs) && !('data-i18n-js' in e.attrs)) bad.push(e.tag + '[' + attr + ']=' + e.attrs[attr]);
  }
  assert.deepStrictEqual(bad, []);
});

test('防闪烁:head 脚本在样式表之前同时设置主题和 <html lang>,存储键与 i18n.js 一致;i18n.js 在 core.js 之前加载', () => {
  const head = html.slice(0, html.indexOf('</head>'));
  const s = head.indexOf('<script>'), css = head.indexOf('<link rel="stylesheet"');
  assert.ok(s >= 0 && s < css);
  const js = head.slice(s, head.indexOf('</script>'));
  assert.ok(js.includes("'" + I18N.LANG_KEY + "'"));
  assert.ok(/setAttribute\('lang'/.test(js));
  assert.ok(/setAttribute\('data-theme'/.test(js), '与主题防闪烁合并在同一段脚本里');
  assert.ok(html.indexOf('js/i18n.js') > 0 && html.indexOf('js/i18n.js') < html.indexOf('js/core.js'));
  // 语言按钮放在主题按钮旁边,显示目标语言
  assert.ok(/id="theme-btn"[^>]*>[^<]*<\/button>\s*<button id="lang-btn"[^>]*lang="en"[^>]*>EN<\/button>/.test(html));
});

// ---- JS 源码防漏译 ----
// 简易词法扫描:跳过注释和正则字面量,返回所有字符串字面量(含模板字符串)
function stringLiterals(src) {
  const out = []; let i = 0, prev = '';
  const REGEX_PREV = /^(?:[(,=:[!&|?{};+\-*%<>~^]|return|typeof|case|in|of|new|delete|void|throw|)$/;
  while (i < src.length) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { i = src.indexOf('\n', i); if (i < 0) break; continue; }
    if (c === '/' && d === '*') { i = src.indexOf('*/', i + 2) + 2; continue; }
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1, s = '';
      while (j < src.length && src[j] !== c) { if (src[j] === '\\') { s += src[j + 1]; j += 2; } else s += src[j++]; }
      out.push({ s, line: src.slice(0, i).split('\n').length, prev }); i = j + 1; prev = 'str'; continue;
    }
    if (c === '/' && REGEX_PREV.test(prev)) {
      let j = i + 1, cls = false;
      while (j < src.length && (cls || src[j] !== '/')) { if (src[j] === '\\') j++; else if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; j++; }
      i = j + 1; while (/[a-z]/i.test(src[i])) i++; prev = 're'; continue;
    }
    if (/\s/.test(c)) { i++; continue; }
    if (/[\w$]/.test(c)) { let j = i; while (j < src.length && /[\w$]/.test(src[j])) j++; prev = src.slice(i, j); i = j; continue; }
    prev = c; i++;
  }
  return out;
}
const chineseStrings = (src) => stringLiterals(src).filter((x) => CJK.test(x.s) && !JS_CJK_ALLOW.includes(x.s));

test('扫描器自检:能抓到插入的中文字符串,忽略注释和正则', () => {
  const sample = "// 注释里的中文\n/* 块注释 */ var re = /^(\\d{4})[-年](\\d{1,2})月?$/; x = a / b; toast('已保存'); y = \"双引号\"; z = `模板`;";
  assert.deepStrictEqual(chineseStrings(sample).map((x) => x.s), ['已保存', '双引号', '模板']);
});

test('JS 源码里没有直接写给用户的中文字符串(应走 t())', () => {
  const bad = [];
  for (const f of JS_FILES) for (const x of chineseStrings(read(f))) bad.push(f + ':' + x.line + ' ' + JSON.stringify(x.s));
  assert.deepStrictEqual(bad, []);
});

test('JS 源码里 t(\'key\') / tn(\'base\') 用到的 key 都在字典里', () => {
  const missing = [];
  for (const f of [...JS_FILES, 'js/i18n.js']) {
    const src = read(f);
    // 'theme.' + p 这类拼接的 key:前缀下至少要有词条
    for (const m of src.matchAll(/\bt\(\s*'([\w.]+)'/g)) if (m[1].endsWith('.') ? !Object.keys(zh).some((k) => k.startsWith(m[1])) : !(m[1] in zh)) missing.push(f + ' ' + m[1]);
    for (const m of src.matchAll(/\btn\(\s*'([\w.]+)'/g)) if (!((m[1] + '.one') in zh)) missing.push(f + ' tn ' + m[1]);
  }
  assert.deepStrictEqual(missing, []);
});

// ---- 核心逻辑在英文下的输出 ----
test('英文:日期、读屏文字、内置班次与简称、状态、点位;自定义值原样显示', (t) => {
  t.after(() => setLang('zh'));
  setLang('en');
  assert.strictEqual(C.weekName('2026-12', 29), 'Tu');
  assert.strictEqual(C.weekFull('2026-12', 3), 'Thu');
  assert.strictEqual(I18N.fmtYm('2026-12'), 'Dec 2026');
  assert.strictEqual(C.cellLabel('Zhang San', '2026-12', 3, { name: '白班' }), 'Zhang San, Dec 3, Thu, Day');
  assert.strictEqual(C.cellLabel('Li Si', '2026-01', 1, null), 'Li Si, Jan 1, Thu, Not scheduled');
  const types = C.defaultShiftTypes();
  assert.deepStrictEqual(types.map((x) => x.name), ['白班', '夜班', '休息', '请假'], '数据里仍存中文');
  assert.deepStrictEqual(types.map(C.shiftName), ['Day', 'Night', 'Rest', 'Leave']);
  assert.deepStrictEqual(types.map(C.shiftAbbr), ['D', 'N', 'R', 'L']);
  assert.strictEqual(C.shiftAbbr({ name: '白班', abbr: '早' }), '早', '用户设置过的简称原样显示');
  assert.strictEqual(C.shiftName({ name: '中班' }), '中班', '自定义班次名原样显示');
  assert.strictEqual(C.shiftAbbr({ name: 'Middle' }), 'M');
  assert.deepStrictEqual(C.abbrConflicts(types), []);
  assert.deepStrictEqual(C.abbrConflicts(types.concat([{ name: 'Dusk' }])), [{ abbr: 'D', names: ['Day', 'Dusk'] }]);
  assert.deepStrictEqual(C.BOX_STATUS.map(C.statusLabel), ['In storage', 'Checked out', 'Needs fixing', 'Fixed']);
  assert.strictEqual(C.statusLabel('自定义'), '自定义');
  assert.deepStrictEqual(C.KINDS.map(C.kindLabel), ['Day type', 'Night type', 'Rest', 'Leave']);
  assert.strictEqual(C.pointName('屋顶天台'), 'Rooftop'); assert.strictEqual(C.pointName('North Door'), 'North Door');
  assert.deepStrictEqual(C.emptyData().inspection.points.map((p) => p.name), I18N.demo.en.points, '英文新数据的默认点位是英文');
  setLang('zh');
  assert.strictEqual(C.cellLabel('张三', '2026-12', 3, { name: '白班' }), '张三 12 月 3 日 周四 白班');
  assert.deepStrictEqual(C.defaultShiftTypes().map(C.shiftAbbr), ['白', '夜', '休', '请']);
  assert.strictEqual(C.statusLabel('借出'), '借出');
  assert.strictEqual(I18N.fmtYm('2026-12'), '2026 年 12 月');
  assert.deepStrictEqual(C.emptyData().inspection.points.map((p) => p.name), I18N.enums.points);
});

test('英文:校验、导入、备份错误都是英文', (t) => {
  t.after(() => setLang('zh'));
  setLang('en');
  const adj = C.validateAdjustment({ work: 1.5, night: 40, rest: 1, note: '' }).errors;
  assert.deepStrictEqual(adj, ['Day-type days must be a whole number', 'Night-type days is out of range (-31 to 31)', 'A note is required when adjusting']);
  const be = C.validateBox({ code: '', name: '', status: '借出', borrower: '', borrowDate: '2026-13-01' });
  assert.ok(be.length >= 4); be.forEach((e) => assert.ok(!CJK.test(e), e));
  assert.ok(C.validateBox({ code: 'A', name: 'B', status: 'x' })[0].includes('In storage/Checked out/Needs fixing/Fixed'));
  const r = C.parseBoxText('A1,Box,,,\nA1,Box 2,,,\n,No id,,,');
  r.errors.forEach((e) => assert.ok(!CJK.test(e.reason), e.reason));
  assert.ok(r.errors.some((e) => e.reason === 'Same ID as row 1'));
  const bad = { version: 99, staff: [{}], shiftTypes: [{ id: 'x', name: 'n', kind: 'z' }], schedule: { x: 1 }, boxes: [{ code: 'a', status: 'x' }], inspection: { points: [], slots: [], records: { bad: {} } }, adjustments: { '2026-01': { a: { work: 'x' } } }, meta: 3 };
  const v = C.validateBackup(bad);
  assert.strictEqual(v.ok, false); v.errors.forEach((e) => assert.ok(!CJK.test(e), e));
  assert.strictEqual(C.validateBackup(null).errors[0], "The file doesn't contain a valid data object");
  const row = C.attendanceRow({ staff: [], shiftTypes: C.defaultShiftTypes(), schedule: {}, adjustments: { '2026-02': { s: { rest: 40, note: 'x', base: { work: 1, night: 0, rest: 0, leave: 0 } } } } }, '2026-02', { id: 's', name: 'A' });
  assert.ok(row.warnings.length >= 2); row.warnings.forEach((w) => assert.ok(!CJK.test(w), w));
  setLang('zh');
  assert.match(C.validateAdjustment({ night: 1.5, note: 'a' }).errors[0], /夜班类天数/);
});

test('档案盒导入:识别英文表头和英文状态,中文表头保持原有行为', () => {
  const en1 = C.parseBoxText('ID\tName\tLocation\tStatus\tBorrower\tDate\tNote\nDA-1\tContracts\tA-1\tChecked out\tZhang San\t2026-12-02\treturn soon\nDA-2\tForms\t\tfixed\t\t\t');
  assert.strictEqual(en1.header, true); assert.deepStrictEqual(en1.errors, []);
  assert.deepStrictEqual(en1.valid.map((b) => [b.code, b.status, b.borrower, b.borrowDate, b.remark]), [['DA-1', '借出', 'Zhang San', '2026-12-02', 'return soon'], ['DA-2', '已整改', '', '', '']]);
  // 大小写、"Borrow date" 这类写法也能识别;列顺序可以打乱
  const en2 = C.parseBoxText('note,box id,STATUS,Borrow Date,borrowed by,name\nhi,X-9,In storage,,,Sample');
  assert.strictEqual(en2.header, true);
  assert.deepStrictEqual(en2.valid.map((b) => [b.code, b.name, b.status, b.remark]), [['X-9', 'Sample', '在库', 'hi']]);
  const zh1 = C.parseBoxText('编号,名称,状态\nDA-3,合同,需整改');
  assert.strictEqual(zh1.header, true); assert.strictEqual(zh1.valid[0].status, '待整改');
});

test('Excel:英文表头、标题、工作表名;数据值不变;英文导出的档案盒表可以原样导回', (t) => {
  t.after(() => setLang('zh'));
  setLang('en');
  const d = C.demoData('2026-12', 'en');
  const s = X.scheduleSheet(d, '2026-12');
  assert.strictEqual(s.aoa[0][0], 'Schedule 2026-12');
  assert.strictEqual(s.aoa[1][0], 'Name'); assert.strictEqual(s.aoa[2][1], 'Tue');
  assert.deepStrictEqual(s.aoa[1].slice(-5), ['Day days', 'Night days', 'Rest days', 'Leave days', 'Night shifts']);
  assert.strictEqual(s.aoa[3][0], 'Zhang San'); assert.strictEqual(s.aoa[3][1], 'Day');
  assert.deepStrictEqual(s.freeze, { rows: 3, cols: 1 });
  const a = X.attendanceSheet(d, '2026-12');
  assert.strictEqual(a.aoa[1][1], 'Days worked (auto)'); assert.strictEqual(a.aoa[a.aoa.length - 1][0], 'Total (2 people)');
  const b = X.boxesSheet(d.boxes);
  assert.deepStrictEqual(b.aoa[0], ['ID', 'Name', 'Location', 'Status', 'Borrower', 'Borrow date', 'Note']);
  assert.strictEqual(b.aoa[2][3], 'Checked out'); assert.strictEqual(b.name, 'Archive boxes');
  const back = C.parseBoxRows(b.aoa);
  assert.strictEqual(back.header, true); assert.deepStrictEqual(back.errors, []);
  assert.deepStrictEqual(back.valid.map((x) => x.status), d.boxes.map((x) => x.status), '状态导回后是原来的存储值');
  const rec = { rows: C.buildInspectionRows(['22:00-23:00'], [{ name: '屋顶天台' }], []) };
  const ins = X.inspectionSheet('2026-12-30', rec);
  assert.deepStrictEqual(ins.aoa[1], ['Time slot', 'Checkpoint', 'Findings', 'Action taken', 'Checked by']);
  assert.strictEqual(ins.aoa[2][1], 'Rooftop'); assert.strictEqual(ins.name, '2026-12-30 Checks');
  const all = [s, a, b, ins].map((x) => JSON.stringify(x.aoa) + x.name).join('');
  assert.ok(!CJK.test(all), all.match(/.{20}[\u3400-\u9fff].{20}/));
  setLang('zh');
  assert.strictEqual(X.boxesSheet(d.boxes).aoa[0][0], '编号');
  assert.strictEqual(X.scheduleSheet(C.demoData('2026-12', 'zh'), '2026-12').aoa[2][1], '周二');
});

test('t() 变量替换、缺失 key 回退、tn() 单复数', (t) => {
  t.after(() => setLang('zh'));
  setLang('en');
  assert.strictEqual(I18N.t('dash.title', { date: '2026-12-30' }), 'Home · 2026-12-30');
  assert.strictEqual(I18N.t('no.such.key'), 'no.such.key');
  assert.strictEqual(I18N.tn('dash.personDays', 1), '1 person-day');
  assert.strictEqual(I18N.tn('dash.personDays', 4), '4 person-days');
  setLang('zh');
  assert.strictEqual(I18N.tn('dash.personDays', 4), '4 人天');
});
