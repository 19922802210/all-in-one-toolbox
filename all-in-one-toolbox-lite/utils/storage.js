// 本地存储封装。页面不得直接调用 wx.setStorage*
// 简洁版只保存：设置、当前对话消息、输入草稿、用量统计（不展示，只做本地估算）
const i18n = require('./i18n');

const KEY_LIMIT = 800 * 1024; // 单 key 软上限
const LIMITS = { messages: 200, draft: 50 * 1024 };
const DEFAULT_SETTINGS = { v: 1, theme: 'system', lang: 'auto', model: 'hy4-flash' };
const P = 'lite:';

const wxAdapter = {
  get: (k) => wx.getStorageSync(k),
  set: (k, v) => wx.setStorageSync(k, v),
  remove: (k) => wx.removeStorageSync(k),
  keys: () => wx.getStorageInfoSync().keys
};

// UTF-8 字节数
function byteSize(val) {
  const s = JSON.stringify(val === undefined ? null : val);
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff) { n += 4; i++; }
    else n += 3;
  }
  return n;
}

// 辅助数据（草稿、用量统计）写失败时轻提示，同一类 60 秒内最多提示一次
const AUX_GAP = 60000;
function defaultAuxNotifier(text) {
  if (typeof wx !== 'undefined' && wx && typeof wx.showToast === 'function') wx.showToast({ title: text, icon: 'none', duration: 2500 });
}
function auxText(what, res) {
  if (res.code === 'E_TOO_BIG') return i18n.t('storage.auxTooBig', { what });
  return i18n.t('storage.auxNoSpace', { what });
}

const ok = (data, extra) => Object.assign({ ok: true, data }, extra);
const err = (code, message) => ({ ok: false, code, message });

// opts.notifyAux(text, { what, code })：辅助数据写失败时调用，默认 wx.showToast
function createStorage(adapter = wxAdapter, opts = {}) {
  const notifyAux = opts.notifyAux || defaultAuxNotifier;
  const now = opts.now || Date.now;
  const auxLast = {};
  function reportAux(what, res) {
    if (!res || res.ok) return res;
    const t = now();
    if (auxLast[what] !== undefined && t - auxLast[what] < AUX_GAP) return res;
    auxLast[what] = t;
    try { notifyAux(auxText(what, res), { what, code: res.code }); } catch (e) { /* 提示失败不影响调用方 */ }
    return res;
  }
  function get(key, def) {
    try {
      const v = adapter.get(P + key);
      return v === '' || v === undefined || v === null ? def : v;
    } catch (e) {
      return def;
    }
  }
  function set(key, val) {
    if (byteSize(val) > KEY_LIMIT) return err('E_TOO_BIG', i18n.t('storage.tooBig'));
    try {
      adapter.set(P + key, val);
      return { ok: true };
    } catch (e) {
      return err('E_STORAGE', i18n.t('storage.noSpace'));
    }
  }
  function remove(key) {
    try {
      adapter.remove(P + key);
      return { ok: true };
    } catch (e) {
      return err('E_STORAGE', i18n.t('storage.removeFailed'));
    }
  }
  const allKeys = () => {
    try {
      return adapter.keys().filter((k) => k.startsWith(P)).map((k) => k.slice(P.length));
    } catch (e) {
      return [];
    }
  };

  // ---- 设置 ----
  const getSettings = () => {
    const raw = get('settings', {});
    const settings = Object.assign({}, DEFAULT_SETTINGS, raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {});
    settings.theme = ['system', 'light', 'dark'].includes(settings.theme) ? settings.theme : DEFAULT_SETTINGS.theme;
    settings.lang = ['auto', 'zh', 'en'].includes(settings.lang) ? settings.lang : DEFAULT_SETTINGS.lang;
    if (typeof settings.model !== 'string') settings.model = DEFAULT_SETTINGS.model;
    return settings;
  };
  function patchSettings(partial) {
    const next = Object.assign(getSettings(), partial);
    const res = set('settings', next);
    return res.ok ? ok(next) : res;
  }

  // ---- 当前对话（单会话）----
  const getMessages = () => {
    const list = get('chat', []);
    return Array.isArray(list) ? list.filter((m) => m && typeof m === 'object') : [];
  };
  function saveMessages(msgs) {
    let list = (Array.isArray(msgs) ? msgs : []).slice(-LIMITS.messages);
    while (list.length > 1 && byteSize(list) > KEY_LIMIT) list = list.slice(1);
    const res = set('chat', list);
    if (!res.ok) return res;
    return ok(list, { trimmed: Math.max(0, (msgs || []).length - list.length) });
  }
  const clearChat = () => remove('chat');

  // ---- 草稿 ----
  const getDraft = (name) => get('draft:' + name, null);
  function setDraft(name, val) {
    if (byteSize(val) > LIMITS.draft) return reportAux(i18n.t('storage.whatDraft'), err('E_TOO_BIG', i18n.t('storage.tooBig')));
    return reportAux(i18n.t('storage.whatDraft'), set('draft:' + name, val));
  }

  return {
    get, set, remove, allKeys, byteSize,
    getSettings, patchSettings,
    getMessages, saveMessages, clearChat,
    getDraft, setDraft, reportAux
  };
}

module.exports = { storage: createStorage(), createStorage, byteSize, LIMITS, DEFAULT_SETTINGS };
