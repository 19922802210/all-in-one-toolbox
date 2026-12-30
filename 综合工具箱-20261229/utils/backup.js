// 数据备份/恢复。图片文件不进备份
const { LIMITS, byteSize, createStorage } = require('./storage');

const APP = 'dinglaoban-toolbox';
const SCHEMA = 1;
const MAX_BYTES = 5 * 1024 * 1024;

function buildBackup(storage, { appVersion = '1.0.0', now = Date.now() } = {}) {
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
  if (isStr(s.model) && s.model) out.model = s.model.slice(0, 64); // 未知模型发请求前会被换回默认
  if (isNum(s.rounds)) out.rounds = s.rounds;
  if (isNum(s.temperature)) out.temperature = s.temperature;
  if (isStr(s.promptId)) out.promptId = s.promptId.slice(0, 64);
  out.customPrompts = Array.isArray(s.customPrompts)
    ? cleanList(s.customPrompts, 5, (p) => (isStr(p.id) && p.id && isStr(p.text) && p.text.trim() ? { id: p.id.slice(0, 64), name: str(p.name, 10, '自定义'), text: p.text.slice(0, 2000) } : null), dropped)
    : [];
  return out;
}

function cleanSession(x, seen) {
  if (!isStr(x.id) || !SESSION_ID.test(x.id) || seen.has(x.id)) return null;
  seen.add(x.id);
  return { id: x.id, title: str(x.title, 30, '新对话') || '新对话', model: str(x.model, 64, 'hy4-flash') || 'hy4-flash', promptId: str(x.promptId, 64, 'general') || 'general', updatedAt: num(x.updatedAt), count: 0, preview: str(x.preview, 40) };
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
  if (!isObj(obj) || obj.app !== APP || !isObj(obj.data)) return { ok: false, errors: ['不是本工具箱的备份文件'], summary: null };
  if (obj.schema !== SCHEMA) return { ok: false, errors: ['备份版本不支持'], summary: null };
  if (byteSize(obj) > MAX_BYTES) return { ok: false, errors: ['备份超过 5MB'], summary: null };
  const d = obj.data;
  if (!isObj(d.settings)) errors.push('设置缺失');
  else if (d.settings.customPrompts !== undefined && !Array.isArray(d.settings.customPrompts)) errors.push('自定义提示词格式错误');
  if (!Array.isArray(d.sessions)) errors.push('会话格式错误');
  if (!isObj(d.messages) || !Object.values(d.messages).every(Array.isArray)) errors.push('消息格式错误');
  if (!Array.isArray(d.favs)) errors.push('收藏格式错误');
  if (!Array.isArray(d.gallery)) errors.push('画廊格式错误');
  if (!Array.isArray(d.recent)) errors.push('最近使用格式错误');
  if (d.usage !== null && d.usage !== undefined && !(isObj(d.usage) && isObj(d.usage.total) && isObj(d.usage.byModel))) errors.push('用量格式错误');
  if (!isObj(d.drafts)) errors.push('草稿格式错误');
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

// 覆盖写入；任一步失败回滚到原数据，并核对回滚是否完整。
// 返回 { ok:true } 或 { ok:false, error, rolledBack, lost?, rescue? }
function applyBackup(storage, backup) {
  const check = validateBackup(backup);
  if (!check.ok) return { ok: false, error: check.errors.join('；') };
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
  Object.keys(d.drafts).forEach((n) => { next['draft:' + n] = d.drafts[n]; });

  const wipe = () => storage.allKeys().forEach((k) => storage.remove(k));
  wipe();
  for (const key of Object.keys(next)) {
    const res = storage.set(key, next[key]);
    if (!res.ok) {
      wipe();
      const lost = Object.keys(snapshot).filter((k) => !storage.set(k, snapshot[k]).ok);
      // 清不掉的新数据键也算回滚不完整
      const extra = storage.allKeys().filter((k) => !(k in snapshot));
      if (!lost.length && !extra.length) return { ok: false, error: res.message, rolledBack: true };
      return { ok: false, error: res.message, rolledBack: false, lost: lost.concat(extra), rescue: rescueText(snapshot) };
    }
  }
  return { ok: true };
}

// 写成文件并分享到聊天（如文件传输助手）。不支持时返回 ok:false，页面改用复制
function exportToFile(backup) {
  return new Promise((resolve) => {
    if (!wx.shareFileMessage) return resolve({ ok: false, error: '当前版本不支持分享文件，请用复制' });
    try {
      const name = `dinglaoban-backup-${backup.exportedAt}.json`;
      const filePath = `${wx.env.USER_DATA_PATH}/${name}`;
      wx.getFileSystemManager().writeFileSync(filePath, JSON.stringify(backup), 'utf8');
      wx.shareFileMessage({ filePath, fileName: name, success: () => resolve({ ok: true }), fail: (e) => resolve({ ok: false, error: e.errMsg }) });
    } catch (e) {
      resolve({ ok: false, error: e.message || '写文件失败' });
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
        if (file.size > MAX_BYTES) return resolve({ ok: false, error: '备份超过 5MB' });
        try {
          resolve({ ok: true, text: wx.getFileSystemManager().readFileSync(file.path, 'utf8') });
        } catch (e) {
          resolve({ ok: false, error: '读取文件失败' });
        }
      },
      fail: (e) => resolve({ ok: false, error: e.errMsg, cancelled: /cancel/.test(e.errMsg || '') })
    });
  });
}

module.exports = { buildBackup, validateBackup, applyBackup, exportToFile, readFromChosenFile };
