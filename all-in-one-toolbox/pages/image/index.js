// AI 生图页：提示词 + 风格 + 尺寸 → 生成 → 画廊（预览/保存相册/复用/收藏/删除）
const { createPage } = require('../../utils/page');
const { storage } = require('../../utils/storage');
const ai = require('../../services/ai');
const { ERRORS } = require('../../services/ai-core');
const { t } = require('../../utils/i18n');
const L = require('./logic');

const DEFAULT_RATIO = '1:1';

// 把 wx 的回调式接口包成 Promise。失败时 reject 出 {errMsg}
const call = (fn, opts) => new Promise((resolve, reject) => {
  fn(Object.assign({}, opts, { success: resolve, fail: (e) => reject(e || {}) }));
});

createPage({
  tabIndex: 2,
  i18n: ['image'],
  data: {
    state: 'loading', // loading | ready | error（error 用于基础库太旧或读取失败）
    errorInfo: { code: '', message: '' },
    prompt: '',
    canGenerate: false,
    maxChars: L.MAX_PROMPT_CHARS,
    styleKey: '',
    styles: L.styleRows(''),
    ratio: DEFAULT_RATIO,
    sizes: L.sizeRows(DEFAULT_RATIO),
    generating: false,
    slow: false,
    genError: null, // {text, retryable}
    skeletonRatio: DEFAULT_RATIO,
    unsaved: null, // 已生成但没能存进画廊的图（见 L.unsavedCard）
    gallery: []
  },

  // 切换语言：重算风格名、尺寸、画廊提示文案，错误状态重新取词
  onLangChange() {
    this.setData({ styles: L.styleRows(this.data.styleKey), sizes: L.sizeRows(this.data.ratio) });
    if (this.data.state === 'ready') this.refreshGallery();
    else if (this.data.state === 'error') this.init();
  },

  onLoad() {
    this.init();
  },

  onShow() {
    if (this.data.state !== 'ready') return;
    this.refreshGallery(); // 导入备份、别处删除后回到本页要刷新
    this.takePendingPrompt();
  },

  // 生图请求无法中途取消：离开页面后结果仍会入库，只是不再刷新界面
  onUnload() {
    this._dead = true;
  },

  // ---------- 初始化 ----------

  init() {
    this.setData({ state: 'loading' });
    try {
      const support = ai.support();
      if (!support.image) {
        this.setData({ state: 'error', errorInfo: { code: 'E_SDK_MISSING', message: support.reason || ERRORS.E_SDK_MISSING[0] } });
        return;
      }
      this.setData({ state: 'ready', gallery: L.decorateGallery(storage.listGallery()) });
      this.takePendingPrompt();
    } catch (e) {
      this.setData({ state: 'error', errorInfo: { code: 'E_LOAD', message: t('image.loadFailed') } });
    }
  },

  onReload() {
    this.init();
  },

  refreshGallery() {
    this.setData({ gallery: L.decorateGallery(storage.listGallery()) });
  },

  // 首页/收藏带来的提示词放进输入框
  takePendingPrompt() {
    const app = getApp();
    const p = app.globalData.pendingPrompt;
    if (!p || p.target !== 'image') return;
    app.globalData.pendingPrompt = null;
    this.setPrompt(String(p.text || ''));
  },

  setPrompt(text) {
    const value = L.clampPrompt(text);
    this.setData({ prompt: value, canGenerate: !!value.trim() });
  },

  // ---------- 输入区 ----------

  onInput(e) {
    this.setPrompt(e.detail.value);
  },

  onClearPrompt() {
    this.setPrompt('');
  },

  onSizeHelp() {
    wx.showModal({ title: t('image.sizeHelpTitle'), content: t('image.sizeHelpBody'), showCancel: false });
  },

  onPickStyle(e) {
    const styleKey = L.toggleStyle(this.data.styleKey, e.currentTarget.dataset.key);
    this.setData({ styleKey, styles: L.styleRows(styleKey) });
  },

  onPickSize(e) {
    const ratio = e.currentTarget.dataset.ratio;
    this.setData({ ratio, sizes: L.sizeRows(ratio) });
  },

  // ---------- 生成（失败后点同一个按钮即重试） ----------

  onGenerate() {
    return this.$lock('generate', async () => {
      const v = L.validatePrompt(this.data.prompt);
      if (!v.ok) { this.$toast(v.message, 'warn'); return; }
      // 上一次超时的请求可能还在服务端生成：再发一次会再扣一次额度，先让用户确认
      if (this._lateAt && Date.now() - this._lateAt < L.LATE_CONFIRM_MS) {
        const go = await this.$confirm({ title: t('image.lateTitle'), content: t('image.lateBody'), confirmText: t('image.lateGo') });
        if (!go) return;
      }
      const { ratio, styleKey } = this.data;
      const prompt = L.composePrompt(v.text, styleKey);
      const size = L.sizeFor(ratio);
      this.setData({ generating: true, slow: false, genError: null, skeletonRatio: ratio });
      try {
        const r = await L.generate({
          ai,
          storage,
          removeFile: (p) => this.removeFile(p),
          prompt,
          size,
          timeoutMs: this.imageTimeoutMs, // 默认 150 秒；测试里可调小
          lateWaitMs: this.imageLateWaitMs, // 超时后继续等晚到结果，默认 10 分钟
          onSlow: () => { if (!this._dead) this.setData({ slow: true }); },
          onLate: (late) => this.onLateResult(late, prompt, size)
        });
        if (this._dead) return;
        this.showResult(r, prompt, size);
      } catch (e) {
        if (e && e.code === 'E_IMAGE_TIMEOUT') this._lateAt = Date.now();
        if (this._dead) return;
        const msg = e && e.message ? (e.code ? t('common.withCode', { msg: e.message, code: e.code }) : e.message) : t('image.genFailed');
        this.setData({ genError: { text: msg, retryable: !e || e.retryable !== false } });
      } finally {
        if (!this._dead) this.setData({ generating: false, slow: false });
      }
    });
  },

  // 生成结果：入库成功刷新画廊；入库失败仍把图展示出来，并提示先存相册
  showResult(r, prompt, size) {
    if (!r.stored) {
      this.setData({ unsaved: L.unsavedCard(r, prompt, size) });
      this.$toast(t('image.unsavedToast'), 'warn', 4000);
      return;
    }
    this.setData({ unsaved: null });
    this.refreshGallery();
    if (r.saved.persisted) this.$toast(t('image.done'), 'success');
    else this.$toast(this.unsavedText(r.saved), 'warn', 4000);
  },

  // 超时那次请求的结果晚到了（或确定拿不到了）
  onLateResult(late, prompt, size) {
    this._lateAt = 0;
    if (!late || this._dead) return;
    if (!this.data.generating) this.setData({ genError: null });
    if (!late.stored) {
      this.setData({ unsaved: L.unsavedCard(late, prompt, size) });
      this.$toast(t('image.lateDoneUnsaved'), 'warn', 4000);
      return;
    }
    this.refreshGallery();
    this.$toast(t('image.lateDoneStored'), 'success', 3000);
  },

  onPreviewUnsaved() {
    const u = this.data.unsaved;
    if (!u) return;
    wx.previewImage({ urls: [u.src], current: u.src, fail: () => this.$toast(t('image.previewFailed'), 'error') });
  },

  onSaveUnsaved() {
    const u = this.data.unsaved;
    return u ? this.saveToAlbum(u) : undefined;
  },

  onCloseUnsaved() {
    this.setData({ unsaved: null });
  },

  // 图片没存进本机时的说明
  unsavedText(saved) {
    if (saved.reason === 'domain') return t('image.unsavedDomain', { host: saved.host || t('image.unsavedHostFallback') });
    if (saved.reason === 'quota') return t('image.unsavedQuota');
    return t('image.unsavedOther');
  },

  // ---------- 画廊 ----------

  findItem(id) {
    return this.data.gallery.find((g) => g.id === id);
  },

  onTapItem(e) {
    const g = this.findItem(e.currentTarget.dataset.id);
    if (!g) return;
    if (!g.usable) { this.$toast(t('image.unusable', { notice: g.notice }), 'info'); return; }
    wx.previewImage({ urls: [g.src], current: g.src, fail: () => this.$toast(t('image.previewFailed'), 'error') });
  },

  // 点「更多」和长按都打开同一个菜单
  onItemMore(e) {
    return this.openItemMenu(e.currentTarget.dataset.id);
  },

  onLongPressItem(e) {
    return this.openItemMenu(e.currentTarget.dataset.id);
  },

  async openItemMenu(id) {
    const g = this.findItem(id);
    if (!g) return;
    const fav = this.findFav(g.prompt);
    const key = await this.$menu({ title: t('image.menuTitle'), items: L.menuItems(g, !!fav) });
    if (key === 'reuse') this.reuse(g);
    else if (key === 'copy') this.$copy(g.prompt, t('image.promptCopied'));
    else if (key === 'fav') await this.addFavorite(g);
    else if (key === 'unfav') await this.removeFavorite(fav);
    else if (key === 'save') await this.saveToAlbum(g);
    else if (key === 'delete') await this.removeItem(g);
  },

  findFav(prompt) {
    return storage.listFavs('image-prompt').find((f) => String(f.content).trim() === String(prompt).trim());
  },

  reuse(g) {
    // 已含风格词的完整提示词放回输入框，风格选择清空，避免重复拼接
    this.setPrompt(g.prompt);
    this.setData({ styleKey: '', styles: L.styleRows('') });
    this.$toast(t('image.putInInput'), 'success');
  },

  addFavorite(g) {
    return this.$lock('fav', async () => {
      const res = storage.addFav(L.favPayload(g));
      if (res.ok) this.$toast(t('image.favDone'), 'success');
      else this.$toast(res.message || t('image.favFailed'), res.code === 'E_DUP' ? 'info' : 'error');
    });
  },

  removeFavorite(fav) {
    return this.$lock('fav', async () => {
      if (!fav) return;
      const res = storage.removeFav(fav.id);
      this.$toast(res.ok ? t('image.favRemoved') : res.message || t('common.opFailed'), res.ok ? 'success' : 'error');
    });
  },

  // 删除记录，并删除本机图片文件
  removeItem(g) {
    return this.$lock('delete', async () => {
      const yes = await this.$confirm({ title: t('image.deleteTitle'), content: t('image.deleteBody'), confirmText: t('common.delete'), danger: true });
      if (!yes) return;
      const res = storage.removeGallery(g.id);
      if (!res.ok) { this.$toast(res.message || t('common.deleteFailed'), 'error'); return; }
      const file = L.savedFilePath(res.data);
      if (file) this.removeFile(file);
      this.refreshGallery();
      this.$toast(t('common.deleted'), 'success');
    });
  },

  removeFile(filePath) {
    try {
      wx.getFileSystemManager().removeSavedFile({ filePath, fail() {} });
    } catch (e) { /* 文件已不存在时忽略 */ }
  },

  // ---------- 保存到相册 ----------

  saveToAlbum(g) {
    return this.$lock('save', async () => {
      const plan = L.albumPlan(g);
      if (plan === 'unavailable') { this.$toast(t('image.noFile'), 'warn'); return; }
      let path = g.src;
      if (plan === 'download') {
        // 远程图：先下载成临时文件才能存相册
        try {
          const res = await call(wx.downloadFile, { url: g.src });
          if (res.statusCode !== 200) throw { errMsg: 'download status ' + res.statusCode };
          path = res.tempFilePath;
        } catch (e) {
          this.$toast(L.downloadFailText(e && e.errMsg, g.src), 'error', 5000);
          return;
        }
      }
      try {
        await call(wx.saveImageToPhotosAlbum, { filePath: path });
        this.$toast(t('image.savedAlbum'), 'success');
      } catch (e) {
        const msg = e && e.errMsg;
        if (L.isUserCancel(msg)) return;
        if (L.isAuthDenied(msg)) {
          const go = await this.$confirm({ title: t('image.permTitle'), content: t('image.permBody'), confirmText: t('image.goSettings') });
          if (go) wx.openSetting({});
          return;
        }
        this.$toast(t('image.saveFailed'), 'error');
      }
    });
  }
});
