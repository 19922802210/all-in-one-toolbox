// 文本去重 / 排序：按行处理
const { createPage } = require('../../../utils/page');
const { storage } = require('../../../utils/storage');
const tools = require('../logic');
const L = require('./logic');

createPage({
  data: {
    input: '',
    output: '',
    error: '',
    note: '',
    opts: { trim: true, removeEmpty: true, dedupe: true, ignoreCase: false, sort: 'none' },
    switches: [
      { key: 'trim', name: '去首尾空格' },
      { key: 'removeEmpty', name: '去空行' },
      { key: 'dedupe', name: '去重（保留首次出现）' },
      { key: 'ignoreCase', name: '去重忽略大小写' }
    ],
    sorts: [
      { key: 'none', name: '不排序' },
      { key: 'asc', name: '正序' },
      { key: 'desc', name: '倒序' }
    ]
  },

  onLoad() {
    storage.pushRecent(tools.recentEntry('textlines'));
  },

  onInput(e) {
    this.setData({ input: e.detail.value });
  },

  // 开关类选项
  onToggle(e) {
    const key = e.currentTarget.dataset.key;
    this.setData({ ['opts.' + key]: !this.data.opts[key] });
  },

  onPickSort(e) {
    this.setData({ 'opts.sort': e.currentTarget.dataset.key });
  },

  onRun() {
    const r = L.process(this.data.input, this.data.opts);
    if (!r.ok) {
      this.setData({ error: r.message, note: '', output: '' });
      return;
    }
    this.setData({ error: '', output: r.text, note: `处理前 ${r.before} 行，处理后 ${r.after} 行，去掉 ${r.removed} 行` });
  },

  onCopy() {
    if (!this.data.output) {
      this.$toast('还没有可复制的结果，请先点「开始处理」', 'warn');
      return undefined;
    }
    return this.$lock('copy', () => this.$copy(this.data.output, '已复制'));
  },

  onClear() {
    this.setData({ input: '', output: '', error: '', note: '' });
  }
});
