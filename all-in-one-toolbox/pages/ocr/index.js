// 拍照识字：拍照或从相册选图，调用多模态模型识别文字
const { createPage } = require('../../utils/page');
const i18n = require('../../utils/i18n');
const ai = require('../../services/ai');
const vision = require('../../services/vision');
const album = require('../../utils/album');

createPage({
  i18n: ['ocr'],
  data: {
    state: 'idle', // idle | busy | done | error
    imagePath: '',
    result: '',
    errorText: ''
  },

  onPickCamera() {
    return this.pick('camera');
  },

  onPickAlbum() {
    return this.pick('album');
  },

  pick(sourceType) {
    return this.$lock('pick', async () => {
      const t = i18n.dict(['ocr']);
      let file;
      try {
        file = await vision.pickImage(wx, sourceType);
      } catch (e) {
        if (e && e.code === 'E_CANCEL') return;
        if (e && e.code === 'E_UNSUPPORTED') { this.$toast(t.unavailable, 'warn'); return; }
        this.$toast(t.pickFailed, 'error');
        return;
      }
      this.setData({ imagePath: file.path });
      return this.recognize(file.path);
    });
  },

  // 识别一张已选好的图片（失败后重试也走这里）
  async recognize(path) {
    const t = i18n.dict(['ocr']);
    const support = ai.support();
    if (!support.text) {
      this.setData({ state: 'error', errorText: t.noEnv });
      return;
    }
    this.setData({ state: 'busy', result: '', errorText: '' });
    try {
      const dataUrl = await vision.readDataUrl(wx, path);
      const text = await vision.ask(ai, { dataUrl, prompt: vision.ocrPrompt(i18n.getLang()) });
      this.setData({ state: 'done', result: text });
    } catch (e) {
      const code = e && e.code;
      let msg = t.failed;
      if (code === 'E_IMAGE_LARGE') msg = t.imageLarge;
      else if (code === 'E_IMAGE_FORMAT') msg = t.imageFormat;
      else if (code === 'E_READ') msg = t.readFailed;
      else if (e && e.message) msg = i18n.t('common.withCode', { msg: e.message, code: e.code || '' });
      this.setData({ state: 'error', errorText: msg });
    }
  },

  onRetry() {
    if (this.data.imagePath) return this.recognize(this.data.imagePath);
    this.onRetake();
    return undefined;
  },

  onRetake() {
    this.setData({ state: 'idle', imagePath: '', result: '', errorText: '' });
  },

  onResultInput(e) {
    this.setData({ result: e.detail.value });
  },

  onCopy() {
    const t = i18n.dict(['ocr']);
    if (!this.data.result) { this.$toast(t.copyEmpty, 'warn'); return; }
    this.$copy(this.data.result, t.copied);
  },

  async onPreviewImage() {
    const t = i18n.dict(['ocr']);
    const path = this.data.imagePath;
    if (!path) return;
    wx.previewImage({ current: path, urls: [path], fail: () => this.$toast(t.previewFailed, 'warn') });
    const saved = await album.save(wx, path);
    if (saved.ok) this.$toast(i18n.t('common.savedAlbum'), 'success');
    else if (saved.reason === 'denied') this.$toast(i18n.t('common.albumDenied'), 'warn', 3000);
  }
});
