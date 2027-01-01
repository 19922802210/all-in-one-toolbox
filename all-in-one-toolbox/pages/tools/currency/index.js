const { createPage } = require('../../../utils/page');
const { storage } = require('../../../utils/storage');
const { t } = require('../../../utils/i18n');
const tools = require('../logic');
const L = require('./logic');
const URL = 'https://api.frankfurter.dev/v1/latest';
const CACHE = 'fx:frankfurter-v1';

// 来源和错误文案按当前语言取；界面语言切换时用 key 重新取词
const SOURCE_KEYS = { cache: 'tool_currency.cacheSource', remote: 'tool_currency.remoteSource' };
const ERROR_KEYS = { noNetwork: 'tool_currency.noNetwork', cacheSaveFailed: 'tool_currency.cacheSaveFailed', staleCache: 'tool_currency.staleCache', noRates: 'tool_currency.noRates' };
const sourceText = (key) => (SOURCE_KEYS[key] ? t(SOURCE_KEYS[key]) : '');
const errorText = (key) => (ERROR_KEYS[key] ? t(ERROR_KEYS[key]) : '');

createPage({
  i18n: ['tl', 'tool_currency'],
  navTitleKey: 'toolsCfg.currency.name',
  data: { currencies: L.CURRENCIES, baseIdx: 0, targetIndexes: [1, 2, 3, 4], amount: '1', rows: [], date: '', source: '', sourceKey: '', meta: '', loading: false, error: '', errorKey: '', rates: {} },

  // 切换语言：币种名、来源、错误和汇率日期说明重新取词
  onLangChange() {
    const source = sourceText(this.data.sourceKey);
    this.setData({
      currencies: L.CURRENCIES.map((c) => ({ id: c.id, name: c.name })),
      source,
      error: errorText(this.data.errorKey),
      meta: this.data.date ? t('tool_currency.rateMeta', { source, date: this.data.date }) : ''
    });
    this.recalc();
  },

  onLoad() {
    storage.pushRecent(tools.recentEntry('currency'));
    const cached = L.snapshot(storage.get(CACHE, null));
    if (cached) this.applyRates(cached, 'cache');
    else this.recalc();
    this.refreshRates();
  },

  applyRates(snapshot, sourceKey) {
    const source = sourceText(sourceKey);
    this.setData({ rates: snapshot.rates, date: snapshot.date, source, sourceKey, meta: t('tool_currency.rateMeta', { source, date: snapshot.date }), error: '', errorKey: '' });
    this.recalc();
  },

  refreshRates() {
    if (this.data.loading) return;
    this.setData({ loading: true });
    if (!wx.request) { this.setData({ loading: false, error: errorText('noNetwork'), errorKey: 'noNetwork' }); return; }
    wx.request({
      url: URL, method: 'GET', timeout: 10000,
      success: (res) => {
        const data = res.statusCode === 200 && L.snapshot(res.data);
        if (!data) { this.failRates(); return; }
        const saved = storage.set(CACHE, data);
        this.applyRates(data, 'remote');
        if (!saved.ok) this.setData({ error: errorText('cacheSaveFailed'), errorKey: 'cacheSaveFailed' });
      },
      fail: () => this.failRates(),
      complete: () => this.setData({ loading: false })
    });
  },

  failRates() {
    const hasCache = !!this.data.date;
    const sourceKey = hasCache ? 'cache' : '';
    const errorKey = hasCache ? 'staleCache' : 'noRates';
    this.setData({ sourceKey, source: sourceText(sourceKey), errorKey, error: errorText(errorKey), meta: hasCache ? t('tool_currency.rateMeta', { source: sourceText(sourceKey), date: this.data.date }) : '' });
  },

  onRefresh() { this.refreshRates(); },
  onInput(e) { this.setData({ amount: e.detail.value }); this.recalc(); },
  onPickBase(e) { const index = Number(e.detail.value); if (!Number.isInteger(index) || !L.CURRENCIES[index]) return; this.setData({ baseIdx: index }); this.recalc(); },
  onPickTarget(e) {
    const row = Number(e.currentTarget.dataset.row), idx = Number(e.detail.value);
    if (!Number.isInteger(row) || row < 0 || row >= this.data.targetIndexes.length || !L.CURRENCIES[idx]) return;
    const targets = this.data.targetIndexes.slice(); targets[row] = idx; this.setData({ targetIndexes: targets }); this.recalc();
  },
  recalc() {
    const { amount, baseIdx, targetIndexes, rates } = this.data;
    const base = L.CURRENCIES[baseIdx];
    const rows = targetIndexes.map((index, rowId) => {
      const currency = L.CURRENCIES[index];
      return { index, rowId, name: currency.name, value: base ? L.convert(amount, base.id, currency.id, rates) : null };
    });
    this.setData({ rows });
  },
  onCopy() {
    const base = L.CURRENCIES[this.data.baseIdx];
    const rows = this.data.rows.filter((r) => r.value !== null);
    if (!base || !rows.length) { this.$toast(t('tool_currency.noCopy'), 'warn'); return; }
    return this.$lock('copy', () => this.$copy(`${this.data.amount} ${base.id}\n` + rows.map((r) => `${r.name}: ${r.value}`).join('\n') + `\n${t('tool_currency.copyRateDate', { date: this.data.date })}`, t('tool_currency.copied')));
  }
});
