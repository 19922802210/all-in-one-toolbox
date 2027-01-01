// 文本模型清单（只有这 4 个走小程序成长计划赠送额度）；显示名随界面语言变化
const i18n = require('../utils/i18n');

const RETIRE = '2027-01-22T00:00:00+08:00';
const SOON_MS = 30 * 24 * 3600 * 1000;
const DEFAULT_MODEL = 'hy4-flash';
const LOCALE_KEY = { 'hy4-flash': 'hy4-flash', hy4: 'hy4', 'deepseek-v4.1-flash': 'dsFlash', 'deepseek-v4.1-flash-1017': 'dsFlash1017' };

const MODELS = [
  { id: 'hy4-flash', default: true },
  { id: 'hy4' },
  { id: 'deepseek-v4.1-flash', retireAt: RETIRE },
  { id: 'deepseek-v4.1-flash-1017', retireAt: RETIRE }
].map((m) => i18n.localized(m, `models.${LOCALE_KEY[m.id]}`, ['name', 'tag', 'desc']));

const getModel = (id) => MODELS.find((m) => m.id === id);

// 'ok' | 'soon' | 'retired'；未知模型按 retired 处理
function modelStatus(id, now = Date.now()) {
  const m = getModel(id);
  if (!m) return 'retired';
  if (!m.retireAt) return 'ok';
  const left = Date.parse(m.retireAt) - now;
  if (left <= 0) return 'retired';
  return left <= SOON_MS ? 'soon' : 'ok';
}

// 发请求前调用：下线/未知模型换回默认模型
function resolveModel(id, now = Date.now()) {
  if (modelStatus(id, now) === 'retired') return { model: DEFAULT_MODEL, replaced: true };
  return { model: id, replaced: false };
}

module.exports = { MODELS, DEFAULT_MODEL, getModel, modelStatus, resolveModel };
