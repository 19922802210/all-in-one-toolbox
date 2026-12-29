// 设置页：主题、默认模型、上下文轮数、温度、清空数据
const { createPage } = require('../../utils/page');
const { storage } = require('../../utils/storage');
const L = require('./logic');

createPage({
  data: {
    state: 'loading', // loading | ready | error
    errorInfo: { code: '', message: '' },
    themes: L.themeRows('system'),
    models: [],
    rounds: 6,
    tempInt: 7,
    tempText: '0.7',
    clearItems: L.CLEAR_ITEMS
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    try {
      const s = storage.getSettings();
      const temp = L.clampTemperature(s.temperature);
      this.setData({
        state: 'ready',
        themes: L.themeRows(s.theme),
        models: L.modelRows(s.model),
        rounds: L.clampRounds(s.rounds),
        tempInt: Math.round(temp * 10),
        tempText: temp.toFixed(1)
      });
    } catch (e) {
      this.setData({ state: 'error', errorInfo: { code: 'E_READ', message: '读取设置失败，请重试' } });
    }
  },

  onRetry() {
    this.setData({ state: 'loading' });
    this.refresh();
  },

  // 主题三选一：app.setTheme 负责保存、通知所有页面和导航栏
  onPickTheme(e) {
    const res = getApp().setTheme(e.currentTarget.dataset.key);
    if (res && res.ok === false) this.$toast(res.message || '保存失败', 'error');
    this.setData({ themes: L.themeRows(e.currentTarget.dataset.key) });
  },

  onPickModel(e) {
    const { id, disabled } = e.currentTarget.dataset;
    if (disabled) return this.$toast('该模型已下线，不能选择', 'warn');
    const res = storage.patchSettings({ model: id });
    if (!res.ok) return this.$toast(res.message || '保存失败', 'error');
    this.setData({ models: L.modelRows(id) });
  },

  onRoundsChanging(e) {
    this.setData({ rounds: e.detail.value });
  },

  onRoundsChange(e) {
    const rounds = L.clampRounds(e.detail.value);
    const res = storage.patchSettings({ rounds });
    if (!res.ok) this.$toast(res.message || '保存失败', 'error');
    this.setData({ rounds });
  },

  onTempChanging(e) {
    this.setData({ tempText: (e.detail.value / 10).toFixed(1) });
  },

  onTempChange(e) {
    const temperature = L.clampTemperature(e.detail.value / 10);
    const res = storage.patchSettings({ temperature });
    if (!res.ok) this.$toast(res.message || '保存失败', 'error');
    this.setData({ tempInt: Math.round(temperature * 10), tempText: temperature.toFixed(1) });
  },

  // 清空：二次确认后执行，设置不受影响
  onClear(e) {
    const item = L.findClearItem(e.currentTarget.dataset.key);
    if (!item) return;
    return this.$lock('clear', async () => {
      const ok = await this.$confirm({ title: `清空${item.name}`, content: `${item.desc}会被永久删除，不能恢复。确定清空吗？`, confirmText: '清空', danger: true });
      if (!ok) return;
      const res = L.runClear(storage, item.key, (filePath) => this.removeFile(filePath));
      if (!res.ok) return this.$toast(res.message || '清空失败', 'error');
      this.$toast(`已清空${item.name}`, 'success');
    });
  },

  // 删除已保存的图片文件，失败忽略（文件可能已被系统清掉）
  removeFile(filePath) {
    try {
      wx.getFileSystemManager().removeSavedFile({ filePath, fail() {} });
    } catch (e) { /* 忽略 */ }
  }
});
