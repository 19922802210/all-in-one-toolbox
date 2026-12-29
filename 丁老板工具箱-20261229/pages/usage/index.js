// 用量页：总览 + 按模型列表，数据均为本地估算
const { createPage } = require('../../utils/page');
const usage = require('../../services/usage');
const L = require('./logic');

createPage({
  data: {
    state: 'loading', // loading | ready | empty | error
    errorInfo: { code: '', message: '' },
    total: null,
    rows: [],
    sinceText: ''
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    try {
      const view = L.shapeSummary(usage.summary());
      this.setData({ total: view.total, rows: view.rows, sinceText: view.sinceText, state: view.empty ? 'empty' : 'ready' });
    } catch (e) {
      this.setData({ state: 'error', errorInfo: { code: 'E_READ', message: '读取用量失败，请重试' } });
    }
  },

  onRetry() {
    this.setData({ state: 'loading' });
    this.refresh();
  },

  // 空状态的按钮：去对话页产生第一条记录
  onGoChat() {
    this.$go('/pages/chat/index');
  },

  // 重置：二次确认后清掉本地用量记录
  onReset() {
    return this.$lock('clear', async () => {
      const ok = await this.$confirm({ title: '重置用量', content: '本地的用量统计会被清零，不影响云端额度。确定重置吗？', confirmText: '重置', danger: true });
      if (!ok) return;
      const res = usage.reset();
      if (!res.ok) return this.$toast(res.message || '重置失败', 'error');
      this.$toast('已重置', 'success');
      this.refresh();
    });
  }
});
