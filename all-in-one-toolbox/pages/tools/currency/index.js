const { createPage } = require('../../../utils/page');
const { storage } = require('../../../utils/storage');
const tools = require('../logic');
const L = require('./logic');
const URL = 'https://api.frankfurter.dev/v1/latest';
const CACHE = 'fx:frankfurter-v1';
createPage({
  data: { currencies:L.CURRENCIES, baseIdx:0, targetIndexes:[1,2,3,4], amount:'1', rows:[], date:'', source:'', loading:false, error:'', rates:{} },
  onLoad() {
    storage.pushRecent(tools.recentEntry('currency'));
    const cached = L.snapshot(storage.get(CACHE, null));
    if (cached) this.applyRates(cached, '离线缓存');
    else this.recalc();
    this.refreshRates();
  },
  applyRates(snapshot, source) {
    this.setData({ rates:snapshot.rates, date:snapshot.date, source, error:'' });
    this.recalc();
  },
  refreshRates() {
    if (this.data.loading) return;
    this.setData({ loading:true });
    if (!wx.request) { this.setData({loading:false, error:'无法联网；请先联网更新汇率'}); return; }
    wx.request({url:URL, method:'GET', timeout:10000,
      success:(res) => {
        const data = res.statusCode === 200 && L.snapshot(res.data);
        if (!data) { this.failRates(); return; }
        const saved = storage.set(CACHE, data);
        this.applyRates(data, 'Frankfurter 参考汇率');
        if (!saved.ok) this.setData({error:'汇率已更新，但缓存保存失败'});
      },
      fail:() => this.failRates(), complete:() => this.setData({loading:false})
    });
  },
  failRates() {
    const hasCache = !!this.data.date;
    this.setData({source:hasCache ? '离线缓存' : '', error:hasCache ? '更新失败，使用上次缓存；请留意日期' : '暂无汇率，请联网后重试'});
  },
  onRefresh() { this.refreshRates(); },
  onInput(e) { this.setData({amount:e.detail.value}); this.recalc(); },
  onPickBase(e) { const index = Number(e.detail.value); if (!Number.isInteger(index) || !L.CURRENCIES[index]) return; this.setData({baseIdx:index}); this.recalc(); },
  onPickTarget(e) {
    const row = Number(e.currentTarget.dataset.row), idx = Number(e.detail.value);
    if (!Number.isInteger(row) || row < 0 || row >= this.data.targetIndexes.length || !L.CURRENCIES[idx]) return;
    const targets = this.data.targetIndexes.slice(); targets[row] = idx; this.setData({targetIndexes:targets}); this.recalc();
  },
  recalc() {
    const {amount, baseIdx, targetIndexes, rates} = this.data;
    const base = L.CURRENCIES[baseIdx];
    const rows = targetIndexes.map((index, rowId) => {
      const currency = L.CURRENCIES[index];
      return {index, rowId, name:currency.name, value:base ? L.convert(amount, base.id, currency.id, rates) : null};
    });
    this.setData({rows});
  },
  onCopy() {
    const base = L.CURRENCIES[this.data.baseIdx];
    const rows = this.data.rows.filter((r) => r.value !== null);
    if (!base || !rows.length) { this.$toast('暂无可复制的结果', 'warn'); return; }
    return this.$lock('copy', () => this.$copy(`${this.data.amount} ${base.id}\n` + rows.map((r) => `${r.name}: ${r.value}`).join('\n') + `\n汇率日期：${this.data.date}`, '已复制'));
  }
});
