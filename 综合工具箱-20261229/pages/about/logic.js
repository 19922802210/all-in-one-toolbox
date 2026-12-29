// 关于页纯函数：信息行与说明文案。环境 ID、版本由页面从 globalData 传入，这里不写死
const { MODELS } = require('../../config/models');

// 下线日期取自模型配置，避免和 config 不一致
const RETIRE_DATE = (MODELS.find((m) => m.retireAt) || {}).retireAt;
const retireDay = () => (RETIRE_DATE ? RETIRE_DATE.slice(0, 10) : '');

function infoRows({ envId, version, sdkVersion }) {
  return [
    { label: '云开发环境 ID', value: envId || '未配置', copy: !!envId },
    { label: '小程序版本', value: version || '未知', copy: false },
    { label: '基础库版本', value: sdkVersion || '未知', copy: false }
  ];
}

// 额度说明：四个文本模型来自 config/models.js
function quotaParagraphs() {
  const names = MODELS.map((m) => m.name).join('、');
  return [
    `文本对话使用云开发 AI 能力，小程序成长计划赠送额度只覆盖这 ${MODELS.length} 个模型：${names}。`,
    '生图使用混元生图模型，按张计，额度以云开发控制台显示为准；生图需要基础库 3.17.4 及以上。',
    '额度来源治理：2026-12-24 起，赠送额度只认三类调用来源：小程序基础库直接调用、小程序调云函数或云托管、云开发控制台。其他来源的调用可能不计入赠送额度。',
    `两个 DeepSeek 模型将于 ${retireDay()} 00:00（UTC+8）下线。官方公告写明：到期后调用会自动转到 DeepSeek 的 1214 版本并按该版本计费，而 1214 版本不在赠送清单里，可能消耗你的套餐资源点。本工具箱到期后会把这两个模型置灰，并在发请求前自动换成「混元 4 Flash」，不会使用 1214 版本。`,
    '本工具箱的用量页是本地估算，不等于账单，请以云开发控制台为准。'
  ];
}

const LIMIT_NOTE = '本小程序为个人主体，使用 AI 问答类能力官方要求「深度合成」类目，个人主体不可用，因此只适合体验版自用，不能正式发布。';

const LIBS = [
  { name: 'qrcode-generator', version: '1.4.4', use: '二维码生成', license: 'MIT', author: 'Kazuhiko Arase', source: 'https://github.com/kazuhikoarase/qrcode-generator' }
];

const PRIVACY = [
  '对话、收藏、画廊记录、设置和用量都只保存在本机的小程序本地存储里，不上传到我们的服务器（我们没有服务器）。',
  '发给 AI 的对话内容和生图提示词会经云开发的 AI 服务处理，请不要输入密码、证件号等敏感信息。',
  '数据备份只含文字数据，不含图片文件，也不含任何密钥。备份文件由你自己保管。',
  '用到的系统权限：剪贴板（复制）、相册（仅写入，保存图片）、聊天文件选择（导入备份）。'
];

module.exports = { infoRows, quotaParagraphs, LIMIT_NOTE, LIBS, PRIVACY, retireDay };
