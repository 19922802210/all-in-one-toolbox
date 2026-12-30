// 界面规范 v1 验收测试（接单作品集与报价工具）。运行：node --test test/ui.test.js
// 检查：规范变量齐全且取值一致、文字/底色对比度 ≥4.5:1、无旧主色、color-scheme、:focus-visible、减少动效、打印白底。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
// ===== CONFIG：按项目修改 =====
const CONFIG = {
  cssFiles: ['style.css'], // 主题变量所在文件（本项目只有一个样式表）
  printFiles: ['style.css'], // @media print 也在 style.css
  lightSel: ':root,[data-theme=light]', // 浅色变量块
  darkSel: '[data-theme=dark]', // 深色变量块
  oldColors: ['#2563eb', '#5b8def', '#2f6fed', '#3b82f6', '#6c9bff'], // 改造前的蓝色主色（浅 #2f6fed / 深 #6c9bff）
  scanFiles: ['style.css', 'index.html', 'app.js'], // 扫描旧主色的文件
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
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
test('防闪烁：head 里样式表之前同步设置 data-theme', () => {
  const head = html.slice(0, html.indexOf('</head>'));
  const si = head.indexOf('fk_theme'); const li = head.indexOf('<link rel="stylesheet"');
  assert.ok(si > 0 && li > si, '主题脚本应在样式表之前');
  assert.match(head, /prefers-color-scheme: dark/);
});
test('本项目约束：英文文案换行、作品 4:3 cover、手机单列、逾期 danger 标签', () => {
  assert.match(css, /#qText,#copyBoxText,#tList textarea\{[^}]*overflow-wrap:anywhere/);
  assert.match(css, /\.work \.work-img img\{[^}]*aspect-ratio:4\/3;object-fit:cover/);
  assert.match(css, /@media \(max-width:640px\)\{[\s\S]*?\.grid\{grid-template-columns:minmax\(0,1fr\)\}/);
  assert.match(css, /\.tag-danger\{[^}]*color:var\(--danger\)/);
});
