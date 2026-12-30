// 应用入口：初始化云开发（演示模式除外）、管理主题
const theme = require('./utils/theme');
const { storage } = require('./utils/storage');
const config = require('./utils/config');
const demoService = require('./services/demo');
const i18n = require('./utils/i18n');
const backup = require('./utils/backup');
const orphans = require('./utils/orphans');

App({
  globalData: {
    envId: config.getEnvId(), // 演示模式下为空串
    demo: config.isDemo(),
    configStatus: config.getStatus(), // {demo, reason, source}：配置说明页解释为什么是演示模式
    version: '0.1.0',
    theme: 'light',
    pendingPrompt: null // {target:'chat'|'image', text}：首页/收藏写入，目标页 onShow 读取后清空
  },
  themeListeners: [],
  langListeners: [], // 页面和组件注册，切换语言时统一通知

  onLaunch() {
    // 上次导入备份如果在提交途中被打断，先凭暂存补完，否则下面读到的设置可能是半套数据
    const recovered = this.recoverImport();
    // 先确定界面语言（设置里的偏好，默认跟随系统），后面的文案都依赖它
    i18n.setLang(storage.getSettings().lang);
    this.reportRecover(recovered);
    // 上次写入画廊失败、没来得及删的本机图片文件（R17）。导入补完失败时画廊可能不完整，先不清理
    if (!recovered || recovered.action !== 'resume-failed') this.sweepOrphans();
    // 演示模式不调用 wx.cloud.init
    if (!this.globalData.demo && wx.cloud) wx.cloud.init({ env: this.globalData.envId, traceUser: true });
    // 演示模式首次启动：预置示例会话和示例图片（已有数据时不会覆盖）
    if (this.globalData.demo) {
      try { demoService.seed(storage, i18n.getLang()); } catch (e) { /* 预置失败不影响使用 */ }
    }
    this.refreshTheme();
    if (wx.onThemeChange) wx.onThemeChange(() => this.refreshTheme());
  },

  // 处理被中断的导入，见 utils/backup.js。出错不影响启动
  recoverImport() {
    try {
      return backup.recoverImport(storage);
    } catch (e) {
      return { action: 'error' };
    }
  },

  // 只删孤儿清单里、且不在画廊里的文件；出错不影响启动
  sweepOrphans() {
    try {
      return orphans.sweep(storage, (filePath) => {
        wx.getFileSystemManager().removeSavedFile({ filePath, fail() {} });
      });
    } catch (e) {
      return { removed: 0, kept: 0, error: true };
    }
  },

  // 语言确定后再提示，文案才是对的语言
  reportRecover(r) {
    if (!r) return;
    if (r.action === 'resumed' && wx.showToast) {
      wx.showToast({ title: i18n.t('backupCheck.recoverDone'), icon: 'none', duration: 3000 });
    } else if (r.action === 'resume-failed' && wx.showModal) {
      wx.showModal({
        title: i18n.t('backupCheck.recoverFailTitle'),
        content: i18n.t('backupCheck.recoverFailBody', { n: r.failed.length }),
        confirmText: i18n.t('common.ok'),
        showCancel: false
      });
    }
  },

  // 按设置重新计算主题并通知所有页面
  refreshTheme() {
    const next = theme.resolve(storage.getSettings().theme, theme.systemTheme());
    this.globalData.theme = next;
    this.themeListeners.forEach((fn) => fn(next));
    return next;
  },

  // 按设置重新计算语言并通知所有页面、组件和 tabBar（导入备份后也要调用）
  refreshLang() {
    i18n.setLang(storage.getSettings().lang);
    this.langListeners.slice().forEach((fn) => fn(i18n.getLang()));
    return i18n.getLang();
  },

  // pref: 'auto' | 'zh' | 'en'，保存后立即生效
  setLang(pref) {
    const res = storage.patchSettings({ lang: i18n.normalizePref(pref) });
    this.refreshLang();
    return res;
  },

  // pref: 'system' | 'light' | 'dark'
  setTheme(pref) {
    const res = storage.patchSettings({ theme: pref });
    const next = this.refreshTheme();
    theme.apply(next);
    return res;
  }
});
