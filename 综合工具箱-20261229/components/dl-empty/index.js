// 空状态
Component({
  properties: {
    icon: { type: String, value: 'inbox' },
    title: { type: String, value: '这里还是空的' },
    desc: { type: String, value: '' },
    actionText: { type: String, value: '' },
    theme: { type: String, value: 'light' }
  },
  methods: {
    onAction() {
      this.triggerEvent('action');
    }
  }
});
