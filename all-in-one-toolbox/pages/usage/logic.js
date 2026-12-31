// 用量页纯函数：把 usage.summary() 整形成界面数据
const { getModel } = require('../../config/models');
const { formatNumber, formatDate } = require('../../utils/format');
const { IMAGE_MODEL } = require('../../services/ai-core');

const num = (v) => Number(v) || 0;

function modelName(id) {
  if (id === IMAGE_MODEL) return '混元生图';
  const m = getModel(id);
  return m ? m.name : id;
}

// 估算标注：有估算次数就说明占比，否则说明全部来自官方 usage（生图不计 Token）
function estimateText(row) {
  const calls = num(row.calls);
  const est = num(row.estimatedCalls);
  if (num(row.images) > 0 && num(row.tokens) === 0) return '生图按张计，不计 Token';
  if (!calls) return '';
  if (est <= 0) return 'Token 数来自接口返回值';
  if (est >= calls) return 'Token 数均为本地估算';
  return `${est} 次 Token 为本地估算，其余来自接口返回值`;
}

// 客户端超时的次数：请求已发出，服务端可能仍在处理并计费
function timeoutText(row) {
  const n = num(row.timeouts);
  return n > 0 ? `其中 ${n} 次等待超时，服务端可能仍已计费，以控制台为准` : '';
}

function shapeRow(row, name) {
  return {
    model: row.model || '',
    name,
    calls: num(row.calls),
    tokens: formatNumber(row.tokens),
    promptTokens: formatNumber(row.promptTokens),
    completionTokens: formatNumber(row.completionTokens),
    images: num(row.images),
    estimate: estimateText(row),
    timeouts: num(row.timeouts),
    timeoutNote: timeoutText(row)
  };
}

// 整形：total + 按模型列表（调用次数多的在前）
function shapeSummary(summary) {
  const s = summary || {};
  const total = shapeRow(s.total || {}, '合计');
  const rows = (Array.isArray(s.byModel) ? s.byModel : [])
    .slice().sort((a, b) => num(b.calls) - num(a.calls))
    .map((r) => shapeRow(r, modelName(r.model)));
  return { total, rows, empty: num((s.total || {}).calls) === 0, sinceText: s.since ? formatDate(s.since) : '' };
}

module.exports = { modelName, estimateText, timeoutText, shapeSummary };
