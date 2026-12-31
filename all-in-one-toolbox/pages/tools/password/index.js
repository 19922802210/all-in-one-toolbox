// 随机密码：页面先 await 取够随机字节，再交给纯函数生成
const { createPage } = require('../../../utils/page');
const { storage } = require('../../../utils/storage');
const tools = require('../logic');
const L = require('./logic');

// 取 n 个系统安全随机字节（wx.getRandomValues，基础库 2.15.0 起提供）。
// 拿不到时返回 { bytes:null, message }，页面拒绝生成：Math.random 生成的密码可以被推算，不适合当密码用。
const NO_API = '当前微信版本没有系统安全随机数接口（wx.getRandomValues），为避免生成能被猜到的密码，没有生成。请升级微信后再试';
function getRandomBytes(n) {
  return new Promise((resolve) => {
    if (typeof wx.getRandomValues !== 'function') {
      resolve({ bytes: null, message: NO_API });
      return;
    }
    const failed = (why) => resolve({ bytes: null, message: `系统安全随机数获取失败${why ? '（' + why + '）' : ''}，没有生成密码，请再点一次` });
    try {
      wx.getRandomValues({
        length: n,
        success: (res) => {
          const buf = res && res.randomValues;
          const bytes = buf ? Array.from(new Uint8Array(buf)) : [];
          if (bytes.length < n) failed('返回的随机数长度不对');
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
        strength: `${L.strengthLabel(r.bits)}（约 ${r.bits} 位，字符池 ${r.poolSize} 个）`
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
