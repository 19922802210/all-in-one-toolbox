// 用量页纯函数：把 usage.summary() 整形成界面数据
const { getModel } = require('../../config/models');
const { formatNumber, formatDate } = require('../../utils/format');
const { IMAGE_MODEL } = require('../../services/ai-core');
const { t } = require('../../utils/i18n');

const num = (v) => Number(v) || 0;

function modelName(id) {
  if (id === IMAGE_MODEL) return t('usage.imageModel');
  const m = getModel(id);
  return m ? m.name : id;
}

// 估算标注：有估算次数就说明占比，否则说明全部来自官方 usage（生图不计 Token）
function estimateText(row) {
  const calls = num(row.calls);
  const est = num(row.estimatedCalls);
  if (num(row.images) > 0 && num(row.tokens) === 0) return t('usage.estImageOnly');
  if (!calls) return '';
  if (est <= 0) return t('usage.estApi');
  if (est >= calls) return t('usage.estAll');
  return t('usage.estMixed', { n: est });
}

// 客户端超时的次数：请求已发出，服务端可能仍在处理并计费
function timeoutText(row) {
  const n = num(row.timeouts);
  return n > 0 ? t('usage.timeoutNote', { n }) : '';
}

function shapeRow(row, name) {
  const calls = num(row.calls);
  const images = num(row.images);
  const tokens = formatNumber(row.tokens);
  const promptTokens = formatNumber(row.promptTokens);
  const completionTokens = formatNumber(row.completionTokens);
  return {
    model: row.model || '',
    name,
    calls,
    tokens,
    promptTokens,
    completionTokens,
    images,
    callsText: t('usage.callsText', { n: calls }),
    imagesText: t('usage.imagesText', { n: images }),
    tokensText: t('usage.tokensText', { t: tokens, p: promptTokens, c: completionTokens }),
    estimate: estimateText(row),
    timeouts: num(row.timeouts),
    timeoutNote: timeoutText(row)
  };
}

// 整形：total + 按模型列表（调用次数多的在前）
function shapeSummary(summary) {
  const s = summary || {};
  const total = shapeRow(s.total || {}, t('usage.total'));
  const rows = (Array.isArray(s.byModel) ? s.byModel : [])
    .slice().sort((a, b) => num(b.calls) - num(a.calls))
    .map((r) => shapeRow(r, modelName(r.model)));
  return { total, rows, empty: num((s.total || {}).calls) === 0, sinceText: s.since ? formatDate(s.since) : '' };
}

module.exports = { modelName, estimateText, timeoutText, shapeSummary };
