// 评审 2026-12：演示/真实模式边界、配置说明页、导航栏标题随语言刷新、打包忽略（docs/review-2026-12.md R7～R10）
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { createConfig, envIdStatus } = require('../utils/config');
const { createAi } = require('../services/ai');
const setupLogic = require('../pages/setup/logic');
const i18n = require('../utils/i18n');

const ROOT = path.join(__dirname, '..');

test('R7 envIdStatus：没填、占位符、格式不对、可用', () => {
  [undefined, null, 1, '', '   '].forEach((v) => assert.strictEqual(envIdStatus(v), 'missing', String(v)));
  ['your-env-id-here', '<env-id>', 'xxxx', 'placeholder'].forEach((v) => assert.strictEqual(envIdStatus(v), 'placeholder', v));
  ['my env', '环境一', '"prod-1a2b"', 'https://tcb.example.com/prod', 'ab', 'prod-1a2b！', '-prod-1a2b'].forEach((v) => assert.strictEqual(envIdStatus(v), 'invalid', v));
  ['prod-9z8y7x', 'demo-env-1a2b3c', ' test-1g2h3j4k '].forEach((v) => assert.strictEqual(envIdStatus(v), 'ok', v));
});

test('R7 envId 格式不对：进演示模式，getEnvId 为空，原因是 invalid', () => {
  const c = createConfig(() => ({ envId: 'prod env 1a2b' }));
  assert.strictEqual(c.isDemo(), true);
  assert.strictEqual(c.getEnvId(), '');
  assert.deepStrictEqual(c.getStatus(), { demo: true, reason: 'invalid', source: 'custom' });
  const ok = createConfig(() => ({ envId: ' prod-9z8y7x ' }));
  assert.deepStrictEqual([ok.isDemo(), ok.getEnvId(), ok.getStatus().reason], [false, 'prod-9z8y7x', 'ok']);
});

test('R7 config.js 存在但加载失败：reason 为 broken，仍是演示模式', () => {
  const load = () => ({ envId: 'your-env-id-here' });
  load.info = () => ({ source: 'example', broken: true });
  assert.deepStrictEqual(createConfig(load).getStatus(), { demo: true, reason: 'broken', source: 'example' });
});

test('R7 默认加载器：仓库里没有 config.js 时回退到 config.example.js，原因是占位符', { skip: fs.existsSync(path.join(ROOT, 'config.js')) && '本机有 config.js' }, () => {
  const config = require('../utils/config');
  assert.deepStrictEqual(config.getStatus(), { demo: true, reason: 'placeholder', source: 'example' });
});

test('R8 envId 格式不对时 AI 调用走演示数据，不碰 wx.cloud', async () => {
  let touched = 0;
  const wx = { get cloud() { touched++; return { extend: { AI: { createModel: () => { throw new Error('不应调用'); } } } }; }, getAppBaseInfo: () => ({ SDKVersion: '3.17.4' }) };
  const cfg = createConfig(() => ({ envId: 'prod env' }));
  const ai = createAi({ wx, usage: { record() { throw new Error('演示不记用量'); } }, isDemo: cfg.isDemo, demoDelay: 0 });
  const r = await ai.stream({ model: 'hy4-flash', messages: [{ role: 'user', content: '你好' }] }).done;
  assert.ok(r.text);
  const img = await ai.image({ prompt: '海报' });
  assert.strictEqual(img.demo, true);
  assert.deepStrictEqual(await ai.saveImage(img.url), { path: img.url, persisted: true, demo: true });
  assert.strictEqual(ai.support().demo, true);
  assert.strictEqual(touched, 0);
});

test('R7 配置说明页：按原因给出说明，填错时醒目提示', () => {
  const vm = setupLogic.viewModel({ isDemo: true, reason: 'invalid', lang: 'zh' });
  assert.ok(vm.reasonText.startsWith('原因：envId 格式不对'));
  assert.strictEqual(vm.reasonWarn, true);
  assert.strictEqual(setupLogic.viewModel({ isDemo: true, reason: 'placeholder', lang: 'en' }).reasonWarn, false);
  assert.ok(/^Reason: envId is still a placeholder/.test(setupLogic.viewModel({ isDemo: true, reason: 'placeholder', lang: 'en' }).reasonText));
  assert.strictEqual(setupLogic.viewModel({ isDemo: false, reason: 'ok' }).reasonText, '');
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/setup/index.wxml'), 'utf8');
  assert.ok(wxml.includes('{{vm.reasonText}}'));
});

// ---------- 页面：假 Page/getApp/wx ----------

