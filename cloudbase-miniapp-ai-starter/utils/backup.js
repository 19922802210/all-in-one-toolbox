// 数据备份/恢复。图片文件不进备份
const { LIMITS, byteSize } = require('./storage');
const { t, PREFS } = require('./i18n');
const { DEMO_IMAGES } = require('../config/demo');
const { pickImage } = require('../services/demo');

// 演示图是小程序包内资源（assets/demo/），任何手机上都在，路径可以随备份走（R18）
const DEMO_FILES = new Set(DEMO_IMAGES.map((d) => d.file));
const isDemoFile = (p) => typeof p === 'string' && DEMO_FILES.has(p);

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
    // 演示条目保留包内路径；其余条目的本机文件和远程地址不进备份
    if (g.demo && isDemoFile(g.path)) {
      const demo = Object.assign({}, g);
      delete demo.remoteUrl;
      delete demo.missingFile;
      return demo;
    }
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

// 演示条目指回包内的演示图（R18）：备份里的路径只认包内演示图；没有路径的旧备份按示例提示词或演示模式的选图规则找回
// （演示模式生图时按提示词选图，相同提示词总是同一张，见 services/demo.js pickImage）
function demoPath(x) {
  if (isDemoFile(x.path)) return x.path;
  const seeded = DEMO_IMAGES.find((d) => d.zh === x.prompt || d.en === x.prompt);
  return seeded ? seeded.file : pickImage(x.prompt).url;
}

