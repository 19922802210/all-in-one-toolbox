// 工具箱 11 个工具
const tool = (id, name, icon, desc, keywords) => ({ id, name, icon, desc, keywords, path: `/pages/tools/${id}/index` });

const TOOLS = [
  tool('timestamp', '时间戳转换', 'clock', '秒/毫秒与日期互转', 'timestamp 时间'),
  tool('json', 'JSON 格式化', 'code', '格式化、压缩、校验', 'json 校验'),
  tool('wordcount', '字数统计', 'type', '字数、词数、行数', '字数 统计'),
  tool('textlines', '去重排序', 'text', '按行去重、排序', '去重 排序'),
  tool('case', '大小写转换', 'type', '大小写与命名风格', '大写 小写 驼峰'),
  tool('url', 'URL 编解码', 'link', '网址编码与解码', 'url encode'),
  tool('base64', 'Base64', 'lock', '支持中文', 'base64 编码'),
  tool('password', '随机密码', 'key', '可选长度和字符', '密码'),
  tool('datediff', '日期间隔', 'calendar', '天数与工作日', '日期 天数'),
  tool('unit', '单位换算', 'ruler', '长度、重量、温度', '单位 换算'),
  tool('qrcode', '二维码', 'qr', '文本生成二维码', '二维码 qr')
];

const CURRENCY = tool('currency', '货币换算', 'ruler', '多币种参考汇率', '货币 汇率 外汇');
const VISIBLE_TOOLS = [TOOLS.find((t) => t.id === 'unit'), TOOLS.find((t) => t.id === 'wordcount'), CURRENCY];
module.exports = { TOOLS, VISIBLE_TOOLS };

