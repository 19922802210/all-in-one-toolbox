// AI 对话：纯函数与生成流程（不访问 wx，Node 里可直接测试）
const { MODELS, modelStatus } = require('../../config/models');
const { PROMPT_PRESETS, DEFAULT_PROMPT_ID } = require('../../config/chat-presets');
const { buildMessages } = require('../../services/ai-core');
const i18n = require('../../utils/i18n');

const MAX_SESSIONS = 50;
const MAX_MESSAGES = 200;
const MAX_CUSTOM_PROMPTS = 5;
const MAX_PROMPT_CHARS = 2000;
const MAX_PROMPT_NAME = 10;
const TITLE_CHARS = 16;
const LINE_RPX = 48; // 输入框单行高度（30rpx 字号 × 1.6 行高）

let seq = 0;
const newMessageId = () => `m_${Date.now().toString(36)}_${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

// ---------- 标题与消息列表 ----------

// 会话标题取首句前若干字，空内容用「新对话」
function deriveTitle(text) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s) return i18n.t('chat.newTitle');
  const chars = Array.from(s);
  return chars.length > TITLE_CHARS ? chars.slice(0, TITLE_CHARS).join('') + '…' : s;
}

function createMessage(role, content, extra) {
  return Object.assign({ id: newMessageId(), role, content: String(content || ''), ts: Date.now() }, extra);
}

const appendMessage = (list, msg) => list.concat(msg);
const replaceMessage = (list, id, patch) => list.map((m) => (m.id === id ? Object.assign({}, m, patch) : m));
const removeMessage = (list, id) => list.filter((m) => m.id !== id);

// 超出上限时丢最旧的，返回丢掉的条数
function trimMessages(list, max = MAX_MESSAGES) {
  const trimmed = Math.max(0, list.length - max);
  return { list: trimmed ? list.slice(trimmed) : list, trimmed };
}

// 只保留需要持久化的字段（界面用的 fav、streaming 等不入库）
function toStored(msg) {
  const out = { id: msg.id, role: msg.role, content: msg.content, ts: msg.ts };
  ['model', 'degraded', 'stopped', 'interrupted', 'error', 'imagePath', 'imageUrl', 'generated'].forEach((k) => {
    if (msg[k]) out[k] = msg[k];
  });
  return out;
}

// 重新生成：丢掉这条助手回复及其后的消息，返回保留部分与要重发的提问
function trimForRegenerate(list, assistantId) {
  const idx = list.findIndex((m) => m.id === assistantId);
  if (idx < 0 || list[idx].role !== 'assistant') return null;
  let userIdx = -1;
  for (let i = idx - 1; i >= 0; i--) {
    if (list[i].role === 'user') { userIdx = i; break; }
  }
  if (userIdx < 0) return null;
  return { kept: list.slice(0, userIdx + 1), history: list.slice(0, userIdx), userText: list[userIdx].content, userMsg: list[userIdx] };
}

const canSend = (text, generating) => !generating && !!String(text || '').trim();

// ---------- 会话 ----------

const canCreateSession = (sessions) => sessions.length < MAX_SESSIONS;

// 删除会话后应当切到哪个会话：删的不是当前会话则不变；删当前则取最近更新的，没有则为空串
function pickAfterDelete(sessions, deletedId, currentId) {
  if (deletedId !== currentId) return currentId;
  const rest = sessions.filter((s) => s.id !== deletedId).sort((a, b) => b.updatedAt - a.updatedAt);
  return rest.length ? rest[0].id : '';
}

// 抽屉里显示的会话行
function sessionRows(sessions, currentId) {
  return sessions.map((s) => ({
    id: s.id,
    title: s.title || i18n.t('chat.newTitle'),
    preview: s.preview || i18n.t('chat.noMessages'),
    count: s.count || 0,
    current: s.id === currentId
  }));
}

// ---------- 模型 ----------

// 北京时间的「Y年M月D日」
function retireDate(retireAt) {
  const d = new Date(Date.parse(retireAt) + 8 * 3600 * 1000);
  return i18n.t('models.dateFmt', { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() });
}

// 选择器里的模型行：已下线置灰不可选，30 天内提示即将下线
function modelOptions(selectedId, now = Date.now()) {
  return MODELS.map((m) => {
    const status = modelStatus(m.id, now);
    let note = '';
    if (status === 'retired') note = i18n.t('models.retired');
    else if (status === 'soon') note = i18n.t('models.soon', { date: retireDate(m.retireAt) });
    return { id: m.id, name: m.name, tag: m.tag || '', desc: m.desc, status, disabled: status === 'retired', note, selected: m.id === selectedId };
  });
}

const isRetired = (id, now = Date.now()) => modelStatus(id, now) === 'retired';

// ---------- 系统提示词 ----------

function promptList(customPrompts, selectedId) {
  const presets = PROMPT_PRESETS.map((p) => ({ id: p.id, name: p.name, custom: false, selected: p.id === selectedId }));
  const customs = (customPrompts || []).map((p) => ({ id: p.id, name: p.name, custom: true, selected: p.id === selectedId }));
  return presets.concat(customs);
}

// 找不到（比如自定义被删了）就回落到通用助手
function resolvePromptId(promptId, customPrompts) {
  if (PROMPT_PRESETS.some((p) => p.id === promptId)) return promptId;
  if ((customPrompts || []).some((p) => p.id === promptId)) return promptId;
  return DEFAULT_PROMPT_ID;
}

function systemPromptText(promptId, customPrompts) {
  const id = resolvePromptId(promptId, customPrompts);
  const preset = PROMPT_PRESETS.find((p) => p.id === id);
  if (preset) return preset.text;
  return customPrompts.find((p) => p.id === id).text;
}

// 新增自定义提示词：最多 5 个，每个最多 2000 字
function addCustomPrompt(list, { name, text }, id) {
  const body = String(text || '').trim();
  if (!body) return { ok: false, code: 'E_EMPTY', message: i18n.t('chat.promptEmpty') };
  if (body.length > MAX_PROMPT_CHARS) return { ok: false, code: 'E_TOO_LONG', message: i18n.t('chat.promptTooLong', { n: MAX_PROMPT_CHARS }) };
  if ((list || []).length >= MAX_CUSTOM_PROMPTS) return { ok: false, code: 'E_LIMIT', message: i18n.t('chat.promptLimit', { n: MAX_CUSTOM_PROMPTS }) };
  const title = Array.from(String(name || '').trim()).slice(0, MAX_PROMPT_NAME).join('') || i18n.t('chat.customName', { n: (list || []).length + 1 });
  const item = { id: id || `c_${Date.now().toString(36)}${(seq++).toString(36)}`, name: title, text: body };
  return { ok: true, list: (list || []).concat(item), item };
}

const removeCustomPrompt = (list, id) => (list || []).filter((p) => p.id !== id);

// ---------- 参数 ----------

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

// 输入框 1 到 5 行自适应
function inputHeight(lines) {
  const n = Math.min(5, Math.max(1, Math.round(Number(lines)) || 1));
  return n * LINE_RPX;
}

// ---------- 消息操作 ----------

// 助手回复收藏为 reply，用户消息收藏为 prompt（spec-review #3）
const favType = (msg) => (msg.role === 'user' ? 'prompt' : 'reply');
const favPayload = (msg) => ({ type: favType(msg), title: Array.from(msg.content).slice(0, 20).join(''), content: msg.content });

function menuItems(msg, faved) {
  const items = [];
  const hasImage = !!(msg.imagePath || msg.imageUrl);
  if (msg.role === 'assistant' && hasImage) items.push({ key: 'save', text: i18n.t('chat.menuSave'), icon: 'download' });
  if (msg.content || !hasImage) {
    items.push({ key: 'copy', text: i18n.t('chat.menuCopy'), icon: 'copy' });
    const favText = faved ? i18n.t('chat.menuUnfav') : msg.role === 'user' ? i18n.t('chat.menuFavPrompt') : i18n.t('chat.menuFav');
    items.push({ key: faved ? 'unfav' : 'fav', text: favText, icon: faved ? 'star-fill' : 'star' });
  }
  items.push({ key: 'delete', text: i18n.t('chat.menuDelete'), icon: 'trash', danger: true });
  return items;
}

const errorText = (error) => (error ? i18n.t('common.withCode', { msg: error.message, code: error.code }) : '');

// 给界面用的消息：补上收藏状态、是否正在生成、错误文案
function decorateMessages(list, { streamingId = '', isFav = () => false } = {}) {
  return list.map((m) => Object.assign({}, m, {
    fav: isFav(m),
    streaming: m.id === streamingId,
    errText: errorText(m.error),
    imageSrc: m.imagePath || m.imageUrl || '',
    imageRemote: !m.imagePath && !!m.imageUrl
  }));
}

// 远程图片地址的主机名；下载失败时用于提示该把哪个域名加进 downloadFile 合法域名
function hostOf(url) {
  const m = /^https?:\/\/([^/?#]+)/.exec(String(url || ''));
  return m ? m[1] : '';
}

// 下载远程图片失败时的本地化提示 key 与参数
function downloadFailText(errMsg, url) {
  if (/domain/i.test(String(errMsg || ''))) return { key: 'chat.domainMissing', params: { host: hostOf(url) || 'downloadFile' } };
  return { key: 'chat.downloadFailed', params: {} };
}

// ---------- 生图意图 ----------

// 提问做法、要提示词、问功能位置的说法不当作生图请求
const DRAW_ASK_RE = /怎么画|如何画|怎样画|怎么生成|如何生成|怎样生成|怎么制作|如何制作|提示词|画图代码|教程|步骤|怎么写|怎么描述|如何描述|怎么用|如何用|在哪|哪里|怎么开|怎么关|为什么|什么意思|how\s+to|how\s+do\s+i|prompt|tutorial|explain|what\s+is|where\s+is/i;
// 中文：明确的生图对象（图片/海报/壁纸等）
const DRAW_ZH_OBJ_RE = /(?:画|绘制|生成|创作|做|来|出)\s*(?:一|1|两|几)?\s*(?:张|幅|个|份|版)?\s*(?:图片|图像|插画|海报|壁纸|头像|表情包|图标|照片|logo)/i;
// 中文：画图 + 对象/量词（画一只橘猫、绘制一个图标、画图）
const DRAW_ZH_ACT_RE = /(?:画|绘制)\s*(?:一|个|张|幅|只|条|位|座|两|几)\s*[\u4e00-\u9fa5A-Za-z0-9]/;
const DRAW_ZH_DRAW_RE = /(?:帮我|请|给我|替我)?\s*(?:画|绘制|生成|做|来)\s*(?:一|1)?\s*(?:张|幅|个)?\s*(?:图|画)(?:[\s，。,.!！?？]|$)/;
// 英文：生图动词 + 图像名词
const DRAW_EN_OBJ_RE = /\b(?:draw|paint|generate|create|make|render|design)\b[^.!?。！？]{0,48}\b(?:image|picture|photo|illustration|artwork|poster|wallpaper|avatar|logo|icon|drawing|painting|sketch|cartoon)\b/i;
// 英文：draw/paint 后带宾语（排除 draw a conclusion 等固定说法）
const DRAW_EN_ACT_RE = /\b(?:draw|paint)\s+(?:me\s+)?(?:a|an|some|the)?\s*[a-z0-9][\w\s-]{0,24}/i;
const DRAW_EN_NOT_RE = /\b(?:conclusion|conclusions|attention|comparison|parallel|distinction|inference|line between)\b/i;
// 只说了功能名、没有具体画面内容
const DRAW_BARE_RE = /^(?:画图|生图|画个图|生成图片|draw|paint|generate image|create image)$/i;

// 识别一句话是不是让 AI 直接出图（中英文）。带附件或询问做法的场景由调用方排除/跳过
function detectDrawIntent(text) {
  const s = String(text || '').trim();
  if (!s || s.length > 500) return false;
  if (DRAW_BARE_RE.test(s)) return false;
  if (DRAW_ASK_RE.test(s)) return false;
  if (DRAW_ZH_OBJ_RE.test(s) || DRAW_ZH_ACT_RE.test(s) || DRAW_ZH_DRAW_RE.test(s)) return true;
  if (DRAW_EN_OBJ_RE.test(s)) return true;
  if (DRAW_EN_ACT_RE.test(s) && !DRAW_EN_NOT_RE.test(s)) return true;
  return false;
}

// ---------- 生成流程 ----------

const plainError = (e) => ({ code: (e && e.code) || 'E_UNKNOWN', message: (e && e.message) || i18n.t('chat.genFailed'), retryable: !e || e.retryable !== false });

// 把 ai.stream 的结果整理成消息补丁
function resultToPatch(res) {
  const patch = { content: res.text || '', model: res.model, degraded: !!res.degraded, stopped: !!res.stopped, interrupted: !!res.interrupted };
  if (res.error) patch.error = plainError(res.error);
  return patch;
}

// 发起一次生成。result 永远 resolve（失败时带 error），页面据此更新气泡
function generateReply({ ai, model, systemPrompt, history, userText, userContent, rounds, temperature, onText, onDegrade, onModelReplaced, idleMs }) {
  const messages = buildMessages({ systemPrompt, history, userText, userContent, rounds });
  let task;
  try {
    const opts = { model, messages, temperature, onText, onDegrade, onModelReplaced };
    if (idleMs) opts.idleMs = idleMs;
    task = ai.stream(opts);
  } catch (e) {
    task = { done: Promise.reject(e), stop() {} };
  }
  const result = task.done.then(resultToPatch, (e) => ({ content: '', model, degraded: false, stopped: false, error: plainError(e) }));
  return { stop: () => task.stop(), result };
}

module.exports = {
  MAX_SESSIONS, MAX_MESSAGES, MAX_CUSTOM_PROMPTS, MAX_PROMPT_CHARS,
  deriveTitle, createMessage, appendMessage, replaceMessage, removeMessage, trimMessages, toStored, trimForRegenerate, canSend,
  canCreateSession, pickAfterDelete, sessionRows,
  retireDate, modelOptions, isRetired,
  promptList, resolvePromptId, systemPromptText, addCustomPrompt, removeCustomPrompt,
  clampRounds, clampTemperature, inputHeight,
  favType, favPayload, menuItems, errorText, decorateMessages, hostOf, downloadFailText,
  detectDrawIntent, resultToPatch, generateReply
};


