// 界面规范 v1 验收测试（各项目复制后修改 CONFIG）。
// 检查：规范变量齐全且取值一致、文字/底色对比度 ≥4.5:1、无旧主色、color-scheme、:focus-visible、减少动效、打印白底。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
// ===== CONFIG：按项目修改 =====
const CONFIG = {
  cssFiles: ['css/style.css'], // 主题变量所在文件（单文件 HTML 项目填 index.html，会提取 <style>）
  printFiles: ['css/style.css'], // 打印样式所在文件（与 cssFiles 相同也可以）
  lightSel: ':root', // 浅色变量块的选择器（精确匹配块开头）
  darkSel: ':root[data-theme="dark"]', // 深色变量块的选择器
  oldColors: ['#2563eb', '#60a5fa', '#2f6fed', '#3b82f6', '#5b8def', '#dc2626', '#d97706', '#16a34a', '#f5f6f8'], // 不允许再出现的旧主色与旧状态色
  scanFiles: ['css/style.css', 'index.html', 'js/app.js'], // 扫描旧主色的文件
};
// =============================

const read = (f) => {
  const s = fs.readFileSync(path.join(root, f), 'utf8');
  if (f.endsWith('.html')) return [...s.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
  return s;
};
const css = CONFIG.cssFiles.map(read).join('\n');
const printCss = CONFIG.printFiles.map(read).join('\n');

// 取出某选择器后第一个 {...} 块里的 --变量
function vars(sel) {
  const i = css.indexOf(sel + ' {') >= 0 ? css.indexOf(sel + ' {') : css.indexOf(sel + '{');
  assert.ok(i >= 0, '找不到变量块 ' + sel);
  const body = css.slice(css.indexOf('{', i) + 1, css.indexOf('}', i));
  const out = {};
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}
const SPEC = {
  light: { '--bg': '#FFF7EE', '--bg-2': '#FFEFDD', '--card': '#FFFFFF', '--text': '#2A2118', '--text-2': '#6F5F50', '--text-3': '#A6978A', '--border': '#F1E2D2', '--border-strong': '#E0C9B1', '--primary': '#FF7A1A', '--primary-hover': '#E8650B', '--on-primary': '#2A1500', '--primary-soft': '#FFE9D3', '--accent-text': '#A8490A', '--danger': '#C62828', '--danger-soft': '#FDECEA', '--success': '#1A7046', '--success-soft': '#E3F4EA', '--warn': '#8A5300', '--warn-soft': '#FFF1D6', '--info': '#1F5F99', '--info-soft': '#E4F0FB' },
  dark: { '--bg': '#15110E', '--bg-2': '#1D1814', '--card': '#241E19', '--text': '#F6EEE6', '--text-2': '#B7A99A', '--text-3': '#7C6F63', '--border': '#3A2F27', '--border-strong': '#4F4136', '--primary': '#FF8A33', '--primary-hover': '#FFA05A', '--on-primary': '#2A1500', '--primary-soft': '#3A2616', '--accent-text': '#FFA05A', '--danger': '#FF6B70', '--danger-soft': '#3A1E1E', '--success': '#4CC38A', '--success-soft': '#173326', '--warn': '#F2B24F', '--warn-soft': '#3A2D12', '--info': '#7DB8F0', '--info-soft': '#16283A' },
};
const OTHER = ['--mask', '--shadow', '--focus'];

const lum = (hex) => {
  const h = hex.replace('#', '');
  const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

for (const mode of ['light', 'dark']) {
  test(`规范变量（${mode}）：名称齐全、取值与规范一致`, () => {
    const v = vars(mode === 'light' ? CONFIG.lightSel : CONFIG.darkSel);
    for (const [k, val] of Object.entries(SPEC[mode])) assert.strictEqual((v[k] || '').toUpperCase(), val.toUpperCase(), `${mode} ${k}`);
    for (const k of OTHER) assert.ok(v[k], `${mode} 缺 ${k}`);
  });
  test(`对比度（${mode}）：文字与底色组合 ≥4.5:1`, () => {
    const v = vars(mode === 'light' ? CONFIG.lightSel : CONFIG.darkSel);
    const texts = ['--text', '--text-2', '--accent-text', '--danger', '--success', '--warn', '--info'];
    const bgs = ['--bg', '--bg-2', '--card', '--primary-soft'];
    for (const t of texts) for (const b of bgs) { const r = ratio(v[t], v[b]); assert.ok(r >= 4.5, `${mode} ${t} on ${b} = ${r.toFixed(2)}`); }
    for (const [t, b] of [['--on-primary', '--primary'], ['--on-primary', '--primary-hover'], ['--danger', '--danger-soft'], ['--success', '--success-soft'], ['--warn', '--warn-soft'], ['--info', '--info-soft'], ['--bg', '--text']]) {
      const r = ratio(v[t], v[b]); assert.ok(r >= 4.5, `${mode} ${t} on ${b} = ${r.toFixed(2)}`);
    }
  });
}

test('没有残留旧主色', () => {
  for (const f of CONFIG.scanFiles) {
    const s = fs.readFileSync(path.join(root, f), 'utf8').toLowerCase();
    for (const c of CONFIG.oldColors) assert.ok(!s.includes(c.toLowerCase()), `${f} 仍含旧主色 ${c}`);
  }
});

test('主题与可访问性基础：color-scheme、:focus-visible、减少动效', () => {
  assert.match(css, /color-scheme:\s*light/);
  assert.match(css, /color-scheme:\s*dark/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});

test('打印为白底', () => {
  assert.match(printCss, /@media print|@page/);
  assert.match(printCss, /background:\s*#fff(fff)?\s*!important/i);
});

// ===== 本项目补充 =====
test('hidden 属性不被 display 覆盖（评审 M1）', () => {
  assert.match(css, /\[hidden\]\{display:none!important\}/);
});

test('倒计时等级配色：红/黄/蓝/绿用规范状态色，标签为 soft 底，已过期灰色', () => {
  const rule = (sel) => { const m = css.match(new RegExp('(^|\\n|\\})\\s*' + sel.replace(/[.[\]]/g, '\\$&') + '\\s*\\{([^}]*)\\}')); assert.ok(m, '缺少规则 ' + sel); return m[2]; };
  for (const [lv, c] of [['red', 'danger'], ['yellow', 'warn'], ['notice', 'info'], ['normal', 'success']]) {
    const r = rule('.cd.' + lv);
    assert.match(r, new RegExp('background:\\s*var\\(--' + c + '-soft\\)'), lv + ' 底色');
    assert.match(r, new RegExp('color:\\s*var\\(--' + c + '\\)'), lv + ' 文字色');
  }
  assert.match(rule('.card.red'), /var\(--danger\)/); assert.match(rule('.card.yellow'), /var\(--warn\)/); assert.match(rule('.card.notice'), /var\(--info\)/);
  assert.match(css, /\.cd\.expired[^{]*\{[^}]*color:\s*var\(--text-2\)/, '已过期灰色');
  assert.ok(!/\.card\.expired\s*\{[^}]*opacity/.test(css), '已过期卡片不用 opacity（会拉低文字对比度）');
});

test('长域名、长规格与表格单元格可断行', () => {
  for (const sel of ['.card h3', '.meta', 'td', '.state', '.banner']) {
    const re = new RegExp(sel.replace('.', '\\.') + '\\s*\\{[^}]*overflow-wrap:\\s*anywhere');
    assert.match(css, re, sel);
  }
});

test('主题：头部同步脚本在样式表之前、沿用旧存储键、按钮显示当前状态', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const s = html.indexOf('<script>'), l = html.indexOf('<link rel="stylesheet"');
  assert.ok(s > 0 && s < l, '防闪烁脚本应在样式表之前');
  assert.match(html.slice(s, l), /domain-cloud-ledger:theme/);
  assert.match(html, /id="btnTheme"[^>]*aria-label="切换主题，当前：跟随系统"[^>]*>主题：跟随系统</);
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
  assert.match(app, /THEME_KEY = 'domain-cloud-ledger:theme'/);
  assert.match(app, /addEventListener\('change'/, '跟随系统时监听系统切换');
});

// 从 JS 源码中取出字符串字面量（跳过注释与正则字面量）
function jsStrings(src) {
  const out = []; let i = 0, prev = '';
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (c === '/' && n === '/') { i = src.indexOf('\n', i); if (i < 0) break; continue; }
    if (c === '/' && n === '*') { i = src.indexOf('*/', i + 2) + 2; continue; }
    if (c === '/' && (prev === '' || '(,=:[!&|?{};+'.includes(prev))) { // 正则字面量
      i++; let cls = false;
      while (i < src.length && (src[i] !== '/' || cls)) { if (src[i] === '\\') i++; else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; i++; }
      i++; prev = '/'; continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      let j = i + 1, s = '';
      while (j < src.length && src[j] !== c) { if (src[j] === '\\') { s += src[j] + src[j + 1]; j += 2; } else s += src[j++]; }
      out.push(s); i = j + 1; prev = 'a'; continue;
    }
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return out;
}
// 从 HTML 中取出可见文字和 placeholder / aria-label / title（去掉 script、style）
function htmlTexts(html) {
  const h = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
  const out = [];
  for (const m of h.matchAll(/\b(?:placeholder|aria-label|title)="([^"]*)"/g)) out.push(m[1]);
  for (const m of h.replace(/<[^>]+>/g, '\n').split('\n')) if (m.trim()) out.push(m.trim());
  return out;
}
const CJK = /[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]/;
const HALF = /[,:;?()]/;
// 双语改造后：界面文案都在 js/i18n.js 的字典里。这条只检查中文字典（和 HTML 里的中文兜底文字），英文字典用正常的英文标点。
test('中文文案不混用半角逗号、冒号、分号、问号、括号（评审 L11，只查中文字典）', () => {
  const zh = require('../js/i18n.js').dict.zh;
  const bad = [];
  const check = (f, s) => { if (CJK.test(s) && HALF.test(s.replace(/[a-z]+:\/\//gi, ''))) bad.push(f + ': ' + s); };
  for (const [k, v] of Object.entries(zh)) {
    check('zh.' + k, v);
    // 不含汉字的条目：标签后直接接半角冒号（如 'DNS:'、'Punycode:'）或只有半角标点也算
    if (!CJK.test(v) && (/[A-Za-z]:(\s|$)/.test(v.replace(/[a-z]+:\/\//gi, '')) || /^\s*[,:;?()]+\s*$/.test(v))) bad.push('zh.' + k + ': ' + v);
  }
  htmlTexts(fs.readFileSync(path.join(root, 'index.html'), 'utf8')).forEach((s) => check('index.html', s));
  // JS 源码里不应再有中文文案；万一有，也照样检查
  for (const f of ['js/app.js', 'js/core.js']) jsStrings(fs.readFileSync(path.join(root, f), 'utf8')).forEach((s) => check(f, s));
  assert.deepStrictEqual(bad, []);
});