function bootPage(file, { pages } = {}) {
  const toasts = [];
  const titles = [];
  const app = { globalData: { theme: 'light', demo: true, configStatus: { reason: 'invalid' } }, themeListeners: [], langListeners: [], refreshTheme() { return 'light'; } };
  const store = new Map();
  global.getApp = () => app;
  global.getCurrentPages = () => pages || [];
  global.wx = {
    getStorageSync: (k) => (store.has(k) ? JSON.parse(store.get(k)) : ''),
    setStorageSync: (k, v) => store.set(k, JSON.stringify(v)),
    removeStorageSync: (k) => store.delete(k),
    getStorageInfoSync: () => ({ keys: [...store.keys()] }),
    setNavigationBarColor() {}, setBackgroundColor() {}, setBackgroundTextStyle() {},
    setNavigationBarTitle: (o) => titles.push(o.title),
    setClipboardData: (o) => o.success(),
    onAppHide() {}, offAppHide() {}
  };
  let def;
  global.Page = (d) => { def = d; };
  [require.resolve(file), require.resolve('../utils/page')].forEach((f) => delete require.cache[f]);
  require(file);
  const inst = Object.assign({}, def, {
    data: JSON.parse(JSON.stringify(def.data)),
    setData(p) { Object.keys(p).forEach((k) => { if (k.startsWith('locks.')) this.data.locks[k.slice(6)] = p[k]; else this.data[k] = p[k]; }); },
    getTabBar: () => null,
    selectComponent: (sel) => (sel === '#dl-toast' ? { show: (o) => toasts.push(o.text) } : null)
  });
  return { inst, app, toasts, titles };
}
const cleanup = () => { i18n.setLang('zh'); ['Page', 'getApp', 'wx', 'getCurrentPages'].forEach((k) => delete global[k]); };

test('R9 配置说明页：显示原因；「复制文件名」有成功提示', async () => {
  i18n.setLang('zh');
  const env = bootPage('../pages/setup/index');
  try {
    env.inst.onLoad({});
    env.inst.onShow();
    assert.ok(env.inst.data.vm.reasonText.includes('envId 格式不对'));
    await env.inst.onCopyName();
    assert.deepStrictEqual(env.toasts, ['已复制 config.example.js']);
  } finally { cleanup(); }
});

test('R10 切换语言：后台页面不改前台标题，回到前台时 onShow 重设自己的标题', () => {
  i18n.setLang('zh');
  const pages = [];
  const home = bootPage('../pages/home/index', { pages });
  const { createPage } = require('../utils/page');
  try {
    home.inst.onLoad({});
    pages.push(home.inst);
    // 再开一个前台页面（设置页），它注册在 home 之后
    let def;
    global.Page = (d) => { def = d; };
    createPage({ i18n: ['settings'], data: {} });
    const settings = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)), setData(p) { Object.assign(this.data, p); }, getTabBar: () => null, selectComponent: () => null });
    settings.onLoad({});
    pages.push(settings);
    home.titles.length = 0;

    i18n.setLang('en');
    home.app.langListeners.slice().forEach((fn) => fn('en'));
    assert.deepStrictEqual(home.titles, ['Settings'], '只有前台页面改标题');
    assert.strictEqual(home.inst.data.t.navTitle, 'Home', '后台页面的文案已更新');

    pages.pop(); // 返回首页
    home.titles.length = 0;
    home.inst.onShow();
    assert.deepStrictEqual(home.titles, ['Home']);
  } finally { cleanup(); }
});

test('R11 打包忽略开发文件：node_modules、docs、.github、eslint 配置与 md 不进小程序包', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'project.config.json'), 'utf8'));
  const ignore = cfg.packOptions.ignore.map((x) => `${x.type}:${x.value}`);
  ['folder:node_modules', 'folder:docs', 'folder:.github', 'folder:test', 'folder:scripts', 'file:eslint.config.js', 'file:package.json', 'file:package-lock.json', 'suffix:.md'].forEach((x) => assert.ok(ignore.includes(x), x));
  assert.ok(!ignore.some((x) => x.includes('config.example.js')), '占位配置是运行时回退，必须打包');
});

test('R10 页面可用 navTitle() 提供动态标题（文案编辑页的模板名），onShow 不会改回静态标题', () => {
  const titles = [];
  global.getApp = () => ({ globalData: { theme: 'light' }, themeListeners: [], langListeners: [], refreshTheme() { return 'light'; } });
  global.wx = { setNavigationBarColor() {}, setBackgroundColor() {}, setBackgroundTextStyle() {}, setNavigationBarTitle: (o) => titles.push(o.title), onAppHide() {}, offAppHide() {} };
  let def;
  global.Page = (d) => { def = d; };
  try {
    delete require.cache[require.resolve('../utils/page')];
    require('../utils/page').createPage({ i18n: ['editor'], data: {}, navTitle() { return this.name || ''; } });
    const inst = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)), setData(p) { Object.assign(this.data, p); }, getTabBar: () => null, selectComponent: () => null });
    inst.onLoad({});
    inst.name = '工作周报';
    inst.onShow();
    assert.strictEqual(titles[titles.length - 1], '工作周报');
  } finally { cleanup(); }
});
