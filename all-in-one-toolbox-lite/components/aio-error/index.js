// 错误状态
Component({
  properties: {
    icon: { type: String, value: 'alert' },
    title: { type: String, value: '出错了' },
    code: { type: String, value: '' },
    codePrefix: { type: String, value: '' },
    desc: { type: String, value: '' },
    retryText: { type: String, value: '重试' },
    showRetry: { type: Boolean, value: true },
    theme: { type: String, value: 'light' }
  },
  methods: {
    onRetry() {
      this.triggerEvent('retry');
    }
  }
});
