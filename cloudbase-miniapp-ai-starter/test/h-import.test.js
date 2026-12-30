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
  const priv = path.join(root, 'project.private.config.json');
  const had = fs.existsSync(priv) ? fs.readFileSync(priv) : null;
  fs.writeFileSync(priv, JSON.stringify({ appid: 'wx0123456789abcdef' }));
  const cfgJs = path.join(root, 'config.js'); const hadCfg = fs.existsSync(cfgJs) ? fs.readFileSync(cfgJs) : null; fs.writeFileSync(cfgJs, "module.exports = { appid: 'wx0123456789abcdef', envId: 'my-real-env' };\n");
  try {
    const { out, files } = pack(dir);
    assert.ok(fs.existsSync(out));
    assert.ok(!files.includes('project.private.config.json'));
    assert.ok(!files.includes('config.js'), '不打包 config.js（含真实 envId）');
    assert.ok(files.includes('config.example.js'));
    assert.ok(!files.some((f) => /^(test|scripts|node_modules)\//.test(f)));
    const x = path.join(dir, 'x'); unzipTo(out, x);
    assert.deepStrictEqual(fs.readdirSync(x), [NAME]);
    const pc = JSON.parse(fs.readFileSync(path.join(x, NAME, 'project.config.json'), 'utf8'));
    assert.ok(!('appid' in pc));
    assert.ok(fs.existsSync(path.join(x, NAME, 'app.json')));
    assert.deepStrictEqual(verify(path.join(x, NAME)).errors, []);
  } finally {
    if (had) fs.writeFileSync(priv, had); else fs.unlinkSync(priv);
    if (hadCfg) fs.writeFileSync(cfgJs, hadCfg); else fs.unlinkSync(cfgJs);
  }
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
