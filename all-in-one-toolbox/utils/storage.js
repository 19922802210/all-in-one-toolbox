// 本地存储封装。页面不得直接调用 wx.setStorage*
const { t } = require('./i18n');
const KEY_LIMIT = 800 * 1024; // 单 key 软上限
const LIMITS = { messages: 200, sessions: 50, gallery: 100, favs: 300, recent: 20, draft: 50 * 1024 };
const DEFAULT_SETTINGS = { v: 1, theme: 'system', lang: 'auto', model: 'hy4-flash', rounds: 6, temperature: 0.7, promptId: 'general', customPrompts: [] };
const P = 'dl:';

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

let seq = 0;
const newId = (prefix) => `${prefix}_${Date.now().toString(36)}_${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// 辅助数据（最近使用、草稿、用量统计）写失败时轻提示一次。
// 这些数据丢了不影响主流程，所以只轻提示，同一类 60 秒内最多提示一次，避免输入时反复弹出。
const AUX_GAP = 60000;
const AUX_WHAT = ['recent', 'draft', 'usage'];
function defaultAuxNotifier(text) {
  if (typeof wx !== 'undefined' && wx && typeof wx.showToast === 'function') wx.showToast({ title: text, icon: 'none', duration: 2500 });
}
// what：recent | draft | usage，文案在 locales 的 storage.aux 分区
function auxText(what, res) {
  const name = t('storage.aux.' + what);
  return res.code === 'E_TOO_BIG' ? t('storage.aux.tooBig', { what: name }) : t('storage.aux.noSpace', { what: name });
}

const ok = (data, extra) => Object.assign({ ok: true, data }, extra);
const err = (code, message) => ({ ok: false, code, message });

// opts.notifyAux(text, { what, code })：辅助数据写失败时调用，默认 wx.showToast
function createStorage(adapter = wxAdapter, opts = {}) {
  const notifyAux = opts.notifyAux || defaultAuxNotifier;
  const now = opts.now || Date.now;
  const auxLast = {};
  // 返回原结果；失败且不在冷却期内时提示一次
  function reportAux(what, res) {
    if (!res || res.ok || !AUX_WHAT.includes(what)) return res;
    const at = now();
    if (auxLast[what] !== undefined && at - auxLast[what] < AUX_GAP) return res;
    auxLast[what] = at;
    try { notifyAux(auxText(what, res), { what: t('storage.aux.' + what), code: res.code }); } catch (e) { /* 提示失败不影响调用方 */ }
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
    if (byteSize(val) > KEY_LIMIT) return err('E_TOO_BIG', t('storage.tooBig'));
    try {
      adapter.set(P + key, val);
      return { ok: true };
    } catch (e) {
      return err('E_STORAGE', t('storage.noSpace'));
    }
  }
  function remove(key) {
    try {
      adapter.remove(P + key);
      return { ok: true };
    } catch (e) {
      return err('E_STORAGE', t('storage.removeFailed'));
    }
  }
  const allKeys = () => {
    try {
      return adapter.keys().filter((k) => k.startsWith(P)).map((k) => k.slice(P.length));
    } catch (e) {
      return [];
    }
  };

  const getArray = (key) => { const value = get(key, []); return Array.isArray(value) ? value.filter((item) => item && typeof item === 'object') : []; };

  // ---- 设置 ----
  const getSettings = () => {
    const raw = get('settings', {});
    const settings = Object.assign({}, DEFAULT_SETTINGS, raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {});
    if (!Array.isArray(settings.customPrompts)) settings.customPrompts = [];
    else settings.customPrompts = settings.customPrompts.filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && typeof x.text === 'string');
    return settings;
  };
  function patchSettings(partial) {
    const next = Object.assign(getSettings(), partial);
    next.customPrompts = (next.customPrompts || []).slice(0, 5).map((x) => Object.assign({}, x, { text: String(x.text).slice(0, 2000) }));
    const res = set('settings', next);
    return res.ok ? ok(next) : res;
  }

  // ---- 会话 ----
  const listSessions = () => getArray('sessions').slice().sort((a, b) => b.updatedAt - a.updatedAt);
  function createSession({ model = 'hy4-flash', promptId = 'general', title = t('storage.newSession') } = {}) {
    const list = get('sessions', []);
    if (list.length >= LIMITS.sessions) return err('E_LIMIT', t('storage.sessionFull', { n: LIMITS.sessions }));
    const session = { id: newId('s'), title, model, promptId, updatedAt: Date.now(), count: 0, preview: '' };
    const res = set('sessions', list.concat(session));
    return res.ok ? ok(session) : res;
  }
  function touchSession(id, patch) {
    const list = get('sessions', []);
    const item = list.find((s) => s.id === id);
    if (!item) return err('E_NOT_FOUND', t('storage.sessionMissing'));
    Object.assign(item, patch, { id });
    const res = set('sessions', list);
    return res.ok ? ok(item) : res;
  }
  const renameSession = (id, title) => touchSession(id, { title: String(title).trim().slice(0, 30) || t('storage.newSession') });
  function deleteSession(id) {
    const res = set('sessions', get('sessions', []).filter((s) => s.id !== id));
    if (!res.ok) return res;
    return remove('s:' + id);
  }
  const getMessages = (id) => get('s:' + id, []);
  function saveMessages(id, msgs) {
    if (!get('sessions', []).some((s) => s.id === id)) return err('E_NOT_FOUND', t('storage.sessionMissing'));
    let list = msgs.slice(-LIMITS.messages);
    while (list.length > 1 && byteSize(list) > KEY_LIMIT) list = list.slice(1);
    const res = set('s:' + id, list);
    if (!res.ok) return res;
    const last = list[list.length - 1];
    touchSession(id, { count: list.length, preview: last ? String(last.content).slice(0, 40) : '', updatedAt: Date.now() });
    return ok(list, { trimmed: msgs.length - list.length });
  }

  // ---- 收藏 ----
  const favKey = (type, content) => type + '\u0000' + String(content).trim();
  const listFavs = (type) => getArray('favs').filter((f) => !type || f.type === type).sort((a, b) => b.ts - a.ts);
  const isFav = (type, content) => get('favs', []).some((f) => favKey(f.type, f.content) === favKey(type, content));
  function addFav({ type, title, content, meta }) {
    if (!String(content || '').trim()) return err('E_EMPTY', t('storage.favEmpty'));
    if (isFav(type, content)) return err('E_DUP', t('storage.favDup'));
    const list = get('favs', []);
    if (list.length >= LIMITS.favs) return err('E_LIMIT', t('storage.favFull', { n: LIMITS.favs }));
    const fav = { id: newId('f'), type, title: title || String(content).slice(0, 20), content, ts: Date.now(), meta };
    const res = set('favs', list.concat(fav));
    return res.ok ? ok(fav) : res;
  }
  const removeFav = (id) => set('favs', get('favs', []).filter((f) => f.id !== id));

  // ---- 画廊 ----
  const listGallery = () => getArray('gallery').slice().sort((a, b) => b.ts - a.ts);
  function addGallery(item) {
    const full = Object.assign({ id: newId('g'), ts: Date.now() }, item);
    const list = [full].concat(listGallery());
    const res = set('gallery', list.slice(0, LIMITS.gallery));
    // dropped 里的图片文件由调用方删除
    return res.ok ? ok(full, { dropped: list.slice(LIMITS.gallery) }) : res;
  }
  function removeGallery(id) {
    const list = get('gallery', []);
    const item = list.find((g) => g.id === id);
    if (!item) return err('E_NOT_FOUND', t('storage.imageMissing'));
    const res = set('gallery', list.filter((g) => g.id !== id));
    return res.ok ? ok(item) : res;
  }

  // ---- 最近使用 ----
  function pushRecent({ key, type, title, path }) {
    const list = [{ key, type, title, path, ts: Date.now() }].concat(get('recent', []).filter((x) => x.key !== key));
    return reportAux('recent', set('recent', list.slice(0, LIMITS.recent)));
  }
  const listRecent = (n = 6) => getArray('recent').slice(0, n);
  const removeRecent = (key) => set('recent', get('recent', []).filter((x) => x.key !== key));

  // ---- 草稿 ----
  const getDraft = (name) => get('draft:' + name, null);
  function setDraft(name, val) {
    if (byteSize(val) > LIMITS.draft) return reportAux('draft', err('E_TOO_BIG', t('storage.draftTooLong')));
    return reportAux('draft', set('draft:' + name, val));
  }

  // scope: chat|gallery|usage|favs|recent|drafts|all-data（不含设置）
  // 清画廊前调用方要先用 listGallery() 删掉图片文件
  function clear(scope) {
    const match = {
      chat: (k) => k === 'sessions' || k.startsWith('s:'),
      gallery: (k) => k === 'gallery',
      usage: (k) => k === 'usage',
      favs: (k) => k === 'favs',
      recent: (k) => k === 'recent',
      drafts: (k) => k.startsWith('draft:'),
      'all-data': (k) => k !== 'settings'
    }[scope];
    if (!match) return err('E_PARAM', t('storage.unknownScope'));
    const failed = allKeys().filter(match).map(remove).find((r) => !r.ok);
    return failed || { ok: true };
  }

  return {
    get, set, remove, allKeys, byteSize,
    getSettings, patchSettings,
    listSessions, createSession, renameSession, deleteSession, touchSession, getMessages, saveMessages,
    listFavs, addFav, removeFav, isFav,
    listGallery, addGallery, removeGallery,
    pushRecent, listRecent, removeRecent,
    getDraft, setDraft, clear, reportAux
  };
}

module.exports = { storage: createStorage(), createStorage, byteSize, LIMITS, DEFAULT_SETTINGS };
