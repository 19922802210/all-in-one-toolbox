// 页面混入：主题、tabBar、提示、菜单、防重复点击
const theme = require('./theme');
const guard = require('./guard');
const clipboard = require('./clipboard');

const TAB_PATHS = ['/pages/home/index', '/pages/chat/index', '/pages/image/index', '/pages/tools/index', '/pages/mine/index'];

function createPage(options) {
  const own = {
    onLoad: options.onLoad,
    onShow: options.onShow,
    onUnload: options.onUnload
  };
  const page = Object.assign({}, options);
  page.data = Object.assign({ theme: 'light', themeClass: 'theme-light', locks: {} }, options.data);

  page.$syncTheme = function () {
    const app = getApp();
    const t = app.globalData.theme;
    this.setData({ theme: t, themeClass: 'theme-' + t });
    return t;
  };

  page.onLoad = function (query) {
    this._locker = guard.createLocker((key, on) => this.setData({ ['locks.' + key]: on }));
    this._go = guard.throttle((url) => {
      const path = url.split('?')[0];
      if (TAB_PATHS.includes(path)) wx.switchTab({ url: path });
      else wx.navigateTo({ url });
    }, 200);
    this._themeListener = () => this.$syncTheme();
    getApp().themeListeners.push(this._themeListener);
    // 小程序进后台：让页面停掉生成并保存
    this._hideListener = () => { if (this.onLeave) this.onLeave(); };
    if (wx.onAppHide) wx.onAppHide(this._hideListener);
    this.$syncTheme();
    if (own.onLoad) own.onLoad.call(this, query);
  };

  page.onShow = function () {
    getApp().refreshTheme();
    const t = this.$syncTheme();
    theme.apply(t);
    if (options.tabIndex !== undefined && this.getTabBar) {
      const bar = this.getTabBar();
      if (bar) bar.setData({ selected: options.tabIndex, theme: t });
    }
    if (own.onShow) own.onShow.call(this);
  };

  page.onUnload = function () {
    const app = getApp();
    app.themeListeners = app.themeListeners.filter((fn) => fn !== this._themeListener);
    if (wx.offAppHide) wx.offAppHide(this._hideListener);
    if (this.onLeave) this.onLeave();
    if (own.onUnload) own.onUnload.call(this);
  };

  page.$toast = function (text, type = 'info', duration = 2000) {
    const el = this.selectComponent('#aio-toast');
    if (el) el.show({ text, type, duration, theme: this.data.theme });
    else wx.showToast({ title: text, icon: 'none', duration });
  };
  page.$loading = function (show, text = '') {
    const el = this.selectComponent('#aio-loading');
    if (!el) return;
    if (show) el.open(text);
    else el.close();
  };
  page.$menu = function ({ title, items }) {
    const el = this.selectComponent('#aio-menu');
    return el ? el.open({ title, items, theme: this.data.theme }) : Promise.resolve(null);
  };
  page.$confirm = function ({ title = '请确认', content = '', confirmText = '确定', danger = false } = {}) {
    return new Promise((resolve) => {
      wx.showModal({
        title, content,
        confirmText: String(confirmText).slice(0, 4), // 超过 4 个字接口会失败
        confirmColor: danger ? '#E5484D' : '#E8650B',
        success: (res) => resolve(!!res.confirm),
        fail: () => resolve(false)
      });
    });
  };
  page.$copy = function (text, okText) {
    return clipboard.copy(text).then((done) => {
      if (!done) this.$toast('复制失败', 'error');
      else if (okText) this.$toast(okText, 'success');
      return done;
    });
  };
  page.$lock = function (key, asyncFn) {
    return this._locker(key, asyncFn);
  };
  page.$go = function (url) {
    this._go(url);
  };
  page.$fail = function (error, fallback = '操作失败') {
    const e = error || {};
    const text = e.name === 'AiError' ? `${e.message}（${e.code}）` : e.message && e.code ? `${e.message}（${e.code}）` : fallback;
    this.$toast(text, 'error', 3500);
  };

  Page(page);
  return page;
}

module.exports = { createPage };
