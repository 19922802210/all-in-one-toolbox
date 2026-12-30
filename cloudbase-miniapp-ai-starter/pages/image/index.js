// AI 生图页：提示词 + 风格 + 尺寸 → 生成 → 画廊（预览/保存相册/复用/收藏/删除）
const { createPage } = require('../../utils/page');
const { storage } = require('../../utils/storage');
const ai = require('../../services/ai');
const { ERRORS } = require('../../services/ai-core');
const { t } = require('../../utils/i18n');
const L = require('./logic');
const orphans = require('../../utils/orphans');

const DEFAULT_RATIO = '1:1';

// 把 wx 的回调式接口包成 Promise。失败时 reject 出 {errMsg}
const call = (fn, opts) => new Promise((resolve, reject) => {
  fn(Object.assign({}, opts, { success: resolve, fail: (e) => reject(e || {}) }));
});

createPage({
  i18n: ['image', 'demoUi'],
  tabIndex: 2,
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
    latest: null, // 已生成但没能写入画廊的图片 {src, prompt}
    gallery: []
  },

  // 切换语言：重算风格名、画廊提示文案
  onLangChange() {
    this.setData({ styles: L.styleRows(this.data.styleKey) });
    if (this.data.state === 'ready') this.refreshGallery();
  },

  onLoad() {
    this.init();
  },

  onShow() {
    // 从图片预览回来：预览期间推迟删除的孤儿文件现在可以删了（R17）
    this._previewing = false;
    this.flushOrphans();
    if (this.data.state !== 'ready') return;
    this.refreshGallery(); // 导入备份、别处删除后回到本页要刷新
    this.takePendingPrompt();
  },

  // 生图请求无法中途取消：离开页面后结果仍会入库，只是不再刷新界面
  onUnload() {
    this._dead = true;
    this.dropShownOrphan();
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
      // 上一次超时的请求可能还在服务端生成：先确认，避免误重试重复扣额度
      if (this.lateTask) {
        const go = await this.$confirm({ title: t('image.lateTitle'), content: t('image.lateBody'), confirmText: t('image.lateGo') });
        if (!go) return;
      }
      const { ratio, styleKey } = this.data;
      this.setData({ generating: true, slow: false, genError: null, skeletonRatio: ratio });
      try {
        const r = await L.generate({
          ai,
          storage,
          removeFile: (p) => this.removeFile(p),
          prompt: L.composePrompt(v.text, styleKey),
          size: L.sizeFor(ratio),
          timeoutMs: this.imageTimeoutMs, // 仅测试注入，平时为 undefined，用 ai.image 的默认 150 秒
          onSlow: () => { if (!this._dead) this.setData({ slow: true }); }
        });
        if (this._dead) return;
        this.showResult(r, false);
      } catch (e) {
        if (this._dead) return;
        if (e && e.code === 'E_TIMEOUT') {
          // 只是不再等了，原请求可能仍在运行：明确告知，并在它迟到返回时自动入库
          this.setData({ genError: { text: t('image.timeoutHint'), retryable: false } });
          if (e.lateTask) this.watchLate(e.lateTask);
          return;
        }
        this.setData({ genError: { text: e && e.message ? (e.code ? t('common.withCode', { msg: e.message, code: e.code }) : e.message) : t('image.genFailed'), retryable: !e || e.retryable !== false } });
      } finally {
        if (!this._dead) this.setData({ generating: false, slow: false });
      }
    });
  },

  // 生成结果上屏：入库成功刷新画廊；入库失败仍显示图片并提示保存失败（late：是否为超时后迟到的结果）
  showResult(r, late) {
    if (!r.item) {
      const prev = this._shownOrphan;
      this.setData({ latest: { src: L.displaySrc(r), prompt: r.image.prompt || '' }, genError: null });
      this._shownOrphan = r.orphan || '';
      if (prev && prev !== this._shownOrphan) this.releaseOrphan(prev); // 上一张没入库的图已被替换下屏
      this.$toast(t('image.recordFailedShown', { msg: r.recordError.message }), 'error', 4000);
      return;
    }
    this.setData({ latest: null });
    this.dropShownOrphan();
    this.refreshGallery();
    if (late) this.setData({ genError: null });
    if (!r.saved.persisted) this.$toast(this.unsavedText(r.saved), 'warn', 4000);
    else this.$toast(late ? t('image.lateArrived') : t('image.done'), 'success');
  },

  // 等超时的原请求：迟到的图片照常入库；等不到就清掉标记，之后重试不再询问
  watchLate(task) {
    this.lateTask = task;
    task.then((r) => {
      if (this.lateTask === task) this.lateTask = null;
      if (r && !this._dead) this.showResult(r, true);
    });
  },

  onPreviewLatest() {
    const src = this.data.latest && this.data.latest.src;
    if (!src) return;
    this._previewing = true; // 预览关闭时页面 onShow 会清掉这个标记
    wx.previewImage({ urls: [src], current: src, fail: () => this.$toast(t('image.previewFailed'), 'error') });
  },

  // ---------- 没能写入画廊的本机文件（R17） ----------

  // 正在显示的那张没入库的图不再显示了：删掉它的本机文件
  dropShownOrphan() {
    const p = this._shownOrphan;
    this._shownOrphan = '';
    if (p) this.releaseOrphan(p);
  },

  // 预览打开期间不删，等预览关闭（onShow）后再删，避免预览里的图失效
  releaseOrphan(path) {
    if (this._previewing) {
      this._pendingOrphans = (this._pendingOrphans || []).concat(path);
      return;
    }
    orphans.release(storage, path, (p) => this.removeFile(p));
  },

  flushOrphans() {
    const list = this._pendingOrphans || [];
    this._pendingOrphans = [];
    list.forEach((p) => { if (p !== this._shownOrphan) this.releaseOrphan(p); });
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
      else this.$toast(res.message || t('chat.favFailed'), res.code === 'E_DUP' ? 'info' : 'error');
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
      if (plan === 'package') {
        // 包内图片不能直接存相册，getImageInfo 会给出临时路径
        try {
          path = (await call(wx.getImageInfo, { src: g.src })).path;
        } catch (e) {
          this.$toast(t('image.saveFailed'), 'error');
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
