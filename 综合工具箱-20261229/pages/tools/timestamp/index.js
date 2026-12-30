// 时间戳转换：时间戳 <-> 日期时间，含「现在」
const { createPage } = require('../../../utils/page');
const { storage } = require('../../../utils/storage');
const tools = require('../logic');
const L = require('./logic');

createPage({
  data: {
    tsInput: '',
    tsError: '',
    tsRows: [],
    dtInput: '',
    dtError: '',
    dtRows: []
  },

  onLoad() {
    storage.pushRecent(tools.recentEntry('timestamp'));
  },

  // 时间戳输入：实时转换，空输入不报错只清空结果
  onTsInput(e) {
    this.convertTs(e.detail.value);
  },

  convertTs(text) {
    if (!String(text).trim()) {
      this.setData({ tsInput: text, tsError: '', tsRows: [] });
      return;
    }
    const r = L.parseTimestamp(text);
    if (!r.ok) {
      this.setData({ tsInput: text, tsError: r.message, tsRows: [] });
      return;
    }
    const d = L.describe(r.ms);
    this.setData({
      tsInput: text,
      tsError: '',
      tsRows: [
        { label: '识别为', value: L.UNIT_NAMES[r.unit] },
        { label: '本地时间', value: d.local },
        { label: 'UTC 时间', value: d.utc },
        { label: '秒', value: d.seconds },
        { label: '毫秒', value: d.milliseconds }
      ]
    });
  },

  // 「现在」：当前时间的毫秒时间戳，同时填到日期框
  onNowTs() {
    const now = Date.now();
    this.convertTs(String(now));
    this.convertDt(L.formatLocal(now));
  },

  onDtInput(e) {
    this.convertDt(e.detail.value);
  },

  convertDt(text) {
    if (!String(text).trim()) {
      this.setData({ dtInput: text, dtError: '', dtRows: [] });
      return;
    }
    const r = L.parseDateTime(text);
    if (!r.ok) {
      this.setData({ dtInput: text, dtError: r.message, dtRows: [] });
      return;
    }
    this.setData({
      dtInput: text,
      dtError: '',
      dtRows: [
        { label: '按时区', value: r.zone },
        { label: '秒', value: String(Math.floor(r.ms / 1000)) },
        { label: '毫秒', value: String(r.ms) },
        { label: 'UTC 时间', value: L.formatUtc(r.ms) }
      ]
    });
  },

  onClear() {
    this.setData({ tsInput: '', tsError: '', tsRows: [], dtInput: '', dtError: '', dtRows: [] });
  },

  // 复制某一行的值
  onCopyRow(e) {
    const value = e.currentTarget.dataset.value;
    if (!value) return undefined;
    return this.$lock('copy', () => this.$copy(value, '已复制'));
  }
});
