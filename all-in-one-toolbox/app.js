// 应用入口：初始化云开发、管理主题
const theme = require('./utils/theme');
const i18n = require('./utils/i18n');
const { storage } = require('./utils/storage');
const backup = require('./utils/backup');

// 云开发环境 ID 不写在代码里：放在本机 config.js（已忽略），见 config.example.js 与 README
// The CloudBase environment ID is not in the code: put it in the local, git-ignored config.js (see config.example.js and README)
const env = require('./utils/env').read();

App({
  globalData: {
    envId: env.envId, // 未配置时为空字符串 / empty when not configured
    envConfigured: env.configured,
    version: '1.0.0',
    theme: 'light',
    lang: 'zh',
    pendingPrompt: null // {target:'chat'|'image', text}：首页/收藏写入，目标页 onShow 读取后清空
  },
  themeListeners: [],
  langListeners: [], // 页面和组件注册，切换语言时统一通知

  onLaunch() {
    // 未配置环境 ID 时不初始化云开发：本地工具照常用，AI 功能会提示先配置 / without an env ID, local tools still work and AI asks you to configure it
    if (wx.cloud && env.configured) wx.cloud.init({ env: env.envId, traceUser: true });
    this.recoverImport();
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

  // 上次导入备份在提交途中被中断（例如小程序被系统杀掉）：凭暂存数据把导入做完，见 utils/backup.js
  recoverImport() {
    let r;
    try {
      r = backup.recoverImport(storage);
    } catch (e) {
      return { action: 'error' };
    }
    if (r.action === 'resumed' && wx.showToast) {
      wx.showToast({ title: '上次导入备份被中断，已自动完成', icon: 'none', duration: 3000 });
    } else if (r.action === 'resume-failed' && wx.showModal) {
      wx.showModal({
        title: '上次导入没有完成',
        content: `存储空间不足，还有 ${r.failed.length} 项数据没写进去。请到「我的 → 设置」清理画廊或历史，下次打开小程序会继续完成；也可以到「数据备份」重新导入。`,
        showCancel: false
      });
    }
    return r;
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

