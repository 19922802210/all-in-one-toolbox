// 应用入口：初始化云开发、管理主题
const theme = require('./utils/theme');
const { storage } = require('./utils/storage');

const ENV_ID = 'dinglaoban-toolbox-d9c9jaf1c6ffc'; // 环境 ID 只在此处出现

App({
  globalData: {
    envId: ENV_ID,
    version: '1.0.0',
    theme: 'light',
    pendingPrompt: null // {target:'chat'|'image', text}：首页/收藏写入，目标页 onShow 读取后清空
  },
  themeListeners: [],

  onLaunch() {
    if (wx.cloud) wx.cloud.init({ env: ENV_ID, traceUser: true });
    this.refreshTheme();
    // 系统切换深浅色：除了通知页面，还要立即改导航栏和窗口背景，不等下次 onShow
    if (wx.onThemeChange) wx.onThemeChange(() => theme.apply(this.refreshTheme()));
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
