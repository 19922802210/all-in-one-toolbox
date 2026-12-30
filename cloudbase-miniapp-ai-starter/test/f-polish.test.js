// 第二轮：文案温度按模板类型、URL 解码把 + 当空格、密码拒绝降级（docs/review-2026-12.md 第二轮 P3、P4、P5）
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const i18n = require('../utils/i18n');
const { TEMPLATES, getTemplate, DEFAULT_TEMPERATURE } = require('../config/copy-templates');
const C = require('../pages/copy/logic');
const U = require('../pages/tools/url/logic');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const resetLang = () => i18n.setLang('zh');

// ---- P3 文案温度 ----

test('P3 每个模板都有温度：办公 0.5、营销 0.9、翻译 0.3、润色 0.5', () => {
  const by = {};
  TEMPLATES.forEach((x) => { by[x.id] = x.temperature; });
  assert.strictEqual(TEMPLATES.length, 12);
  ['weekly', 'notice', 'email', 'event', 'minutes', 'leave', 'summary'].forEach((id) => assert.strictEqual(by[id], 0.5, id));
  ['moments', 'ptitle', 'video'].forEach((id) => assert.strictEqual(by[id], 0.9, id));
  assert.strictEqual(by.translate, 0.3);
  assert.strictEqual(by.polish, 0.5);
  assert.strictEqual(DEFAULT_TEMPERATURE, 0.7);
  assert.strictEqual(C.templateTemperature({}), 0.7);
  assert.strictEqual(C.templateTemperature({ temperature: 3 }), 0.7, '超出 0～1 的值不用');
  assert.strictEqual(C.templateTemperature(null), 0.7);
});

test('P3 生成时按模板取温度，提示词语言跟随界面语言', (t) => {
  t.after(resetLang);
  const calls = [];
  const fakeAi = { stream: (opts) => { calls.push(opts); return { done: Promise.resolve({ text: '' }), stop() {} }; } };
  const values = { text: '你好', direction: '' };
  C.startGenerate({ ai: fakeAi, model: 'hy4-flash', template: getTemplate('translate'), values });
  assert.strictEqual(calls[0].temperature, 0.3);
  assert.match(calls[0].messages[0].content, /中文文案写手/);
  i18n.setLang('en');
  C.startGenerate({ ai: fakeAi, model: 'hy4-flash', template: getTemplate('moments'), values: { product: 'Tea' } });
  assert.strictEqual(calls[1].temperature, 0.9);
  assert.match(calls[1].messages[0].content, /Reply in English/);
  assert.ok(!/[\u4e00-\u9fff]/.test(calls[1].messages[1].content.replace('Tea', '')), '英文界面下模板提示词是英文');
});

test('P3 编辑页说明文字：中英两套，按温度给出不同描述', (t) => {
  t.after(resetLang);
  assert.strictEqual(C.temperatureNote(getTemplate('translate')), '本模板生成温度 0.3（偏稳，尽量忠实原文），不受设置页「对话参数」影响');
  assert.strictEqual(C.temperatureNote(getTemplate('weekly')), '本模板生成温度 0.5（偏稳，不随意发挥），不受设置页「对话参数」影响');
  i18n.setLang('en');
  assert.strictEqual(C.temperatureNote(getTemplate('ptitle')), 'This template uses temperature 0.9 (flexible, the wording changes each time). The chat parameters in Settings do not apply here.');
  assert.match(read('pages/copy/editor/index.wxml'), /\{\{tempNote\}\}/);
  assert.match(read('pages/copy/editor/index.js'), /tempNote: L\.temperatureNote\(this\.tpl\)/, '切换语言时重算');
});

// ---- P4 URL ----

