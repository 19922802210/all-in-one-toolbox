// AI 对话页：多会话、流式回复、模型/提示词/参数设置
const { createPage } = require('../../utils/page');
const { storage } = require('../../utils/storage');
const ai = require('../../services/ai');
const { getModel, resolveModel } = require('../../config/models');
const { PROMPT_PRESETS, CHIPS } = require('../../config/chat-presets');
const L = require('./logic');
const A = require('./attachments');
const imageStore = require('./image-store');
const documents = require('../../services/documents');

const DRAFT_NAME = 'chat';
const DRAFT_DELAY = 400;

createPage({
  tabIndex: 1,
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
    attachmentText: A.labels('zh')
  },

  onLoad() {
    this.attachment = null;
    imageStore.cleanup(wx, storage).catch(() => {});
    this.setData({ attachmentText: A.labels(A.language(wx)) });
    this.list = []; // 当前会话消息（存储格式），界面用的是 decorate 后的副本
    this.scrollSeq = 0;
    this.init();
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
  },

  // 页面卸载或小程序进后台：停止消费流，已生成内容由生成流程保存
  onLeave() {
    if (this.task) this.task.stop();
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
      this.setData({ state: 'error', errorInfo: { code: 'E_LOAD', message: '读取本地对话失败，请重试' } });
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
      this.$toast('会话已满 50 个，请先删除旧会话', 'warn');
      return;
    }
    const res = storage.createSession({ model: this.data.model, promptId: this.data.promptId });
    if (!res.ok) {
      this.$toast(res.message || '新建失败', 'error');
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
      title: '会话',
      items: [{ key: 'rename', text: '重命名', icon: 'edit' }, { key: 'delete', text: '删除', icon: 'trash', danger: true }]
    });
    if (key === 'rename') await this.renameSession(id);
    else if (key === 'delete') await this.removeSession(id);
  },

  // 用 wx.showModal 的输入框重命名
  askName(current) {
    return new Promise((resolve) => {
      wx.showModal({
        title: '重命名',
        editable: true,
        placeholderText: '输入新名称（30 字以内）',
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
        this.$toast('名称不能为空', 'warn');
        return;
      }
      const res = storage.renameSession(id, name);
      if (!res.ok) {
        this.$toast(res.message || '重命名失败', 'error');
        return;
      }
      if (id === this.data.currentId) this.setData({ title: res.data.title });
      this.refreshSessions();
    });
  },

  removeSession(id) {
    return this.$lock('delete', async () => {
      const ok = await this.$confirm({ title: '删除会话', content: '会话里的所有消息会一起删除，无法恢复。', confirmText: '删除', danger: true });
      if (!ok) return;
      if (id === this.data.currentId) await this.stopAndWait();
      const imagePaths = [...new Set(storage.getMessages(id).map((m) => m.imagePath).filter(Boolean))];
      const res = storage.deleteSession(id);
      if (!res.ok) {
        this.$toast(res.message || '删除失败', 'error');
        return;
      }
      const cleanup = await imageStore.cleanup(wx, storage, imagePaths);
      if (cleanup.failed.length || !cleanup.saved) this.$toast('会话已删除，但部分图片缓存未能清理', 'warn', 3500);
      const next = L.pickAfterDelete(storage.listSessions(), id, this.data.currentId);
      if (id === this.data.currentId) this.loadSession(next);
      else this.refreshSessions();
      if (!cleanup.failed.length && cleanup.saved) this.$toast('已删除', 'success');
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
      if (r.tapIndex === 3) return this.chooseChatFile();
      const video = r.tapIndex === 2;
      if (!wx.chooseMedia) return this.$toast(t.unavailable, 'warn');
      wx.chooseMedia({ count: 1, mediaType: [video ? 'video' : 'image'], sourceType: [r.tapIndex === 1 ? 'camera' : 'album'], success: (res) => {
        const f = res.tempFiles && res.tempFiles[0];
        if (!f) return;
        if (video) { wx.showModal({ title: t.video, content: t.videoUnsupported, showCancel: false }); return; }
        if (f.size > A.MAX_IMAGE) return this.$toast(t.imageLarge, 'warn');
        const path = f.tempFilePath;
        wx.getFileSystemManager().readFile({ filePath: path, encoding: 'base64', success: (data) => {
          const mime = A.imageMime(path);
          if (!mime) return this.$toast(t.imageFormat, 'warn');
          this.attachment = { kind: 'image', name: path.split('/').pop(), sourcePath: path, mime, data: 'data:' + mime + ';base64,' + data.data };
          this.setData({ attachmentName: t.imageReady });
        }, fail: () => this.$toast(t.readFailed, 'error') });
      }});
    }});
  },

  chooseChatFile() {
    const t = this.data.attachmentText;
    if (!wx.chooseMessageFile) return this.$toast(t.unavailable, 'warn');
    wx.chooseMessageFile({ count: 1, type: 'file', success: (res) => {
      const f = res.tempFiles && res.tempFiles[0];
      if (!f) return;
      if (documents.extOf(f.name)) {
        wx.showModal({ title: '解析文档', content: '文件将上传至你的云开发环境提取文字，并在解析后尝试删除云端副本。提取内容会随对话发送给模型。', success: async (choice) => {
          if (!choice.confirm) return;
          try { this.$loading(true, '正在解析'); const text = await documents.parse(wx, f); this.attachment = {kind:'text', name:f.name, data:text}; this.setData({attachmentName:t.fileReady + f.name}); }
          catch (_) { this.$toast('文档解析失败，请检查云函数部署、文件格式或重试', 'error', 3500); }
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
  onEmoji() {
    wx.showActionSheet({ itemList: A.EMOJI, success: (r) => {
      if (A.EMOJI[r.tapIndex]) this.setInput(this.data.input + A.EMOJI[r.tapIndex], true);
    }});
  },

  // ---------- 发送与生成 ----------

  onSend() {
    const text = this.data.input;
    if (!L.canSend(text, this.data.generating)) return undefined; // 空内容或正在生成：忽略
    return this.$lock('send', async () => {
      const attachment = this.attachment;
      if (attachment && attachment.kind === 'image' && !A.supportsImage(this.data.model)) { this.$toast(this.data.attachmentText.imageModel, 'warn'); return; }
      const sid = this.ensureSession(text);
      if (!sid) return;
      const composed = A.compose(text.trim(), attachment);
      let imagePath = '';
      if (attachment && attachment.kind === 'image') {
        try { imagePath = await imageStore.save(wx, attachment.sourcePath, attachment.mime); }
        catch (_) { this.$toast('图片保存失败，请重试', 'error'); return; }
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
        this.$toast(res.message || '新建会话失败', 'error');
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
    this.$toast(`${fromName} 已下线，已改用 ${toName}`, 'warn', 3500);
    this.applyModel(to, sid);
  },

  // 保存消息；超过 200 条丢最旧并提示
  persist(sid, list) {
    const { list: kept, trimmed } = L.trimMessages(list);
    const res = storage.saveMessages(sid, kept.map(L.toStored));
    if (!res.ok) {
      // 会话已在别处被删除（清空历史、导入备份）：不再写回，也不打扰用户
      if (res.code === 'E_NOT_FOUND') return false;
      if (!this._dead) this.$toast(res.code === 'E_STORAGE' ? '存储空间不足，这条消息没能保存，请到「设置」清理历史或画廊' : res.message || '保存失败', 'error', 3500);
      return false;
    }
    if (trimmed || res.trimmed) {
      this.list = kept;
      if (!this._dead) this.$toast('消息超过 200 条，已丢弃最旧的', 'info');
    }
    return true;
  },

  onStop() {
    if (this.task) this.task.stop();
  },

  // ---------- 消息操作 ----------

  findMessage(id) {
    return this.list.find((m) => m.id === id);
  },

  onPreviewImage(e) {
    const m = this.findMessage(e.currentTarget.dataset.id);
    if (!m || !imageStore.owned(wx, m.imagePath)) return;
    wx.previewImage({ current: m.imagePath, urls: [m.imagePath], fail: () => this.$toast('图片已失效或无法打开', 'warn') });
  },

  onExport(e) {
    const m = this.findMessage(e.currentTarget.dataset.id);
    if (!m || m.role !== 'assistant' || !m.content) return;
    wx.showActionSheet({itemList:['导出 Word', '导出 Excel', '导出 PDF'], success: async (r) => {
      const ext = ['docx','xlsx','pdf'][r.tapIndex]; if (!ext) return;
      try {
        this.$loading(true, '正在生成');
        const filePath = await documents.exportReply(wx, m.content, ext);
        this.$loading(false);
        wx.showActionSheet({itemList:['发送文件', '打开并保存'], success: (choice) => {
          if (choice.tapIndex === 0 && wx.shareFileMessage) wx.shareFileMessage({filePath, fileName:'reply.' + ext, fail:() => this.$toast('发送取消或失败', 'warn')});
          else if (choice.tapIndex === 1 && wx.openDocument) wx.openDocument({filePath, fileType:ext, showMenu:true, fail:() => this.$toast('打开失败', 'warn')});
          else this.$toast('当前微信版本不支持此操作', 'warn');
        }});
      } catch (_) { this.$loading(false); this.$toast('导出失败，请检查云函数和字体配置', 'error', 3500); }
    }});
  },

  onCopy(e) {
    const m = this.findMessage(e.currentTarget.dataset.id);
    if (m) this.$copy(m.content, '已复制');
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
        this.$toast('已取消收藏', 'info');
      } else {
        const res = storage.addFav(L.favPayload(m));
        if (!res.ok) {
          this.$toast(res.message || '收藏失败', res.code === 'E_DUP' ? 'info' : 'error');
        } else {
          this.$toast(type === 'prompt' ? '已收藏为提示词' : '已收藏', 'success');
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
    const key = await this.$menu({ title: m.role === 'user' ? '我的消息' : '助手回复', items: L.menuItems(m, faved) });
    if (key === 'copy') this.$copy(m.content, '已复制');
    else if (key === 'fav' || key === 'unfav') this.toggleFav(m);
    else if (key === 'delete') this.deleteMessage(m);
  },

  deleteMessage(m) {
    if (this.data.generating) {
      this.$toast('正在生成，请先停止', 'warn');
      return undefined;
    }
    return this.$lock('delete', async () => {
      const ok = await this.$confirm({ title: '删除消息', content: '这条消息会从本会话中删除。', confirmText: '删除', danger: true });
      if (!ok) return;
      const next = L.removeMessage(this.list, m.id);
      if (!this.persist(this.data.currentId, next)) return;
      this.list = next;
      if (m.imagePath) {
        const cleanup = await imageStore.cleanup(wx, storage, [m.imagePath]);
        if (cleanup.failed.length || !cleanup.saved) this.$toast('图片缓存未能清理', 'warn');
      }
      this.renderMessages();
    });
  },

  onCopyCode(e) {
    if (e && e.detail && e.detail.ok === false) this.$toast('复制失败', 'error');
    else this.$toast('代码已复制', 'success', 1200);
  },

  onTapLink(e) {
    if (e && e.detail && e.detail.ok === false) this.$toast('复制链接失败', 'error');
    else this.$toast('链接已复制，可到浏览器打开', 'info');
  },

  // ---------- 模型选择 ----------

  onOpenModel() {
    this.setData({ sheet: 'model', models: L.modelOptions(this.data.model) });
  },

  onPickModel(e) {
    const { id, disabled } = e.currentTarget.dataset;
    if (disabled) {
      this.$toast('该模型已下线，不能选择', 'warn');
      return;
    }
    this.applyModel(id, this.data.currentId);
    this.setData({ sheet: '' });
  },

  // 切换模型：对下一次请求生效，写入会话和设置
  // 写设置失败（通常是存储满了）时提示，界面仍按本次选择生效
  saveSettings(patch) {
    const res = storage.patchSettings(patch);
    if (!res.ok && !this._dead) this.$toast(res.message || '设置没能保存', 'error');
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
        this.$toast(res.message || '保存失败', 'error');
        return;
      }
      this.setData({ customPrompts: res.data.customPrompts, customFull: res.data.customPrompts.length >= L.MAX_CUSTOM_PROMPTS, newPromptName: '', newPromptText: '' });
      this.applyPrompt(r.item.id);
      this.$toast('已保存并选用', 'success');
    });
  },

  onDeletePrompt(e) {
    const id = e.currentTarget.dataset.id;
    return this.$lock('delete', async () => {
      const ok = await this.$confirm({ title: '删除提示词', content: '删除后使用它的会话会改用通用助手。', confirmText: '删除', danger: true });
      if (!ok) return;
      const list = L.removeCustomPrompt(this.data.customPrompts, id);
      const res = storage.patchSettings({ customPrompts: list });
      if (!res.ok) {
        this.$toast(res.message || '删除失败', 'error');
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


