// 导入体验回归测试（2026-12 P0：导入开发者工具时 AppID 改不成自己的）
// Import regression tests (P0: the AppID could not be changed when importing into DevTools)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const root = path.join(__dirname, '..');
const { pack } = require('../scripts/pack.js');
const { setAppId, APPID_RE } = require('../scripts/set-appid.js');
const { verify, unzipTo } = require('../scripts/verify-import.js');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'imp-'));
const NAME = path.basename(root);

// 本项目的临时副本（不含 node_modules、.git），返回副本目录；文件夹名和项目一致
function copyProject() {
  const dst = path.join(tmp(), NAME);
  fs.cpSync(root, dst, {
    recursive: true,
    filter: (p) => !path.relative(root, p).split(path.sep).some((seg) => seg === 'node_modules' || seg === '.git')
  });
  return dst;
}

test('project.config.json 不写死 appid，项目名中性 / no hard-coded appid', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(root, 'project.config.json'), 'utf8'));
  assert.ok(!('appid' in cfg));
  assert.strictEqual(cfg.compileType, 'miniprogram');
  assert.ok(cfg.libVersion);
  assert.ok(!/dinglaoban|丁老板/i.test(cfg.projectname));
});

test('project.private.config.json 被 .gitignore 忽略 / private config is git-ignored', () => {
  assert.match(fs.readFileSync(path.join(root, '.gitignore'), 'utf8'), /^\/?project\.private\.config\.json$/m);
});

test('pack：单一顶层文件夹、不带 appid、不带个人文件 / pack output', () => {
  const dir = tmp();
  // 在临时副本里放「个人文件」，不往真实项目目录写：其他测试文件同时在跑，
  // 真实目录里多出一个 config.js 会让它们读到非演示配置（并行时的竞态），测试中断还会把文件留在使用者的项目里
  const before = ['config.js', 'project.private.config.json'].map((n) => fs.existsSync(path.join(root, n)));
  const src = copyProject();
  fs.writeFileSync(path.join(src, 'project.private.config.json'), JSON.stringify({ appid: ['wx', '0123456789', 'abcdef'].join('') }));
  fs.writeFileSync(path.join(src, 'config.js'), "module.exports = { envId: 'private-example-123' };");
  const { out, files } = pack(dir, src);
  assert.deepStrictEqual(['config.js', 'project.private.config.json'].map((n) => fs.existsSync(path.join(root, n))), before, '真实项目目录没有被改动 / the real project folder is untouched');
  assert.ok(fs.existsSync(out));
  assert.ok(!files.includes('project.private.config.json'));
  assert.ok(!files.some((f) => /^(test|scripts|node_modules)\//.test(f)));
  const x = path.join(dir, 'x'); unzipTo(out, x);
  assert.deepStrictEqual(fs.readdirSync(x), [NAME]);
  const pc = JSON.parse(fs.readFileSync(path.join(x, NAME, 'project.config.json'), 'utf8'));
  assert.ok(!('appid' in pc));
  assert.ok(fs.existsSync(path.join(x, NAME, 'app.json')));
  const packagedConfig = fs.readFileSync(path.join(x, NAME, 'config.js'), 'utf8');
  assert.match(packagedConfig, /your-env-id-here/);
  assert.doesNotMatch(packagedConfig, /private-example-123/);
  assert.match(fs.readFileSync(path.join(x, NAME, 'utils/env.js'), 'utf8'), /require\('\.\.\/config\.js'\)/);
  assert.deepStrictEqual(verify(path.join(x, NAME)).errors, []);
});

test('set-appid：只写 project.private.config.json，校验格式，可清除 / set-appid', () => {
  const f = path.join(tmp(), 'project.private.config.json');
  fs.writeFileSync(f, JSON.stringify({ setting: { urlCheck: false } }));
  assert.throws(() => setAppId('touristappid', f));
  assert.throws(() => setAppId('wx123', f));
  assert.throws(() => setAppId('WX0123456789ABCDEF', f));
  const c = setAppId('wx0123456789abcdef', f);
  assert.strictEqual(c.appid, 'wx0123456789abcdef');
  assert.deepStrictEqual(c.setting, { urlCheck: false }, '保留其他本机设置');
  assert.ok(!('appid' in setAppId('--clear', f)));
  assert.ok(APPID_RE.test('wx0123456789abcdef'));
});

test('verify-import：本项目通过；能抓到写死 appid、缺页面文件、WXML 未闭合、JS 语法错 / verify-import', () => {
  assert.deepStrictEqual(verify(root).errors, []);
  const dir = tmp();
  const x = path.join(dir, 'x'); unzipTo(pack(dir).out, x);
  const p = path.join(x, NAME);
  const app = JSON.parse(fs.readFileSync(path.join(p, 'app.json'), 'utf8'));
  const page = app.pages[0];
  const pc = JSON.parse(fs.readFileSync(path.join(p, 'project.config.json'), 'utf8'));
  fs.writeFileSync(path.join(p, 'project.config.json'), JSON.stringify({ ...pc, appid: 'touristappid' }));
  fs.writeFileSync(path.join(p, page + '.wxml'), '<view><text>x</view>');
  fs.writeFileSync(path.join(p, page + '.js'), 'Page({');
  fs.unlinkSync(path.join(p, app.pages[1] + '.wxml'));
  fs.writeFileSync(path.join(p, 'project.private.config.json'), JSON.stringify({ appid: 'touristappid' }));
  const errs = verify(p).errors.join('\n');
  assert.match(errs, /写死了 appid/);
  assert.match(errs, /没有对应的开始标签|没有闭合/);
  assert.match(errs, /JS 语法错误/);
  assert.match(errs, /缺少 \.wxml/);
  assert.match(errs, /project\.private\.config\.json 的 appid 格式不对/);
});