// 画廊只要元数据：文件路径、远程地址一律不信任备份里的值（同机文件由 applyBackup 按 id 找回）；
// 演示条目例外，路径一律重新指向包内演示图
function cleanGallery(x) {
  if (!isObj(x) || !isStr(x.id) || !isStr(x.prompt) || !optStr(x.size) || !isNum(x.ts)) return null;
  if (!optNum(x.width) || !optNum(x.height) || !optBool(x.demo)) return null;
  if (!optBool(x.persisted)) return null;
  const base = pick(x, ['id', 'prompt', 'size', 'ts', 'width', 'height', 'demo', 'persisted']);
  if (x.demo === true) return Object.assign(base, { path: demoPath(x), persisted: true });
  return Object.assign(base, { missingFile: true });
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

// ---- 导入的暂存与提交 ----
// 小程序本地存储没有事务，也没有改名操作。原来是「先清空再逐键写入」，写到一半被系统杀掉会留下空数据或半套数据。
// 现在分四步：
// 1. 暂存：新数据逐键写到 `imp~<键>`，原数据不动。任一键写失败就删掉暂存，原数据一个键都没改。
// 2. 核对：逐键读回暂存，和要写的内容比对，不一致同样放弃。
// 3. 提交：写提交日志 `imp!journal`（列出新数据的全部键），删掉新数据里没有的旧键，再逐键「删旧值 → 写新值 → 删暂存」。
//    日志写成之后，即使中途被杀，下次启动 recoverImport() 也能凭暂存把导入做完。
// 4. 提交途中写失败（空间不足）：删掉暂存和日志，用内存快照写回原数据并逐键核对，写不全时返回 rollbackFailed。
// 代价：暂存阶段要多占一份「新数据」大小的空间，不够时直接放弃并说明原数据没有改动。
const STAGE = 'imp~';
const JOURNAL = 'imp!journal';
const isImportKey = (k) => k.indexOf(STAGE) === 0 || k === JOURNAL;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const dropStage = (storage) => storage.allKeys().filter(isImportKey).forEach((k) => storage.remove(k));
// 只属于本机、不随备份走的键：导入时保留（孤儿文件清单对应的是本机真实存在的文件，见 utils/orphans.js）
const LOCAL_ONLY = new Set([require('./orphans').KEY]);

// 按提交日志把导入做完。幂等，可重复执行。返回 { ok, failed: [键] }
function finishCommit(storage, keys) {
  // 暂存一个都不剩：说明上次已经搬完、只是日志没删掉。这时只删日志，
  // 不能再按日志清理「多余的键」，否则会删掉导入之后用户新建的数据
  if (!keys.some((k) => storage.get(STAGE + k, undefined) !== undefined)) {
    storage.remove(JOURNAL);
    return { ok: true, failed: [] };
  }
  const keep = new Set(keys);
  storage.allKeys().filter((k) => !isImportKey(k) && !keep.has(k) && !LOCAL_ONLY.has(k)).forEach((k) => storage.remove(k));
  const failed = [];
  keys.forEach((k) => {
    const staged = storage.get(STAGE + k, undefined);
    if (staged === undefined) return; // 这个键已经搬过了
    storage.remove(k);
    if (!storage.set(k, staged).ok) { failed.push(k); return; }
    storage.remove(STAGE + k);
  });
  if (failed.length) return { ok: false, failed };
  storage.remove(JOURNAL);
  return { ok: true, failed };
}

/**
 * 启动时调用，处理上次被中断的导入（应在读取设置、预置演示数据之前调用）。
 * 有提交日志：凭暂存把导入做完；只有暂存没有日志：说明在暂存阶段被打断，原数据没动，删掉暂存即可。
 * @returns {{action:'none'|'cleaned'|'resumed'|'resume-failed', failed?:string[]}}
 */
function recoverImport(storage) {
  if (!storage.allKeys().some(isImportKey)) return { action: 'none' };
  const journal = storage.get(JOURNAL, null);
  const valid = journal && Array.isArray(journal.keys) && journal.keys.every((k) => typeof k === 'string' && !isImportKey(k));
  if (valid) {
    const res = finishCommit(storage, journal.keys);
    return res.ok ? { action: 'resumed' } : { action: 'resume-failed', failed: res.failed };
  }
  dropStage(storage);
  return { action: 'cleaned' };
}

/**
 * 覆盖导入清洗后的数据。
 * 返回 { ok:true, skipped } 或 { ok:false, error, untouched?, rollbackFailed?, failedKeys? }：
 * untouched=true 表示失败发生在暂存或核对阶段，原数据一个键都没动过；
 * rollbackFailed=true 表示提交途中失败且原数据没能全部写回，failedKeys 是没恢复的键。
 */
function applyBackup(storage, backup) {
  const check = validateBackup(backup);
  if (!check.ok) return { ok: false, error: check.errors.join('；') };
  // 上次被中断的导入先收尾，剩下的暂存清掉，免得混进本次
  recoverImport(storage);
  dropStage(storage);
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
  // 空草稿等于没有草稿（storage.get 把空串当成不存在），不写
  Object.keys(d.drafts).forEach((n) => { if (d.drafts[n] !== '') next['draft:' + n] = d.drafts[n]; });
  const keys = Object.keys(next);
  const untouched = (error) => { dropStage(storage); return { ok: false, error, untouched: true }; };

  // 1. 暂存
  for (const key of keys) {
    const res = storage.set(STAGE + key, next[key]);
    if (!res.ok) return untouched(res.code === 'E_STORAGE' ? t('backupCheck.stageNoSpace') : res.message);
  }
  // 2. 读回核对
  const bad = keys.find((k) => !same(storage.get(STAGE + k, null), next[k]));
  if (bad) return untouched(t('backupCheck.stageMismatch', { key: bad }));
  // 3. 写提交日志后提交
  const j = storage.set(JOURNAL, { v: 1, ts: Date.now(), keys });
  if (!j.ok) return untouched(j.code === 'E_STORAGE' ? t('backupCheck.stageNoSpace') : j.message);
  if (finishCommit(storage, keys).ok) return { ok: true, skipped: check.summary.skipped };

  // 4. 提交途中失败：放弃本次导入，写回原数据并逐键核对
  dropStage(storage);
  const left = storage.allKeys().filter((k) => !storage.remove(k).ok);
  const failed = Object.keys(snapshot).filter((k) => !storage.set(k, snapshot[k]).ok);
  const extra = left.filter((k) => !(k in snapshot));
  const reason = t('backupCheck.commitNoSpace');
  if (failed.length || extra.length) {
    return { ok: false, error: reason + t('backupCheck.rollbackFailed', { n: failed.length + extra.length }), rollbackFailed: true, failedKeys: failed.concat(extra) };
  }
  return { ok: false, error: reason };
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

module.exports = { buildBackup, validateBackup, applyBackup, recoverImport, exportToFile, readFromChosenFile, STAGE, JOURNAL };
