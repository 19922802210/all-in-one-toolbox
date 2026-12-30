// 内存版存储适配器
const { createStorage } = require('../utils/storage');

function memory() {
  const map = new Map();
  const adapter = {
    get: (k) => (map.has(k) ? JSON.parse(map.get(k)) : ''),
    set: (k, v) => map.set(k, JSON.stringify(v)),
    remove: (k) => map.delete(k),
    keys: () => [...map.keys()]
  };
  return { map, adapter, storage: createStorage(adapter) };
}

// 工具页的假 wx 页面（Node 模拟，不是真机）：返回页面实例和日志。id 为 pages/tools/ 下的目录名
function setNested(obj, key, value) {
  const parts = key.split('.');
  let o = obj;
  parts.slice(0, -1).forEach((p) => { o = o[p]; });
  o[parts[parts.length - 1]] = value;
}
function toolPage(id, extraWx = {}) {
  const store = new Map();
  const log = { toasts: [], clip: null };
  const app = { globalData: { theme: 'light' }, themeListeners: [], langListeners: [], refreshTheme() { return 'light'; } };
  global.getApp = () => app;
  global.wx = Object.assign({
    getStorageSync: (k) => (store.has(k) ? JSON.parse(store.get(k)) : ''),
    setStorageSync: (k, v) => store.set(k, JSON.stringify(v)),
    removeStorageSync: (k) => store.delete(k),
    getStorageInfoSync: () => ({ keys: [...store.keys()] }),
    setNavigationBarColor() {}, setBackgroundColor() {}, setBackgroundTextStyle() {}, setNavigationBarTitle() {},
    onAppHide() {}, offAppHide() {},
    showModal: (o) => o.success({ confirm: true }),
    setClipboardData: (o) => { log.clip = o.data; o.success(); }
  }, extraWx);
  let def;
  global.Page = (d) => { def = d; };
  const page = require.resolve(`../pages/tools/${id}/index`);
  [page, require.resolve('../utils/page'), require.resolve('../utils/storage'), require.resolve('../utils/clipboard')].forEach((f) => delete require.cache[f]);
  require(page);
  const inst = Object.assign({}, def, {
    data: JSON.parse(JSON.stringify(def.data)),
    setData(p) { Object.keys(p).forEach((k) => (k.startsWith('locks.') ? (this.data.locks[k.slice(6)] = p[k]) : setNested(this.data, k, p[k]))); },
    getTabBar: () => ({ setData() {} }),
    selectComponent(sel) { return sel === '#dl-toast' ? { show: (o) => log.toasts.push(o.text) } : null; }
  });
  inst.onLoad();
  inst.onShow();
  const input = (name, value) => inst[name]({ detail: { value }, currentTarget: { dataset: {} } });
  const tap = (name, dataset = {}) => inst[name]({ currentTarget: { dataset }, detail: {} });
  return { inst, log, input, tap };
}

module.exports = { memory, toolPage };
