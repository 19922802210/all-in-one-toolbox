// 备份页：导出（复制 JSON / 写文件分享）、导入（粘贴 / 选文件）、摘要确认
const { createPage } = require('../../utils/page');
const { storage } = require('../../utils/storage');
const backupLib = require('../../utils/backup');
const L = require('./logic');

createPage({
  data: {
    state: 'loading', // loading | ready | error
    errorInfo: { code: '', message: '' },
    current: [],
    importText: '',
    canImport: false,
    result: null, // {ok, text} 最近一次导入结果
    rescue: '' // 回滚失败时原数据的备份文本
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    try {
      this.setData({ state: 'ready', current: L.summaryLines(L.currentSummary(storage)) });
    } catch (e) {
      this.setData({ state: 'error', errorInfo: { code: 'E_READ', message: '读取本地数据失败，请重试' } });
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
        if (done) this.$toast(`已复制备份（${out.sizeText}），请粘贴到安全的地方保存`, 'success', 3000);
      } catch (e) {
        this.$toast('生成备份失败', 'error');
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
        return this.$toast('生成备份失败', 'error');
      }
      const res = await backupLib.exportToFile(out.backup);
      if (res.ok) this.$toast('已分享，请在聊天里保存文件', 'success');
      else if (/cancel/.test(res.error || '')) this.$toast('已取消', 'info');
      else this.$toast(`${res.error || '分享失败'}，可改用「复制 JSON」`, 'warn', 3500);
    });
  },

  // 回滚失败时：把原数据备份复制出来
  onCopyRescue() {
    if (!this.data.rescue) return undefined;
    return this.$lock('rescue', async () => {
      const done = await this.$copy(this.data.rescue);
      if (done) this.$toast('已复制原数据备份，请粘贴到安全的地方', 'success', 3000);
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
        if (!res.cancelled) this.$toast(res.error || '读取文件失败', 'error');
        return;
      }
      this.setData({ importText: res.text, canImport: !!res.text.trim(), result: null });
      this.$toast('已读入文件，请点「校验并导入」', 'success');
    });
  },

  // 先校验再确认，校验失败不写任何数据
  onImport() {
    return this.$lock('import', async () => {
      const parsed = L.parseImport(this.data.importText);
      if (!parsed.ok) {
        this.setData({ result: { ok: false, text: parsed.error } });
        return this.$toast('校验失败，现有数据没有改动', 'error');
      }
      const yes = await this.$confirm({ title: '确认导入', content: L.confirmContent(parsed.summary), confirmText: '导入', danger: true });
      if (!yes) return;
      const res = L.runImport(storage, parsed.backup);
      if (!res.ok) {
        this.setData({ result: { ok: false, text: L.failText(res) }, rescue: res.rolledBack ? '' : res.rescue });
        this.refresh();
        return this.$toast(res.rolledBack ? '导入失败，已恢复原数据' : '导入失败，原数据没能全部恢复', 'error', 3500);
      }
      getApp().refreshTheme(); // 设置可能变了，主题立即生效
      const skipped = parsed.summary.dropped ? `已跳过 ${parsed.summary.dropped} 条格式不对的记录。` : '';
      this.setData({ importText: '', canImport: false, rescue: '', result: { ok: true, text: `导入成功，数据已恢复。${skipped}生图记录的图片文件不在备份中，需要重新生成。` } });
      this.refresh();
      this.$toast('导入成功', 'success');
    });
  }
});
