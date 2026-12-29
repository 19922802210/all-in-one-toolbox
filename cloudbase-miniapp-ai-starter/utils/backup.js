// 数据备份/恢复。图片文件不进备份
const { LIMITS, byteSize } = require('./storage');

const APP = 'cloudbase-miniapp-ai-starter';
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
const objList = (v, max) => Array.isArray(v) && v.length <= max && v.every(isObj);

function validateBackup(obj) {
  const errors = [];
  if (!isObj(obj) || obj.app !== APP || !isObj(obj.data)) return { ok: false, errors: ['不是本工具箱的备份文件'], summary: null };
  if (obj.schema !== SCHEMA) return { ok: false, errors: ['备份版本不支持'], summary: null };
  if (byteSize(obj) > MAX_BYTES) return { ok: false, errors: ['备份超过 5MB'], summary: null };
  const d = obj.data;
  if (!isObj(d.settings)) errors.push('设置缺失');
  else if (d.settings.customPrompts !== undefined && !objList(d.settings.customPrompts, 5)) errors.push('自定义提示词格式错误');
  if (!objList(d.sessions, LIMITS.sessions) || !d.sessions.every((s) => /^s_[a-z0-9_]+$/.test(s.id))) errors.push('会话格式错误');
  if (!isObj(d.messages) || !Object.values(d.messages).every((m) => objList(m, LIMITS.messages) && m.every((x) => typeof x.content === 'string'))) errors.push('消息格式错误');
  if (!objList(d.favs, LIMITS.favs) || !d.favs.every((f) => typeof f.content === 'string')) errors.push('收藏格式错误');
  if (!objList(d.gallery, LIMITS.gallery)) errors.push('画廊格式错误');
  if (!objList(d.recent, LIMITS.recent)) errors.push('最近使用格式错误');
  if (d.usage !== null && d.usage !== undefined && !(isObj(d.usage) && isObj(d.usage.total) && isObj(d.usage.byModel))) errors.push('用量格式错误');
  if (!isObj(d.drafts)) errors.push('草稿格式错误');
  const summary = errors.length ? null : {
    sessions: d.sessions.length,
    messages: Object.values(d.messages).reduce((n, m) => n + m.length, 0),
    favs: d.favs.length,
    gallery: d.gallery.length,
    exportedAt: obj.exportedAt
  };
  return { ok: !errors.length, errors, summary };
}

// 覆盖写入；任一步失败回滚到原数据
function applyBackup(storage, backup) {
  const check = validateBackup(backup);
  if (!check.ok) return { ok: false, error: check.errors.join('；') };
  const snapshot = {};
  storage.allKeys().forEach((k) => { snapshot[k] = storage.get(k, null); });
  const d = backup.data;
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
      Object.keys(snapshot).forEach((k) => storage.set(k, snapshot[k]));
      return { ok: false, error: res.message };
    }
  }
  return { ok: true };
}

// 写成文件并分享到聊天（如文件传输助手）。不支持时返回 ok:false，页面改用复制
function exportToFile(backup) {
  return new Promise((resolve) => {
    if (!wx.shareFileMessage) return resolve({ ok: false, error: '当前版本不支持分享文件，请用复制' });
    try {
      const name = `ai-starter-backup-${backup.exportedAt}.json`;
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
