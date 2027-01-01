// 简洁版唯一页面：AI 对话 + 对话内画图 + 图片/文档附件（单会话，本机保存）
const { createPage } = require('../../utils/page');
const { storage } = require('../../utils/storage');
const i18n = require('../../utils/i18n');
const ai = require('../../services/ai');
const { IMAGE_MODEL } = require('../../services/ai-core');
const { getModel, resolveModel } = require('../../config/models');
const L = require('./logic');
const A = require('./attachments');
const imageStore = require('./image-store');
const documents = require('../../services/documents');
const imageCompress = require('../../utils/image-compress');

const DRAFT_NAME = 'chat';
const DRAFT_DELAY = 400;
const DEFAULT_RATIO = '1:1';
const MAX_INPUT = 4000;

createPage({
  i18n: ['common', 'settings', 'chat', 'attach', 'image', 'album'],
  data: {
    state: 'loading', // loading | empty | ready | error
    errorInfo: { code: '', message: '' },
    errorTitle: '',
    messages: [],
    generating: false,
    input: '',
    inputH: 48,
    canSend: false,
    focus: false,
    scrollTop: 0,
    model: 'hy4-flash',
    modelName: '',
    models: [],
    sheet: '', // '' | model | settings | image
    themePref: 'system',
    langPref: 'auto',
    themeOptions: [],
    langOptions: [],
    suggestions: [],
    emojiOpen: false,
    emojis: L.EMOJI,
    attachmentName: '',
    imgPrompt: '',
    imgMaxChars: L.MAX_PROMPT_CHARS,
    imgStyleKey: '',
    imgStyles: [],
    imgRatio: DEFAULT_RATIO,
    imgSizes: [],
    imgGenerating: false,
    imgSlow: false,
    imgError: null,
    imgErrorText: '',
    imgCanGenerate: false
  },

  onLoad() {
    this.attachment = null;
    this.regenImageId = '';
    this.list = [];
    this.scrollSeq = 0;
    imageStore.cleanup(wx, storage).catch(() => {});
    this.init();
  },

  onShow() {
    if (this.data.state === 'loading' || this.data.state === 'error') return;
    this.applySettings();
  },

  onUnload() {
    this._dead = true;
    if (this.task) this.task.stop(); // 页面卸载：停止消费流，已生成内容由生成流程保存
  },

  // 小程序进后台：只保存草稿，不打断正在进行的生成（含图片请求），回来后仍接着收结果
  onLeave() {
    this.flushDraft();
  },

  // 语言切换：重算 JS 里拼出来的文案，并按新语言重绘消息（错误文案等）
  onLangChange() {
    this.refreshDerived();
    if (!Array.isArray(this.list)) return; // createPage 在 onLoad 里先同步一次语言，此时列表还没读入
    this.renderMessages(this.data.generating ? this.streamingId() : '');
  },

  // ---------- 初始化 ----------

  init() {
    this.setData({ state: 'loading' });
    try {
      this.applySettings(true);
      const draft = storage.getDraft(DRAFT_NAME);
      const text = typeof draft === 'string' ? draft : '';
      this.list = storage.getMessages();
      this.setData({ input: text, canSend: L.canSend(text, false), inputH: this.estimateHeight(text) });
      this.renderMessages();
    } catch (e) {
      this.setData({ state: 'error', errorInfo: { code: 'E_LOAD', message: i18n.t('chat.loadFailed') }, errorTitle: i18n.t('chat.loadFailedTitle') });
    }
  },

  onReload() {
    this.init();
  },

  applySettings(force) {
    const s = storage.getSettings();
    const patch = { themePref: s.theme, langPref: s.lang };
    if (force || !this.data.model) patch.model = s.model;
    this.setData(patch);
    this.refreshDerived();
  },

  // 由模型、主题/语言偏好、画图选项推出展示用字段（语言切换后也要重算）
  refreshDerived() {
    const { model, imgStyleKey, imgRatio, imgPrompt, imgError, themePref, langPref, state, errorInfo } = this.data;
    const m = getModel(model);
    this.setData({
      modelName: m ? m.name : model,
      models: L.modelOptions(model),
      suggestions: L.suggestions(),
      themeOptions: L.themeOptions(themePref),
      langOptions: L.langOptions(langPref),
      imgStyles: L.styleRows(imgStyleKey),
      imgSizes: L.sizeRows(imgRatio),
      imgCanGenerate: !!String(imgPrompt || '').trim(),
      imgErrorText: imgError ? L.errorText(imgError) : '',
      attachmentName: this.attachmentLabel(),
      errorTitle: state === 'error' && errorInfo && errorInfo.code === 'E_LOAD' ? i18n.t('chat.loadFailedTitle') : this.data.errorTitle
    });
  },

  attachmentLabel() {
    const a = this.attachment;
    if (!a) return '';
    if (a.kind === 'image') return i18n.t('attach.imageReady');
    return i18n.t('attach.fileReady') + a.name;
  },

  renderMessages(streamingId) {
    const messages = L.decorateMessages(this.list || [], { streamingId: streamingId || '', regenImageId: this.regenImageId || '' });
    this.setData({ messages, state: messages.length ? 'ready' : 'empty', scrollTop: this.nextScroll() });
  },

  nextScroll() {
    this.scrollSeq += 1;
    return 1000000 + this.scrollSeq;
  },

  // ---------- 输入 ----------

  estimateHeight(text) {
    return L.inputHeight(String(text).split('\n').length);
  },

  setInput(text, focus) {
    this.setData({ input: text, canSend: L.canSend(text, this.data.generating), inputH: this.estimateHeight(text), focus: !!focus });
    this.scheduleDraft();
  },

  onInput(e) {
    const text = e.detail.value;
    this.setData({ input: text, canSend: L.canSend(text, this.data.generating) });
    this.scheduleDraft();
  },

  onLineChange(e) {
    this.setData({ inputH: L.inputHeight(e.detail.lineCount) });
  },

  onInputBlur() {
    this.setData({ focus: false });
  },

  scheduleDraft() {
    clearTimeout(this.draftTimer);
    this.draftTimer = setTimeout(() => this.flushDraft(), DRAFT_DELAY);
  },

  flushDraft() {
    clearTimeout(this.draftTimer);
    storage.setDraft(DRAFT_NAME, this.data.input);
  },

  onToggleEmoji() {
    this.setData({ emojiOpen: !this.data.emojiOpen, focus: false });
    if (wx.hideKeyboard) wx.hideKeyboard();
  },

  onPickEmoji(e) {
    const emoji = e.currentTarget.dataset.emoji;
    if (!this.data.emojis.includes(emoji)) return;
    const text = this.data.input + emoji;
    if (text.length > MAX_INPUT) { this.$toast(i18n.t('chat.emojiTooLong'), 'warn'); return; }
    this.setInput(text, false);
  },

  onSuggestion(e) {
    const chip = this.data.suggestions.find((c) => c.id === e.currentTarget.dataset.id);
    if (!chip) return;
    const cur = this.data.input;
    this.setInput(cur.trim() ? `${cur}\n${chip.text}` : chip.text, true);
  },

  // ---------- 附件 ----------

  onAttachment() {
    const items = [i18n.t('attach.photo'), i18n.t('attach.camera'), i18n.t('attach.file')];
    return new Promise((resolve) => {
      wx.showActionSheet({
        itemList: items,
        success: (r) => {
          if (r.tapIndex === 2) { this.chooseChatFile(); resolve(); return; }
          if (!wx.chooseMedia) { this.$toast(i18n.t('attach.unavailable'), 'warn'); resolve(); return; }
          wx.chooseMedia({
            count: 1,
            mediaType: ['image'],
            sourceType: [r.tapIndex === 1 ? 'camera' : 'album'],
            success: (res) => {
              const f = res.tempFiles && res.tempFiles[0];
              if (!f) { resolve(); return; }
              this.prepareImage(f).then(resolve, resolve);
            },
            fail: () => resolve()
          });
        },
        fail: () => resolve()
      });
    });
  },

  // 选中的图片：超过 2 MB 先自动压缩/缩放（拍照原图通常超过 2 MB），再检查格式并读出 base64
  async prepareImage(f) {
    const orig = f.tempFilePath || f.path || '';
    if (!orig) return;
    const res = await imageCompress.compressToLimit(wx, orig, f.size, A.MAX_IMAGE);
    if (res.size > A.MAX_IMAGE) { this.$toast(i18n.t('attach.imageLarge'), 'warn'); return; }
    const mime = A.imageMime(res.path) || (res.compressed ? 'image/jpeg' : A.imageMime(f.name || ''));
    if (!mime) { this.$toast(i18n.t('attach.imageFormat'), 'warn'); return; }
    const fs = wx.getFileSystemManager && wx.getFileSystemManager();
    if (!fs || !fs.readFile) { this.$toast(i18n.t('attach.readFailed'), 'error'); return; }
    await new Promise((resolve) => {
      fs.readFile({
        filePath: res.path,
        encoding: 'base64',
        success: (data) => {
          const b64 = data && data.data !== undefined ? data.data : data;
          this.attachment = { kind: 'image', name: A.baseName(orig), sourcePath: res.path, mime, data: 'data:' + mime + ';base64,' + b64 };
          this.setData({ attachmentName: this.attachmentLabel() });
          resolve();
        },
        fail: () => { this.$toast(i18n.t('attach.readFailed'), 'error'); resolve(); }
      });
    });
  },

  // 微信聊天文件选择器：只读取所选文件，不调用转发接口
  chooseChatFile() {
    if (!wx.chooseMessageFile) { this.$toast(i18n.t('attach.unavailable'), 'warn'); return; }
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      success: (res) => {
        const f = res.tempFiles && res.tempFiles[0];
        if (!f) return;
        if (documents.extOf(f.name)) { this.confirmParseDoc(f); return; }
        if (!A.isText(f.name)) {
          wx.showModal({ title: i18n.t('attach.fileTitle'), content: i18n.t('attach.fileUnsupported'), showCancel: false });
          return;
        }
        if (f.size > A.MAX_TEXT) { this.$toast(i18n.t('attach.textLarge'), 'warn'); return; }
        const fs = wx.getFileSystemManager && wx.getFileSystemManager();
        if (!fs || !fs.readFile) { this.$toast(i18n.t('attach.readFailed'), 'error'); return; }
        fs.readFile({
          filePath: f.path,
          encoding: 'utf8',
          success: (data) => {
            const text = String(data && data.data !== undefined ? data.data : data);
            if (text.indexOf('\ufffd') >= 0 || text.indexOf('\0') >= 0) { this.$toast(i18n.t('attach.encoding'), 'warn'); return; }
            if (A.utf8Length(text) > A.MAX_TEXT) { this.$toast(i18n.t('attach.textLarge'), 'warn'); return; }
            this.attachment = { kind: 'text', name: f.name, data: text };
            this.setData({ attachmentName: this.attachmentLabel() });
          },
          fail: () => this.$toast(i18n.t('attach.readFailed'), 'error')
        });
      },
      fail: () => {}
    });
  },

  // 文档（PDF/DOCX/XLSX）：确认后上传到用户自己的云开发环境解析，解析后删除云端副本
  confirmParseDoc(f) {
    return this.$lock('attach', async () => {
      const ok = await this.$confirm({ title: i18n.t('attach.docTitle'), content: i18n.t('attach.docConfirm'), confirmText: i18n.t('attach.docConfirmOk') });
      if (!ok) return;
      try {
        this.$loading(true, i18n.t('attach.parsing'));
        const text = await documents.parse(wx, f);
        if (A.utf8Length(text) > A.MAX_TEXT) { this.$toast(i18n.t('attach.docTooLarge'), 'warn', 3500); return; }
        this.attachment = { kind: 'text', name: f.name, data: text };
        this.setData({ attachmentName: this.attachmentLabel() });
      } catch (e) {
        this.$toast(i18n.t(e && e.code === 'E_DOC_DEPLOY' ? 'attach.docDeployFailed' : 'attach.docFailed'), 'error', 4000);
      } finally {
        this.$loading(false);
      }
    });
  },

  onRemoveAttachment() {
    this.attachment = null;
    this.setData({ attachmentName: '' });
  },

  // ---------- 发送与生成 ----------

  onSend() {
    const text = this.data.input;
    if (!L.canSend(text, this.data.generating)) return undefined; // 空内容或正在生成：忽略
    if (this.data.imgGenerating) { this.$toast(i18n.t('chat.imageBusy'), 'warn'); return undefined; }
    // 对话里直接说「画一张… / 生成图片…」：没有附件时直接调生图模型，把图片发回对话
    if (!this.attachment && L.detectDrawIntent(text)) return this.onSendDrawIntent(text);
    return this.$lock('send', async () => {
      const attachment = this.attachment;
      if (attachment && attachment.kind === 'image' && !A.supportsImage(this.data.model)) {
        this.$toast(i18n.t('attach.imageModel'), 'warn');
        return;
      }
      const composed = A.compose(text.trim(), attachment);
      let imagePath = '';
      if (attachment && attachment.kind === 'image') {
        try {
          imagePath = await imageStore.save(wx, attachment.sourcePath, attachment.mime);
        } catch (e) {
          this.$toast(i18n.t('attach.imageSaveFailed'), 'error');
          return;
        }
      }
      const userMsg = L.createMessage('user', composed.stored, imagePath ? { imagePath, hasImage: true } : undefined);
      this.onRemoveAttachment();
      this.setInput('', false);
      clearTimeout(this.draftTimer);
      storage.setDraft(DRAFT_NAME, '');
      await this.generate(this.list, userMsg, composed.content);
    });
  },

  // 对话中说要画图：先存用户消息，再调混元生图并把图片作为一条图片消息追加到对话
  onSendDrawIntent(text) {
    return this.$lock('image', async () => {
      const prompt = L.composePrompt(L.clampPrompt(String(text).trim()), this.data.imgStyleKey);
      const size = L.sizeFor(this.data.imgRatio);
      const userMsg = L.createMessage('user', String(text).trim());
      this.onRemoveAttachment();
      this.setInput('', false);
      clearTimeout(this.draftTimer);
      storage.setDraft(DRAFT_NAME, '');
      const withUser = this.persist(this.list.concat(userMsg));
      if (!withUser) return;
      this.list = withUser;
      this.renderMessages();
      this.setData({ imgGenerating: true, imgSlow: false, imgError: null, imgErrorText: '' });
      try {
        const r = await L.generateImage({
          ai,
          prompt,
          size,
          save: (url) => imageStore.saveGenerated(wx, url),
          timeoutMs: this.imageTimeoutMs,
          slowMs: this.imageSlowMs,
          onSlow: () => { if (!this._dead) this.setData({ imgSlow: true }); }
        });
        if (this._dead) {
          if (r.saved && r.saved.path) imageStore.cleanup(wx, storage, [r.saved.path]).catch(() => {});
          return;
        }
        const msg = L.createMessage('assistant', prompt, {
          kind: 'image',
          prompt,
          size,
          model: IMAGE_MODEL,
          imagePath: r.saved.persisted ? r.saved.path : '',
          imageUrl: r.saved.persisted ? '' : (r.saved.remoteUrl || r.image.url)
        });
        const saved = this.persist(this.list.concat(msg));
        if (!saved) {
          if (r.saved && r.saved.path) await imageStore.cleanup(wx, storage, [r.saved.path]);
          this.$toast(L.errorText({ code: 'E_STORAGE', message: '' }), 'error', 3500);
          return;
        }
        this.list = saved;
        this.renderMessages();
        if (r.saved.persisted) this.$toast(i18n.t('image.success'), 'success');
        else this.$toast(i18n.t('image.savedRemoteWarn'), 'warn', 4000);
      } catch (err) {
        if (this._dead) return;
        const info = L.plainError(err);
        const failMsg = L.createMessage('assistant', L.errorText(info), { error: info, model: IMAGE_MODEL });
        const saved = this.persist(this.list.concat(failMsg));
        if (saved) { this.list = saved; this.renderMessages(); }
        this.$toast(L.errorText(info), 'error', 3500);
      } finally {
        if (!this._dead) this.setData({ imgGenerating: false, imgSlow: false });
      }
    });
  },

  // 重新生成/重试：只对最后一条助手回复开放
  onRegen(e) {
    if (this.data.generating) return undefined;
    if (this.data.imgGenerating) { this.$toast(i18n.t('chat.imageBusy'), 'warn'); return undefined; }
    const id = e.currentTarget.dataset.id;
    const r = L.trimForRegenerate(this.list, id);
    if (!r || id !== this.streamingId()) return undefined; // 只有最后一条助手回复能重新生成
    if (A.hasImageMarker(r.userMsg.content)) { this.$toast(i18n.t('attach.imageRetry'), 'warn'); return undefined; }
    return this.$lock('send', async () => {
      await this.generate(r.history, r.userMsg);
    });
  },

  generate(history, userMsg, userContent) {
    const p = this.runGenerate(history, userMsg, userContent);
    this.genPromise = p;
    return p;
  },

  async runGenerate(history, userMsg, userContent) {
    const placeholder = L.createMessage('assistant', '', { model: this.data.model });
    const base = history.concat(userMsg, placeholder);
    const idx = base.length - 1;
    this.list = base;
    this.setData({ generating: true, canSend: false });
    this.renderMessages(placeholder.id);
    if (!this.persist(history.concat(userMsg))) {
      if (userMsg.imagePath) await imageStore.cleanup(wx, storage, [userMsg.imagePath]);
      this.list = history;
      this.setData({ generating: false, canSend: L.canSend(this.data.input, false) });
      this.renderMessages();
      return;
    }

    // 已下线的模型换回默认模型并提示
    const picked = resolveModel(this.data.model);
    if (picked.replaced) this.notifyReplaced(this.data.model, picked.model);
    const session = L.generateReply({
      ai,
      model: picked.model,
      systemPrompt: i18n.t('chat.systemPrompt'),
      history,
      userText: userMsg.content,
      userContent,
      rounds: L.ROUNDS,
      idleMs: this.streamIdleMs, // 默认 30 秒；测试里可调小
      onText: (delta, full) => {
        this.list = L.replaceMessage(this.list, placeholder.id, { content: full });
        if (!this._dead) this.setData({ ['messages[' + idx + '].content']: full, scrollTop: this.nextScroll() });
      },
      onDegrade: () => {
        this.list = L.replaceMessage(this.list, placeholder.id, { degraded: true });
        if (!this._dead) this.setData({ ['messages[' + idx + '].degraded']: true });
      },
      onModelReplaced: (from, to) => this.notifyReplaced(from, to)
    });
    this.task = session;
    const patch = await session.result;
    this.task = null;

    const final = L.replaceMessage(base, placeholder.id, patch);
    const saved = this.persist(final);
    if (this._dead) return;
    this.list = saved || final;
    this.setData({ generating: false, canSend: L.canSend(this.data.input, false) });
    this.renderMessages();
  },

  // 模型被换成默认模型：更新设置并提示（同一次只提示一次）
  notifyReplaced(from, to) {
    if (this.replacedNoted === from) return;
    this.replacedNoted = from;
    const fromName = (getModel(from) || {}).name || from;
    const toName = (getModel(to) || {}).name || to;
    this.$toast(i18n.t('chat.modelReplaced', { from: fromName, to: toName }), 'warn', 3500);
    this.applyModel(to);
  },

  // 保存当前对话；返回实际保存的界面消息数组，失败返回 null
  persist(list) {
    const { list: kept, dropped, trimmed } = L.trimMessages(list);
    const res = storage.saveMessages(kept.map(L.toStored));
    if (!res.ok) {
      if (!this._dead) this.$toast(res.code === 'E_STORAGE' ? i18n.t('chat.storageFull') : (res.message || i18n.t('common.saveFailed')), 'error', 3500);
      return null;
    }
    let finalList = kept;
    if (res.trimmed) finalList = kept.slice(Math.max(0, kept.length - res.data.length));
    if (trimmed || res.trimmed) {
      const removed = dropped.concat(kept.slice(0, kept.length - finalList.length));
      const paths = removed.map((m) => m && m.imagePath).filter(Boolean);
      if (paths.length) imageStore.cleanup(wx, storage, paths).catch(() => {});
      if (!this._dead) this.$toast(i18n.t('chat.trimmed'), 'info');
    }
    return finalList;
  },

  onStop() {
    if (this.task) this.task.stop();
  },

  // ---------- 消息操作 ----------

  findMessage(id) {
    return this.list.find((m) => m.id === id);
  },

  streamingId() {
    const last = this.list[this.list.length - 1];
    return last ? last.id : '';
  },

  onCopy(e) {
    const m = this.findMessage(e.currentTarget.dataset.id);
    if (!m) return;
    const text = m.role === 'user' ? L.stripMarker(m.content) : m.content;
    this.$copy(text, i18n.t('common.copied'));
  },

  async onLongPress(e) {
    const m = this.findMessage(e.currentTarget.dataset.id);
    if (!m) return;
    const items = m.kind === 'image'
      ? [
        { key: 'save', text: i18n.t('chat.saveAlbum'), icon: 'download' },
        { key: 'reuse', text: i18n.t('chat.reusePrompt'), icon: 'refresh' },
        { key: 'delete', text: i18n.t('common.delete'), icon: 'trash', danger: true }
      ]
      : [
        { key: 'copy', text: i18n.t('common.copy'), icon: 'copy' },
        { key: 'delete', text: i18n.t('common.delete'), icon: 'trash', danger: true }
      ];
    const key = await this.$menu({ title: i18n.t('chat.menuTitle'), items });
    if (key === 'copy') this.onCopy(e);
    else if (key === 'save') await this.saveImageToAlbum(m);
    else if (key === 'reuse') this.onReusePrompt(e);
    else if (key === 'delete') await this.deleteMessage(m);
  },

  onDeleteMessage(e) {
    return this.deleteMessage(this.findMessage(e.currentTarget.dataset.id));
  },

  deleteMessage(m) {
    if (!m) return undefined;
    if (this.data.generating) {
      this.$toast(i18n.t('chat.stopFirst'), 'warn');
      return undefined;
    }
    if (this.data.imgGenerating) {
      this.$toast(i18n.t('chat.imageBusy'), 'warn');
      return undefined;
    }
    return this.$lock('delete', async () => {
      const ok = await this.$confirm({
        title: i18n.t('chat.deleteTitle'),
        content: i18n.t(m.kind === 'image' ? 'chat.deleteImageContent' : 'chat.deleteContent'),
        confirmText: i18n.t('common.delete'),
        danger: true
      });
      if (!ok) return;
      const next = L.removeMessage(this.list, m.id);
      const saved = this.persist(next);
      if (!saved) return;
      this.list = saved;
      let cleanupOk = true;
      if (m.imagePath) {
        const cleanup = await imageStore.cleanup(wx, storage, [m.imagePath]);
        cleanupOk = !cleanup.failed.length && cleanup.saved;
      }
      this.renderMessages();
      if (!cleanupOk) this.$toast(i18n.t('chat.cleanupWarn'), 'warn', 3500);
      else this.$toast(i18n.t('common.deleted'), 'success');
    });
  },

  // ---------- 图片：预览、保存到相册 ----------

  async onTapImage(e) {
    const m = this.findMessage(e.currentTarget.dataset.id);
    if (!m) return;
    const src = m.imagePath || m.imageUrl;
    if (!src) { this.$toast(i18n.t('chat.imageMissing'), 'warn'); return; }
    if (wx.previewImage) wx.previewImage({ current: src, urls: [src], fail: () => this.$toast(i18n.t('chat.previewFailed'), 'warn') });
    await this.saveImageToAlbum(m);
  },

  onSaveImage(e) {
    return this.saveImageToAlbum(this.findMessage(e.currentTarget.dataset.id));
  },

  saveImageToAlbum(m) {
    if (!m) return Promise.resolve();
    return this.$lock('album', async () => {
      let path = m.imagePath || '';
      if (!path && m.imageUrl) {
        // 远程图（本机保存失败时留下的临时地址）：先下载再存相册
        try {
          const res = await new Promise((resolve, reject) => wx.downloadFile({ url: m.imageUrl, success: resolve, fail: reject }));
          if (!res || res.statusCode !== 200 || !res.tempFilePath) throw { errMsg: 'download status' };
          path = res.tempFilePath;
        } catch (e) {
          const info = L.downloadFailText(e && e.errMsg, m.imageUrl);
          this.$toast(i18n.t(info.key, info.params), 'error', 5000);
          return;
        }
      }
      if (!path) { this.$toast(i18n.t('album.noFile'), 'warn'); return; }
      try {
        await new Promise((resolve, reject) => wx.saveImageToPhotosAlbum({ filePath: path, success: resolve, fail: reject }));
        this.$toast(i18n.t('album.saved'), 'success');
      } catch (e) {
        const msg = (e && e.errMsg) || '';
        if (L.isUserCancel(msg)) return;
        if (L.isAuthDenied(msg)) {
          const go = await this.$confirm({ title: i18n.t('album.needTitle'), content: i18n.t('album.needContent'), confirmText: i18n.t('album.goSettings') });
          if (go && wx.openSetting) wx.openSetting({});
          return;
        }
        this.$toast(i18n.t('album.failed'), 'error');
      }
    });
  },

  // ---------- 画图对话框 ----------

  onOpenImage() {
    this.setData({
      sheet: 'image',
      imgError: null,
      imgErrorText: '',
      imgSlow: false,
      imgStyles: L.styleRows(this.data.imgStyleKey),
      imgSizes: L.sizeRows(this.data.imgRatio),
      imgCanGenerate: !!String(this.data.imgPrompt || '').trim()
    });
  },

  onImgInput(e) {
    const value = L.clampPrompt(e.detail.value);
    this.setData({ imgPrompt: value, imgCanGenerate: !!value.trim() });
  },

  onImgPickStyle(e) {
    const key = L.toggleStyle(this.data.imgStyleKey, e.currentTarget.dataset.key);
    this.setData({ imgStyleKey: key, imgStyles: L.styleRows(key) });
  },

  onImgPickSize(e) {
    const ratio = e.currentTarget.dataset.ratio;
    this.setData({ imgRatio: ratio, imgSizes: L.sizeRows(ratio) });
  },

  onImgGenerate() {
    return this.$lock('image', async () => {
      const v = L.validatePrompt(this.data.imgPrompt);
      if (!v.ok) { this.$toast(i18n.t(v.key, v.n ? { n: v.n } : null), 'warn'); return; }
      if (this.data.generating) { this.$toast(i18n.t('chat.stopFirst'), 'warn'); return; }
      const prompt = L.composePrompt(v.text, this.data.imgStyleKey);
      const size = L.sizeFor(this.data.imgRatio);
      this.setData({ imgGenerating: true, imgSlow: false, imgError: null, imgErrorText: '' });
      try {
        const r = await L.generateImage({
          ai,
          prompt,
          size,
          save: (url) => imageStore.saveGenerated(wx, url),
          timeoutMs: this.imageTimeoutMs, // 默认 150 秒；测试里可调小
          slowMs: this.imageSlowMs, // 默认 90 秒；测试里可调小
          onSlow: () => { if (!this._dead) this.setData({ imgSlow: true }); }
        });
        if (this._dead) {
          if (r.saved && r.saved.path) imageStore.cleanup(wx, storage, [r.saved.path]).catch(() => {});
          return;
        }
        const msg = L.createMessage('assistant', prompt, {
          kind: 'image',
          prompt,
          size,
          model: IMAGE_MODEL,
          imagePath: r.saved.persisted ? r.saved.path : '',
          imageUrl: r.saved.persisted ? '' : (r.saved.remoteUrl || r.image.url)
        });
        const saved = this.persist(this.list.concat(msg));
        if (!saved) {
          if (r.saved && r.saved.path) await imageStore.cleanup(wx, storage, [r.saved.path]);
          this.setData({ imgError: { code: 'E_STORAGE', message: '' }, imgErrorText: L.errorText({ code: 'E_STORAGE', message: '' }) });
          return;
        }
        this.list = saved;
        this.setData({ sheet: '', imgPrompt: '', imgCanGenerate: false });
        this.renderMessages();
        if (r.saved.persisted) this.$toast(i18n.t('image.success'), 'success');
        else this.$toast(i18n.t('image.savedRemoteWarn'), 'warn', 4000);
      } catch (e) {
        if (this._dead) return;
        const info = L.plainError(e);
        this.setData({ imgError: info, imgErrorText: L.errorText(info) });
      } finally {
        if (!this._dead) this.setData({ imgGenerating: false, imgSlow: false });
      }
    });
  },

  // 重新生成图片消息（只对最后一条图片消息开放）
  onRegenImage(e) {
    if (this.data.generating) return undefined;
    const m = this.findMessage(e.currentTarget.dataset.id);
    if (!m || m.kind !== 'image' || m.id !== this.streamingId()) return undefined;
    return this.$lock('image', async () => {
      const prompt = m.prompt || m.content;
      const size = m.size || L.sizeFor(DEFAULT_RATIO);
      this.regenImageId = m.id;
      this.renderMessages();
      try {
        const r = await L.generateImage({
          ai,
          prompt,
          size,
          save: (url) => imageStore.saveGenerated(wx, url),
          timeoutMs: this.imageTimeoutMs,
          slowMs: this.imageSlowMs
        });
        if (this._dead) {
          if (r.saved && r.saved.path) imageStore.cleanup(wx, storage, [r.saved.path]).catch(() => {});
          return;
        }
        const oldPath = m.imagePath;
        const next = L.replaceMessage(this.list, m.id, {
          imagePath: r.saved.persisted ? r.saved.path : '',
          imageUrl: r.saved.persisted ? '' : (r.saved.remoteUrl || r.image.url),
          prompt,
          size,
          ts: Date.now()
        });
        const saved = this.persist(next);
        if (!saved) {
          if (r.saved && r.saved.path) await imageStore.cleanup(wx, storage, [r.saved.path]);
          this.regenImageId = '';
          this.renderMessages();
          return;
        }
        this.list = saved;
        if (oldPath && oldPath !== r.saved.path) await imageStore.cleanup(wx, storage, [oldPath]);
        this.regenImageId = '';
        this.renderMessages();
        if (r.saved.persisted) this.$toast(i18n.t('image.regenSuccess'), 'success');
        else this.$toast(i18n.t('image.savedRemoteWarn'), 'warn', 4000);
      } catch (err) {
        this.regenImageId = '';
        if (!this._dead) {
          this.renderMessages();
          this.$toast(L.errorText(L.plainError(err)), 'error', 3500);
        }
      }
    });
  },

  // 复用提示词：放回画图输入框并打开对话框；已含风格词，清空风格选择避免重复拼接
  onReusePrompt(e) {
    const m = this.findMessage(e.currentTarget.dataset.id);
    if (!m || m.kind !== 'image') return;
    const prompt = L.clampPrompt(m.prompt || m.content || '');
    this.setData({
      sheet: 'image',
      imgPrompt: prompt,
      imgCanGenerate: !!prompt.trim(),
      imgStyleKey: '',
      imgStyles: L.styleRows(''),
      imgError: null,
      imgErrorText: ''
    });
    this.$toast(i18n.t('image.reused'), 'success');
  },

  // ---------- 新对话 ----------

  onNewChat() {
    if (this.data.generating) { this.$toast(i18n.t('chat.stopFirst'), 'warn'); return undefined; }
    if (this.data.imgGenerating) { this.$toast(i18n.t('chat.imageBusy'), 'warn'); return undefined; }
    const hadMessages = this.list.length > 0;
    if (!hadMessages && !this.data.input) { this.$toast(i18n.t('chat.alreadyEmpty'), 'info'); return undefined; }
    return this.$lock('newChat', async () => {
      if (hadMessages) {
        const ok = await this.$confirm({ title: i18n.t('chat.newChatTitle'), content: i18n.t('chat.newChatContent'), confirmText: i18n.t('chat.newChatConfirm'), danger: true });
        if (!ok) return;
      }
      const paths = this.list.map((m) => m.imagePath).filter(Boolean);
      const res = storage.clearChat();
      if (!res.ok) { this.$toast(i18n.t('common.deleteFailed'), 'error'); return; }
      this.list = [];
      clearTimeout(this.draftTimer);
      storage.setDraft(DRAFT_NAME, '');
      this.onRemoveAttachment();
      this.regenImageId = '';
      this.setData({ input: '', canSend: false, inputH: 48, emojiOpen: false, sheet: '' });
      this.renderMessages();
      let cleanupOk = true;
      if (paths.length) {
        const cleanup = await imageStore.cleanup(wx, storage, paths);
        cleanupOk = !cleanup.failed.length && cleanup.saved;
      }
      if (!cleanupOk) this.$toast(i18n.t('chat.cleanupWarn'), 'warn', 3500);
      else if (hadMessages) this.$toast(i18n.t('chat.cleared'), 'success');
    });
  },

  // ---------- 模型选择 ----------

  onOpenModel() {
    this.setData({ sheet: 'model', models: L.modelOptions(this.data.model) });
  },

  onPickModel(e) {
    const { id, disabled } = e.currentTarget.dataset;
    if (disabled) {
      this.$toast(i18n.t('chat.modelRetiredToast'), 'warn');
      return;
    }
    this.applyModel(id);
    this.setData({ sheet: '' });
  },

  saveSettings(patch) {
    const res = storage.patchSettings(patch);
    if (!res.ok && !this._dead) this.$toast(res.message || i18n.t('common.saveFailed'), 'error');
    return res;
  },

  applyModel(id) {
    this.saveSettings({ model: id });
    this.setData({ model: id });
    this.refreshDerived();
  },

  // ---------- 设置（主题 / 语言）----------

  onOpenSettings() {
    this.applySettings();
    this.setData({ sheet: 'settings' });
  },

  onCloseSheet() {
    this.setData({ sheet: '' });
  },

  onPickTheme(e) {
    const value = e.currentTarget.dataset.value;
    const res = getApp().setTheme(value);
    if (res && res.ok === false) { this.$toast(i18n.t('common.saveFailed'), 'error'); return; }
    this.setData({ themePref: value, themeOptions: L.themeOptions(value) });
  },

  onPickLang(e) {
    const value = e.currentTarget.dataset.value;
    this.setData({ langPref: value });
    const res = getApp().setLanguage(value);
    if (!res.ok) {
      this.setData({ langPref: storage.getSettings().lang });
      this.$toast(i18n.t('common.saveFailed'), 'error');
      return;
    }
    this.refreshDerived();
  },

  // ---------- Markdown 组件事件 ----------

  onCopyCode(e) {
    if (e && e.detail && e.detail.ok === false) this.$toast(i18n.t('common.copyFailed'), 'error');
    else this.$toast(i18n.t('common.copied'), 'success', 1200);
  },

  onTapLink(e) {
    if (e && e.detail && e.detail.ok === false) this.$toast(i18n.t('common.copyFailed'), 'error');
    else this.$toast(i18n.t('chat.linkCopied'), 'info');
  },

  noop() {}
});
