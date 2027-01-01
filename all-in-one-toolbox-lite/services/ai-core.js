// AI 纯函数：消息构建、结果解析、错误翻译
const { estimateTokens, estimateMessages } = require('../utils/token');

const IMAGE_MODEL = 'hy-image-v3.5-preview';

// 只带最近 rounds 轮（一问一答算一轮）
function buildMessages({ systemPrompt, history = [], userText, userContent, rounds = 6 }) {
  const clean = history.filter((m) => m && !m.error && String(m.content || '').trim() && (m.role === 'user' || m.role === 'assistant'));
  let start = clean.length;
  let seen = 0;
  for (let i = clean.length - 1; i >= 0 && seen < rounds; i--) {
    if (clean[i].role === 'user') { seen++; start = i; }
  }
  const out = clean.slice(start).map((m) => ({ role: m.role, content: m.content }));
  if (systemPrompt) out.unshift({ role: 'system', content: systemPrompt });
  // 本轮提问：带图片时 userContent 是多模态数组，直接作为最后一条 user 消息；否则用文字
  const content = userContent !== undefined && userContent !== null && userContent !== '' ? userContent : userText;
  if (content !== undefined && content !== null && content !== '') out.push({ role: 'user', content });
  return out;
}

function buildChatRequest(model, messages, temperature) {
  const req = { model, messages };
  if (typeof temperature === 'number') req.temperature = temperature;
  return req;
}
const buildStreamInput = (model, messages, temperature) => ({ data: buildChatRequest(model, messages, temperature) });

function buildImageRequest(prompt, size, seed) {
  const req = { model: IMAGE_MODEL, messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }] };
  if (size) req.size = size;
  if (seed) req.seed = seed;
  return req;
}

function coded(code, message) {
  const e = new Error(message);
  e.code = code;
  return e;
}

function extractText(res) {
  if (res && res.error) throw res.error;
  const text = res && res.choices && res.choices[0] && res.choices[0].message && res.choices[0].message.content;
  if (!text) throw coded('E_EMPTY', 'empty response');
  return text;
}

function extractUsage(res, messages, text) {
  const u = res && res.usage;
  if (u && typeof u.prompt_tokens === 'number' && typeof u.completion_tokens === 'number') {
    return { promptTokens: u.prompt_tokens, completionTokens: u.completion_tokens, totalTokens: u.total_tokens || u.prompt_tokens + u.completion_tokens, estimated: false };
  }
  const promptTokens = estimateMessages(messages);
  const completionTokens = estimateTokens(text);
  return { promptTokens, completionTokens, totalTokens: promptTokens + completionTokens, estimated: true };
}

function extractImage(res) {
  if (res && res.error) throw res.error;
  const choice = res && res.choices && res.choices[0];
  const img = (choice && choice.delta && choice.delta.image) || res;
  if (!img || !img.url) throw coded('E_EMPTY', 'no image');
  return { url: img.url, width: img.width, height: img.height };
}

const ERRORS = {
  E_SDK_MISSING: ['当前微信基础库太旧，请升级微信，或把开发者工具基础库调到 3.17.4 以上', false],
  E_MODEL_OFFLINE: ['这个模型已下线或不可用，请换一个模型', false],
  E_QUOTA: ['额度用完了或资源不足，请到云开发控制台查看资源包（不要开通付费）', false],
  E_RATE: ['请求太频繁，请稍等几秒再试', true],
  E_MODERATION: ['内容没通过安全审核，请换个说法', false],
  E_AUTH: ['云开发环境未就绪：请确认填了自己的 AppID（游客模式不行）', false],
  E_NO_ENV: ['还没配置云开发环境 ID：复制 config.example.js 为 config.js，填入你的环境 ID 后重新编译（见 README）', false],
  E_PARAM: ['参数不被接受，请在设置里恢复默认温度', false],
  E_TIMEOUT: ['等太久了，可能网络慢或模型忙，请重试', true],
  E_NET: ['网络不通，请检查网络后重试', true],
  E_SERVER: ['服务暂时出错，请稍后重试', true],
  E_EMPTY: ['模型没有返回内容，请重试或换个说法', true],
  // 请求已发出但返回里没有可读的流：不自动重发，避免同一个问题扣两次额度
  E_STREAM_SHAPE: ['请求已发出，但返回格式不是流式，为避免重复扣费没有自动重发。可以稍后手动重试', true],
  // 收到部分内容后长时间没有新内容
  E_IDLE: ['长时间没有收到新内容，已中断，前面收到的部分已保留', true],
  // 生图超时：服务端可能还在生成并扣费，不建议马上重试
  E_IMAGE_TIMEOUT: ['等了很久还没出图。服务端可能还在生成，并可能已经扣了额度；结果晚到会自动存进画廊，建议先等几分钟再决定是否重试', false],
  E_STORAGE: ['本地存储空间不足，请到设置清理历史', false],
  E_UNKNOWN: ['出了点问题，请重试', true]
};

