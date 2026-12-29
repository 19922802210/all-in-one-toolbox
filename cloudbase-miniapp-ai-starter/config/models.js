// 文本模型清单（只有这 4 个走小程序成长计划赠送额度）
const { localized } = require('../utils/i18n');

const RETIRE = '2027-01-22T00:00:00+08:00';
const SOON_MS = 30 * 24 * 3600 * 1000;
const DEFAULT_MODEL = 'hy4-flash';

// 名称、标签、说明按界面语言取词（locales 的 models 分区）
const model = (base, fields, key = base.id) => localized(base, 'models.' + key, fields); // key：语言包里的键（id 含点号时另取）;
const MODELS = [
  model({ id: 'hy4-flash', default: true }, ['name', 'tag', 'desc']),
  model({ id: 'hy4' }, ['name', 'tag', 'desc']),
  model({ id: 'deepseek-v4.1-flash', tag: '', retireAt: RETIRE }, ['name', 'desc'], 'dsFlash'),
  model({ id: 'deepseek-v4.1-flash-1017', tag: '', retireAt: RETIRE }, ['name', 'desc'], 'dsFlash1017')
];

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
