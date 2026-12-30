const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('index.html 引用的本地文件都存在', () => {
  const refs = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map(m => m[1]);
  assert.ok(refs.length >= 10);
  for (const r of refs) assert.ok(fs.existsSync(path.join(root, r)), '缺少文件 ' + r);
});

test('无外链资源(断网可用)', () => {
  assert.doesNotMatch(html, /(?:src|href)="(?:https?:)?\/\//);
  for (const f of ['css/style.css', 'css/print.css', ...fs.readdirSync(path.join(root, 'js')).map(x => 'js/' + x)]) {
    const s = fs.readFileSync(path.join(root, f), 'utf8');
    assert.doesNotMatch(s, /https?:\/\//, f + ' 含外链');
    assert.doesNotMatch(s, /@import|url\(\s*['"]?https?/, f);
  }
});

test('没有占位链接,导航目标都有页面', () => {
  assert.doesNotMatch(html, /href="#"/);
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
  const pages = fs.readdirSync(path.join(root, 'js')).filter(f => f.startsWith('page-')).map(f => fs.readFileSync(path.join(root, 'js', f), 'utf8')).join('\n');
  for (const m of html.matchAll(/data-route="(\w*)"/g)) {
    const name = m[1];
    const ok = name === '' ? /PMPages\[''\]/.test(pages) : new RegExp('PMPages\\.' + name + '\\b').test(pages);
    assert.ok(ok, '导航 ' + name + ' 没有对应页面');
  }
  assert.ok(app.length > 0);
});

test('打印样式声明 A4 横向', () => {
  const p = fs.readFileSync(path.join(root, 'css/print.css'), 'utf8');
  assert.match(p, /@page\s*\{[^}]*A4 landscape/);
  assert.match(html, /print\.css" media="print"/);
});

test('代码中所有按钮都带处理函数(button 工厂或显式 onclick)', () => {
  // h('button', ...) 必须带 onclick;其余按钮通过 PMUI.button 创建,其内部统一绑定 handler
  const dir = path.join(root, 'js');
  for (const f of fs.readdirSync(dir).filter(x => x !== 'ui.js')) { // ui.js 内是工厂本身
    const s = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const m of s.matchAll(/h\('button',\s*\{([^}]*)\}/g)) assert.match(m[1], /onclick/, f + ' 有无处理函数的按钮');
  }
});

/* ---------- 2026-12 评审补充 ---------- */
test('评审:打印样式——31 天排班放得下、深色主题打印为白底、隐藏导航按钮和弹出菜单', () => {
  const p = fs.readFileSync(path.join(root, 'css/print.css'), 'utf8');
  const mm = re => { const m = p.match(re); assert.ok(m, String(re)); return parseFloat(m[1]); };
  const name = mm(/\.sched th\.name, \.sched td\.name \{ width: ([\d.]+)mm/);
  const day = mm(/\.sched th\.day, \.sched td\.cell \{ width: ([\d.]+)mm/);
  const margin = mm(/@page \{[^}]*margin: ([\d.]+)mm/);
  const usable = 297 - 2 * margin;
  // 统计列不写死宽度,平分剩余空间;8 个班次 + 夜班次数时每列仍不少于 6mm
  assert.doesNotMatch(p, /\.sched th\.stat, \.sched td\.stat \{[^}]*width:\s*[\d.]+mm/);
  const rest = usable - name - 31 * day;
  assert.ok(rest / 9 >= 6, '剩余 ' + rest + 'mm 不够 9 个统计列');
  // 深色主题:变量全部重置为浅色且带 !important
  const vars = p.match(/:root, :root\[data-theme\], :root:not\(\[data-theme="light"\]\) \{([^}]*)\}/);
  assert.ok(vars, '打印时重置主题变量');
  for (const v of ['--bg', '--bg-2', '--card', '--text', '--weekend']) assert.match(vars[1], new RegExp(v + ': #[0-9a-f]+ !important'));
  assert.match(vars[1], /--card: #fff !important/);
  // 隐藏导航、按钮工具条、提示、弹窗和右键菜单
  const hide = p.match(/^\.no-print,[^{]*\{ display: none !important; \}/m)[0];
  for (const sel of ['.topbar', '.toolbar', '.nav', '#modal-root', '#toast-root', '.popmenu', '.notice-area']) assert.ok(hide.includes(sel), '打印未隐藏 ' + sel);
  assert.match(p, /\.print-hide \{ display: none !important; \}|\.insp-del, \.print-hide \{ display: none !important; \}/);
});

test('评审:界面上没有"开发中"之类的假按钮文案', () => {
  const dir = path.join(root, 'js');
  for (const f of fs.readdirSync(dir)) {
    const s = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.doesNotMatch(s, /开发中|敬请期待|coming soon|TODO|alert\(/i, f);
  }
});

test('评审:页面代码不使用 innerHTML 等会解析 HTML 的写法', () => {
  const dir = path.join(root, 'js');
  for (const f of fs.readdirSync(dir)) {
    const s = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.doesNotMatch(s, /\.innerHTML|\.outerHTML|insertAdjacentHTML|document\.write/, f);
  }
});
