// 中英双语与主题：语言包一致性、切换立即生效、跟随系统、浅色/深色/跟随系统
const test = require('node:test');
const assert = require('node:assert');
const { setupPage, cleanup, tap, send, textStream } = require('./helpers');
const i18n = require('../utils/i18n');
const theme = require('../utils/theme');
const { ERRORS } = require('../services/ai-core');
const { MODELS } = require('../config/models');
const { STYLES } = require('../config/image-options');
const { storage } = require('../utils/storage');
const ai = require('../services/ai');

const zh = require('../locales/zh');
const en = require('../locales/en');

test('语言包：zh/en 每个 key 一一对应且值非空（tag 角标可为空）；错误码全部有中英译文', () => {
  const fz = i18n.flatten(zh);
  const fe = i18n.flatten(en);
  assert.deepStrictEqual(Object.keys(fz).sort(), Object.keys(fe).sort());
  const optional = (k) => /(^|\.)tag$/.test(k);
  Object.keys(fz).forEach((k) => {
    assert.strictEqual(typeof fz[k], 'string', k);
    assert.strictEqual(typeof fe[k], 'string', k);
    assert.ok(fz[k].trim() || optional(k), 'zh 空值：' + k);
    assert.ok(fe[k].trim() || optional(k), 'en 空值：' + k);
  });
  Object.keys(ERRORS).forEach((code) => {
    assert.ok(zh.errors[code], 'zh 缺少错误码 ' + code);
    assert.ok(en.errors[code], 'en 缺少错误码 ' + code);
  });
  assert.deepStrictEqual(zh.chat.suggestions.map((s) => s.id), en.chat.suggestions.map((s) => s.id));
  assert.deepStrictEqual(Object.keys(zh.models).sort(), Object.keys(en.models).sort());
  assert.deepStrictEqual(Object.keys(zh.styles).sort(), Object.keys(en.styles).sort());
});

test('i18n：取词、占位符替换、强制语言、缺 key 回退', () => {
  i18n.setLang('zh');
  assert.strictEqual(i18n.t('common.appName'), '简洁助手');
  assert.strictEqual(i18n.t('common.appName', null, 'en'), 'Lite Assistant');
  assert.strictEqual(i18n.fill('最多 {n} 字', { n: 500 }), '最多 500 字');
  assert.strictEqual(i18n.fill('{a} 和 {b}', { a: 1 }), '1 和 {b}');
  assert.strictEqual(i18n.t('no.such.key'), 'no.such.key');
  assert.strictEqual(i18n.t('common.copyCode', null, 'en'), 'Copy code');
  assert.strictEqual(i18n.t('common.generating', null, 'en'), ' (generating)');
  assert.strictEqual(i18n.getLang(), 'zh');
  i18n.setLang('en');
  assert.strictEqual(i18n.getLang(), 'en');
  assert.strictEqual(i18n.t('common.copyCode'), 'Copy code');
  i18n.setLang('zh');
  assert.deepStrictEqual(i18n.normalizePref('bad'), 'auto');
});

test('配置显示名随语言变化：4 个模型、8 种风格', () => {
  i18n.setLang('zh');
  assert.strictEqual(MODELS.length, 4);
  assert.strictEqual(MODELS[1].name, '混元 4');
  assert.strictEqual(STYLES[0].name, '写实');
  assert.match(STYLES[0].words, /写实摄影/);
  i18n.setLang('en');
  assert.strictEqual(MODELS[1].name, 'Hunyuan 4');
  assert.strictEqual(MODELS[1].tag, 'Strong');
  assert.strictEqual(STYLES[0].name, 'Photo');
  assert.match(STYLES[0].words, /Realistic photography/);
  i18n.setLang('zh');
});

