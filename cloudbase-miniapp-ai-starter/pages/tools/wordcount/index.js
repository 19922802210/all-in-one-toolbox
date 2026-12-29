// 字数统计：输入即统计
const { createPage } = require('../../../utils/page');
const { storage } = require('../../../utils/storage');
const tools = require('../logic');
const L = require('./logic');

createPage({
  data: { input: '', rows: L.rows(L.count('')), empty: true },

  onLoad() {
    storage.pushRecent(tools.recentEntry('wordcount'));
  },

  onInput(e) {
    const input = e.detail.value;
    this.setData({ input, rows: L.rows(L.count(input)), empty: !input });
  },

  // 复制统计摘要；没有内容时提示
  onCopy() {
    if (!this.data.input) {
      this.$toast('请先输入要统计的文字', 'warn');
      return undefined;
    }
    return this.$lock('copy', () => this.$copy(L.toText(L.count(this.data.input)), '已复制统计结果'));
  },

  onClear() {
    this.setData({ input: '', rows: L.rows(L.count('')), empty: true });
  }
});
