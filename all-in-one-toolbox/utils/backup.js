// 数据备份/恢复。图片文件不进备份
const { LIMITS, byteSize, createStorage } = require('./storage');
const { t, PREFS } = require('./i18n');

const APP = 'all-in-one-toolbox';
// 旧版备份文件里的 app 字段（改名前）：仍然接受，导入不受影响
const LEGACY_APPS = ['dinglaoban-toolbox'];
const SCHEMA = 1;
const MAX_BYTES = 5 * 1024 * 1024;

function buildBackup(storage, { appVersion = '1.0.0', now = Date.now() } = {}) {
  const sessions = storage.listSessions();
  const messages = {};
  sessions.forEach((s) => { messages[s.id] = storage.getMessages(s.id).map((m) => { const copy = Object.assign({}, m); delete copy.imagePath; return copy; }); });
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
const str = (v, max, def = '') => (isStr(v) ? v.slice(0, max) : def);
const num = (v, def = 0) => (isNum(v) ? v : def);
const nonNeg = (v) => (isNum(v) && v >= 0 ? v : 0);

const THEMES = ['system', 'light', 'dark'];
const FAV_TYPES = ['prompt', 'reply', 'copy', 'image-prompt'];
const ROLES = ['user', 'assistant'];
const SESSION_ID = /^s_[a-z0-9_]+$/;
const DRAFT_NAME = /^[\w:.-]{1,64}$/;
const USAGE_FIELDS = ['calls', 'promptTokens', 'completionTokens', 'tokens', 'images', 'estimatedCalls', 'timeouts'];

let seq = 0;
const genId = (prefix) => `${prefix}_imp${Date.now().toString(36)}${(seq++).toString(36)}`;

// 逐条清洗数组：坏条目丢掉并计数。超出上限的部分也算丢弃
function cleanList(list, max, fn, dropped) {
  const out = [];
  list.forEach((x) => {
    const v = isObj(x) ? fn(x) : null;
    if (v && out.length < max) out.push(v);
    else dropped.n += 1;
  });
  return out;
}

function cleanSettings(s, dropped) {
  const out = {};
  if (THEMES.includes(s.theme)) out.theme = s.theme;
  // 旧版备份没有 lang 字段，导入后按默认 auto；有则必须是合法取值
  if (PREFS.includes(s.lang)) out.lang = s.lang;
  if (isStr(s.model) && s.model) out.model = s.model.slice(0, 64); // 未知模型发请求前会被换回默认
  if (isNum(s.rounds)) out.rounds = s.rounds;
  if (isNum(s.temperature)) out.temperature = s.temperature;
  if (isStr(s.promptId)) out.promptId = s.promptId.slice(0, 64);
  out.customPrompts = Array.isArray(s.customPrompts)
    ? cleanList(s.customPrompts, 5, (p) => (isStr(p.id) && p.id && isStr(p.text) && p.text.trim() ? { id: p.id.slice(0, 64), name: str(p.name, 10, t('backupCheck.customPromptDefault')), text: p.text.slice(0, 2000) } : null), dropped)
    : [];
  return out;
}

function cleanSession(x, seen) {
  if (!isStr(x.id) || !SESSION_ID.test(x.id) || seen.has(x.id)) return null;
  seen.add(x.id);
  const title = t('storage.newSession');
  return { id: x.id, title: str(x.title, 30, title) || title, model: str(x.model, 64, 'hy4-flash') || 'hy4-flash', promptId: str(x.promptId, 64, 'general') || 'general', updatedAt: num(x.updatedAt), count: 0, preview: str(x.preview, 40) };
}

function cleanMessage(m) {
  if (!ROLES.includes(m.role) || !isStr(m.content)) return null;
  const out = { id: isStr(m.id) && m.id ? m.id.slice(0, 64) : genId('m'), role: m.role, content: m.content, ts: num(m.ts) };
  if (isStr(m.model)) out.model = m.model.slice(0, 64);
  ['degraded', 'stopped', 'interrupted'].forEach((k) => { if (m[k] === true) out[k] = true; });
  if (isObj(m.error) && isStr(m.error.code) && isStr(m.error.message)) out.error = { code: m.error.code.slice(0, 32), message: m.error.message.slice(0, 200), retryable: m.error.retryable !== false };
  return out;
}

function cleanFav(f) {
  if (!FAV_TYPES.includes(f.type) || !isStr(f.content) || !f.content.trim()) return null;
  const out = { id: isStr(f.id) && f.id ? f.id.slice(0, 64) : genId('f'), type: f.type, title: str(f.title, 40) || Array.from(f.content).slice(0, 20).join(''), content: f.content, ts: num(f.ts) };
  if (isObj(f.meta)) out.meta = { templateId: str(f.meta.templateId, 64) };
  return out;
}

// 备份里的画廊只有元数据：一律视为文件不在本机，丢掉任何路径字段
function cleanGallery(g) {
  if (!isStr(g.prompt) || !g.prompt.trim()) return null;
  return { id: isStr(g.id) && g.id ? g.id.slice(0, 64) : genId('g'), prompt: g.prompt.slice(0, 1000), size: isStr(g.size) && /^\d{2,5}x\d{2,5}$/.test(g.size) ? g.size : '1024x1024', ts: num(g.ts), width: nonNeg(g.width), height: nonNeg(g.height), persisted: false, missingFile: true };
}

// 最近使用的 path 会被拿去跳转：只接受本小程序的页面路径
function cleanRecent(r) {
  if (!isStr(r.key) || !r.key || !isStr(r.path) || !/^\/pages\/[\w/-]+(\?[\w=&%.:-]*)?$/.test(r.path)) return null;
  return { key: r.key.slice(0, 64), type: str(r.type, 16), title: str(r.title, 40) || r.key.slice(0, 40), path: r.path, ts: num(r.ts) };
}

function cleanUsage(u) {
  const fix = (t) => { const z = {}; USAGE_FIELDS.forEach((k) => { z[k] = nonNeg(t[k]); }); return z; };
  const byModel = {};
  Object.keys(u.byModel).forEach((m) => { if (isObj(u.byModel[m])) byModel[m.slice(0, 64)] = fix(u.byModel[m]); });
  return { v: 1, since: nonNeg(u.since) || Date.now(), total: fix(u.total), byModel };
}

function cleanDraft(v) {
  if (isStr(v)) return byteSize(v) <= LIMITS.draft ? v : null;
  if (!isObj(v)) return null;
  const out = {};
  Object.keys(v).forEach((k) => { if (isStr(v[k])) out[k.slice(0, 64)] = v[k]; });
  return byteSize(out) <= LIMITS.draft ? out : null;
}

// 校验并清洗。外层结构不对直接拒绝；内层条目字段类型不对的过滤掉，计入 summary.dropped。
// 返回 { ok, errors, summary, data }，data 是清洗后可直接写入的数据
function validateBackup(obj) {
  const errors = [];
  if (!isObj(obj) || (obj.app !== APP && LEGACY_APPS.indexOf(obj.app) < 0) || !isObj(obj.data)) return { ok: false, errors: [t('backupCheck.notBackup')], summary: null };
  if (obj.schema !== SCHEMA) return { ok: false, errors: [t('backupCheck.schema')], summary: null };
  if (byteSize(obj) > MAX_BYTES) return { ok: false, errors: [t('backupCheck.tooBig')], summary: null };
  const d = obj.data;
  if (!isObj(d.settings)) errors.push(t('backupCheck.settingsMissing'));
  else {
    if (d.settings.customPrompts !== undefined && !Array.isArray(d.settings.customPrompts)) errors.push(t('backupCheck.customPrompts'));
    // 旧版备份没有 lang 字段，导入后按默认 auto；有则必须是合法取值
    if (d.settings.lang !== undefined && !PREFS.includes(d.settings.lang)) errors.push(t('backupCheck.lang'));
  }
  if (!Array.isArray(d.sessions)) errors.push(t('backupCheck.sessions'));
  if (!isObj(d.messages) || !Object.values(d.messages).every(Array.isArray)) errors.push(t('backupCheck.messages'));
  if (!Array.isArray(d.favs)) errors.push(t('backupCheck.favs'));
  if (!Array.isArray(d.gallery)) errors.push(t('backupCheck.gallery'));
  if (!Array.isArray(d.recent)) errors.push(t('backupCheck.recent'));
  if (d.usage !== null && d.usage !== undefined && !(isObj(d.usage) && isObj(d.usage.total) && isObj(d.usage.byModel))) errors.push(t('backupCheck.usage'));
  if (!isObj(d.drafts)) errors.push(t('backupCheck.drafts'));
  if (errors.length) return { ok: false, errors, summary: null };

  const dropped = { n: 0 };
  const seen = new Set();
  const sessions = cleanList(d.sessions, LIMITS.sessions, (x) => cleanSession(x, seen), dropped);
  const messages = {};
  sessions.forEach((s) => {
    const raw = Array.isArray(d.messages[s.id]) ? d.messages[s.id] : [];
    const kept = raw.length > LIMITS.messages ? raw.slice(-LIMITS.messages) : raw;
    dropped.n += raw.length - kept.length;
    messages[s.id] = cleanList(kept, LIMITS.messages, cleanMessage, dropped);
    s.count = messages[s.id].length;
    const last = messages[s.id][messages[s.id].length - 1];
    s.preview = last ? last.content.slice(0, 40) : '';
  });
  const drafts = {};
  Object.keys(d.drafts).forEach((k) => {
    const v = DRAFT_NAME.test(k) ? cleanDraft(d.drafts[k]) : null;
    if (v === null) dropped.n += 1;
    else drafts[k] = v;
  });
  const data = {
    settings: cleanSettings(d.settings, dropped),
    sessions,
    messages,
    favs: cleanList(d.favs, LIMITS.favs, cleanFav, dropped),
    gallery: cleanList(d.gallery, LIMITS.gallery, cleanGallery, dropped),
    recent: cleanList(d.recent, LIMITS.recent, cleanRecent, dropped),
    usage: d.usage ? cleanUsage(d.usage) : null,
    drafts
  };
  const summary = {
    sessions: sessions.length,
    messages: Object.values(messages).reduce((n, m) => n + m.length, 0),
    favs: data.favs.length,
    gallery: data.gallery.length,
    exportedAt: isNum(obj.exportedAt) ? obj.exportedAt : 0,
    dropped: dropped.n
  };
  return { ok: true, errors: [], summary, data };
}

// 用快照拼出一份可再次导入的备份文本：回滚也失败时交给用户自救
function rescueText(snapshot) {
  const map = new Map(Object.keys(snapshot).map((k) => ['dl:' + k, snapshot[k]]));
  const mem = createStorage({ get: (k) => (map.has(k) ? map.get(k) : ''), set: (k, v) => map.set(k, v), remove: (k) => map.delete(k), keys: () => [...map.keys()] });
  try {
    return JSON.stringify(buildBackup(mem));
  } catch (e) {
    return '';
  }
}

// ---- 导入的暂存与提交（2026-12 第二轮，L13）----
// 小程序 storage 没有事务，也没有改名操作。做法：
// 1. 暂存：新数据先逐键写到 `imp~<键>`，原数据不动。任一键写失败就删掉暂存，原数据原样保留。
// 2. 校验：逐键读回暂存，和要写的内容逐字比对，不一致同样放弃。
// 3. 提交：写提交日志 `imp~journal`（列出新数据的全部键），然后删掉不再需要的旧键，
//    再逐键「删旧值 → 写新值 → 删暂存」。日志写成之后，即使小程序在中途被杀，
//    下次启动 recoverImport() 也能凭暂存把导入做完，不会停在半套数据上。
// 4. 提交途中写失败（空间不足）：删掉暂存和日志，用内存快照写回原数据并核对，写不全时给出救援备份。
// 代价：暂存阶段要多占一份「新数据」大小的空间，空间不够时直接放弃导入并提示，原数据不受影响。
const STAGE = 'imp~';
const JOURNAL = STAGE + 'journal';
const isStageKey = (k) => k.indexOf(STAGE) === 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// 把提交日志里列出的导入做完（幂等，可重复执行）。返回 { ok, failed: [键] }
function finishCommit(storage, keys) {
  const keep = new Set(keys);
  storage.allKeys().filter((k) => !isStageKey(k) && !keep.has(k)).forEach((k) => storage.remove(k));
  const failed = [];
  keys.forEach((k) => {
    const staged = storage.get(STAGE + k, undefined);
    if (staged === undefined) return; // 已经搬过了
    storage.remove(k);
    if (!storage.set(k, staged).ok) { failed.push(k); return; }
    storage.remove(STAGE + k);
  });
  if (failed.length) return { ok: false, failed };
  storage.remove(JOURNAL);
  return { ok: true, failed };
}

const dropStage = (storage) => storage.allKeys().filter(isStageKey).forEach((k) => storage.remove(k));

// 启动时调用：处理上次被中断的导入。
// 有提交日志：凭暂存把导入做完；没有日志只有暂存：说明在暂存阶段被中断，删掉暂存，原数据本来就没动。
// 返回 { action: 'none' | 'cleaned' | 'resumed' | 'resume-failed', failed? }
function recoverImport(storage) {
  const keys = storage.allKeys();
  if (!keys.some(isStageKey)) return { action: 'none' };
  const journal = storage.get(JOURNAL, null);
  if (journal && Array.isArray(journal.keys) && journal.keys.every((k) => typeof k === 'string' && !isStageKey(k))) {
    const res = finishCommit(storage, journal.keys);
    return res.ok ? { action: 'resumed' } : { action: 'resume-failed', failed: res.failed };
  }
  dropStage(storage);
  return { action: 'cleaned' };
}

// 覆盖导入。返回 { ok:true } 或 { ok:false, error, rolledBack, untouched?, lost?, rescue? }
// untouched=true 表示失败发生在暂存阶段，原数据一个键都没动过
function applyBackup(storage, backup) {
  const check = validateBackup(backup);
  if (!check.ok) return { ok: false, error: check.errors.join(t('common.sep')) };
  // 上次被中断的导入先收尾（能做完就做完），剩下的暂存清掉，免得混进本次
  recoverImport(storage);
  dropStage(storage);
  const snapshot = {};
  storage.allKeys().forEach((k) => { snapshot[k] = storage.get(k, null); });
  const d = check.data;
  const next = { settings: d.settings, sessions: d.sessions, favs: d.favs, recent: d.recent };
  if (d.usage) next.usage = d.usage;
  // 本机还在的图片保留原文件路径
  const local = {};
  storage.listGallery().forEach((g) => { local[g.id] = g; });
  next.gallery = d.gallery.map((g) => local[g.id] || g);
  d.sessions.forEach((s) => { next['s:' + s.id] = d.messages[s.id] || []; });
  // 空草稿等于没有草稿（storage.get 会把空串当成不存在），不写
  Object.keys(d.drafts).forEach((n) => { if (d.drafts[n] !== '') next['draft:' + n] = d.drafts[n]; });
  const keys = Object.keys(next);

  // 1. 暂存
  for (const key of keys) {
    const res = storage.set(STAGE + key, next[key]);
    if (!res.ok) {
      dropStage(storage);
      const error = res.code === 'E_STORAGE'
        ? t('backupCheck.stageNoSpaceUntouched')
        : res.message;
      return { ok: false, error, rolledBack: true, untouched: true };
    }
  }
  // 2. 读回比对
  const bad = keys.find((k) => !same(storage.get(STAGE + k, null), next[k]));
  if (bad) {
    dropStage(storage);
    return { ok: false, error: t('backupCheck.stageMismatch', { key: bad }), rolledBack: true, untouched: true };
  }
  // 3. 提交
  const j = storage.set(JOURNAL, { v: 1, ts: Date.now(), keys });
  if (!j.ok) {
    dropStage(storage);
    return { ok: false, error: j.message, rolledBack: true, untouched: true };
  }
  const done = finishCommit(storage, keys);
  if (done.ok) return { ok: true };

  // 4. 提交途中失败：放弃本次导入，写回原数据并核对
  dropStage(storage);
  storage.allKeys().forEach((k) => storage.remove(k));
  const lost = Object.keys(snapshot).filter((k) => !storage.set(k, snapshot[k]).ok);
  // 清不掉的新数据键也算回滚不完整
  const extra = storage.allKeys().filter((k) => !(k in snapshot));
  const error = t('backupCheck.commitNoSpace');
  if (!lost.length && !extra.length) return { ok: false, error, rolledBack: true };
  return { ok: false, error, rolledBack: false, lost: lost.concat(extra), rescue: rescueText(snapshot) };
}

// 写成文件并分享到聊天（如文件传输助手）。不支持时返回 ok:false，页面改用复制
function exportToFile(backup) {
  return new Promise((resolve) => {
    if (!wx.shareFileMessage) return resolve({ ok: false, error: t('backupCheck.shareUnsupported') });
    try {
      const name = `toolbox-backup-${backup.exportedAt}.json`;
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

module.exports = { buildBackup, validateBackup, applyBackup, recoverImport, exportToFile, readFromChosenFile };

