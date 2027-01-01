// 导入与打包：project.config 不写死 AppID、pack 产物、verify-import 预检、环境 ID 读取
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const root = path.join(__dirname, '..');
const { pack } = require('../scripts/pack.js');
const { verify, unzipTo } = require('../scripts/verify-import.js');
const env = require('../utils/env');
const { createAi } = require('../services/ai');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'lite-imp-'));
const NAME = path.basename(root);

// 本项目的临时副本（不含 node_modules、.git），文件夹名和项目一致
function copyProject() {
  const dst = path.join(tmp(), NAME);
  fs.cpSync(root, dst, {
    recursive: true,
    filter: (p) => !path.relative(root, p).split(path.sep).some((seg) => seg === 'node_modules' || seg === '.git')
  });
  return dst;
}

test('project.config.json：不写死 appid、libVersion 3.17.4、项目名中性、单页面无 tabBar', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(root, 'project.config.json'), 'utf8'));
  assert.ok(!('appid' in cfg));
  assert.strictEqual(cfg.compileType, 'miniprogram');
  assert.strictEqual(cfg.libVersion, '3.17.4');
  assert.strictEqual(cfg.projectname, 'all-in-one-toolbox-lite');
  const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
  assert.deepStrictEqual(app.pages, ['pages/chat/index']);
  assert.ok(!('tabBar' in app));
  assert.strictEqual(app.darkmode, true);
  assert.ok(!/dinglaoban|丁老板/i.test(cfg.projectname));
});

test('project.private.config.json 与 config.js 都被 .gitignore 忽略', () => {
  const gi = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
  assert.match(gi, /^\/?project\.private\.config\.json$/m);
  assert.match(gi, /^\/?config\.js$/m);
  const ex = fs.readFileSync(path.join(root, 'config.example.js'), 'utf8');
  assert.match(ex, /envId:\s*'your-env-id-here'/);
});

test('pack：单一顶层文件夹、不带 appid、不带个人文件与云端函数', () => {
  const dir = tmp();
  const before = ['config.js', 'project.private.config.json'].map((n) => fs.existsSync(path.join(root, n)));
  const src = copyProject();
  fs.writeFileSync(path.join(src, 'project.private.config.json'), JSON.stringify({ appid: ['wx', '0123456789', 'abcdef'].join('') }));
  fs.writeFileSync(path.join(src, 'config.js'), "module.exports = { envId: 'private-example-123' };");
  const { out, files } = pack(dir, src);
  assert.deepStrictEqual(['config.js', 'project.private.config.json'].map((n) => fs.existsSync(path.join(root, n))), before, '真实项目目录没有被改动');
  assert.ok(fs.existsSync(out));
  assert.ok(!files.includes('project.private.config.json'));
  assert.ok(!files.some((f) => /^(test|scripts|node_modules|cloudfunctions)\//.test(f)));
  const x = path.join(dir, 'x');
  unzipTo(out, x);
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

test('verify-import：本项目通过；能抓到写死 appid、缺页面文件、WXML 未闭合、JS 语法错', () => {
  assert.deepStrictEqual(verify(root).errors, []);
  const dir = tmp();
  const x = path.join(dir, 'x');
  unzipTo(pack(dir).out, x);
  const p = path.join(x, NAME);
  const app = JSON.parse(fs.readFileSync(path.join(p, 'app.json'), 'utf8'));
  const page = app.pages[0];
  const pc = JSON.parse(fs.readFileSync(path.join(p, 'project.config.json'), 'utf8'));
  fs.writeFileSync(path.join(p, 'project.config.json'), JSON.stringify({ ...pc, appid: 'touristappid' }));
  fs.writeFileSync(path.join(p, page + '.wxml'), '<view><text>x</view>');
  fs.writeFileSync(path.join(p, page + '.js'), 'Page({');
  fs.writeFileSync(path.join(p, 'project.private.config.json'), JSON.stringify({ appid: 'touristappid' }));
  const errs = verify(p).errors.join('\n');
  assert.match(errs, /写死了 appid/);
  assert.match(errs, /没有对应的开始标签|没有闭合/);
  assert.match(errs, /JS 语法错误/);
  assert.match(errs, /project\.private\.config\.json 的 appid 格式不对/);

  const x2 = path.join(dir, 'x2');
  unzipTo(pack(dir).out, x2);
  const p2 = path.join(x2, NAME);
  fs.unlinkSync(path.join(p2, page + '.wxml'));
  assert.match(verify(p2).errors.join('\n'), /缺少 \.wxml/);
});

test('环境 ID：没有 config.js 时读到占位算未配置；填了就使用；格式不对不算配置', () => {
  const r = env.read((p) => { if (p === '../config.js') throw new Error('nope'); return { envId: 'your-env-id-here' }; });
  assert.deepStrictEqual(r, { envId: '', configured: false, source: 'config.example.js' });
  const r2 = env.read(() => ({ envId: ' demo-env-1a2b3c ' }));
  assert.deepStrictEqual(r2, { envId: 'demo-env-1a2b3c', configured: true, source: 'config.js' });
  for (const v of ['', 'your-env-id-here', 'has space', '中文环境', 'https://x.y', 'ab', 7]) assert.strictEqual(env.isConfigured(v), false, String(v));
});

test('未配置环境 ID 时 AI 给出明确提示，不去调云端', () => {
  const fakeWx = { cloud: { extend: { AI: { createModel() { throw new Error('should not be called'); } } } }, getSystemInfoSync: () => ({ SDKVersion: '3.17.4' }) };
  const a = createAi({ wx: fakeWx, envConfigured: false });
  const s = a.support();
  assert.strictEqual(s.text, false);
  assert.match(s.reason, /config\.example\.js/);
});
