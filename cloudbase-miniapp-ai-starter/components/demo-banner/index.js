// 演示模式提示条：仅演示模式显示，点击进入配置说明页。文案集中在 config/demo.js
const demo = require('../../config/demo');

Component({
  properties: {
    theme: { type: String, value: 'light' }
  },
  data: { show: false, text: '', action: '' },
  lifetimes: {
    attached() {
      const app = getApp();
      const isDemo = !!(app && app.globalData && app.globalData.demo);
      const ui = demo.ui(demo.detectLang());
      this.setData({ show: isDemo, text: ui.bannerText, action: ui.bannerAction });
    }
  },
  methods: {
    onTap() {
      wx.navigateTo({ url: '/pages/setup/index' });
    }
  }
});
