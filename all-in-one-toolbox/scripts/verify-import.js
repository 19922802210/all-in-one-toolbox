// 导入预检：在没有微信开发者工具的环境（例如 Linux 云电脑）里，检查本项目能否被开发者工具正常导入和编译。
// Import pre-check: verifies, without WeChat DevTools (e.g. on a Linux cloud machine), that this project
// can be imported and compiled by DevTools.
//
// 用法 / Usage:
//   node scripts/verify-import.js            检查当前文件夹 / check this folder
//   node scripts/verify-import.js --zip      先用 scripts/pack.js 打包，再解压到临时目录检查打包结果 / pack, unzip to a temp dir, check the result
//
// 检查项 / Checks:
//   1. project.config.json：合法 JSON、compileType=miniprogram、有 libVersion；不写死 appid（导入时由你填写）。
//      project.private.config.json（如有）里的 appid 必须是 wx + 16 位十六进制。
//   2. app.json：合法；pages / subPackages / tabBar 里的每个页面都有 .js 和 .wxml；
//      usingComponents 指向的组件都存在（.js/.json/.wxml）。
//   3. 所有 .json 能解析；所有 .js 能被 JS 引擎编译（语法检查，不执行）。
//   4. 所有 .wxml 标签成对闭合。
// 不能代替开发者工具 / Not a replacement for DevTools：不渲染页面、不检查 WXSS、不调用 wx API、不连云开发。
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const os = require('os');
const zlib = require('zlib');

const APPID_RE = /^wx[0-9a-f]{16}$/;
// WXML 里每个标签都必须闭合或自闭合（<image ... />），没有 HTML 那样的空元素
const VOID = new Set();

function walk(dir, rel = '', out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', 'test', 'scripts', '.kiro', 'docs', '.github'].includes(e.name) && !rel) continue;
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) walk(path.join(dir, e.name), r, out); else out.push(r);
  }
  return out;
}
function readJson(root, rel, errors) {
  try { return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8')); }
  catch (e) { errors.push(`${rel}：JSON 无法解析 / invalid JSON（${e.message}）`); return null; }
}
// WXML 标签配对（去掉注释、{{ }} 表达式、属性里的字符串后检查）
function checkWxml(src) {
  const s = src.replace(/<!--[\s\S]*?-->/g, '').replace(/\{\{[\s\S]*?\}\}/g, '').replace(/"[^"]*"|'[^']*'/g, '""');
  const stack = []; const re = /<\/?([a-zA-Z][\w-]*)\b[^>]*?(\/?)>/g; let m;
  while ((m = re.exec(s))) {
    const tag = m[1]; const closing = m[0][1] === '/'; const self = m[2] === '/';
    if (closing) {
      if (!stack.length || stack[stack.length - 1] !== tag) return `</${tag}> 没有对应的开始标签 / unmatched closing tag`;
      stack.pop();
    } else if (!self && !VOID.has(tag)) stack.push(tag);
  }
  return stack.length ? `<${stack[stack.length - 1]}> 没有闭合 / not closed` : '';
}
function resolveComp(root, fromRel, p) {
  if (p.startsWith('plugin://')) return null;
  const base = p.startsWith('/') ? p.slice(1) : path.posix.join(path.posix.dirname(fromRel), p);
  return path.posix.normalize(base);
}

function verify(root) {
  const errors = []; const notes = [];
  const files = walk(root);
  const has = (rel) => files.includes(rel);
  // 1. project.config.json
  if (!has('project.config.json')) errors.push('缺少 project.config.json / missing project.config.json');
  else {
    const pc = readJson(root, 'project.config.json', errors);
    if (pc) {
      if (pc.compileType !== 'miniprogram') errors.push('project.config.json 的 compileType 应为 miniprogram');
      if (!pc.libVersion) errors.push('project.config.json 缺少 libVersion');
      if ('appid' in pc) errors.push(`project.config.json 写死了 appid（${pc.appid === 'touristappid' ? '游客模式 touristappid' : '具体值'}），导入时会被它覆盖。请删掉 appid 字段，导入时在弹窗里填 / remove the appid field and enter it in the import dialog`);
      if (pc.miniprogramRoot && !fs.existsSync(path.join(root, pc.miniprogramRoot))) errors.push('miniprogramRoot 指向的目录不存在');
    }
  }
  if (has('project.private.config.json')) {
    const pp = readJson(root, 'project.private.config.json', errors);
    if (pp && 'appid' in pp && !APPID_RE.test(pp.appid)) errors.push(`project.private.config.json 的 appid 格式不对：应为 wx + 16 位小写十六进制`);
    if (pp && pp.appid) notes.push('本机 AppID 已写在 project.private.config.json / local AppID set in project.private.config.json');
  }
  // 2. app.json 与页面、组件
  if (!has('app.json')) errors.push('缺少 app.json / missing app.json');
  const app = has('app.json') ? readJson(root, 'app.json', errors) : null;
  const pages = new Set();
  if (app) {
    (app.pages || []).forEach((p) => pages.add(p));
    (app.subPackages || app.subpackages || []).forEach((sp) => (sp.pages || []).forEach((p) => pages.add(path.posix.join(sp.root, p))));
    if (!pages.size) errors.push('app.json 没有 pages');
    if (app.tabBar) (app.tabBar.list || []).forEach((t) => { if (!pages.has(t.pagePath)) errors.push(`tabBar 页面 ${t.pagePath} 不在 pages 里`); });
    if (app.tabBar && app.tabBar.custom && !has('custom-tab-bar/index.js')) errors.push('tabBar.custom 为 true，但缺少 custom-tab-bar/index.js');
    const jsonOwners = [['app.json', app]];
    for (const p of pages) {
      for (const ext of ['js', 'wxml']) if (!has(`${p}.${ext}`)) errors.push(`页面 ${p} 缺少 .${ext} / page missing .${ext}`);
      if (has(`${p}.json`)) { const j = readJson(root, `${p}.json`, errors); if (j) jsonOwners.push([`${p}.json`, j]); }
    }
    for (const f of files.filter((x) => /(^|\/)components\/.*\.json$|^custom-tab-bar\/index\.json$/.test(x))) { const j = readJson(root, f, errors); if (j) jsonOwners.push([f, j]); }
    for (const [owner, j] of jsonOwners) {
      for (const [k, v] of Object.entries(j.usingComponents || {})) {
        const c = resolveComp(root, owner, v); if (!c) continue;
        const ok = ['js', 'json', 'wxml'].every((ext) => has(`${c}.${ext}`)) || ['js', 'json', 'wxml'].every((ext) => has(`${c}/index.${ext}`));
        if (!ok) errors.push(`${owner} 引用的组件 ${k} → ${v} 找不到 / component not found`);
      }
    }
  }
  // 3. JSON 与 JS
  for (const f of files.filter((x) => x.endsWith('.json'))) readJson(root, f, errors);
  let jsCount = 0;
  for (const f of files.filter((x) => x.endsWith('.js'))) {
    jsCount++;
    try { new vm.Script(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f }); }
    catch (e) { errors.push(`${f}：JS 语法错误 / syntax error（${e.message}）`); }
  }
  // 4. WXML
  let wxmlCount = 0;
  for (const f of files.filter((x) => x.endsWith('.wxml'))) { wxmlCount++; const msg = checkWxml(fs.readFileSync(path.join(root, f), 'utf8')); if (msg) errors.push(`${f}：${msg}`); }
  return { errors, notes, stats: { pages: pages.size, js: jsCount, wxml: wxmlCount, files: files.length } };
}

