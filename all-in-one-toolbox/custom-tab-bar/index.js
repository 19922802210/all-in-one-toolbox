// 自定义 tabBar
const guard = require('../utils/guard');

Component({
  data: {
    selected: 0,
    theme: 'light',
    list: [
      { path: '/pages/home/index', text: '首页', icon: 'home' },
      { path: '/pages/chat/index', text: '对话', icon: 'chat' },
      { path: '/pages/image/index', text: '生图', icon: 'image' },
      { path: '/pages/tools/index', text: '工具箱', icon: 'toolbox' },
      { path: '/pages/mine/index', text: '我的', icon: 'user' }
    ]
  },
  lifetimes: {
    attached() {
      this.go = guard.throttle((url) => wx.switchTab({ url }), 200);
      const app = getApp();
      this.setData({ theme: app.globalData.theme });
      this.listener = (theme) => this.setData({ theme });
      app.themeListeners.push(this.listener);
    },
    detached() {
      const app = getApp();
      app.themeListeners = app.themeListeners.filter((fn) => fn !== this.listener);
    }
  },
  methods: {
    onTap(e) {
      this.go(e.currentTarget.dataset.path);
    }
  }
});
