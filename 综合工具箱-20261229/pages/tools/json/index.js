// JSON 格式化 / 压缩 / 校验
const { createPage } = require('../../../utils/page');
const { storage } = require('../../../utils/storage');
const tools = require('../logic');
const L = require('./logic');

createPage({
  data: {
    input: '',
    output: '',
    indent: 2,
    error: '',
    note: ''
  },

  onLoad() {
    storage.pushRecent(tools.recentEntry('json'));
  },

  onInput(e) {
    this.setData({ input: e.detail.value });
  },

  // 缩进：2、4 或 'tab'
  onPickIndent(e) {
    const n = e.currentTarget.dataset.n;
    this.setData({ indent: n === 'tab' ? 'tab' : Number(n) });
  },

  // 统一执行：mode 为 format / minify / check
  run(mode) {
    const r = L.run(this.data.input, mode, this.data.indent);
    if (!r.ok) {
      this.setData({ error: r.message, note: '', output: '' });
      return;
    }
    this.setData({ error: '', note: r.message, output: r.text });
  },

  onFormat() { this.run('format'); },
  onMinify() { this.run('minify'); },
  onCheck() { this.run('check'); },

  // 把结果放回输入框，方便连续处理
  onUseOutput() {
    if (!this.data.output) {
      this.$toast('还没有可用的结果', 'warn');
      return;
    }
    this.setData({ input: this.data.output });
  },

  onCopy() {
    if (!this.data.output) {
      this.$toast('还没有可复制的结果，请先格式化或压缩', 'warn');
      return undefined;
    }
    return this.$lock('copy', () => this.$copy(this.data.output, '已复制'));
  },

  onClear() {
    this.setData({ input: '', output: '', error: '', note: '' });
  }
});
