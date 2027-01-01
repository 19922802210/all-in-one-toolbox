// 字数统计：输入即统计
const { createPage } = require('../../../utils/page');
const { storage } = require('../../../utils/storage');
const { t } = require('../../../utils/i18n');
const tools = require('../logic');
const L = require('./logic');

createPage({
  i18n: ['tl', 'tool_wordcount'],
  navTitleKey: 'toolsCfg.wordcount.name',
  data: { input: '', rows: [], empty: true },

  // 切换语言：统计行的标签重新取词
  onLangChange() {
    this.setData({ rows: L.rows(L.count(this.data.input)) });
  },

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
      this.$toast(t('tool_wordcount.copyEmpty'), 'warn');
      return undefined;
    }
    return this.$lock('copy', () => this.$copy(L.toText(L.count(this.data.input)), t('tool_wordcount.copied')));
  },

  onClear() {
    this.setData({ input: '', rows: L.rows(L.count('')), empty: true });
  }
});
