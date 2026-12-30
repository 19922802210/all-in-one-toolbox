// Base64：编码 / 解码
const { createPage } = require('../../../utils/page');
const { storage } = require('../../../utils/storage');
const tools = require('../logic');
const L = require('./logic');
const { t } = require('../../../utils/i18n');

createPage({
  i18n: ['tl', 'tool_base64'],
  navTitleKey: 'tools.base64.name',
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
      this.$toast(t('tool_base64.noResult'), 'warn');
      return;
    }
    this.setData({ input: this.data.output, output: '', note: '' });
  },

  onCopy() {
    if (!this.data.output) {
      this.$toast(t('tool_base64.copyEmpty'), 'warn');
      return undefined;
    }
    return this.$lock('copy', () => this.$copy(this.data.output, t('common.copied')));
  },

  onClear() {
    this.setData({ input: '', output: '', error: '', note: '' });
  }
});
