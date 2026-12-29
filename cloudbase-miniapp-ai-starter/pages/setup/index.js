// 配置说明页：说明如何创建 config.js、填 appid/envId，以及如何判断当前模式
const { createPage } = require('../../utils/page');
const { storage } = require('../../utils/storage');
const clipboard = require('../../utils/clipboard');
const demoService = require('../../services/demo');
const demo = require('../../config/demo');
const L = require('./logic');

createPage({
  data: { vm: L.viewModel({ isDemo: true }) },

  onShow() {
    this.refresh();
  },

  refresh() {
    const vm = L.viewModel({ isDemo: getApp().globalData.demo, lang: demo.detectLang(), counts: demoService.countDemo(storage) });
    this.setData({ vm });
  },

  async onCopyName() {
    await clipboard.copy('config.example.js');
  },

  // 一键清除演示会话和示例图片，不动用户自己的数据
  onClearDemo() {
    const ui = this.data.vm.ui;
    const n = demoService.clearDemo(storage);
    this.$toast(n.sessions + n.images ? ui.clearDemoDone : ui.clearDemoNone, 'success');
    this.refresh();
  }
});
