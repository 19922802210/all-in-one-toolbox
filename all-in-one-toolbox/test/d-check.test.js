// D2：scripts/check.js 对当前项目通过，对故意制造的坏样例退出码为 1
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { runChecks, parseWxml, definesMember } = require('../scripts/check');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'check.js');
const PROJECT = path.join(__dirname, '..');

function run(root) {
  return spawnSync(process.execPath, [SCRIPT, root], { encoding: 'utf8' });
}

function write(root, file, text) {
  const full = path.join(root, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text);
}

// 生成一个能通过全部规则的最小项目
function makeGood() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aio-check-'));
  write(root, 'app.json', JSON.stringify({
    pages: ['pages/home/index'],
    tabBar: { list: [{ pagePath: 'pages/home/index', text: '首页' }] },
    usingComponents: { 'aio-empty': '/components/aio-empty/index' }
  }));
  write(root, 'app.js', "const env = require('./utils/env').read();\nApp({ globalData: { envId: env.envId } });\n");
  write(root, 'config.example.js', "module.exports = { envId: 'your-env-id-here' };\n");
  write(root, '.gitignore', '/config.js\n');
  write(root, 'pages/home/index.js', "Page({ tabIndex: 0, onTap() {}, onAction: function () {} });\n");
  write(root, 'pages/home/index.json', '{}');
  write(root, 'pages/home/index.wxml', '<view class="{{themeClass}}"><view bindtap="onTap">点我</view><aio-empty bind:action="onAction" /></view>\n');
  write(root, 'pages/home/index.wxss', '.a{color:red}');
  for (const ext of ['json', 'wxml', 'wxss']) write(root, 'components/aio-empty/index.' + ext, ext === 'json' ? '{"component":true}' : '');
  write(root, 'components/aio-empty/index.js', "Component({ methods: { tap() { this.triggerEvent('action'); } } });\n");
  return root;
}

function failedIds(root) {
  return runChecks(root).filter((r) => r.errors.length).map((r) => r.id);
}

test('当前项目：check.js 退出码 0，10 条规则全部通过', () => {
  const r = run(PROJECT);
  assert.strictEqual(r.status, 0, r.stdout);
  assert.deepStrictEqual(failedIds(PROJECT), []);
  assert.strictEqual(runChecks(PROJECT).length, 10);
});

test('最小好样例通过', () => {
  const root = makeGood();
  assert.deepStrictEqual(failedIds(root), []);
  assert.strictEqual(run(root).status, 0);
});

const BAD = [
  ['缺页面文件（规则1）', 1, (root) => fs.unlinkSync(path.join(root, 'pages/home/index.wxss'))],
  ['组件路径不存在（规则1）', 1, (root) => write(root, 'pages/home/index.json', '{"usingComponents":{"x":"/components/none/index"}}')],
  ['wxml 绑定缺方法（规则2）', 2, (root) => write(root, 'pages/home/index.wxml', '<view class="{{themeClass}}" bindtap="onMissing">x</view>')],
  ['组件事件没人触发（规则3）', 3, (root) => write(root, 'pages/home/index.wxml', '<view class="{{themeClass}}"><aio-empty bind:nothing="onTap" /></view>')],
  ['网络图片（规则4）', 4, (root) => write(root, 'pages/home/index.wxml', '<view class="{{themeClass}}"><image src="https://a.com/x.png" /></view>')],
  ['含密钥字样（规则5）', 5, (root) => write(root, 'utils/k.js', "const AppSecret = 'abc';\n")],
  ['sk- 密钥（规则5）', 5, (root) => write(root, 'utils/k.js', "const k = 'sk-abcdefghijklmnopqrstuv';\n")],
  ['app.js 写死环境 ID（规则6）', 6, (root) => write(root, 'app.js', "const ENV_ID = 'env-test-123';\nApp({});\n")],
  ['源码写死 envId（规则6）', 6, (root) => write(root, 'utils/e.js', "module.exports = { envId: 'real-env-123' };\n")],
  ['config.js 没被忽略（规则6）', 6, (root) => write(root, '.gitignore', 'node_modules/\n')],
  ['下线模型名（规则7）', 7, (root) => write(root, 'utils/m.js', "module.exports = 'hy3-preview';\n")],
  ['未知 deepseek 模型（规则7）', 7, (root) => write(root, 'utils/m.js', "module.exports = 'deepseek-v4.1-flash-1214';\n")],
  ['缺 themeClass（规则8）', 8, (root) => write(root, 'pages/home/index.wxml', '<view bindtap="onTap">x</view>')],
  ['tab 页缺 tabIndex（规则8）', 8, (root) => write(root, 'pages/home/index.js', 'Page({ onTap() {}, onAction() {} });\n')],
  ['空绑定（规则9）', 9, (root) => write(root, 'pages/home/index.wxml', '<view class="{{themeClass}}" bindtap="">x</view>')],
  ['无绑定 button（规则9）', 9, (root) => write(root, 'pages/home/index.wxml', '<view class="{{themeClass}}"><button>假按钮</button></view>')],
  ['手机号（规则10）', 10, (root) => write(root, 'utils/p.js', "module.exports = '13812345678';\n")],
  ['邮箱（规则10）', 10, (root) => write(root, 'utils/p.js', "module.exports = 'a@example.com';\n")]
];

for (const [name, id, mutate] of BAD) {
  test('坏样例：' + name, () => {
    const root = makeGood();
    mutate(root);
    assert.ok(failedIds(root).includes(id), '应命中规则' + id + '，实际 ' + JSON.stringify(failedIds(root)));
    const r = run(root);
    assert.strictEqual(r.status, 1);
    assert.match(r.stdout, /失败/);
  });
}

test('排除范围：README、test、.kiro、utils/qrcode.js 里的敏感字样不报错', () => {
  const root = makeGood();
  write(root, 'README.md', 'AppSecret hy3 13812345678');
  write(root, 'test/x.js', "const AppSecret = 1; 'hy3'");
  write(root, '.kiro/specs/a.md', 'secret');
  write(root, 'utils/qrcode.js', "// secret a@b.com hy3\n");
  assert.deepStrictEqual(failedIds(root), []);
});

test('模型名正则不误伤普通单词，句末标点不影响白名单', () => {
  const root = makeGood();
  write(root, 'utils/w.js', "// why hypothesis hyper；用 hy4-flash. 和 hy-image-v3.5-preview。\n");
  assert.deepStrictEqual(failedIds(root), []);
});

test('parseWxml/definesMember 辅助函数', () => {
  const tags = parseWxml('<view\n  bindtap="a"\n  data-x="{{b > 1}}" catch:tap="c"></view>');
  assert.strictEqual(tags[0].attrs.length, 3);
  assert.ok(definesMember('Page({\n  onA() {},\n  async onB() {},\n  onC: function () {}\n})', 'onB'));
  assert.ok(!definesMember('this.onA();', 'onA'));
});
