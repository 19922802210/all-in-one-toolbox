// 数据备份/恢复。图片文件不进备份
const { LIMITS, byteSize } = require('./storage');
const { t, PREFS } = require('./i18n');

const APP = 'cloudbase-miniapp-ai-starter';
const SCHEMA = 1;
const MAX_BYTES = 5 * 1024 * 1024;

function buildBackup(storage, { appVersion = '0.1.0', now = Date.now() } = {}) {
  const sessions = storage.listSessions();
  const messages = {};
  sessions.forEach((s) => { messages[s.id] = storage.getMessages(s.id); });
  const drafts = {};
  storage.allKeys().filter((k) => k.startsWith('draft:')).forEach((k) => { drafts[k.slice(6)] = storage.get(k, null); });
  const gallery = storage.listGallery().map((g) => {
    const copy = Object.assign({}, g, { missingFile: true });
    delete copy.path;
    delete copy.remoteUrl;
    return copy;
  });
  return {
    app: APP, schema: SCHEMA, appVersion, exportedAt: now,
    data: { settings: storage.getSettings(), sessions, messages, favs: storage.listFavs(), usage: storage.get('usage', null), recent: storage.listRecent(LIMITS.recent), gallery, drafts }
  };
}

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string';
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const optStr = (v) => v === undefined || isStr(v);
const optNum = (v) => v === undefined || isNum(v);
const optBool = (v) => v === undefined || typeof v === 'boolean';

const SESSION_ID = /^s_[a-z0-9_]+$/;
const DRAFT_NAME = /^[A-Za-z0-9:_-]{1,40}$/;
const THEMES = ['system', 'light', 'dark'];
const FAV_TYPES = ['prompt', 'reply', 'image-prompt', 'copy'];
const ROLES = ['user', 'assistant'];
const SETTING_KEYS = ['v', 'theme', 'model', 'rounds', 'temperature', 'promptId', 'customPrompts', 'lang', 'demoSeeded'];
const USAGE_FIELDS = ['calls', 'promptTokens', 'completionTokens', 'tokens', 'images', 'estimatedCalls'];

// 只挑出白名单字段，值为 undefined 的不写
function pick(src, keys) {
  const out = {};
  keys.forEach((k) => { if (src[k] !== undefined) out[k] = src[k]; });
  return out;
}

// ---- 逐项清洗：返回清洗后的条目，异常返回 null ----

function cleanPrompt(x) {
  if (!isObj(x) || !isStr(x.id) || !isStr(x.name) || !isStr(x.text)) return null;
  return { id: x.id.slice(0, 64), name: x.name.slice(0, 20), text: x.text.slice(0, 2000) };
}

function cleanSettings(src, skip) {
  const out = {};
  const bad = (k) => { skip('settings'); return k; };
  SETTING_KEYS.forEach((k) => {
    const v = src[k];
    if (v === undefined) return;
    if (k === 'theme') { if (THEMES.includes(v)) out.theme = v; else bad(k); return; }
    if (k === 'lang') return; // 单独处理，非法值算结构错误（见 validateBackup）
    if (k === 'model' || k === 'promptId') { if (isStr(v) && v.length <= 64) out[k] = v; else bad(k); return; }
    if (k === 'v' || k === 'rounds' || k === 'temperature') { if (isNum(v)) out[k] = v; else bad(k); return; }
    if (k === 'demoSeeded') { if (typeof v === 'boolean') out[k] = v; else bad(k); return; }
    if (k === 'customPrompts') {
      if (!Array.isArray(v)) { bad(k); return; }
      const list = v.map(cleanPrompt);
      list.forEach((x) => { if (!x) skip('settings'); });
      out.customPrompts = list.filter(Boolean).slice(0, 5);
      if (v.length > 5) skip('settings', v.length - 5);
    }
  });
  if (src.lang !== undefined) out.lang = src.lang;
  return out;
}

