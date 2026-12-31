#!/usr/bin/env node
// 一键验收：node tools/acceptance/run.js [项目key ...]   （Linux / macOS / Windows 都能跑）
// One-click acceptance for every project. Exit code 0 only if everything passes.
// 项目 key / keys: mini starter office studio aiboard freelance toolset ledger
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.resolve(__dirname, '..', '..');
const NODE = process.execPath;
const P = [
  { key: 'mini', dir: 'all-in-one-toolbox', name: '综合工具箱 / All-in-One Toolbox (mini program)', kind: 'mini', tests: [['--test']], extra: [['scripts/check.js'], ['scripts/verify-import.js'], ['scripts/verify-import.js', '--zip']] },
  { key: 'starter', dir: 'cloudbase-miniapp-ai-starter', name: 'CloudBase AI Starter (mini program template)', kind: 'mini', tests: [['--test']], extra: [['scripts/check.js'], ['scripts/verify-import.js'], ['scripts/verify-import.js', '--zip']] },
  { key: 'office', dir: '商场物业办公工具台-20261229', name: '物业办公工具台 / Property Office Toolbox', kind: 'web', tests: [['--test', 'test/'], ['test/smoke/smoke-jsdom.js']] },
  { key: 'studio', dir: 'XiaodingStudio网站新版-20261229', name: 'Xiaoding Studio', kind: 'web', tests: [['--test', 'test/']] },
  { key: 'aiboard', dir: 'AI订阅与额度看板-20261229', name: 'AI 订阅与额度看板 / AI Subscriptions & Quotas', kind: 'web', tests: [['--test', 'test/'], ['test/smoke/smoke-jsdom.js']] },
  { key: 'freelance', dir: '接单作品集与报价工具-20261229', name: '接单作品集与报价工具 / Freelance Kit', kind: 'web', tests: [['--test', 'test/lib.test.js', 'test/ui.test.js', 'test/i18n.test.js', 'test/hscroll.test.js'], ['--test', 'test/smoke/smoke-jsdom.js']] },
  { key: 'toolset', dir: 'all-in-one-toolbox-web', name: '综合工具箱（网页版）/ All-in-One Toolbox (Web)', kind: 'web', tests: [['--test']], extra: [['scripts/check.js']] },
  { key: 'ledger', dir: '域名与云资源台账看板-20261229', name: '域名与云资源台账看板 / Domain & Cloud Ledger', kind: 'web', tests: [['--test', 'test/'], ['test/smoke/smoke-jsdom.js']] },
];

