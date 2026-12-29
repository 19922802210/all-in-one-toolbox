// 我的页：入口列表与主题快捷切换
const { createPage } = require('../../utils/page');
const { storage } = require('../../utils/storage');
const L = require('./logic');

createPage({
  tabIndex: 4,
  data: {
    entries: L.ENTRIES,
    themes: L.themeRows('system'),
    version: ''
  },

  onShow() {
    this.setData({ themes: L.themeRows(storage.getSettings().theme), version: getApp().globalData.version });
  },

  onOpenEntry(e) {
    this.$go(e.currentTarget.dataset.path);
  },

  // 主题快捷切换：与设置页同一个 app.setTheme
  onPickTheme(e) {
    const key = e.currentTarget.dataset.key;
    const res = getApp().setTheme(key);
    if (res && res.ok === false) return this.$toast(res.message || '保存失败', 'error');
    this.setData({ themes: L.themeRows(key) });
  }
});
