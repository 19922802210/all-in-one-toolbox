// 随机密码：页面先 await 取够随机字节，再交给纯函数生成
const { createPage } = require('../../../utils/page');
const { storage } = require('../../../utils/storage');
const tools = require('../logic');
const L = require('./logic');

// 取 n 个随机字节：优先 wx.getRandomValues（系统安全随机数），不可用时降级 Math.random 并标注
function getRandomBytes(n) {
  return new Promise((resolve) => {
    const fallback = () => resolve({ bytes: L.fallbackBytes(n), secure: false });
    if (typeof wx.getRandomValues !== 'function') {
      fallback();
      return;
    }
    wx.getRandomValues({
      length: n,
      success: (res) => resolve({ bytes: Array.from(new Uint8Array(res.randomValues)), secure: true }),
      fail: fallback
    });
  });
}

createPage({
  data: {
    length: 16,
    opts: { lower: true, upper: true, digit: true, symbol: false, noAmbiguous: false },
    switches: [
      { key: 'lower', name: '小写字母' },
      { key: 'upper', name: '大写字母' },
      { key: 'digit', name: '数字' },
      { key: 'symbol', name: '符号' },
      { key: 'noAmbiguous', name: '排除易混淆字符' }
    ],
    password: '',
    strength: '',
    sourceNote: '',
    error: ''
  },

  onLoad() {
    storage.pushRecent(tools.recentEntry('password'));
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
        this.setData({ error: problem, password: '', strength: '', sourceNote: '' });
        return;
      }
      const { bytes, secure } = await getRandomBytes(L.bytesNeeded(length));
      const r = L.generate(Object.assign({ length }, opts), bytes);
      if (!r.ok) {
        this.setData({ error: r.message, password: '', strength: '', sourceNote: '' });
        return;
      }
      this.setData({
        error: '',
        password: r.text,
        strength: `${L.strengthLabel(r.bits)}（约 ${r.bits} 位）`,
        sourceNote: secure ? '' : '当前环境无法使用系统随机数，已降级为 Math.random 生成，不建议用于重要账号'
      });
    });
  },

  onCopy() {
    if (!this.data.password) {
      this.$toast('请先点「生成密码」', 'warn');
      return undefined;
    }
    return this.$lock('copy', () => this.$copy(this.data.password, '已复制'));
  }
});
