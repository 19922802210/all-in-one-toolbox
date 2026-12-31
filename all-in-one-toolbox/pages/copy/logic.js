// 文案工坊：纯函数（不访问 wx，Node 里可直接测试）
const { TEMPLATES, CATEGORIES, getTemplate, DEFAULT_TEMPERATURE } = require('../../config/copy-templates');

const ALL = '全部';
const MAX_FIELD_CHARS = 2000; // 单个表单字段上限
const SYSTEM_PROMPT = '你是一位资深的中文文案写手。严格按用户给出的信息写作，信息里没有的人名、数字、日期不要编造；缺少的信息用「待补充」标出。直接输出成稿，不要客套开场白。';

const chars = (s) => Array.from(String(s || ''));

// ---------- 列表页：分类与搜索 ----------

function categoryRows(selected) {
  return [ALL].concat(CATEGORIES).map((name) => ({ name, selected: name === selected }));
}

// 按分类和关键词筛选；关键词匹配名称、说明和分类，忽略大小写与首尾空格
function filterTemplates({ category = ALL, keyword = '' } = {}, list = TEMPLATES) {
  const kw = String(keyword).trim().toLowerCase();
  return list
    .filter((t) => category === ALL || t.category === category)
    .filter((t) => !kw || `${t.name} ${t.desc} ${t.category}`.toLowerCase().includes(kw))
    .map((t) => ({ id: t.id, name: t.name, desc: t.desc, category: t.category, icon: t.icon }));
}

// ---------- 编辑页：表单 ----------

// 界面用的字段：补上当前值和 select 的选中状态
function fieldRows(template, values = {}) {
  return template.fields.map((f) => {
    const value = String(values[f.key] || '');
    const row = Object.assign({}, f, { value });
    if (f.type === 'select') row.choices = f.options.map((name) => ({ name, selected: name === value }));
    return row;
  });
}

// 下拉项默认选第一个，其余字段留空
function defaultValues(template) {
  const out = {};
  template.fields.forEach((f) => { if (f.type === 'select') out[f.key] = f.options[0]; });
  return out;
}

// 必填校验：空白算没填；超长也拦下
function validate(template, values = {}) {
  const missing = template.fields.filter((f) => f.required && !String(values[f.key] || '').trim()).map((f) => f.label);
  if (missing.length) return { ok: false, missing, message: `请先填写：${missing.join('、')}` };
  const long = template.fields.find((f) => chars(values[f.key]).length > MAX_FIELD_CHARS);
  if (long) return { ok: false, missing: [], message: `「${long.label}」最多 ${MAX_FIELD_CHARS} 字` };
  return { ok: true, missing: [], message: '' };
}

// 发给模型的消息：固定的写作要求 + 模板拼出的任务
function buildMessages(template, values) {
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: template.buildPrompt(values) }
  ];
}

// ---------- 草稿 ----------

const draftName = (templateId) => `copy:${templateId}`;

// 取出能放进表单的草稿：只留模板里有的字段，值转成字符串
function restoreDraft(template, raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  template.fields.forEach((f) => {
    if (typeof raw[f.key] === 'string' && raw[f.key]) out[f.key] = raw[f.key];
  });
  return out;
}

const hasValues = (values) => Object.keys(values || {}).some((k) => String(values[k] || '').trim());

// ---------- 结果与收藏 ----------

function favPayload(template, text) {
  const body = String(text || '').trim();
  return { type: 'copy', title: `${template.name}：${chars(body.replace(/\s+/g, ' ')).slice(0, 14).join('')}`, content: body, meta: { templateId: template.id } };
}

function recentEntry(template) {
  return { key: `copy:${template.id}`, type: 'copy', title: template.name, path: `/pages/copy/editor/index?id=${template.id}` };
}

// 模板的生成温度：模板里配了就用，否则 0.7（见 config/copy-templates.js 的说明）
function templateTemperature(template) {
  const t = template && template.temperature;
  return typeof t === 'number' && t >= 0 && t <= 1 ? t : DEFAULT_TEMPERATURE;
}

// 编辑页上的说明文字
function temperatureNote(template) {
  const t = templateTemperature(template);
  const feel = t <= 0.4 ? '偏稳，尽量忠实原文' : t <= 0.6 ? '偏稳，不随意发挥' : '偏灵活，每次说法会不一样';
  return `本模板生成温度 ${t.toFixed(1)}（${feel}），不受设置页「对话参数」影响`;
}

// 流式生成：返回 ai.stream 的任务，页面用 task.done / task.stop
function startGenerate({ ai, model, template, values, onText, onModelReplaced, idleMs }) {
  const opts = { model, messages: buildMessages(template, values), temperature: templateTemperature(template), onText, onModelReplaced };
  if (idleMs) opts.idleMs = idleMs;
  return ai.stream(opts);
}

module.exports = {
  ALL, MAX_FIELD_CHARS, SYSTEM_PROMPT,
  getTemplate, categoryRows, filterTemplates,
  fieldRows, defaultValues, validate, buildMessages,
  draftName, restoreDraft, hasValues,
  favPayload, recentEntry, startGenerate, templateTemperature, temperatureNote
};