// 读取 scripts/pack.js 生成的 zip（只支持 store / deflate）
function unzipTo(zipFile, dest) {
  const buf = fs.readFileSync(zipFile);
  const endAt = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const n = buf.readUInt16LE(endAt + 10); let p = buf.readUInt32LE(endAt + 16);
  for (let i = 0; i < n; i++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nlen).toString('utf8');
    const lx = buf.readUInt16LE(off + 28), ln = buf.readUInt16LE(off + 26);
    const data = buf.slice(off + 30 + ln + lx, off + 30 + ln + lx + csize);
    const out = path.join(dest, name); fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, method === 8 ? zlib.inflateRawSync(data) : data);
    p += 46 + nlen + xlen + clen;
  }
}

function main() {
  const projectDir = path.resolve(__dirname, '..');
  let root = projectDir; let label = '当前文件夹 / this folder';
  if (process.argv.includes('--zip')) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-import-'));
    const { out } = require('./pack.js').pack(tmp);
    unzipTo(out, path.join(tmp, 'x'));
    const tops = fs.readdirSync(path.join(tmp, 'x'));
    if (tops.length !== 1) { console.error(`zip 应只有一个顶层文件夹，实际 ${tops.length} 个`); process.exit(1); }
    root = path.join(tmp, 'x', tops[0]); label = `打包结果 / packed zip：${path.basename(out)} → ${tops[0]}/`;
  }
  const r = verify(root);
  console.log(`导入预检 / Import pre-check：${label}`);
  console.log(`页面 ${r.stats.pages}，JS ${r.stats.js}，WXML ${r.stats.wxml}，文件 ${r.stats.files}`);
  r.notes.forEach((x) => console.log('· ' + x));
  if (r.errors.length) { r.errors.forEach((x) => console.error('✗ ' + x)); console.error(`预检失败 / failed：${r.errors.length} 个问题`); process.exit(1); }
  console.log('预检通过 / passed。仍需在微信开发者工具里实际导入、填 AppID、编译预览 / still import, enter your AppID and compile in DevTools.');
}
module.exports = { verify, checkWxml, unzipTo };
if (require.main === module) main();
