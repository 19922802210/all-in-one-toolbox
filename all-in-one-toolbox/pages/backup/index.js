// 备份页：导出（复制 JSON / 写文件分享）、导入（粘贴 / 选文件）、摘要确认
const { createPage } = require('../../utils/page');
const { storage } = require('../../utils/storage');
const backupLib = require('../../utils/backup');
const { t } = require('../../utils/i18n');
const L = require('./logic');

createPage({
  i18n: ['backup'],
  data: {
    state: 'loading', // loading | ready | error
    errorInfo: { code: '', message: '' },
    current: [],
    importText: '',
    canImport: false,
    result: null, // {ok, text} 最近一次导入结果
    rescue: '' // 回滚失败时原数据的备份文本
  },

  // 切换语言：数据概况重新取词
  onLangChange() {
    this.refresh();
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    try {
      this.setData({ state: 'ready', current: L.summaryLines(L.currentSummary(storage)) });
    } catch (e) {
      this.setData({ state: 'error', errorInfo: { code: 'E_READ', message: t('backup.readFailed') } });
    }
  },

  onRetry() {
    this.setData({ state: 'loading' });
    this.refresh();
  },

  // ---------- 导出 ----------

  exportData() {
    return L.buildExport(storage, { appVersion: getApp().globalData.version });
  },

  onCopyJson() {
    return this.$lock('export', async () => {
      try {
        const out = this.exportData();
        const done = await this.$copy(out.text);
        if (done) this.$toast(t('backup.copiedBackup', { size: out.sizeText }), 'success', 3000);
      } catch (e) {
        this.$toast(t('backup.makeFailed'), 'error');
      }
    });
  },

  // 写成文件并分享到聊天；不支持时提示改用复制
  onShareFile() {
    return this.$lock('export', async () => {
      let out;
      try {
        out = this.exportData();
      } catch (e) {
        return this.$toast(t('backup.makeFailed'), 'error');
      }
      const res = await backupLib.exportToFile(out.backup);
      if (res.ok) this.$toast(t('backup.shared'), 'success');
      else if (/cancel/.test(res.error || '')) this.$toast(t('backup.cancelled'), 'info');
      else this.$toast(`${res.error || t('backup.shareFailed')}${t('backup.useCopyJson')}`, 'warn', 3500);
    });
  },

  // 回滚失败时：把原数据备份复制出来
  onCopyRescue() {
    if (!this.data.rescue) return undefined;
    return this.$lock('rescue', async () => {
      const done = await this.$copy(this.data.rescue);
      if (done) this.$toast(t('backup.copiedRescue'), 'success', 3000);
    });
  },

  // ---------- 导入 ----------

  onImportInput(e) {
    const importText = e.detail.value;
    this.setData({ importText, canImport: !!importText.trim() });
  },

  onClearInput() {
    this.setData({ importText: '', canImport: false });
  },

  // 选 .json 文件：读出文本放进输入框，由用户再点导入
  onPickFile() {
    return this.$lock('import', async () => {
      const res = await backupLib.readFromChosenFile();
      if (!res.ok) {
        if (!res.cancelled) this.$toast(res.error || t('backup.readFileFailed'), 'error');
        return;
      }
      this.setData({ importText: res.text, canImport: !!res.text.trim(), result: null });
      this.$toast(t('backup.fileLoaded'), 'success');
    });
  },

  // 先校验再确认，校验失败不写任何数据
  onImport() {
    return this.$lock('import', async () => {
      const parsed = L.parseImport(this.data.importText);
      if (!parsed.ok) {
        this.setData({ result: { ok: false, text: parsed.error } });
        return this.$toast(t('backup.verifyFailed'), 'error');
      }
      const yes = await this.$confirm({ title: t('backup.confirmTitle'), content: L.confirmContent(parsed.summary), confirmText: t('backup.confirmBtn'), danger: true });
      if (!yes) return;
      const res = L.runImport(storage, parsed.backup);
      if (!res.ok) {
        this.setData({ result: { ok: false, text: L.failText(res) }, rescue: res.rolledBack ? '' : res.rescue });
        this.refresh();
        return this.$toast(res.rolledBack ? t('backup.importFailedRolledBack') : t('backup.importFailedLost'), 'error', 3500);
      }
      const app = getApp();
      app.refreshTheme(); // 设置可能变了，主题立即生效
      if (typeof app.refreshLang === 'function') app.refreshLang(); // 备份里的语言偏好也立即生效（旧备份没有该字段时回到默认 auto）
      const skipped = parsed.summary.dropped ? t('backup.importSkipped', { n: parsed.summary.dropped }) : '';
      this.setData({ importText: '', canImport: false, rescue: '', result: { ok: true, text: t('backup.importDone', { skipped }) } });
      this.refresh();
      this.$toast(t('backup.importOk'), 'success');
    });
  }
});
