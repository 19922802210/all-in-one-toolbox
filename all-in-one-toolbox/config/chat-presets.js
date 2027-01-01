// AI 对话：系统提示词预设与快捷提问；显示文案随界面语言变化
const i18n = require('../utils/i18n');

// 预设 id 会写进设置和会话里，改名可以，改 id 会让旧会话回落到「通用助手」
const PROMPT_PRESETS = ['general', 'office', 'security', 'translator', 'coder']
  .map((id) => i18n.localized({ id }, `presets.${id}`, ['name', 'text']));

// 快捷提问：点击后把 text 填进输入框，由用户补充后自己发送
const CHIPS = ['weekly', 'notice', 'translate', 'title', 'polish', 'summary', 'mail', 'minutes']
  .map((id) => i18n.localized({ id }, `chips.${id}`, ['label', 'text']));

const DEFAULT_PROMPT_ID = 'general';

module.exports = { PROMPT_PRESETS, CHIPS, DEFAULT_PROMPT_ID };
