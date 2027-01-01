// 云开发环境 ID：从本机 config.js 读取（不进仓库），没有就用 config.example.js 的占位值。
// CloudBase environment ID: read from the local config.js (not in git); falls back to the placeholder in config.example.js.
const PLACEHOLDER = 'your-env-id-here';
// 环境 ID 只允许字母、数字、- 和 _，3–64 位；占位值、空值、格式不对都算“未配置”
const ENV_RE = /^[A-Za-z0-9_-]{3,64}$/;

function load(req) {
  try { return { cfg: (req ? req('../config.js') : require('../config.js')) || {}, source: 'config.js' }; } catch (e) { /* missing local config */ }
  try { return { cfg: (req ? req('../config.example.js') : require('../config.example.js')) || {}, source: 'config.example.js' }; } catch (e) { return { cfg: {}, source: 'none' }; }
}
function isConfigured(id) { return typeof id === 'string' && id !== PLACEHOLDER && ENV_RE.test(id); }
function read(req) {
  const { cfg, source } = load(req);
  const raw = typeof cfg.envId === 'string' ? cfg.envId.trim() : '';
  return { envId: isConfigured(raw) ? raw : '', configured: isConfigured(raw), source };
}
module.exports = { read, isConfigured, PLACEHOLDER };