// jsdom / playwright-core 不在仓库里：用 NODE_PATH 指到你装的位置。找不到时，对应步骤标为“跳过”并明说，不假装通过。
const env = { ...process.env };
function run(args, cwd, timeout = 600000) {
  const r = spawnSync(NODE, args, { cwd, env, encoding: 'utf8', timeout });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
// Node 22+ 的 `--test test/` 会把目录当模块；统一展开成文件列表
function expand(args, cwd) {
  const i = args.indexOf('test/');
  if (i < 0) return args;
  const files = fs.readdirSync(path.join(cwd, 'test')).filter((f) => f.endsWith('.test.js')).map((f) => 'test/' + f);
  return [...args.slice(0, i), ...files, ...args.slice(i + 1)];
}
const want = process.argv.slice(2);
const list = P.filter((p) => !want.length || want.includes(p.key));
const rows = []; let failed = 0;
for (const p of list) {
  const cwd = path.join(ROOT, p.dir);
  const row = { p, steps: [] };
  const step = (label, args, opts = {}) => {
    const r = run(expand(args, cwd), cwd, opts.timeout);
    let status = r.code === 0 ? 'PASS' : r.code === 3 ? 'SKIP' : 'FAIL';
    let detail = '';
    const m = /ℹ pass (\d+)[\s\S]*?ℹ fail (\d+)/.exec(r.out) || /# pass (\d+)[\s\S]*?# fail (\d+)/.exec(r.out);
    if (m) detail = `${m[1]} 通过 / pass, ${m[2]} 失败 / fail`;
    if (status === 'FAIL' && /Cannot find module 'jsdom'/.test(r.out)) { status = 'SKIP'; detail = '缺 jsdom：设置 NODE_PATH / needs jsdom: set NODE_PATH'; }
    if (status === 'FAIL') detail = (detail ? detail + '；' : '') + r.out.split('\n').filter((l) => /✖|✗|FAIL|Error|错误/.test(l)).slice(0, 4).join(' | ');
    if (status === 'SKIP' && !detail) detail = r.out.split('\n').find((l) => l.startsWith('SKIP')) || '';
    row.steps.push({ label, status, detail });
    if (status === 'FAIL') failed++;
    return r;
  };
  p.tests.forEach((t, i) => step(i ? '冒烟 / smoke' : '单元测试 / unit tests', t));
  (p.extra || []).forEach((e) => step(e.join(' '), e));
  if (p.kind === 'web') {
    const r = run([path.join(__dirname, 'web-audit.js'), ROOT, p.key, path.join(os.tmpdir(), `acceptance-${p.key}.json`)], ROOT, 900000);
    const status = r.code === 0 ? 'PASS' : r.code === 3 ? 'SKIP' : 'FAIL';
    const lines = r.out.split('\n').filter((l) => l.trim());
    row.steps.push({ label: '浏览器验收：打开、点击每个按钮、英文无残留中文、320/375/1440 无溢出 / browser acceptance', status, detail: status === 'PASS' ? (lines.find((l) => l.startsWith(p.key + ':')) || '') : lines.filter((l) => !l.startsWith('PASS')).slice(0, 6).join(' | ') });
    if (status === 'FAIL') failed++;
  }
  rows.push(row);
}
const ver = (m) => { try { return require(m + '/package.json').version; } catch (e) { return '未找到 / not found'; } };
const resolved = (m) => { try { return path.dirname(require.resolve(m + '/package.json')); } catch (e) { return '-'; } };
let md = `# 验收结果 / Acceptance result\n\n运行于 / run: ${new Date().toISOString()}，Node ${process.version}，${os.platform()} ${os.arch()}\n\n`;
md += `- jsdom ${ver('jsdom')}（${resolved('jsdom')}）\n- playwright-core ${ver('playwright-core')}（${resolved('playwright-core')}）\n- CHROMIUM_PATH ${process.env.CHROMIUM_PATH || '未设置，自动查找 / not set, auto-detect'}\n\n`;
for (const r of rows) {
  md += `## ${r.p.name}\n\n`;
  for (const s of r.steps) md += `- ${s.status === 'PASS' ? '✅' : s.status === 'SKIP' ? '⏭️' : '❌'} ${s.label}${s.detail ? '：' + s.detail : ''}\n`;
  md += '\n';
}
const skipped = rows.reduce((a, r) => a + r.steps.filter((s) => s.status === 'SKIP').length, 0);
md += `**${failed ? '未通过 / NOT PASSED' : skipped ? '通过，但有跳过项 / passed with skipped steps' : '全部通过 / ALL PASSED'}**：失败 ${failed}，跳过 ${skipped}。\n`;
if (skipped) md += '\n跳过的步骤没有被当作通过。安装 jsdom 与 playwright-core 并设置 NODE_PATH / CHROMIUM_PATH 后重跑。\nSkipped steps are not counted as passes. Install jsdom and playwright-core and set NODE_PATH / CHROMIUM_PATH, then rerun.\n';
md += '\n仍需人工：微信开发者工具里的真实导入、填 AppID、编译预览；真机；Safari / Firefox。\nStill manual: real import in WeChat DevTools with your AppID, compile and preview; real devices; Safari / Firefox.\n';
console.log(md);
fs.writeFileSync(path.join(os.tmpdir(), 'acceptance-report.md'), md);
process.exit(failed ? 1 : 0);
