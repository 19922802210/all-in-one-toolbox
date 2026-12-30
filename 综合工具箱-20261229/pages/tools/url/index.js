// URL 编解码：编码 / 解码
const { createPage } = require('../../../utils/page');
const { storage } = require('../../../utils/storage');
const tools = require('../logic');
const L = require('./logic');

createPage({
  data: {
    input: '',
    output: '',
    error: '',
    mode: 'component', // 仅 URL 页使用：component 分量模式 / full 整串模式
    plusSpace: true, // 解码时把 + 当空格（表单和查询串的写法），与网页版一致
    modes: [
      { id: 'component', name: '参数值（全部转义）' },
      { id: 'full', name: '整条网址（保留 : / ? & =）' }
    ]
  },

  onLoad() {
    storage.pushRecent(tools.recentEntry('url'));
  },

  onInput(e) {
    this.setData({ input: e.detail.value });
  },

  onPickMode(e) {
    this.setData({ mode: e.currentTarget.dataset.id });
  },

  onTogglePlus() {
    this.setData({ plusSpace: !this.data.plusSpace });
  },

  // 执行：action 为 encode / decode
  run(action) {
    const r = L.run(this.data.input, action, this.data.mode, { plusSpace: this.data.plusSpace });
    if (!r.ok) {
      this.setData({ error: r.message, output: '' });
      return;
    }
    this.setData({ error: '', output: r.text });
  },

  onEncode() { this.run('encode'); },
  onDecode() { this.run('decode'); },

  // 把结果放回输入框，方便反向验证
  onUseOutput() {
    if (!this.data.output) {
      this.$toast('还没有可用的结果', 'warn');
      return;
    }
    this.setData({ input: this.data.output, output: '' });
  },

  onCopy() {
    if (!this.data.output) {
      this.$toast('还没有可复制的结果，请先编码或解码', 'warn');
      return undefined;
    }
    return this.$lock('copy', () => this.$copy(this.data.output, '已复制'));
  },

  onClear() {
    this.setData({ input: '', output: '', error: '' });
  }
});
