// AI 对话页：多会话、流式回复、模型/提示词/参数设置
const { createPage } = require('../../utils/page');
const { storage } = require('../../utils/storage');
const ai = require('../../services/ai');
const { getModel, resolveModel } = require('../../config/models');
const { PROMPT_PRESETS, CHIPS } = require('../../config/chat-presets');
const L = require('./logic');
const A = require('./attachments');
const imageStore = require('./image-store');
const album = require('../../utils/album');
const i18n = require('../../utils/i18n');
const documents = require('../../services/documents');
const imageCompress = require('../../utils/image-compress');

const DRAFT_NAME = 'chat';
const DRAFT_DELAY = 400;

createPage({
  tabIndex: 1,
  i18n: ['chat'],
  data: {
    state: 'loading', // loading | empty | ready | error
    errorInfo: { code: '', message: '' },
    sessions: [],
    currentId: '',
    title: '新对话',
    messages: [],
    generating: false,
    input: '',
    inputH: 48,
    canSend: false,
    focus: false,
    scrollTop: 0,
    drawer: false,
    sheet: '', // '' | model | settings
    model: 'hy4-flash',
    modelName: '混元 4 Flash',
    models: [],
    promptId: 'general',
    prompts: [],
    promptPreview: '',
    customPrompts: [],
    customFull: false,
    newPromptName: '',
    newPromptText: '',
    rounds: 6,
    tempInt: 7,
    tempText: '0.7',
    chips: CHIPS,
    emojiOpen: false,
    emojis: ['😀', '😄', '😊', '🙂', '😍', '🥰', '😎', '🤔', '😂', '😭', '😅', '😴', '👍', '👏', '🙏', '💪', '❤️', '🎉', '✨', '🌹', '☀️', '🔥', '✅', '💡'],
    attachmentName: '',
    drawMode: false,
    drawSlow: false,
    attachmentText: {}
  },

  onLoad() {
    this.attachment = null;
    imageStore.cleanup(wx, storage).catch(() => {});
    this.setData({ attachmentText: i18n.dict(['chat']).att });
    this.list = []; // 当前会话消息（存储格式），界面用的是 decorate 后的副本
    this.scrollSeq = 0;
    this.init();
  },

  onLangChange() {
    this.setData({ attachmentText: i18n.dict(['chat']).att });
    this.syncDerived();
    if (!Array.isArray(this.list)) return;
    if (this.data.state !== 'loading' && this.data.state !== 'error') this.renderMessages(this.data.generating ? this.streamingId() : '');
  },

  onShow() {
    if (this.data.state === 'loading' || this.data.state === 'error') return;
    this.applySettings();
    this.syncSession();
    this.takePendingPrompt();
  },

  // 设置页清空了对话、或备份导入覆盖了数据：当前会话可能已不存在或内容已变，回到本页时对齐存储
  syncSession() {
    const id = this.data.currentId;
    const sessions = storage.listSessions();
    if (!id) {
      this.refreshSessions();
      return;
    }
    if (!sessions.some((s) => s.id === id)) {
      if (this.task) this.task.stop(); // 生成流程保存时会发现会话不存在，不会再写回
      this.loadSession(sessions.length ? sessions[0].id : '');
      return;
    }
    if (this.data.generating) {
      this.refreshSessions();
      return;
    }
    const stored = storage.getMessages(id);
    const same = stored.length === this.list.length && stored.every((m, i) => m.id === this.list[i].id && m.content === this.list[i].content);
    if (same) this.refreshSessions();
    else this.loadSession(id);
  },

  onUnload() {
    this._dead = true;
    if (this.task) this.task.stop(); // 页面卸载：停止消费流，已生成内容由生成流程保存
  },

  // 小程序进后台：只保存草稿，不打断正在进行的生成（含图片请求），回来后仍接着收结果
  onLeave() {
    this.flushDraft();
  },

  // ---------- 初始化 ----------

  init() {
    this.setData({ state: 'loading' });
    try {
      this.applySettings(true);
      const sessions = storage.listSessions();
      const draft = storage.getDraft(DRAFT_NAME);
      const text = typeof draft === 'string' ? draft : '';
      this.setData({ input: text, canSend: L.canSend(text, false), inputH: this.estimateHeight(text), sessions: L.sessionRows(sessions, '') });
      if (sessions.length) this.loadSession(sessions[0].id);
      else this.renderMessages();
      this.takePendingPrompt();
    } catch (e) {
      this.setData({ state: 'error', errorInfo: { code: 'E_LOAD', message: i18n.t('chat.loadFailed') } });
    }
  },

  onReload() {
    this.init();
  },

  // 读设置：参数、自定义提示词；没有当前会话时模型和提示词也跟随设置
  applySettings(force) {
    const s = storage.getSettings();
    const patch = {
      customPrompts: s.customPrompts,
      customFull: s.customPrompts.length >= L.MAX_CUSTOM_PROMPTS,
      rounds: L.clampRounds(s.rounds),
      tempInt: Math.round(L.clampTemperature(s.temperature) * 10),
      tempText: L.clampTemperature(s.temperature).toFixed(1)
    };
    if (force || !this.data.currentId) {
      patch.model = s.model;
      patch.promptId = L.resolvePromptId(s.promptId, s.customPrompts);
    }
    this.setData(patch);
    this.syncDerived();
  },

  // 由模型 id、提示词 id 推出展示用字段
  syncDerived() {
    const { model, promptId, customPrompts } = this.data;
    const m = getModel(model);
    this.setData({
      modelName: m ? m.name : model,
      prompts: L.promptList(customPrompts, L.resolvePromptId(promptId, customPrompts)),
      promptPreview: L.systemPromptText(promptId, customPrompts)
    });
  },

  // 首页/收藏带来的文本放进输入框
  takePendingPrompt() {
    const app = getApp();
    const p = app.globalData.pendingPrompt;
    if (!p || p.target !== 'chat') return;
    app.globalData.pendingPrompt = null;
    this.setInput(String(p.text || ''), true);
  },

  // ---------- 会话 ----------

  loadSession(id) {
    const session = storage.listSessions().find((s) => s.id === id);
    if (!session) {
      this.list = [];
      this.setData({ currentId: '' });
      this.applySettings(true);
      this.renderMessages();
      return;
    }
    this.list = storage.getMessages(id);
    const customPrompts = this.data.customPrompts;
    this.setData({
      currentId: id,
      title: session.title,
      model: session.model,
      promptId: L.resolvePromptId(session.promptId, customPrompts)
    });
    this.syncDerived();
    this.renderMessages();
  },

  refreshSessions() {
    this.setData({ sessions: L.sessionRows(storage.listSessions(), this.data.currentId) });
  },

  // 按 this.list 重绘消息区
  renderMessages(streamingId) {
    const messages = L.decorateMessages(this.list, { streamingId, isFav: (m) => storage.isFav(L.favType(m), m.content) });
    this.setData({
      messages,
      state: messages.length ? 'ready' : 'empty',
      scrollTop: this.nextScroll()
    });
    this.refreshSessions();
  },

  nextScroll() {
    this.scrollSeq += 1;
    return 1000000 + this.scrollSeq;
  },

  // 停掉当前生成并等它保存完（切会话、删会话前调用）
  async stopAndWait() {
    if (this.task) this.task.stop();
    if (this.genPromise) await this.genPromise.catch(() => {});
  },

  onOpenDrawer() {
    this.refreshSessions();
    this.setData({ drawer: true });
  },

  onCloseDrawer() {
    this.setData({ drawer: false });
  },

  async onDrawerCreate() {
    await this.stopAndWait();
    // 当前已经是空会话，不再重复建
    if (this.data.currentId && this.list.length === 0) {
      this.setData({ drawer: false });
      return;
    }
    if (!L.canCreateSession(storage.listSessions())) {
      this.$toast(i18n.t('chat.sessionFull'), 'warn');
      return;
    }
    const res = storage.createSession({ model: this.data.model, promptId: this.data.promptId, title: i18n.t('chat.newTitle') });
    if (!res.ok) {
      this.$toast(res.message || i18n.t('chat.createFailed'), 'error');
      return;
    }
    this.loadSession(res.data.id);
    this.setData({ drawer: false });
  },

  async onDrawerSelect(e) {
    const id = e.detail.id;
    if (id === this.data.currentId) {
      this.setData({ drawer: false });
      return;
    }
    await this.stopAndWait();
    this.loadSession(id);
    this.setData({ drawer: false });
  },

  onDrawerRename(e) {
    return this.renameSession(e.detail.id);
  },

  onDrawerRemove(e) {
    return this.removeSession(e.detail.id);
  },

  async onDrawerItemMenu(e) {
    const id = e.detail.id;
    const key = await this.$menu({
      title: i18n.t('drawer.sessionMenu'),
      items: [{ key: 'rename', text: i18n.t('drawer.menuRename'), icon: 'edit' }, { key: 'delete', text: i18n.t('drawer.menuDelete'), icon: 'trash', danger: true }]
    });
    if (key === 'rename') await this.renameSession(id);
    else if (key === 'delete') await this.removeSession(id);
  },

  // 用 wx.showModal 的输入框重命名
  askName(current) {
    return new Promise((resolve) => {
      wx.showModal({
        title: i18n.t('drawer.rename'),
        editable: true,
        placeholderText: i18n.t('drawer.renameHint'),
        content: current,
        success: (r) => resolve(r.confirm ? String(r.content || '') : null),
        fail: () => resolve(null)
      });
    });
  },

  renameSession(id) {
    return this.$lock('rename', async () => {
      const session = storage.listSessions().find((s) => s.id === id);
      if (!session) return;
      const name = await this.askName(session.title);
      if (name === null) return;
      if (!name.trim()) {
        this.$toast(i18n.t('drawer.nameEmpty'), 'warn');
        return;
      }
      const res = storage.renameSession(id, name);
      if (!res.ok) {
        this.$toast(res.message || i18n.t('drawer.renameFailed'), 'error');
        return;
      }
      if (id === this.data.currentId) this.setData({ title: res.data.title });
      this.refreshSessions();
    });
  },

  removeSession(id) {
    return this.$lock('delete', async () => {
      const ok = await this.$confirm({ title: i18n.t('chat.deleteSession'), content: i18n.t('chat.deleteSessionBody'), confirmText: i18n.t('chat.menuDelete'), danger: true });
      if (!ok) return;
      if (id === this.data.currentId) await this.stopAndWait();
      const imagePaths = [...new Set(storage.getMessages(id).map((m) => m.imagePath).filter(Boolean))];
      const res = storage.deleteSession(id);
      if (!res.ok) {
        this.$toast(res.message || i18n.t('common.deleteFailed'), 'error');
        return;
      }
      const cleanup = await imageStore.cleanup(wx, storage, imagePaths);
      if (cleanup.failed.length || !cleanup.saved) this.$toast(i18n.t('chat.cleanupPartial'), 'warn', 3500);
      const next = L.pickAfterDelete(storage.listSessions(), id, this.data.currentId);
      if (id === this.data.currentId) this.loadSession(next);
      else this.refreshSessions();
      if (!cleanup.failed.length && cleanup.saved) this.$toast(i18n.t('chat.deleted'), 'success');
    });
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
    if (text.length > 4000) { this.$toast('输入内容不能超过 4000 字', 'warn'); return; }
    this.setInput(text, false);
  },

  onChip(e) {
    const chip = CHIPS.find((c) => c.id === e.currentTarget.dataset.id);
    if (!chip) return;
    const cur = this.data.input;
    this.setInput(cur.trim() ? `${cur}\n${chip.text}` : chip.text, true);
  },

  onAttachment() {
    const t = this.data.attachmentText;
    wx.showActionSheet({ itemList: [t.photo, t.camera, t.video, t.file], success: (r) => {
      if (r.tapIndex === 3) return this.confirmFilePicker();
      const video = r.tapIndex === 2;
      if (!wx.chooseMedia) return this.$toast(t.unavailable, 'warn');
      wx.chooseMedia({ count: 1, mediaType: [video ? 'video' : 'image'], sourceType: [r.tapIndex === 1 ? 'camera' : 'album'], success: (res) => {
        const f = res.tempFiles && res.tempFiles[0];
        if (!f) return;
        if (video) { wx.showModal({ title: t.video, content: t.videoUnsupported, showCancel: false }); return; }
        this.readImage(f);
      }});
    }});
  },

  // 图片超过 2 MB 先自动压缩/缩放再读取（拍照原图通常超过 2 MB）；压完仍超限才提示换图
  async readImage(f) {
    const t = this.data.attachmentText;
    const path = f.tempFilePath || f.path;
    if (!path) return;
    const res = await imageCompress.compressToLimit(wx, path, f.size, A.MAX_IMAGE);
    if (res.size > A.MAX_IMAGE) return this.$toast(t.imageLarge, 'warn');
    const mime = A.imageMime(res.path) || (res.compressed ? 'image/jpeg' : '');
    if (!mime) return this.$toast(t.imageFormat, 'warn');
    const fs = wx.getFileSystemManager && wx.getFileSystemManager();
    if (!fs || !fs.readFile) return this.$toast(t.readFailed, 'error');
    fs.readFile({ filePath: res.path, encoding: 'base64', success: (data) => {
      this.attachment = { kind: 'image', name: String(path).split('/').pop(), sourcePath: res.path, mime, data: 'data:' + mime + ';base64,' + data.data };
      this.setData({ attachmentName: t.imageReady });
    }, fail: () => this.$toast(t.readFailed, 'error') });
  },

  // 先说明微信的聊天文件选择器不会转发文件，再打开选择器
  confirmFilePicker() {
    const t = this.data.t;
    wx.showModal({
      title: t.filePickerTitle,
      content: t.filePickerNote,
      confirmText: String(t.filePickerContinue).slice(0, i18n.getLang() === 'zh' ? 4 : 8),
      cancelText: t.filePickerCancel,
      success: (r) => { if (r.confirm) this.chooseChatFile(); }
    });
  },

  chooseChatFile() {
    const t = this.data.attachmentText;
    if (!wx.chooseMessageFile) return this.$toast(t.unavailable, 'warn');
    wx.chooseMessageFile({ count: 1, type: 'file', success: (res) => {
      const f = res.tempFiles && res.tempFiles[0];
      if (!f) return;
      if (documents.extOf(f.name)) {
        wx.showModal({ title: t.parseTitle, content: t.parseNote, success: async (choice) => {
          if (!choice.confirm) return;
          try { this.$loading(true, t.parsing); const text = await documents.parse(wx, f); this.attachment = {kind:'text', name:f.name, data:text}; this.setData({attachmentName:t.fileReady + f.name}); }
          catch (e) { this.$toast(e && e.code === 'E_DOC_DEPLOY' ? t.docDeployFailed : t.parseFailed, 'error', 4000); }
          finally { this.$loading(false); }
        }}); return;
      }
      if (!A.isText(f.name)) { wx.showModal({ title: t.file, content: t.fileUnsupported, showCancel: false }); return; }
      if (f.size > A.MAX_TEXT) return this.$toast(t.textLarge, 'warn');
      wx.getFileSystemManager().readFile({ filePath: f.path, encoding: 'utf8', success: (data) => {
        if (String(data.data).indexOf('\ufffd') >= 0 || String(data.data).indexOf('\0') >= 0) return this.$toast(t.encoding, 'warn');
        this.attachment = { kind: 'text', name: f.name, data: String(data.data) };
        this.setData({ attachmentName: t.fileReady + f.name });
      }, fail: () => this.$toast(t.readFailed, 'error') });
    }});
  },

  onRemoveAttachment() { this.attachment = null; this.setData({ attachmentName: '' }); },

  onToggleDraw() {
    const next = !this.data.drawMode;
    this.setData({ drawMode: next, drawSlow: false });
  },
  onEmoji() {
    wx.showActionSheet({ itemList: A.EMOJI, success: (r) => {
      if (A.EMOJI[r.tapIndex]) this.setInput(this.data.input + A.EMOJI[r.tapIndex], true);
    }});
  },

  // ---------- 发送与生成 ----------

  onSend() {
    if (this.data.drawMode) return this.onSendDraw();
    const text = this.data.input;
    if (!L.canSend(text, this.data.generating)) return undefined; // 空内容或正在生成：忽略
    // 对话里直接说「画一张… / 生成图片…」：没有附件时直接调生图模型，不只回提示词
    if (!this.attachment && L.detectDrawIntent(text)) return this.onSendDraw();
    return this.$lock('send', async () => {
      const attachment = this.attachment;
      if (attachment && attachment.kind === 'image' && !A.supportsImage(this.data.model)) { this.$toast(this.data.attachmentText.imageModel, 'warn'); return; }
      const sid = this.ensureSession(text);
      if (!sid) return;
      const composed = A.compose(text.trim(), attachment);
      let imagePath = '';
      if (attachment && attachment.kind === 'image') {
        try { imagePath = await imageStore.save(wx, attachment.sourcePath, attachment.mime); }
        catch (_) { this.$toast(i18n.t('chat.imageSaveFailed'), 'error'); return; }
      }
      const userMsg = L.createMessage('user', composed.stored, imagePath ? { imagePath } : undefined);
      this.onRemoveAttachment();
      this.setInput('', false);
      clearTimeout(this.draftTimer);
      storage.setDraft(DRAFT_NAME, '');
      await this.generate(sid, this.list, userMsg, composed.content);
    });
  },

  // 没有当前会话就按首句建一个；空会话第一次发送时用首句改标题
  ensureSession(text) {
    let sid = this.data.currentId;
    if (!sid) {
      const res = storage.createSession({ model: this.data.model, promptId: this.data.promptId, title: L.deriveTitle(text) });
      if (!res.ok) {
        this.$toast(res.message || i18n.t('chat.createSessionFailed'), 'error');
        return '';
      }
      sid = res.data.id;
      this.setData({ currentId: sid, title: res.data.title });
    } else if (this.list.length === 0) {
      const title = L.deriveTitle(text);
      storage.touchSession(sid, { title });
      this.setData({ title });
    }
    return sid;
  },

  // 重新生成/重试：只对最后一条助手回复开放
  onRegen(e) {
    if (this.data.generating) return undefined;
    const id = e.currentTarget.dataset.id;
    const r = L.trimForRegenerate(this.list, id);
    if (!r || id !== this.streamingId()) return undefined; // 只有最后一条助手回复能重新生成
    const last = this.list[this.list.length - 1];
    // 画图消息（含失败待重试的）重新生成仍走生图
    if (last && (last.generated || last.model === 'hy-image-v3.5-preview')) {
      return this.$lock('send', async () => {
        await this.generateDraw(this.data.currentId, r.history, r.userMsg);
      });
    }
    if (A.hasImageMarker(r.userMsg.content)) { this.$toast(this.data.attachmentText.imageRetry, 'warn'); return undefined; }
    return this.$lock('send', async () => {
      await this.generate(this.data.currentId, r.history, r.userMsg);
    });
  },

  generate(sid, history, userMsg, userContent) {
    const p = this.runGenerate(sid, history, userMsg, userContent);
    this.genPromise = p;
    return p;
  },

  async runGenerate(sid, history, userMsg, userContent) {
    const placeholder = L.createMessage('assistant', '', { model: this.data.model });
    const base = history.concat(userMsg, placeholder);
    const idx = base.length - 1;
    this.list = base;
    this.setData({ generating: true, canSend: false });
    this.renderMessages(placeholder.id);
    if (!this.persist(sid, history.concat(userMsg))) {
      if (userMsg.imagePath) await imageStore.cleanup(wx, storage, [userMsg.imagePath]);
      this.list = history;
      this.setData({ generating: false, canSend: L.canSend(this.data.input, false) });
      this.renderMessages();
      return;
    }

    // 已下线的模型换回默认模型并提示
    const picked = resolveModel(this.data.model);
    if (picked.replaced) {
      this.notifyReplaced(this.data.model, picked.model, sid);
    }
    const settings = storage.getSettings();
    const session = L.generateReply({
      ai,
      model: picked.model,
      systemPrompt: L.systemPromptText(this.data.promptId, settings.customPrompts),
      history,
      userText: userMsg.content,
      userContent,
      rounds: L.clampRounds(settings.rounds),
      temperature: L.clampTemperature(settings.temperature),
      idleMs: this.streamIdleMs, // 默认 30 秒；测试里可调小
      onText: (delta, full) => {
        this.list = L.replaceMessage(this.list, placeholder.id, { content: full });
        if (!this._dead && this.data.currentId === sid) {
          this.setData({ ['messages[' + idx + '].content']: full, scrollTop: this.nextScroll() });
        }
      },
      onDegrade: () => {
        this.list = L.replaceMessage(this.list, placeholder.id, { degraded: true });
        if (!this._dead && this.data.currentId === sid) this.setData({ ['messages[' + idx + '].degraded']: true });
      },
      onModelReplaced: (from, to) => this.notifyReplaced(from, to, sid)
    });
    this.task = session;
    const patch = await session.result;
    this.task = null;

    const final = L.replaceMessage(base, placeholder.id, patch);
    this.persist(sid, final);
    if (this._dead) return;
    this.setData({ generating: false });
    if (this.data.currentId === sid) {
      this.list = final;
      this.setData({ canSend: L.canSend(this.data.input, false) });
      this.renderMessages();
    }
  },

  // 模型被换成默认模型：更新会话与设置并提示（同一次只提示一次）
  notifyReplaced(from, to, sid) {
    if (this.replacedNoted === from) return;
    this.replacedNoted = from;
    const fromName = (getModel(from) || {}).name || from;
    const toName = (getModel(to) || {}).name || to;
    this.$toast(i18n.t('chat.modelReplaced', { from: fromName, to: toName }), 'warn', 3500);
    this.applyModel(to, sid);
  },

  // 保存消息；超过 200 条丢最旧并提示
  persist(sid, list) {
    const { list: kept, trimmed } = L.trimMessages(list);
    const res = storage.saveMessages(sid, kept.map(L.toStored));
    if (!res.ok) {
      // 会话已在别处被删除（清空历史、导入备份）：不再写回，也不打扰用户
      if (res.code === 'E_NOT_FOUND') return false;
      if (!this._dead) this.$toast(res.code === 'E_STORAGE' ? i18n.t('chat.storageFull') : res.message || i18n.t('chat.saveFailed'), 'error', 3500);
      return false;
    }
    if (trimmed || res.trimmed) {
      this.list = kept;
      if (!this._dead) this.$toast(i18n.t('chat.trimmed'), 'info');
    }
    return true;
  },

  // ---------- 对话内生图 ----------

  onSendDraw() {
    const text = this.data.input;
    if (!L.canSend(text, this.data.generating)) return undefined;
    return this.$lock('send', async () => {
      const sid = this.ensureSession(text);
      if (!sid) return;
      const userMsg = L.createMessage('user', text.trim());
      this.setInput('', false);
      clearTimeout(this.draftTimer);
      storage.setDraft(DRAFT_NAME, '');
      await this.generateDraw(sid, this.list, userMsg);
    });
  },

  generateDraw(sid, history, userMsg) {
    const p = this.runDraw(sid, history, userMsg);
    this.genPromise = p;
    return p;
  },

  // 画图模式：把用户消息发给生图模型，结果存成本机聊天图片并作为助手消息显示在对话里
  async runDraw(sid, history, userMsg) {
    const placeholder = L.createMessage('assistant', '', { model: 'hy-image-v3.5-preview', streaming: true });
    const base = history.concat(userMsg, placeholder);
    const idx = base.length - 1;
    this.list = base;
    this.setData({ generating: true, canSend: false, drawSlow: false });
    this.renderMessages(placeholder.id);
    if (!this.persist(sid, history.concat(userMsg))) {
      this.list = history;
      this.setData({ generating: false, canSend: L.canSend(this.data.input, false) });
      this.renderMessages();
      return;
    }
    const support = ai.support();
    let patch;
    if (!support.image) {
      patch = { streaming: false, error: { code: 'E_SDK_MISSING', message: i18n.t('errors.E_SDK_MISSING'), retryable: false } };
    } else {
      try {
        const img = await ai.image({
          prompt: userMsg.content,
          size: '1024x1024',
          slowMs: 45000,
          onSlow: () => { if (!this._dead && this.data.currentId === sid) this.setData({ drawSlow: true }); }
        });
        let imagePath = '';
        try { imagePath = await imageStore.saveRemote(wx, img.url); } catch (_) { imagePath = ''; }
        // 存本机失败（如 downloadFile 合法域名未配置）：先用返回的临时地址在对话里显示，保存相册时再提示
        if (imagePath) patch = { content: userMsg.content, streaming: false, generated: true, imagePath, imageUrl: '' };
        else patch = { content: userMsg.content, streaming: false, generated: true, imagePath: '', imageUrl: img.url };
      } catch (e) {
        const code = (e && e.code) || 'E_UNKNOWN';
        patch = { content: '', streaming: false, error: { code, message: (e && e.message) || i18n.t('chat.drawFailed'), retryable: !e || e.retryable !== false } };
      }
    }
    const final = L.replaceMessage(base, placeholder.id, patch);
    this.persist(sid, final);
    if (this._dead) return;
    this.setData({ generating: false, drawSlow: false });
    if (this.data.currentId === sid) {
      this.list = final;
      this.setData({ canSend: L.canSend(this.data.input, false) });
      this.renderMessages();
    }
    if (patch.imageUrl) this.$toast(i18n.t('chat.drawRemoteWarn'), 'warn', 4500);
  },

  onStop() {
    if (this.task) this.task.stop();
  },

  // ---------- 消息操作 ----------

  findMessage(id) {
    return this.list.find((m) => m.id === id);
  },

  // 点缩略图：预览原图，并把原图保存进系统相册；仅剩临时地址的图先下载再保存
  async onPreviewImage(e) {
    const m = this.findMessage(e.currentTarget.dataset.id);
    const src = m && (m.imagePath || m.imageUrl);
    if (!src) return;
    if (m.imagePath && !imageStore.owned(wx, m.imagePath)) return;
    wx.previewImage({ current: src, urls: [src], fail: () => this.$toast(this.data.t.imageGone, 'warn') });
    await this.saveMessageImage(m);
  },

  // 远程图（本机保存失败时留下的临时地址）：先下载到临时文件
  async downloadRemoteImage(m) {
    try {
      const res = await new Promise((resolve, reject) => wx.downloadFile({ url: m.imageUrl, success: resolve, fail: reject }));
      if (!res || res.statusCode !== 200 || !res.tempFilePath) throw { errMsg: 'download status' };
      return res.tempFilePath;
    } catch (e) {
      const info = L.downloadFailText(e && e.errMsg, m.imageUrl);
      this.$toast(i18n.t(info.key, info.params), 'error', 5000);
      return '';
    }
  },

  async saveMessageImage(m) {
    if (!m) return;
    let path = m.imagePath || '';
    if (!path && m.imageUrl) path = await this.downloadRemoteImage(m);
    if (!path) return;
    const saved = await album.save(wx, path);
    if (saved.ok) this.$toast(i18n.t('common.savedAlbum'), 'success');
    else if (saved.reason === 'denied') this.$toast(i18n.t('common.albumDenied'), 'warn', 3000);
    else this.$toast(i18n.t('common.albumFailed'), 'warn');
  },

  onExport(e) {
    const m = this.findMessage(e.currentTarget.dataset.id);
    if (!m || m.role !== 'assistant' || !m.content) return;
    const t = this.data.t;
    wx.showActionSheet({ itemList: [t.exportDocx, t.exportXlsx, t.exportPdf], success: async (r) => {
      const ext = ['docx', 'xlsx', 'pdf'][r.tapIndex]; if (!ext) return;
      try {
        this.$loading(true, t.exportGenerating);
        const filePath = await documents.exportReply(wx, m.content, ext);
        this.$loading(false);
        wx.showActionSheet({ itemList: [t.exportSend, t.exportOpen], success: (choice) => {
          if (choice.tapIndex === 0 && wx.shareFileMessage) wx.shareFileMessage({ filePath, fileName: 'reply.' + ext, fail: () => this.$toast(t.exportSendFailed, 'warn') });
          else if (choice.tapIndex === 1 && wx.openDocument) wx.openDocument({ filePath, fileType: ext, showMenu: true, fail: () => this.$toast(t.exportOpenFailed, 'warn') });
          else this.$toast(t.exportUnsupported, 'warn');
        }});
      } catch (_) { this.$loading(false); this.$toast(t.exportFailed, 'error', 3500); }
    }});
  },

  onCopy(e) {
    const m = this.findMessage(e.currentTarget.dataset.id);
    if (m) this.$copy(m.content, this.data.t.copied);
  },

  onFav(e) {
    const m = this.findMessage(e.currentTarget.dataset.id);
    return m ? this.toggleFav(m) : undefined;
  },

  toggleFav(m) {
    return this.$lock('fav', async () => {
      const type = L.favType(m);
      if (storage.isFav(type, m.content)) {
        const found = storage.listFavs(type).find((f) => f.content.trim() === m.content.trim());
        if (found) storage.removeFav(found.id);
        this.$toast(i18n.t('chat.favRemoved'), 'info');
      } else {
        const res = storage.addFav(L.favPayload(m));
        if (!res.ok) {
          this.$toast(res.message || i18n.t('chat.favFailed'), res.code === 'E_DUP' ? 'info' : 'error');
        } else {
          this.$toast(type === 'prompt' ? i18n.t('chat.favPrompt') : i18n.t('chat.favAdded'), 'success');
        }
      }
      this.renderMessages(this.data.generating ? this.streamingId() : '');
    });
  },

  // 最后一条消息的 id（生成中即占位的助手回复）
  streamingId() {
    const last = this.list[this.list.length - 1];
    return last ? last.id : '';
  },

  async onLongPress(e) {
    const m = this.findMessage(e.currentTarget.dataset.id);
    if (!m) return;
    const faved = storage.isFav(L.favType(m), m.content);
    const t = this.data.t;
    const key = await this.$menu({ title: m.role === 'user' ? t.myMsg : t.assistantReply, items: L.menuItems(m, faved) });
    if (key === 'copy') this.$copy(m.content, t.copied);
    else if (key === 'save') await this.saveMessageImage(m);
    else if (key === 'fav' || key === 'unfav') this.toggleFav(m);
    else if (key === 'delete') this.deleteMessage(m);
  },

  deleteMessage(m) {
    if (this.data.generating) {
      this.$toast(i18n.t('chat.stopFirst'), 'warn');
      return undefined;
    }
    return this.$lock('delete', async () => {
      const ok = await this.$confirm({ title: i18n.t('chat.deleteMsg'), content: i18n.t('chat.deleteMsgBody'), confirmText: i18n.t('chat.menuDelete'), danger: true });
      if (!ok) return;
      const next = L.removeMessage(this.list, m.id);
      if (!this.persist(this.data.currentId, next)) return;
      this.list = next;
      if (m.imagePath) {
        const cleanup = await imageStore.cleanup(wx, storage, [m.imagePath]);
        if (cleanup.failed.length || !cleanup.saved) this.$toast(i18n.t('chat.cleanupPartial'), 'warn');
      }
      this.renderMessages();
    });
  },

  onCopyCode(e) {
    if (e && e.detail && e.detail.ok === false) this.$toast(i18n.t('common.copyFailed'), 'error');
    else this.$toast(i18n.t('chat.codeCopied'), 'success', 1200);
  },

  onTapLink(e) {
    if (e && e.detail && e.detail.ok === false) this.$toast(i18n.t('chat.linkCopyFailed'), 'error');
    else this.$toast(i18n.t('chat.linkCopied'), 'info');
  },

  // ---------- 模型选择 ----------

  onOpenModel() {
    this.setData({ sheet: 'model', models: L.modelOptions(this.data.model) });
  },

  onPickModel(e) {
    const { id, disabled } = e.currentTarget.dataset;
    if (disabled) {
      this.$toast(i18n.t('chat.modelRetired'), 'warn');
      return;
    }
    this.applyModel(id, this.data.currentId);
    this.setData({ sheet: '' });
  },

  // 切换模型：对下一次请求生效，写入会话和设置
  // 写设置失败（通常是存储满了）时提示，界面仍按本次选择生效
  saveSettings(patch) {
    const res = storage.patchSettings(patch);
    if (!res.ok && !this._dead) this.$toast(res.message || i18n.t('chat.settingsSaveFailed'), 'error');
    return res;
  },

  applyModel(id, sid) {
    this.saveSettings({ model: id });
    if (sid) storage.touchSession(sid, { model: id });
    this.setData({ model: id });
    this.syncDerived();
  },

  onCloseSheet() {
    this.setData({ sheet: '' });
  },

  // ---------- 提示词与参数 ----------

  onOpenSettings() {
    this.setData({ sheet: 'settings' });
  },

  onPickPrompt(e) {
    const id = e.currentTarget.dataset.id;
    this.applyPrompt(id);
  },

  applyPrompt(id) {
    this.saveSettings({ promptId: id });
    if (this.data.currentId) storage.touchSession(this.data.currentId, { promptId: id });
    this.setData({ promptId: id });
    this.syncDerived();
  },

  onPromptName(e) {
    this.setData({ newPromptName: e.detail.value });
  },

  onPromptText(e) {
    this.setData({ newPromptText: e.detail.value });
  },

  onSavePrompt() {
    return this.$lock('save', async () => {
      const r = L.addCustomPrompt(this.data.customPrompts, { name: this.data.newPromptName, text: this.data.newPromptText });
      if (!r.ok) {
        this.$toast(r.message, r.code === 'E_LIMIT' ? 'warn' : 'error');
        return;
      }
      const res = storage.patchSettings({ customPrompts: r.list });
      if (!res.ok) {
        this.$toast(res.message || i18n.t('chat.saveFailed'), 'error');
        return;
      }
      this.setData({ customPrompts: res.data.customPrompts, customFull: res.data.customPrompts.length >= L.MAX_CUSTOM_PROMPTS, newPromptName: '', newPromptText: '' });
      this.applyPrompt(r.item.id);
      this.$toast(i18n.t('chat.promptSaved'), 'success');
    });
  },

  onDeletePrompt(e) {
    const id = e.currentTarget.dataset.id;
    return this.$lock('delete', async () => {
      const ok = await this.$confirm({ title: i18n.t('chat.deletePrompt'), content: i18n.t('chat.deletePromptBody'), confirmText: i18n.t('chat.menuDelete'), danger: true });
      if (!ok) return;
      const list = L.removeCustomPrompt(this.data.customPrompts, id);
      const res = storage.patchSettings({ customPrompts: list });
      if (!res.ok) {
        this.$toast(res.message || i18n.t('common.deleteFailed'), 'error');
        return;
      }
      this.setData({ customPrompts: list, customFull: false });
      if (this.data.promptId === id) this.applyPrompt(PROMPT_PRESETS[0].id);
      else this.syncDerived();
    });
  },

  onRoundsChanging(e) {
    this.setData({ rounds: e.detail.value });
  },

  onRoundsChange(e) {
    const rounds = L.clampRounds(e.detail.value);
    this.saveSettings({ rounds });
    this.setData({ rounds });
  },

  onTempChanging(e) {
    this.setData({ tempInt: e.detail.value, tempText: (e.detail.value / 10).toFixed(1) });
  },

  onTempChange(e) {
    const temperature = L.clampTemperature(e.detail.value / 10);
    this.saveSettings({ temperature });
    this.setData({ tempInt: Math.round(temperature * 10), tempText: temperature.toFixed(1) });
  },

  noop() {}
});