test('设置弹层：切换语言立即更新页面文案、模型名、导航栏标题、快捷提问与消息错误文案', async () => {
  let fail = true;
  ai.setMock({ stream: (data) => { if (fail) throw new Error('quota exceeded'); return textStream(['ok']); } });
  const { inst, log } = setupPage();
  try {
    assert.strictEqual(inst.data.lang, 'zh');
    assert.strictEqual(inst.data.t.appName, '简洁助手');
    assert.ok(log.navTitles.includes('简洁助手'));
    await send(inst, '你好');
    assert.match(inst.data.messages[1].errText, /额度用完了/);

    inst.onOpenSettings();
    assert.strictEqual(inst.data.sheet, 'settings');
    assert.deepStrictEqual(inst.data.langOptions.map((o) => o.label), ['跟随系统', '中文', 'English']);
    inst.onPickLang({ currentTarget: { dataset: { value: 'en' } } });
    assert.strictEqual(inst.data.lang, 'en');
    assert.strictEqual(inst.data.t.appName, 'Lite Assistant');
    assert.strictEqual(inst.data.modelName, 'Hunyuan 4 Flash');
    assert.strictEqual(inst.data.suggestions[0].label, 'Weekly report');
    assert.strictEqual(inst.data.themeOptions[0].label, 'System');
    assert.deepStrictEqual(inst.data.langOptions.map((o) => o.label), ['System', '中文', 'English']);
    assert.strictEqual(inst.data.langOptions.find((o) => o.value === 'en').selected, true);
    assert.strictEqual(log.navTitles[log.navTitles.length - 1], 'Lite Assistant');
    assert.match(inst.data.messages[1].errText, /Quota is used up/);
    assert.match(inst.data.messages[1].errText, /E_QUOTA/);
    assert.strictEqual(storage.getSettings().lang, 'en');
    assert.strictEqual(inst.data.t.pickerNote.startsWith('Note:'), true);

    fail = false;
    inst.onPickLang({ currentTarget: { dataset: { value: 'zh' } } });
    assert.strictEqual(inst.data.lang, 'zh');
    assert.strictEqual(inst.data.t.appName, '简洁助手');
    assert.match(inst.data.messages[1].errText, /额度用完了/);
    assert.strictEqual(log.navTitles[log.navTitles.length - 1], '简洁助手');
  } finally { cleanup(); }
});

test('语言跟随系统：系统英文显示英文；系统语言变化时自动跟随；固定中文时不被系统改动', () => {
  ai.setMock({ stream: () => textStream(['ok']) });
  const env = setupPage({ language: 'en_US' });
  try {
    assert.strictEqual(env.inst.data.lang, 'en');
    assert.strictEqual(env.inst.data.t.appName, 'Lite Assistant');
    env.log.systemLanguage = 'zh_CN';
    env.log.languageChangeCbs.forEach((fn) => fn({ language: 'zh_CN' }));
    assert.strictEqual(env.inst.data.lang, 'zh');
    assert.strictEqual(env.inst.data.t.appName, '简洁助手');
    // 固定英文后系统切中文不影响
    env.inst.onPickLang({ currentTarget: { dataset: { value: 'en' } } });
    assert.strictEqual(env.inst.data.lang, 'en');
    env.log.systemLanguage = 'zh_CN';
    env.log.languageChangeCbs.forEach((fn) => fn({ language: 'zh_CN' }));
    assert.strictEqual(env.inst.data.lang, 'en');
  } finally { cleanup(); }
});

test('语言与主题偏好持久化：重新打开后恢复', () => {
  const env = setupPage();
  env.inst.onOpenSettings();
  env.inst.onPickTheme({ currentTarget: { dataset: { value: 'dark' } } });
  env.inst.onPickLang({ currentTarget: { dataset: { value: 'en' } } });
  assert.strictEqual(env.inst.data.theme, 'dark');
  const seed = Object.fromEntries(env.store);
  cleanup();
  const env2 = setupPage({ seed });
  try {
    assert.strictEqual(env2.inst.data.theme, 'dark');
    assert.strictEqual(env2.inst.data.themeClass, 'theme-dark');
    assert.strictEqual(env2.inst.data.lang, 'en');
    assert.strictEqual(env2.inst.data.t.appName, 'Lite Assistant');
    assert.strictEqual(env2.inst.data.themePref, 'dark');
    assert.strictEqual(env2.inst.data.langPref, 'en');
  } finally { cleanup(); }
});

