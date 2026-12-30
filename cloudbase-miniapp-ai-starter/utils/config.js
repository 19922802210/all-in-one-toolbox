// 统一配置读取与演示模式判定
// 优先读取根目录 config.js（真实配置，被 .gitignore 忽略）；
// 读不到时回退到 config.example.js（全是占位符），因此 clone 后不建 config.js 也能编译，并进入演示模式。
// 注意：小程序里 require 不存在的文件会抛错，所以必须 try/catch 包起来。

// 占位符判定：空值、your-xxx、<xxx>、示例/占位字样都视为未配置
const PLACEHOLDER_RE = /^(your[-_ ]|<|xxx|placeholder|example|todo|changeme)|[<>]|here$/i;

/** 判断某个值是否为未配置（空、非字符串或占位符） */
function isPlaceholder(value) {
  if (typeof value !== 'string') return true;
  const s = value.trim();
  return !s || PLACEHOLDER_RE.test(s);
}

// 环境 ID 只做格式粗查：字母、数字、连字符或下划线，3～64 位，以字母或数字开头。
// 目的只是挡住明显填错的值（带空格、中文、引号、整段网址），不代表控制台的正式规则（未核实）
const ENV_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{2,63}$/;

// require 失败的原因：文件不存在（演示模式的正常情况），还是文件存在但写错了（语法错误、导出不是对象）
const MISSING_RE = /not defined|cannot find module|not found|no such file/i;

const loadInfo = { source: 'none', broken: false };

/** 默认加载器：先 config.js，再 config.example.js；两者都失败返回空对象。来源记在 loadInfo */
function defaultLoad() {
  try {
    const cfg = require('../config.js');
    if (cfg && typeof cfg === 'object') {
      loadInfo.source = 'config';
      loadInfo.broken = false;
      return cfg;
    }
    loadInfo.broken = true; // 有 config.js 但没导出对象
  } catch (e) {
    // config.js 不存在：走占位配置；存在但报错：记为 broken，配置说明页会提示
    loadInfo.broken = !MISSING_RE.test(String((e && e.message) || e));
  }
  try {
    const cfg = require('../config.example.js');
    loadInfo.source = 'example';
    return cfg;
  } catch (e) {
    loadInfo.source = 'none';
    return {};
  }
}
defaultLoad.info = () => Object.assign({}, loadInfo);

/**
 * 环境 ID 状态：missing 没填 | placeholder 占位符 | invalid 格式明显不对 | ok 可用
 */
function envIdStatus(value) {
  if (typeof value !== 'string' || !value.trim()) return 'missing';
  const s = value.trim();
  if (PLACEHOLDER_RE.test(s)) return 'placeholder';
  return ENV_ID_RE.test(s) ? 'ok' : 'invalid';
}

/**
 * 创建配置读取器。load 可注入，便于 Node 单测。
 * @param {Function} [load] 返回 {appid, envId} 的函数；可带 info() 说明配置来源
 */
function createConfig(load = defaultLoad) {
  const read = () => {
    let cfg;
    try { cfg = load(); } catch (e) { cfg = null; }
    return cfg && typeof cfg === 'object' ? cfg : {};
  };
  const status = () => {
    const env = envIdStatus(read().envId);
    const info = typeof load.info === 'function' ? load.info() : { source: 'custom', broken: false };
    // config.js 写错时，哪怕 example 里有值也按 broken 报给用户
    const reason = info.broken ? 'broken' : env;
    return { demo: env !== 'ok', reason, source: info.source };
  };
  return {
    /** 环境 ID；未配置或格式不对时返回空串 */
    getEnvId() {
      const id = read().envId;
      return envIdStatus(id) === 'ok' ? id.trim() : '';
    },
    /** AppID；未配置时返回空串 */
    getAppId() {
      const id = read().appid;
      return isPlaceholder(id) ? '' : id.trim();
    },
    /** 是否演示模式：环境 ID 没填、是占位符或格式明显不对都进演示模式，不调用云端 */
    isDemo() {
      return envIdStatus(read().envId) !== 'ok';
    },
    /** {demo, reason, source}：配置说明页据此说明「为什么是演示模式」 */
    getStatus: status
  };
}

const shared = createConfig();

module.exports = {
  createConfig,
  isPlaceholder,
  envIdStatus,
  getEnvId: shared.getEnvId,
  getAppId: shared.getAppId,
  isDemo: shared.isDemo,
  getStatus: shared.getStatus
};
