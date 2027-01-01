// 工具箱 11 个工具；显示名和说明随界面语言变化
const i18n = require('../utils/i18n');
const tool = (id, icon, keywords) => i18n.localized({ id, icon, keywords, path: `/pages/tools/${id}/index` }, `toolsCfg.${id}`, ['name', 'desc']);

const TOOLS = [
  tool('timestamp', 'clock', 'timestamp 时间 epoch unix date'),
  tool('json', 'code', 'json 校验 format minify validate'),
  tool('wordcount', 'type', '字数 统计 word count characters'),
  tool('textlines', 'text', '去重 排序 dedupe sort lines'),
  tool('case', 'type', '大写 小写 驼峰 case upper lower camel snake'),
  tool('url', 'link', 'url encode decode 网址 编码'),
  tool('base64', 'lock', 'base64 编码 encode decode'),
  tool('password', 'key', '密码 password random generator'),
  tool('datediff', 'calendar', '日期 天数 date diff days workdays'),
  tool('unit', 'ruler', '单位 换算 unit convert length weight temperature'),
  tool('qrcode', 'qr', '二维码 qr code')
];

const CURRENCY = tool('currency', 'ruler', '货币 汇率 外汇 currency exchange rate money');
const VISIBLE_TOOLS = [TOOLS.find((t) => t.id === 'unit'), TOOLS.find((t) => t.id === 'wordcount'), CURRENCY];
module.exports = { TOOLS, VISIBLE_TOOLS };