function cleanSession(x) {
  if (!isObj(x) || !isStr(x.id) || !SESSION_ID.test(x.id) || !isStr(x.title) || !isNum(x.updatedAt)) return null;
  if (!optStr(x.model) || !optStr(x.promptId) || !optNum(x.count) || !optStr(x.preview) || !optBool(x.demo)) return null;
  return Object.assign(pick(x, ['id', 'title', 'model', 'promptId', 'updatedAt', 'count', 'preview', 'demo']), { title: x.title.slice(0, 30) });
}

function cleanMessage(x) {
  if (!isObj(x) || !ROLES.includes(x.role) || !isStr(x.content) || !optStr(x.id) || !optNum(x.ts) || !optStr(x.model)) return null;
  if (!optBool(x.degraded) || !optBool(x.stopped) || !optBool(x.interrupted)) return null;
  const out = pick(x, ['id', 'role', 'content', 'ts', 'model', 'degraded', 'stopped', 'interrupted']);
  if (x.error !== undefined) {
    if (!isObj(x.error) || !isStr(x.error.code) || !isStr(x.error.message)) return null;
    out.error = { code: x.error.code, message: x.error.message, retryable: x.error.retryable !== false };
  }
  return out;
}

function cleanFav(x) {
  if (!isObj(x) || !isStr(x.id) || !FAV_TYPES.includes(x.type) || !isStr(x.content) || !x.content.trim()) return null;
  if (!optStr(x.title) || !optNum(x.ts) || (x.meta !== undefined && x.meta !== null && !isObj(x.meta))) return null;
  return pick(x, ['id', 'type', 'title', 'content', 'ts', 'meta']);
}

// 画廊只要元数据：文件路径、远程地址一律不信任备份里的值（同机文件由 applyBackup 按 id 找回）
function cleanGallery(x) {
  if (!isObj(x) || !isStr(x.id) || !isStr(x.prompt) || !optStr(x.size) || !isNum(x.ts)) return null;
  if (!optNum(x.width) || !optNum(x.height) || !optBool(x.demo)) return null;
  if (!optBool(x.persisted)) return null;
  return Object.assign(pick(x, ['id', 'prompt', 'size', 'ts', 'width', 'height', 'demo', 'persisted']), { missingFile: true });
}

