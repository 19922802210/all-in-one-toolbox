// 界面规范 v1 验收测试（各项目复制后修改 CONFIG）。
// 检查：规范变量齐全且取值一致、文字/底色对比度 ≥4.5:1、无旧主色、color-scheme、:focus-visible、减少动效、打印白底。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
// ===== CONFIG：按项目修改 =====
const CONFIG = {
  cssFiles: ['index.html'], // 主题变量所在文件（单文件 HTML 项目填 index.html，会提取 <style>）
  printFiles: ['index.html'], // 打印样式所在文件（与 cssFiles 相同也可以）
  lightSel: ':root', // 浅色变量块的选择器（精确匹配块开头）
  darkSel: ':root[data-theme="dark"]', // 深色变量块的选择器
  oldColors: ['#2563eb', '#5b9bff', '#5b8def', '#2f6fed', '#3b82f6', '#08111f'], // 不允许再出现的旧主色
  scanFiles: ['index.html'], // 扫描旧主色的文件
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

// ===== 本项目附加检查(单文件工具集) =====
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const ui = (/<script id="ui">([\s\S]*?)<\/script>/.exec(html) || [])[1] || '';

test('本项目:间距、字体栈与圆角变量', () => {
  for (const [k, v] of [['--sp-1', '4px'], ['--sp-2', '8px'], ['--sp-3', '12px'], ['--sp-4', '16px'], ['--sp-5', '24px'], ['--sp-6', '32px'], ['--radius', '12px'], ['--radius-sm', '8px']]) {
    assert.ok(new RegExp(k + ':' + v + ';').test(css), k);
  }
  assert.match(css, /--font:system-ui,-apple-system,"Segoe UI","PingFang SC"/);
  assert.match(css, /--mono:ui-monospace,SFMono-Regular,Menlo,Consolas,"Noto Sans Mono CJK SC",monospace/);
  assert.match(css, /body\{[^}]*font:15px\/1\.6 var\(--font\)/);
});

test('本项目:结果框等宽、长行不撑破页面,二维码画布白底', () => {
  assert.match(css, /\.out\{[^}]*overflow:auto[^}]*white-space:pre-wrap;overflow-wrap:anywhere[^}]*font-family:var\(--mono\)/);
  assert.match(css, /\.state-error \.out\{[^}]*overflow-x:auto/);
  assert.match(css, /canvas\{[^}]*background:#fff/);
});

test('本项目:手机导航为顶部横向滚动标签,触屏 ≥44px', () => {
  const m = /@media \(max-width:640px\)\{([\s\S]*?)\n\}/.exec(css);
  assert.ok(m, '缺少 ≤640px 断点');
  assert.match(m[1], /nav\{[^}]*position:sticky;top:0[^}]*flex-direction:row[^}]*overflow-x:auto/);
  assert.match(m[1], /nav button\{[^}]*min-height:44px[^}]*white-space:nowrap/);
  assert.match(m[1], /\.btn\{min-height:44px\}/);
  assert.match(css, /@media \(pointer:coarse\)\{[^\n]*min-height:44px/);
});

test('本项目:三种状态类名、防闪烁脚本与三态主题', () => {
  for (const k of ['empty', 'loading', 'error']) assert.ok(ui.includes("'" + k + "'") && css.includes('.state-' + k), k);
  assert.match(css, /\.state\{/);
  assert.match(ui, /'aria-busy', 'true'/);
  assert.ok(html.indexOf('<script id="boot">') < html.indexOf('<style>'));
  assert.match(ui, /THEMES = \['auto', 'light', 'dark'\]/);
  assert.match(ui, /localStorage\.removeItem\('webtoolset\.theme'\)/);
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(ui), '界面脚本不用 emoji 图标');
});