// 顺序固定；只匹配整词或短语
const TEXT_RULES = [
  ['E_SDK_MISSING', /createmodel is not a function|cannot read propert(y|ies).*['"]?\b(ai|extend|createmodel)\b|wx\.cloud\.extend/],
  ['E_TIMEOUT', /\btime[ -]?out\b|\btimed out\b|超时/],
  ['E_NET', /request:fail|\bnetwork\b|fail(ed)? to connect|\beconn\w*|\bnetwork offline\b|断网/],
  ['E_QUOTA', /quota exceeded|exceeded.{0,20}quota|insufficient (quota|balance|resource|token)|\bquota\b.{0,20}(exhausted|insufficient)|额度|欠费|余额不足|资源点不足/],
  ['E_RATE', /\brate[ -]?limit|too many requests|concurrency limit|请求过于频繁/],
  ['E_MODEL_OFFLINE', /model.{0,60}(offline|retired|not found|not exist|does not exist)|模型.{0,10}(下线|不存在)/],
  ['E_MODERATION', /\bmoderation\b|sensitive content|审核|违规/],
  ['E_AUTH', /\bunauthorized\b|\bforbidden\b|env(ironment)? not (found|exist)|invalid env|not init|cloud\.init|未登录/],
  ['E_PARAM', /invalid.{0,30}(param|argument|request|temperature)|(param|argument|temperature).{0,30}(invalid|not support|unsupported|out of range)|参数错误/],
  ['E_SERVER', /internal server error|bad gateway|service unavailable/]
];

function statusCode(e) {
  const nested = e.error || {};
  for (const v of [e.statusCode, e.status, e.code, e.errCode, nested.status, nested.code]) {
    const n = Number(v);
    if (n === 401 || n === 403 || n === 422 || n === 429 || n === 400 || (n >= 500 && n <= 599)) return n;
  }
  return 0;
}

function normalizeError(e) {
  if (e && e.name === 'AiError') return e;
  const src = typeof e === 'string' ? { message: e } : e || {};
  const nested = src.error || {};
  const raw = String(src.message || src.errMsg || nested.message || '');
  const text = [raw, src.code, src.errCode, nested.code, nested.type].filter(Boolean).join(' ').toLowerCase();
  let code = ERRORS[src.code] ? src.code : '';
  if (!code) {
    const n = statusCode(src);
    if (n === 401 || n === 403) code = 'E_AUTH';
    else if (n === 422) code = 'E_MODERATION';
    else if (n === 429) code = 'E_RATE';
    else if (n === 400) code = 'E_PARAM';
    else if (n) code = 'E_SERVER';
  }
  if (!code) {
    const hit = TEXT_RULES.find(([, re]) => re.test(text));
    code = hit ? hit[0] : 'E_UNKNOWN';
  }
  const out = new Error(ERRORS[code][0]);
  out.name = 'AiError';
  out.code = code;
  out.retryable = ERRORS[code][1];
  out.raw = raw.slice(0, 200);
  return out;
}

const isParamError = (e) => normalizeError(e).code === 'E_PARAM';

// '3.17.4' 这类版本号比较
function compareVersion(a, b) {
  const x = String(a).split('.').map(Number);
  const y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

module.exports = { IMAGE_MODEL, buildMessages, buildChatRequest, buildStreamInput, buildImageRequest, extractText, extractUsage, extractImage, normalizeError, isParamError, compareVersion, coded, ERRORS };