test('主题：跟随系统、浅色、深色；系统切换深浅色立即生效；设置弹层选中态', () => {
  const env = setupPage({ systemTheme: 'light' });
  try {
    assert.strictEqual(env.inst.data.theme, 'light');
    assert.strictEqual(env.inst.data.themeClass, 'theme-light');
    env.inst.onOpenSettings();
    assert.deepStrictEqual(env.inst.data.themeOptions.map((o) => o.label), ['跟随系统', '浅色', '深色']);
    assert.strictEqual(env.inst.data.themeOptions.find((o) => o.value === 'system').selected, true);

    env.inst.onPickTheme({ currentTarget: { dataset: { value: 'dark' } } });
    assert.strictEqual(env.inst.data.theme, 'dark');
    assert.strictEqual(env.inst.data.themeClass, 'theme-dark');
    assert.strictEqual(env.app.globalData.theme, 'dark');
    assert.strictEqual(storage.getSettings().theme, 'dark');
    assert.strictEqual(env.inst.data.themeOptions.find((o) => o.value === 'dark').selected, true);

    env.inst.onPickTheme({ currentTarget: { dataset: { value: 'light' } } });
    assert.strictEqual(env.inst.data.theme, 'light');
    assert.strictEqual(env.inst.data.themeClass, 'theme-light');

    // 跟随系统：系统切深色立即跟随
    env.inst.onPickTheme({ currentTarget: { dataset: { value: 'system' } } });
    assert.strictEqual(env.inst.data.theme, 'light');
    env.log.systemTheme = 'dark';
    env.log.themeChangeCbs.forEach((fn) => fn({ theme: 'dark' }));
    assert.strictEqual(env.inst.data.theme, 'dark');
    assert.strictEqual(env.inst.data.themeClass, 'theme-dark');
    assert.strictEqual(env.app.globalData.theme, 'dark');

    // 固定浅色后系统再切也不跟随
    env.inst.onPickTheme({ currentTarget: { dataset: { value: 'light' } } });
    env.log.systemTheme = 'dark';
    env.log.themeChangeCbs.forEach((fn) => fn({ theme: 'dark' }));
    assert.strictEqual(env.inst.data.theme, 'light');
  } finally { cleanup(); }
});

test('theme.resolve：显式偏好优先，system 与未知值跟随系统', () => {
  assert.strictEqual(theme.resolve('light', 'dark'), 'light');
  assert.strictEqual(theme.resolve('dark', 'light'), 'dark');
  assert.strictEqual(theme.resolve('system', 'dark'), 'dark');
  assert.strictEqual(theme.resolve('system', 'light'), 'light');
  assert.strictEqual(theme.resolve('nope', 'dark'), 'dark');
  assert.strictEqual(theme.resolve('nope', 'light'), 'light');
});

test('设置弹层：主题/语言写设置失败时提示且不改偏好', () => {
  const env = setupPage();
  try {
    env.inst.onOpenSettings();
    const real = global.wx.setStorageSync;
    global.wx.setStorageSync = (k, v) => { if (k === 'lite:settings') throw new Error('full'); return real(k, v); };
    env.inst.onPickTheme({ currentTarget: { dataset: { value: 'dark' } } });
    assert.strictEqual(env.inst.data.theme, 'light');
    assert.strictEqual(env.inst.data.themePref, 'system');
    assert.ok(env.log.toasts.includes('保存失败'));
    env.inst.onPickLang({ currentTarget: { dataset: { value: 'en' } } });
    assert.strictEqual(env.inst.data.lang, 'zh');
    assert.strictEqual(env.inst.data.langPref, 'auto');
    global.wx.setStorageSync = real;
    void tap;
  } finally { cleanup(); }
});