test('P4 URL 解码默认把 + 当空格，可以关掉；编码再解码往返不变', () => {
  assert.strictEqual(U.run('q=hello+world%21', 'decode', 'component').text, 'q=hello world!');
  assert.strictEqual(U.run('a+b', 'decode', 'component', { plusSpace: false }).text, 'a+b');
  assert.strictEqual(U.run('https://example.com/?q=a+b', 'decode', 'full').text, 'https://example.com/?q=a b');
  const raw = '1+1=2 张三 & 李四';
  const enc = U.run(raw, 'encode', 'component').text;
  assert.ok(enc.includes('%2B'));
  assert.strictEqual(U.run(enc, 'decode', 'component').text, raw);
});

test('P4 URL 解码失败时指出第几个字符和原因（中英）', (t) => {
  t.after(resetLang);
  const r = U.run('名字%E5%BC', 'decode', 'component');
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.message, '这段文本不是有效的 URL 编码：第 3 个字符「%E5%BC」处，这组 %XX 拼不成合法的 UTF-8 文字');
  assert.match(U.run('😀a%zz', 'decode', 'component').message, /第 3 个字符「%zz」处，% 后面应该是两位十六进制数/);
  i18n.setLang('en');
  assert.strictEqual(U.run('ab%2', 'decode', 'component').message, 'This is not valid URL encoding: at character 3 ("%2"), % must be followed by two hex digits');
  assert.deepStrictEqual(U.badPercentAt('ok%41'), null);
});

test('P4 URL 页：开关默认打开，点一下关掉，解码结果随之变化', () => {
  const wxml = read('pages/tools/url/index.wxml');
  assert.match(wxml, /bindtap="onTogglePlus"/);
  assert.match(wxml, /\{\{t\.plusSpace\}\}/);
  const store = new Map();
  global.getApp = () => ({ globalData: { theme: 'light' }, themeListeners: [], langListeners: [], refreshTheme() { return 'light'; } });
  global.wx = {
    getStorageSync: (k) => (store.has(k) ? JSON.parse(store.get(k)) : ''),
    setStorageSync: (k, v) => store.set(k, JSON.stringify(v)),
    removeStorageSync: (k) => store.delete(k),
    getStorageInfoSync: () => ({ keys: [...store.keys()] }),
    setNavigationBarColor() {}, setBackgroundColor() {}, setBackgroundTextStyle() {}, setNavigationBarTitle() {},
    onAppHide() {}, offAppHide() {}
  };
  global.getCurrentPages = () => [];
  let def;
  global.Page = (d) => { def = d; };
  [require.resolve('../pages/tools/url/index'), require.resolve('../utils/page')].forEach((f) => delete require.cache[f]);
  require('../pages/tools/url/index');
  try {
    const inst = Object.assign({}, def, {
      data: JSON.parse(JSON.stringify(def.data)),
      setData(p) { Object.assign(this.data, p); },
      getTabBar: () => ({ setData() {} }),
      selectComponent: () => null
    });
    inst.onLoad();
    assert.strictEqual(inst.data.plusSpace, true);
    inst.onInput({ detail: { value: 'a+b' } });
    inst.onDecode();
    assert.strictEqual(inst.data.output, 'a b');
    inst.onTogglePlus();
    inst.onDecode();
    assert.strictEqual(inst.data.output, 'a+b');
  } finally {
    delete global.Page; delete global.getApp; delete global.wx; delete global.getCurrentPages;
  }
});

// ---- P5 密码 ----

test('P5 密码：中英文案齐全，旧的降级提示已删除', () => {
  const zh = i18n.LOCALES.zh.tool_password;
  const en = i18n.LOCALES.en.tool_password;
  ['noApi', 'apiFailed', 'apiFailedWhy', 'shortBytes'].forEach((k) => {
    assert.ok(zh[k] && en[k], k);
    assert.ok(!/[\u4e00-\u9fff]/.test(en[k]), k + ' 英文里不应有汉字');
  });
  assert.strictEqual(zh.fallbackNote, undefined);
  assert.ok(!/sourceNote/.test(read('pages/tools/password/index.wxml')));
});
