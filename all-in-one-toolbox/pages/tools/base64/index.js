// Base64：编码 / 解码
const { createPage } = require('../../../utils/page');
const { storage } = require('../../../utils/storage');
const tools = require('../logic');
const L = require('./logic');

createPage({
  data: {
    input: '',
    output: '',
    error: '',
    note: '' // 解码结果说明（字节数、是否按十六进制显示）
  },

  onLoad() {
    storage.pushRecent(tools.recentEntry('base64'));
  },

  onInput(e) {
    this.setData({ input: e.detail.value });
  },

  // 执行：action 为 encode / encodeUrl / decode
  run(action) {
    const r = L.run(this.data.input, action);
    if (!r.ok) {
      this.setData({ error: r.message, output: '', note: '' });
      return;
    }
    this.setData({ error: '', output: r.text, note: r.note || '' });
  },

  onEncode() { this.run('encode'); },
  onEncodeUrl() { this.run('encodeUrl'); },
  onDecode() { this.run('decode'); },

  // 把结果放回输入框，方便反向验证
  onUseOutput() {
    if (!this.data.output) {
      this.$toast('还没有可用的结果', 'warn');
      return;
    }
    this.setData({ input: this.data.output, output: '', note: '' });
  },

  onCopy() {
    if (!this.data.output) {
      this.$toast('还没有可复制的结果，请先编码或解码', 'warn');
      return undefined;
    }
    return this.$lock('copy', () => this.$copy(this.data.output, '已复制'));
  },

  onClear() {
    this.setData({ input: '', output: '', error: '', note: '' });
  }
});
