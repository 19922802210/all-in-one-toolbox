// Markdown 渲染
const markdown = require('../../utils/markdown');
const clipboard = require('../../utils/clipboard');
const i18n = require('../../utils/i18n');

const labelsFor = (lang) => ({
  codeFallback: i18n.t('common.codeFallback', null, lang),
  copyCode: i18n.t('common.copyCode', null, lang),
  generating: i18n.t('common.generating', null, lang)
});

Component({
  properties: {
    content: { type: String, value: '' },
    streaming: { type: Boolean, value: false },
    theme: { type: String, value: 'light' },
    lang: { type: String, value: 'zh' }
  },
  data: { blocks: [], labels: labelsFor('zh') },
  lifetimes: {
    attached() {
      this.setData({ labels: labelsFor(this.data.lang) });
    }
  },
  observers: {
    'content, streaming': function (content, streaming) {
      this.setData({ blocks: markdown.parse(content, { streaming }) });
    },
    lang(lang) {
      this.setData({ labels: labelsFor(lang) });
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
