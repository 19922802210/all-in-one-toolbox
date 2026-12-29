// 设置页纯函数：主题选项、模型行、数值范围、清空范围
const { MODELS, modelStatus } = require('../../config/models');

const THEME_OPTIONS = [
  { key: 'system', name: '跟随系统' },
  { key: 'light', name: '浅色' },
  { key: 'dark', name: '深色' }
];

const themeRows = (current) => THEME_OPTIONS.map((t) => ({ key: t.key, name: t.name, selected: t.key === current }));

// 模型行：已下线的置灰不可选（到期后云端会自动转 1214 计费，所以界面必须拦住）
function modelRows(selected, now = Date.now()) {
  return MODELS.map((m) => {
    const status = modelStatus(m.id, now);
    return {
      id: m.id,
      name: m.name,
      tag: m.tag,
      desc: m.desc,
      selected: m.id === selected && status !== 'retired',
      disabled: status === 'retired',
      note: status === 'retired' ? '已下线，不可选' : status === 'soon' ? '即将下线' : ''
    };
  });
}

function clampRounds(n) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return 6;
  return Math.min(20, Math.max(1, v));
}

function clampTemperature(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return 0.7;
  return Math.round(Math.min(1, Math.max(0, v)) * 10) / 10;
}

// 清空项：scopes 对应 storage.clear 的范围；all-data 与设置不在此列，设置永远不会被清掉
const CLEAR_ITEMS = [
  { key: 'chat', name: '对话历史', desc: '所有会话和消息', scopes: ['chat'] },
  { key: 'gallery', name: '生图画廊', desc: '画廊记录和已保存的图片文件', scopes: ['gallery'] },
  { key: 'usage', name: '用量统计', desc: '本地估算的调用与 Token 记录', scopes: ['usage'] },
  { key: 'favs', name: '收藏', desc: '所有收藏的提示词和文案', scopes: ['favs'] },
  { key: 'cache', name: '缓存', desc: '最近使用和未保存的草稿', scopes: ['recent', 'drafts'] }
];

const findClearItem = (key) => CLEAR_ITEMS.find((x) => x.key === key) || null;

// 执行清空。画廊要先删图片文件，再清记录；removeFile 由页面注入
function runClear(storage, key, removeFile) {
  const item = findClearItem(key);
  if (!item) return { ok: false, message: '未知的清理项' };
  if (item.scopes.includes('gallery') && removeFile) {
    storage.listGallery().forEach((g) => { if (g.path) removeFile(g.path); });
  }
  for (const scope of item.scopes) {
    const res = storage.clear(scope);
    if (!res.ok) return res;
  }
  return { ok: true };
}

module.exports = { THEME_OPTIONS, themeRows, modelRows, clampRounds, clampTemperature, CLEAR_ITEMS, findClearItem, runClear };
