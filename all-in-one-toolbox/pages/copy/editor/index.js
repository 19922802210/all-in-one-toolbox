// 文案工坊编辑页：填表单 → 流式生成 → 可编辑结果 → 复制 / 收藏 / 重新生成
const { createPage } = require('../../../utils/page');
const { storage } = require('../../../utils/storage');
const ai = require('../../../services/ai');
const L = require('../logic');

const DRAFT_DELAY = 500;

createPage({
  data: {
    state: 'loading', // loading | ready | error
    errorInfo: { code: '', message: '' },
    tplName: '',
    tempNote: '', // 本模板的生成温度说明
    tplDesc: '',
    fields: [],
    generating: false,
    result: '',
    hasResult: false,
    faved: false,
    genError: '', // 生成失败的提示（保留已生成的内容）
    notice: '' // 已停止、已降级等说明
  },

  onLoad(query) {
    this.values = {};
    this.templateId = (query && query.id) || '';
    this.init();
  },

  onUnload() {
    this._dead = true;
  },

  // 页面卸载或小程序进后台：停止生成、立刻保存草稿
  onLeave() {
    if (this.task) this.task.stop();
    this.flushDraft();
  },

  // ---------- 初始化 ----------

  init() {
    const tpl = L.getTemplate(this.templateId);
    if (!tpl) {
      this.setData({ state: 'error', errorInfo: { code: 'E_NOT_FOUND', message: '没有找到这个模板，请返回列表重新选择' } });
      return;
    }
    this.tpl = tpl;
    wx.setNavigationBarTitle({ title: tpl.name });
    // 先放下拉默认值，再用草稿覆盖
    this.values = Object.assign(L.defaultValues(tpl), L.restoreDraft(tpl, storage.getDraft(L.draftName(tpl.id))));
    storage.pushRecent(L.recentEntry(tpl));
    this.setData({ state: 'ready', tplName: tpl.name, tplDesc: tpl.desc, tempNote: L.temperatureNote(tpl), fields: L.fieldRows(tpl, this.values) });
  },

  // 找不到模板时「返回」：有上一页就返回，否则回文案列表
  onBack() {
    if (getCurrentPages().length > 1) wx.navigateBack();
    else wx.redirectTo({ url: '/pages/copy/index' });
  },

  // ---------- 表单 ----------

  onFieldInput(e) {
    this.setValue(e.currentTarget.dataset.key, e.detail.value);
  },

  onPickChoice(e) {
    const { key, name } = e.currentTarget.dataset;
    this.setValue(key, name);
    this.setData({ fields: L.fieldRows(this.tpl, this.values) });
  },

  setValue(key, value) {
    this.values[key] = value;
    this.scheduleDraft();
  },

  // 清空表单：下拉回到默认，同时删除草稿
  onResetForm() {
    return this.$lock('reset', async () => {
      const yes = await this.$confirm({ title: '清空表单', content: '已填写的内容会被清空。生成结果不受影响。', confirmText: '清空', danger: true });
      if (!yes) return;
      this.values = L.defaultValues(this.tpl);
      this.saveDraft();
      this.setData({ fields: L.fieldRows(this.tpl, this.values) });
    });
  },

  // ---------- 草稿 ----------

  scheduleDraft() {
    if (this._draftTimer) clearTimeout(this._draftTimer);
    this._draftTimer = setTimeout(() => this.saveDraft(), DRAFT_DELAY);
  },

  flushDraft() {
    if (this._draftTimer) { clearTimeout(this._draftTimer); this._draftTimer = null; }
    if (this.tpl) this.saveDraft();
  },

  saveDraft() {
    this._draftTimer = null;
    const name = L.draftName(this.tpl.id);
    if (L.hasValues(this.values)) storage.setDraft(name, this.values);
    else storage.remove('draft:' + name);
  },

  // ---------- 生成 ----------

  onGenerate() {
    return this.$lock('generate', async () => {
      const check = L.validate(this.tpl, this.values);
      if (!check.ok) { this.$toast(check.message, 'warn'); return; }
      this.flushDraft();
      this.setData({ generating: true, result: '', hasResult: false, faved: false, genError: '', notice: '' });
      let text = '';
      try {
        this.task = L.startGenerate({
          ai,
          model: storage.getSettings().model,
          template: this.tpl,
          values: this.values,
          idleMs: this.streamIdleMs, // 默认 30 秒；测试里可调小
          onText: (delta, full) => { text = full; if (!this._dead) this.setData({ result: full, hasResult: true }); },
          onModelReplaced: () => this.$toast('所选模型已下线，已换成混元 4 Flash', 'warn', 3000)
        });
        const res = await this.task.done;
        text = res.text || text;
        if (this._dead) return;
        const notes = [];
        if (res.stopped) notes.push('已停止，下面是已生成的部分');
        if (res.degraded) notes.push('当前环境不支持流式，已整段返回');
        if (res.interrupted) notes.push('已中断：长时间没有收到新内容');
        this.setData({
          result: text,
          hasResult: !!text,
          faved: storage.isFav('copy', text),
          notice: notes.join('；'),
          genError: res.error ? `生成中断：${res.error.message}（${res.error.code}），已保留已生成的内容` : ''
        });
      } catch (e) {
        if (this._dead) return;
        // 失败时保留已经生成出来的内容，方便用户继续用
        this.setData({ genError: e && e.message ? `${e.message}${e.code ? `（${e.code}）` : ''}` : '生成失败，请重试', hasResult: !!text, result: text });
      } finally {
        this.task = null;
        if (!this._dead) this.setData({ generating: false });
      }
    });
  },

  onStop() {
    if (this.task) this.task.stop();
  },

  // ---------- 结果 ----------

  // 用户直接在结果框里改字
  onResultInput(e) {
    const result = e.detail.value;
    this.setData({ result, hasResult: !!result.trim(), faved: storage.isFav('copy', result) });
  },

  onCopy() {
    return this.$lock('copy', async () => {
      if (!this.data.result.trim()) { this.$toast('还没有可复制的内容', 'warn'); return; }
      await this.$copy(this.data.result, '已复制');
    });
  },

  onFav() {
    return this.$lock('fav', async () => {
      const text = this.data.result;
      if (this.data.faved) {
        const fav = storage.listFavs('copy').find((f) => String(f.content).trim() === text.trim());
        if (fav) storage.removeFav(fav.id);
        this.setData({ faved: false });
        this.$toast('已取消收藏', 'success');
        return;
      }
      const res = storage.addFav(L.favPayload(this.tpl, text));
      if (res.ok || res.code === 'E_DUP') this.setData({ faved: true });
      if (res.ok) this.$toast('已收藏', 'success');
      else this.$toast(res.message || '收藏失败', res.code === 'E_DUP' ? 'info' : 'error');
    });
  }
});
