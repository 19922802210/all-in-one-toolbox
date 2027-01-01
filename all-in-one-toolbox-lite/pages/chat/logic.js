// 简洁版对话：纯函数与生成流程（不访问 wx，Node 里可直接测试）
const i18n = require('../../utils/i18n');
const { MODELS, modelStatus } = require('../../config/models');
const { STYLES, SIZES } = require('../../config/image-options');
const { buildMessages } = require('../../services/ai-core');

const MAX_MESSAGES = 200;
const ROUNDS = 6;
const MAX_PROMPT_CHARS = 500;
const LINE_RPX = 48; // 输入框单行高度（30rpx 字号 × 1.6 行高）
const IMAGE_MARKER = '[图片附件 / Image attachment]';
const EMOJI = ['😀', '😄', '😊', '🙂', '😍', '🥰', '😎', '🤔', '😂', '😭', '😅', '😴', '👍', '👏', '🙏', '💪', '❤️', '🎉', '✨', '🌹', '☀️', '🔥', '✅', '💡'];

let seq = 0;
const newMessageId = () => `m_${Date.now().toString(36)}_${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const chars = (s) => Array.from(String(s || ''));

// ---------- 消息列表 ----------

function createMessage(role, content, extra) {
  return Object.assign({ id: newMessageId(), role, content: String(content || ''), ts: Date.now() }, extra);
}

const appendMessage = (list, msg) => list.concat(msg);
const replaceMessage = (list, id, patch) => list.map((m) => (m.id === id ? Object.assign({}, m, patch) : m));
const removeMessage = (list, id) => list.filter((m) => m.id !== id);

// 超出上限时丢最旧的，返回丢掉的条数与被丢掉的条目
function trimMessages(list, max = MAX_MESSAGES) {
  const trimmed = Math.max(0, list.length - max);
  return { list: trimmed ? list.slice(trimmed) : list, dropped: trimmed ? list.slice(0, trimmed) : [], trimmed };
}

// 只保留需要持久化的字段（界面用的 streaming、imageSrc 等不入库）
function toStored(msg) {
  const out = { id: msg.id, role: msg.role, content: msg.content, ts: msg.ts };
  ['model', 'degraded', 'stopped', 'interrupted', 'error', 'imagePath', 'imageUrl', 'kind', 'prompt', 'size', 'hasImage'].forEach((k) => {
    if (msg[k]) out[k] = msg[k];
  });
  return out;
}

const canSend = (text, generating) => !generating && !!String(text || '').trim();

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

// 用户消息里带的图片标记只用于告诉模型「这一轮有图片」，界面上不显示
function stripMarker(text) {
  return String(text || '').replace(new RegExp('\\n?' + IMAGE_MARKER.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$'), '');
}

// 给界面用的消息：补上展示文本、错误文案、图片地址、是否正在生成/重新生成
function decorateMessages(list, { streamingId = '', regenImageId = '' } = {}) {
  return list.map((m) => {
    const imageSrc = m.imagePath || m.imageUrl || '';
    return Object.assign({}, m, {
      streaming: m.id === streamingId,
      text: m.role === 'user' ? stripMarker(m.content) : m.content,
      errText: errorText(m.error),
      isImage: m.kind === 'image',
      imageSrc,
      imageRemote: !m.imagePath && !!m.imageUrl,
      imageBusy: m.id === regenImageId
    });
  });
}

// 错误 → 本地化文案（带错误码）。有错误码时按语言包翻译，没有时用原 message
function errorText(error) {
  if (!error) return '';
  const code = error.code || '';
  const zhErrors = (i18n.LOCALES.zh && i18n.LOCALES.zh.errors) || {};
  const msg = code && zhErrors[code] ? i18n.t('errors.' + code) : (error.message || i18n.t('errors.E_UNKNOWN'));
  return code ? i18n.t('common.withCode', { msg, code }) : msg;
}

const plainError = (e) => ({ code: (e && e.code) || 'E_UNKNOWN', message: (e && e.message) || '', retryable: !e || e.retryable !== false });

// ---------- 模型 ----------

// 北京时间的「Y年M月D日」/「Y-M-D」
function retireDate(retireAt, lang) {
  const d = new Date(Date.parse(retireAt) + 8 * 3600 * 1000);
  return i18n.t('models.dateFmt', { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }, lang);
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

// ---------- 设置项（主题 / 语言）----------

function themeOptions(pref) {
  return [
    { value: 'system', label: i18n.t('common.themeSystem') },
    { value: 'light', label: i18n.t('common.themeLight') },
    { value: 'dark', label: i18n.t('common.themeDark') }
  ].map((o) => Object.assign(o, { selected: o.value === pref }));
}

function langOptions(pref) {
  return [
    { value: 'auto', label: i18n.t('common.langAuto') },
    { value: 'zh', label: i18n.t('common.langZh') },
    { value: 'en', label: i18n.t('common.langEn') }
  ].map((o) => Object.assign(o, { selected: o.value === pref }));
}

// 空状态里的快捷提问
function suggestions() {
  const list = i18n.t('chat.suggestions');
  return Array.isArray(list) ? list.map((x) => ({ id: x.id, label: x.label, text: x.text })) : [];
}

// ---------- 输入框 ----------

// 输入框 1 到 5 行自适应
function inputHeight(lines) {
  const n = Math.min(5, Math.max(1, Math.round(Number(lines)) || 1));
  return n * LINE_RPX;
}

// ---------- 画图 ----------

// 校验用户输入：去首尾空白；返回错误文案的 key，由页面按当前语言翻译
function validatePrompt(text) {
  const s = String(text || '').trim();
  if (!s) return { ok: false, key: 'image.errEmpty' };
  if (chars(s).length > MAX_PROMPT_CHARS) return { ok: false, key: 'image.errTooLong', n: MAX_PROMPT_CHARS };
  return { ok: true, text: s };
}

// 点同一个风格再点一次即取消
function toggleStyle(current, key) {
  return current === key ? '' : key;
}

function styleWords(key) {
  const s = STYLES.find((x) => x.key === key);
  return s ? s.words : '';
}

// 把风格词拼在用户文字后面；没选风格时原样返回
function composePrompt(text, styleKey) {
  const base = String(text || '').trim();
  const words = styleWords(styleKey);
  return words ? `${base}，${words}` : base;
}

// 带入的文本超过上限时截断
function clampPrompt(text) {
  const list = chars(text);
  return list.length > MAX_PROMPT_CHARS ? list.slice(0, MAX_PROMPT_CHARS).join('') : String(text || '');
}

function styleRows(selected) {
  return STYLES.map((s) => ({ key: s.key, name: s.name, selected: s.key === selected }));
}

function sizeFor(ratio) {
  const s = SIZES.find((x) => x.ratio === ratio);
  return s ? s.size : SIZES[0].size;
}

function sizeRows(selected) {
  return SIZES.map((s) => ({ ratio: s.ratio, size: s.size, selected: s.ratio === selected }));
}

// 生图 → 保存到本机。save(url) 由页面注入（image-store.saveGenerated）
async function generateImage({ ai, prompt, size, save, onSlow, timeoutMs, slowMs }) {
  const opts = { prompt, size, onSlow };
  if (timeoutMs) opts.timeoutMs = timeoutMs;
  if (slowMs) opts.slowMs = slowMs;
  const image = await ai.image(opts);
  const saved = await save(image.url);
  return { image, saved };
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

// 识别一句话是不是让 AI 直接出图（中英文）；带附件或询问做法时由调用方跳过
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

// ---------- 保存相册 ----------

// 用户拒绝了相册授权（errMsg 形如 saveImageToPhotosAlbum:fail auth deny）
function isAuthDenied(errMsg) {
  return /auth deny|authorize no response|auth denied|permission/i.test(String(errMsg || ''));
}

function isUserCancel(errMsg) {
  return /cancel/i.test(String(errMsg || ''));
}

function hostOf(url) {
  const m = /^https?:\/\/([^/?#]+)/.exec(String(url || ''));
  return m ? m[1] : '';
}

// 下载失败时的本地化提示 key 与参数；域名不合法要告诉用户该添加哪个域名
function downloadFailText(errMsg, url) {
  if (/domain/i.test(String(errMsg || ''))) return { key: 'album.domainMissing', params: { host: hostOf(url) || 'downloadFile' } };
  return { key: 'album.downloadFailed', params: {} };
}

// ---------- 生成流程 ----------

// 把 ai.stream 的结果整理成消息补丁
function resultToPatch(res) {
  const patch = { content: res.text || '', model: res.model, degraded: !!res.degraded, stopped: !!res.stopped, interrupted: !!res.interrupted };
  if (res.error) patch.error = plainError(res.error);
  return patch;
}

// 发起一次生成。result 永远 resolve（失败时带 error），页面据此更新气泡
function generateReply({ ai, model, systemPrompt, history, userText, userContent, rounds = ROUNDS, temperature, onText, onDegrade, onModelReplaced, idleMs }) {
  const messages = buildMessages({ systemPrompt, history, userText, rounds });
  if (userContent && messages.length) messages[messages.length - 1].content = userContent;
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
  MAX_MESSAGES, ROUNDS, MAX_PROMPT_CHARS, IMAGE_MARKER, EMOJI,
  createMessage, appendMessage, replaceMessage, removeMessage, trimMessages, toStored, trimForRegenerate, canSend, stripMarker,
  decorateMessages, errorText, plainError,
  retireDate, modelOptions,
  themeOptions, langOptions, suggestions,
  inputHeight,
  validatePrompt, toggleStyle, styleWords, composePrompt, clampPrompt, styleRows, sizeFor, sizeRows, generateImage,
  detectDrawIntent,
  isAuthDenied, isUserCancel, hostOf, downloadFailText,
  resultToPatch, generateReply
};
