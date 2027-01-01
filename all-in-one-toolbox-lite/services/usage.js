// 本地用量统计（估算值，以云开发控制台为准）
const { storage } = require('../utils/storage');
const i18n = require('../utils/i18n');

// 口径：calls = 已发出的请求数（含用户停止、客户端超时）；timeouts = 其中客户端放弃等待、服务端可能仍计费的次数
const zero = () => ({ calls: 0, promptTokens: 0, completionTokens: 0, tokens: 0, images: 0, estimatedCalls: 0, timeouts: 0 });
const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
function empty() { return { v: 1, since: Date.now(), total: zero(), byModel: {} }; }
// 读出的数据可能来自旧版本：缺字段补 0，坏结构整体重建
function normalize(data) {
  if (!data || typeof data !== 'object' || !data.total || typeof data.total !== 'object' || !data.byModel || typeof data.byModel !== 'object' || Array.isArray(data.byModel)) return empty();
  const fix = (t) => { const z = zero(); Object.keys(z).forEach((k) => { z[k] = num(t && t[k]); }); return z; };
  const byModel = {};
  Object.keys(data.byModel).forEach((m) => { if (data.byModel[m] && typeof data.byModel[m] === 'object') byModel[m] = fix(data.byModel[m]); });
  return { v: 1, since: num(data.since) || Date.now(), total: fix(data.total), byModel };
}

function createUsage(store) {
  function record({ model, kind = 'text', promptTokens = 0, completionTokens = 0, estimated = false, timedOut = false, resolvedLate = false }) {
    const data = normalize(store.get('usage', null));
    const row = data.byModel[model] || (data.byModel[model] = zero());
    [data.total, row].forEach((t) => {
      if (timedOut) { t.calls += 1; t.timeouts += 1; return; }
      if (resolvedLate) { t.timeouts = Math.max(0, t.timeouts - 1); t.images += kind === 'image' ? 1 : 0; return; }
      t.calls += 1;
      if (kind === 'image') t.images += 1;
      else {
        t.promptTokens += promptTokens;
        t.completionTokens += completionTokens;
        t.tokens += promptTokens + completionTokens;
        if (estimated) t.estimatedCalls += 1;
      }
    });
    const res = store.set('usage', data);
    // 用量是辅助数据：写不进去只轻提示，不打断对话和生图
    return typeof store.reportAux === 'function' ? store.reportAux(i18n.t('storage.whatUsage'), res) : res;
  }
  function summary() {
    const data = normalize(store.get('usage', null));
    return {
      since: data.since,
      total: Object.assign(zero(), data.total),
      byModel: Object.keys(data.byModel).map((model) => Object.assign({ model }, data.byModel[model]))
    };
  }
  const reset = () => store.remove('usage');
  return { record, summary, reset };
}

module.exports = Object.assign(createUsage(storage), { createUsage });