// 最近使用只允许指向本小程序的页面
function cleanRecent(x) {
  if (!isObj(x) || !isStr(x.key) || !isStr(x.type) || !isStr(x.title) || !isStr(x.path) || !/^\/pages\//.test(x.path) || !optNum(x.ts)) return null;
  return pick(x, ['key', 'type', 'title', 'path', 'ts']);
}

function cleanUsageRow(r) {
  if (!isObj(r) || !USAGE_FIELDS.every((k) => r[k] === undefined || (isNum(r[k]) && r[k] >= 0))) return null;
  return pick(r, USAGE_FIELDS);
}

function cleanUsage(u) {
  if (!isObj(u) || !isObj(u.byModel)) return null;
  const total = cleanUsageRow(u.total);
  if (!total || !optNum(u.since)) return null;
  const byModel = {};
  for (const m of Object.keys(u.byModel)) {
    const row = cleanUsageRow(u.byModel[m]);
    if (!row) return null;
    byModel[m] = row;
  }
  return Object.assign(pick(u, ['v', 'since']), { total, byModel });
}

// 列表：逐项清洗、按 key 去重、超出上限截断；异常和多余的计入 skipped
function cleanList(list, fn, max, keyOf, skip, name) {
  const seen = new Set();
  const out = [];
  list.forEach((x) => {
    const c = fn(x);
    if (!c || (keyOf && seen.has(keyOf(c)))) { skip(name); return; }
    if (keyOf) seen.add(keyOf(c));
    out.push(c);
  });
  if (out.length > max) skip(name, out.length - max);
  return out.slice(0, max);
}

/**
 * 校验并清洗备份。
 * 外层结构不对（不是本应用、版本不符、超大、各分区类型错误）直接拒绝；
 * 分区里的单条异常（字段缺失、类型不对、重复、超出上限）被过滤掉，计入 summary.skipped，确认框里会提示。
 * @returns {{ok:boolean, errors:string[], summary:object|null, data?:object}}
 */
function validateBackup(obj) {
  const errors = [];
  if (!isObj(obj) || obj.app !== APP || !isObj(obj.data)) return { ok: false, errors: [t('backupCheck.notBackup')], summary: null };
  if (obj.schema !== SCHEMA) return { ok: false, errors: [t('backupCheck.schema')], summary: null };
  if (byteSize(obj) > MAX_BYTES) return { ok: false, errors: [t('backupCheck.tooBig')], summary: null };
  const d = obj.data;
  const skipped = {};
  const skip = (name, n = 1) => { skipped[name] = (skipped[name] || 0) + n; };

  if (!isObj(d.settings)) errors.push(t('backupCheck.settingsMissing'));
  else {
    if (d.settings.customPrompts !== undefined && !Array.isArray(d.settings.customPrompts)) errors.push(t('backupCheck.customPrompts'));
    // 旧版备份没有 lang 字段，导入后按默认 auto；有则必须是合法取值
    if (d.settings.lang !== undefined && !PREFS.includes(d.settings.lang)) errors.push(t('backupCheck.lang'));
  }
  if (!Array.isArray(d.sessions)) errors.push(t('backupCheck.sessions'));
  if (!isObj(d.messages)) errors.push(t('backupCheck.messages'));
  if (!Array.isArray(d.favs)) errors.push(t('backupCheck.favs'));
  if (!Array.isArray(d.gallery)) errors.push(t('backupCheck.gallery'));
  if (!Array.isArray(d.recent)) errors.push(t('backupCheck.recent'));
  if (d.usage !== null && d.usage !== undefined && !isObj(d.usage)) errors.push(t('backupCheck.usage'));
  if (!isObj(d.drafts)) errors.push(t('backupCheck.drafts'));
  if (errors.length) return { ok: false, errors, summary: null };

  const settings = cleanSettings(d.settings, skip);
  const sessions = cleanList(d.sessions, cleanSession, LIMITS.sessions, (s) => s.id, skip, 'sessions');
  const messages = {};
  sessions.forEach((s) => {
    const raw = d.messages[s.id];
    if (raw === undefined) { messages[s.id] = []; return; }
    if (!Array.isArray(raw)) { skip('messages'); messages[s.id] = []; return; }
    const list = raw.map(cleanMessage);
    list.forEach((m) => { if (!m) skip('messages'); });
    const kept = list.filter(Boolean);
    if (kept.length > LIMITS.messages) skip('messages', kept.length - LIMITS.messages);
    messages[s.id] = kept.slice(-LIMITS.messages);
  });
  const favs = cleanList(d.favs, cleanFav, LIMITS.favs, (f) => f.type + '\u0000' + f.content.trim(), skip, 'favs');
  const gallery = cleanList(d.gallery, cleanGallery, LIMITS.gallery, (g) => g.id, skip, 'gallery');
  const recent = cleanList(d.recent, cleanRecent, LIMITS.recent, (r) => r.key, skip, 'recent');
  let usage = null;
  if (d.usage) {
    usage = cleanUsage(d.usage);
    if (!usage) skip('usage');
  }
  const drafts = {};
  Object.keys(d.drafts).forEach((n) => {
    const v = d.drafts[n];
    if (v === null) return; // 空草稿导出为 null，不算异常
    if (DRAFT_NAME.test(n) && (isStr(v) || isObj(v)) && byteSize(v) <= LIMITS.draft) drafts[n] = v;
    else skip('drafts');
  });

  const skippedTotal = Object.keys(skipped).reduce((n, k) => n + skipped[k], 0);
  const kept = sessions.length + favs.length + gallery.length + recent.length;
  // 有内容但一条都用不了：多半不是正常导出的文件，拒绝，避免用空数据覆盖本机
  if (skippedTotal && !kept && !Object.keys(drafts).length) return { ok: false, errors: [t('backupCheck.allInvalid')], summary: null };

  const data = { settings, sessions, messages, favs, usage, recent, gallery, drafts };
  const summary = {
    sessions: sessions.length,
    messages: Object.values(messages).reduce((n, m) => n + m.length, 0),
    favs: favs.length,
    gallery: gallery.length,
    exportedAt: isNum(obj.exportedAt) ? obj.exportedAt : 0,
    skipped: skippedTotal,
    skippedBy: skipped
  };
  return { ok: true, errors: [], summary, data };
}

/**
 * 覆盖写入清洗后的数据；任一步失败回滚到原数据。
 * 回滚本身每一步也检查结果：回滚不完整时返回 rollbackFailed:true 和没能恢复的 key，页面据此提示用户。
 */
function applyBackup(storage, backup) {
  const check = validateBackup(backup);
  if (!check.ok) return { ok: false, error: check.errors.join('；') };
  // 快照：空串、null 这类「读出来等于没有」的值按空串恢复，key 本身也要回来
  const EMPTY = {};
  const snapshot = {};
  storage.allKeys().forEach((k) => {
    const v = storage.get(k, EMPTY);
    snapshot[k] = v === EMPTY ? '' : v;
  });
  const d = check.data;
  const next = { settings: d.settings, sessions: d.sessions, favs: d.favs, recent: d.recent };
  if (d.usage) next.usage = d.usage;
  // 本机还在的图片保留原文件路径
  const local = {};
  storage.listGallery().forEach((g) => { local[g.id] = g; });
  next.gallery = d.gallery.map((g) => local[g.id] || g);
  d.sessions.forEach((s) => { next['s:' + s.id] = d.messages[s.id] || []; });
  Object.keys(d.drafts).forEach((n) => { next['draft:' + n] = d.drafts[n]; });

  // 删掉全部 key，返回没删掉的
  const wipe = () => storage.allKeys().filter((k) => !storage.remove(k).ok);
  const rollback = (reason) => {
    const left = wipe();
    const failed = Object.keys(snapshot).filter((k) => !storage.set(k, snapshot[k]).ok);
    const extra = left.filter((k) => !(k in snapshot));
    if (failed.length || extra.length) {
      return { ok: false, error: reason + t('backupCheck.rollbackFailed', { n: failed.length + extra.length }), rollbackFailed: true, failedKeys: failed.concat(extra) };
    }
    return { ok: false, error: reason };
  };

  if (wipe().length) return rollback(t('backupCheck.wipeFailed'));
  for (const key of Object.keys(next)) {
    const res = storage.set(key, next[key]);
    if (!res.ok) return rollback(res.message);
  }
  return { ok: true, skipped: check.summary.skipped };
}

// 写成文件并分享到聊天（如文件传输助手）。不支持时返回 ok:false，页面改用复制
function exportToFile(backup) {
  return new Promise((resolve) => {
    if (!wx.shareFileMessage) return resolve({ ok: false, error: t('backupCheck.shareUnsupported') });
    try {
      const name = `ai-starter-backup-${backup.exportedAt}.json`;
      const filePath = `${wx.env.USER_DATA_PATH}/${name}`;
      wx.getFileSystemManager().writeFileSync(filePath, JSON.stringify(backup), 'utf8');
      wx.shareFileMessage({ filePath, fileName: name, success: () => resolve({ ok: true }), fail: (e) => resolve({ ok: false, error: e.errMsg }) });
    } catch (e) {
      resolve({ ok: false, error: e.message || t('backupCheck.writeFailed') });
    }
  });
}

// 从聊天里选 .json 文件并读出文本
function readFromChosenFile() {
  return new Promise((resolve) => {
    wx.chooseMessageFile({
      count: 1, type: 'file', extension: ['json'],
      success: (res) => {
        const file = res.tempFiles[0];
        if (file.size > MAX_BYTES) return resolve({ ok: false, error: t('backupCheck.tooBig') });
        try {
          resolve({ ok: true, text: wx.getFileSystemManager().readFileSync(file.path, 'utf8') });
        } catch (e) {
          resolve({ ok: false, error: t('backupCheck.readFailed') });
        }
      },
      fail: (e) => resolve({ ok: false, error: e.errMsg, cancelled: /cancel/.test(e.errMsg || '') })
    });
  });
}

module.exports = { buildBackup, validateBackup, applyBackup, exportToFile, readFromChosenFile };
