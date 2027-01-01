// 应用入口：初始化云开发、管理主题与语言
const theme = require('./utils/theme');
const i18n = require('./utils/i18n');
const { storage } = require('./utils/storage');

// 云开发环境 ID 不写在代码里：放在本机 config.js（已忽略），见 config.example.js 与 README
// The CloudBase environment ID is not in the code: put it in the local, git-ignored config.js (see config.example.js and README)
const env = require('./utils/env').read();

App({
  globalData: {
    envId: env.envId, // 未配置时为空字符串 / empty when not configured
    envConfigured: env.configured,
    version: '1.0.0',
    theme: 'light',
    lang: 'zh'
  },
  themeListeners: [],
  langListeners: [], // 页面和组件注册，切换语言时统一通知

  onLaunch() {
    // 未配置环境 ID 时不初始化云开发：能打开，AI 功能会提示先配置
    if (wx.cloud && env.configured) wx.cloud.init({ env: env.envId, traceUser: true });
    // 先确定界面语言（设置里的偏好，默认跟随系统），后面的提示文案都依赖它
    this.refreshLang();
    this.refreshTheme();
    // 系统切换深浅色：除了通知页面，还要立即改导航栏和窗口背景，不等下次 onShow
    if (wx.onThemeChange) wx.onThemeChange(() => theme.apply(this.refreshTheme()));
    // 跟随系统语言时，系统语言变化也立即刷新界面
    if (wx.onLanguageChange) wx.onLanguageChange(() => { if (i18n.getPref() === 'auto') this.refreshLang(); });
  },

  // 按设置重新计算界面语言并通知所有页面
  refreshLang() {
    const lang = i18n.setLang(storage.getSettings().lang);
    this.globalData.lang = lang;
    this.langListeners.slice().forEach((fn) => { try { fn(lang); } catch (e) { /* 一个已卸载页面不能阻断其他页面 */ } });
    return lang;
  },

  // pref: 'auto' | 'zh' | 'en'
  setLanguage(pref) {
    const res = storage.patchSettings({ lang: pref });
    this.refreshLang();
    return res;
  },

  // 按设置重新计算主题并通知所有页面
  refreshTheme() {
    const next = theme.resolve(storage.getSettings().theme, theme.systemTheme());
    this.globalData.theme = next;
    this.themeListeners.slice().forEach((fn) => { try { fn(next); } catch (e) { /* 一个已卸载页面不能阻断其他页面 */ } });
    return next;
  },

  // pref: 'system' | 'light' | 'dark'
  setTheme(pref) {
    const res = storage.patchSettings({ theme: pref });
    const next = this.refreshTheme();
    theme.apply(next);
    return res;
  }
});
