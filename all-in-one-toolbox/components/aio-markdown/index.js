// Markdown 渲染
const markdown = require('../../utils/markdown');
const clipboard = require('../../utils/clipboard');
const { i18nBehavior } = require('../../utils/i18n-behavior');

Component({
  behaviors: [i18nBehavior([])],
  properties: {
    content: { type: String, value: '' },
    streaming: { type: Boolean, value: false },
    theme: { type: String, value: 'light' }
  },
  data: { blocks: [] },
  observers: {
    'content, streaming': function (content, streaming) {
      this.setData({ blocks: markdown.parse(content, { streaming }) });
    }
  },
  methods: {
    onCopyCode(e) {
      const block = this.data.blocks[e.currentTarget.dataset.index];
      if (!block) return;
      return clipboard.copy(block.text).then((ok) => {
        this.triggerEvent('copycode', { code: block.text, lang: block.lang, ok });
      });
    },
    onTapLink(e) {
      const { url, text } = e.currentTarget.dataset;
      if (!url) return;
      // 小程序打不开外链，复制给用户
      return clipboard.copy(url).then((ok) => {
        this.triggerEvent('taplink', { url, text, ok });
      });
    }
  }
});
