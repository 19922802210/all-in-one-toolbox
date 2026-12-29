// 应用入口：初始化云开发（演示模式除外）、管理主题
const theme = require('./utils/theme');
const { storage } = require('./utils/storage');
const config = require('./utils/config');
const demoService = require('./services/demo');
const demoConfig = require('./config/demo');

App({
  globalData: {
    envId: config.getEnvId(), // 演示模式下为空串
    demo: config.isDemo(),
    version: '1.0.0',
    theme: 'light',
    pendingPrompt: null // {target:'chat'|'image', text}：首页/收藏写入，目标页 onShow 读取后清空
  },
  themeListeners: [],

  onLaunch() {
    // 演示模式不调用 wx.cloud.init
    if (!this.globalData.demo && wx.cloud) wx.cloud.init({ env: this.globalData.envId, traceUser: true });
    // 演示模式首次启动：预置示例会话和示例图片（已有数据时不会覆盖）
    if (this.globalData.demo) {
      try { demoService.seed(storage, demoConfig.detectLang()); } catch (e) { /* 预置失败不影响使用 */ }
    }
    this.refreshTheme();
    if (wx.onThemeChange) wx.onThemeChange(() => this.refreshTheme());
  },

  // 按设置重新计算主题并通知所有页面
  refreshTheme() {
    const next = theme.resolve(storage.getSettings().theme, theme.systemTheme());
    this.globalData.theme = next;
    this.themeListeners.forEach((fn) => fn(next));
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
