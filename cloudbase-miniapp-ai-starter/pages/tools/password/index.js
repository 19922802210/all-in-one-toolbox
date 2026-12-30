// 随机密码：页面先 await 取够随机字节，再交给纯函数生成
const { createPage } = require('../../../utils/page');
const { storage } = require('../../../utils/storage');
const tools = require('../logic');
const L = require('./logic');
const { t } = require('../../../utils/i18n');

// 取 n 个系统安全随机字节（wx.getRandomValues，官方文档写明基础库 2.15.0 起提供）。
// 拿不到时返回 { bytes:null, message }，页面拒绝生成：Math.random 生成的密码可以被推算，不适合当密码用。
function getRandomBytes(n) {
  return new Promise((resolve) => {
    if (typeof wx.getRandomValues !== 'function') {
      resolve({ bytes: null, message: t('tool_password.noApi') });
      return;
    }
    const failed = (why) => resolve({ bytes: null, message: why ? t('tool_password.apiFailedWhy', { why }) : t('tool_password.apiFailed') });
    try {
      wx.getRandomValues({
        length: n,
        success: (res) => {
          const buf = res && res.randomValues;
          const bytes = buf ? Array.from(new Uint8Array(buf)) : [];
          if (bytes.length < n) failed(t('tool_password.shortBytes'));
          else resolve({ bytes });
        },
        fail: (e) => failed(e && e.errMsg)
      });
    } catch (e) {
      failed(e && e.message);
    }
  });
}

createPage({
  i18n: ['tl', 'tool_password'],
  navTitleKey: 'tools.password.name',
  data: {
    length: 16,
    opts: { lower: true, upper: true, digit: true, symbol: false, noAmbiguous: false },
    switches: [],
    password: '',
    strength: '',
    error: ''
  },

  onLoad() {
    storage.pushRecent(tools.recentEntry('password'));
  },

  // 选项名称随语言变化（onLoad 时 createPage 也会调用一次）
  onLangChange() {
    this.setData({
      switches: [
        { key: 'lower', name: t('tool_password.optLower') },
        { key: 'upper', name: t('tool_password.optUpper') },
        { key: 'digit', name: t('tool_password.optDigit') },
        { key: 'symbol', name: t('tool_password.optSymbol') },
        { key: 'noAmbiguous', name: t('tool_password.optNoAmbiguous') }
      ]
    });
  },

  // 拖动滑块时只更新显示，松手后记录
  onLenChanging(e) {
    this.setData({ length: e.detail.value });
  },
  onLenChange(e) {
    this.setData({ length: e.detail.value });
  },

  onToggle(e) {
    const key = e.currentTarget.dataset.key;
    this.setData({ ['opts.' + key]: !this.data.opts[key] });
  },

  // 生成：被 await 的方法必须 return $lock，防止重复点击
  onGenerate() {
    return this.$lock('gen', async () => {
      const { length, opts } = this.data;
      // 先检查参数，避免白白取随机数
      const problem = L.check(Object.assign({ length }, opts));
      if (problem) {
        this.setData({ error: problem, password: '', strength: '' });
        return;
      }
      const { bytes, message } = await getRandomBytes(L.bytesNeeded(length));
      if (!bytes) {
        this.setData({ error: message, password: '', strength: '' });
        return;
      }
      const r = L.generate(Object.assign({ length }, opts), bytes);
      if (!r.ok) {
        this.setData({ error: r.message, password: '', strength: '' });
        return;
      }
      this.setData({
        error: '',
        password: r.text,
        strength: t('tool_password.strengthText', { label: L.strengthLabel(r.bits), bits: r.bits })
      });
    });
  },

  onCopy() {
    if (!this.data.password) {
      this.$toast(t('tool_password.copyFirst'), 'warn');
      return undefined;
    }
    return this.$lock('copy', () => this.$copy(this.data.password, t('common.copied')));
  }
});
