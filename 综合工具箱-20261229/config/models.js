// 文本模型清单（只有这 4 个走小程序成长计划赠送额度）
const RETIRE = '2027-01-22T00:00:00+08:00';
const SOON_MS = 30 * 24 * 3600 * 1000;
const DEFAULT_MODEL = 'hy4-flash';

const MODELS = [
  { id: 'hy4-flash', name: '混元 4 Flash', tag: '快', desc: '日常问答、改写、翻译，响应快', default: true },
  { id: 'hy4', name: '混元 4', tag: '强', desc: '复杂分析、长文写作、需要更强推理时用' },
  { id: 'deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash', tag: '', desc: '代码与逻辑推理，中英文都稳', retireAt: RETIRE },
  { id: 'deepseek-v4.1-flash-1017', name: 'DeepSeek V4.1 Flash 1017', tag: '', desc: '固定版本，结果更可复现', retireAt: RETIRE }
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
