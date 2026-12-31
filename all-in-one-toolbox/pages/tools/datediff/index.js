// 日期间隔：两个日期之间的天数、周数、月年差、工作日
const { createPage } = require('../../../utils/page');
const { storage } = require('../../../utils/storage');
const tools = require('../logic');
const L = require('./logic');

const pad = (n) => String(n).padStart(2, '0');
// 今天（本地日期）YYYY-MM-DD
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

createPage({
  data: {
    start: '',
    end: '',
    includeEnd: false,
    rows: [],
    text: '',
    error: '',
    reversedNote: ''
  },

  onLoad() {
    storage.pushRecent(tools.recentEntry('datediff'));
  },

  onPickStart(e) {
    this.setData({ start: e.detail.value });
    this.calc();
  },

  onPickEnd(e) {
    this.setData({ end: e.detail.value });
    this.calc();
  },

  // 快捷：把开始日期设为今天
  onStartToday() {
    this.setData({ start: today() });
    this.calc();
  },

  onEndToday() {
    this.setData({ end: today() });
    this.calc();
  },

  onToggleEnd() {
    this.setData({ includeEnd: !this.data.includeEnd });
    this.calc();
  },

  // 两个日期都选好后自动计算
  calc() {
    const { start, end, includeEnd } = this.data;
    if (!start || !end) {
      this.setData({ rows: [], text: '', error: '', reversedNote: '' });
      return;
    }
    const r = L.diff(start, end, { includeEnd });
    if (!r.ok) {
      this.setData({ rows: [], text: '', error: r.message, reversedNote: '' });
      return;
    }
    this.setData({
      error: '',
      reversedNote: r.reversed ? '开始日期晚于结束日期，已按相反顺序计算' : '',
      text: L.toText(r, start, end),
      rows: [
        { label: '相差天数', value: `${r.days} 天` },
        { label: '相差周数', value: `${r.weeks} 周 ${r.weekDays} 天` },
        { label: '年月日', value: `${r.years} 年 ${r.months} 个月 ${r.remainDays} 天` },
        { label: '工作日', value: `${r.workdays} 天` }
      ]
    });
  },

  onCopy() {
    if (!this.data.text) {
      this.$toast('请先选择开始和结束日期', 'warn');
      return undefined;
    }
    return this.$lock('copy', () => this.$copy(this.data.text, '已复制'));
  },

  onClear() {
    this.setData({ start: '', end: '', rows: [], text: '', error: '', reversedNote: '' });
  }
});
