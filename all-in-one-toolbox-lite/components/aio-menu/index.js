// 底部操作菜单
Component({
  properties: {
    title: { type: String, value: '' },
    items: { type: Array, value: [] },
    cancelText: { type: String, value: '' },
    theme: { type: String, value: 'light' }
  },
  data: { visible: false },
  lifetimes: {
    detached() { this.finish(null); }
  },
  methods: {
    open({ title = '', items = [], theme = 'light', cancelText = '' } = {}) {
      this.finish(null);
      this.setData({ visible: true, title, items, theme, cancelText });
      return new Promise((resolve) => { this.resolver = resolve; });
    },
    finish(key) {
      const resolve = this.resolver;
      this.resolver = null;
      if (resolve) resolve(key);
    },
    onSelect(e) {
      const item = this.data.items[e.currentTarget.dataset.index];
      if (!item || item.disabled) return;
      this.setData({ visible: false });
      this.triggerEvent('select', { key: item.key });
      this.finish(item.key);
    },
    onClose() {
      this.setData({ visible: false });
      this.triggerEvent('close');
      this.finish(null);
    },
    noop() {}
  }
});
