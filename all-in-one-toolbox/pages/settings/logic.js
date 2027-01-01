// 设置页纯函数：主题选项、语言选项、模型行、数值范围、清空范围
const { MODELS, modelStatus } = require('../../config/models');
const { t, localized, PREFS } = require('../../utils/i18n');

const THEME_OPTIONS = [
  { key: 'system', get name() { return t('common.themeSystem'); } },
  { key: 'light', get name() { return t('common.themeLight'); } },
  { key: 'dark', get name() { return t('common.themeDark'); } }
];

// 语言选项：中文和 English 用各自的文字显示，不随界面语言变化，选错了也能认出来
const LANG_NAMES = { auto: 'common.langAuto', zh: 'common.langZh', en: 'common.langEn' };
const langRows = (current) => PREFS.map((key) => ({ key, name: t(LANG_NAMES[key]), selected: key === current }));

const themeRows = (current) => THEME_OPTIONS.map((x) => ({ key: x.key, name: x.name, selected: x.key === current }));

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
      note: status === 'retired' ? t('settings.noteRetired') : status === 'soon' ? t('settings.noteSoon') : ''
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
const clearItem = (key, scopes) => localized({ key, scopes }, 'settings.clearItems.' + key, ['name', 'desc']);
const CLEAR_ITEMS = [
  clearItem('chat', ['chat']),
  clearItem('gallery', ['gallery']),
  clearItem('usage', ['usage']),
  clearItem('favs', ['favs']),
  clearItem('cache', ['recent', 'drafts'])
];

const findClearItem = (key) => CLEAR_ITEMS.find((x) => x.key === key) || null;

// 执行清空。画廊要先删图片文件，再清记录；removeFile 由页面注入
function runClear(storage, key, removeFile) {
  const item = findClearItem(key);
  if (!item) return { ok: false, message: t('settings.unknownClear') };
  if (item.scopes.includes('gallery') && removeFile) {
    storage.listGallery().forEach((g) => { if (g.path) removeFile(g.path); });
  }
  for (const scope of item.scopes) {
    const res = storage.clear(scope);
    if (!res.ok) return res;
  }
  return { ok: true };
}

module.exports = { THEME_OPTIONS, themeRows, langRows, modelRows, clampRounds, clampTemperature, CLEAR_ITEMS, findClearItem, runClear };
