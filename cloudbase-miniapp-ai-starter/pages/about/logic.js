// 关于页纯函数：信息行与说明文案。环境 ID、版本由页面从 globalData 传入，这里不写死
const { MODELS, DEFAULT_MODEL, getModel } = require('../../config/models');
const { t } = require('../../utils/i18n');

// 下线日期取自模型配置，避免和 config 不一致
const RETIRE_DATE = (MODELS.find((m) => m.retireAt) || {}).retireAt;
const retireDay = () => (RETIRE_DATE ? RETIRE_DATE.slice(0, 10) : '');

function infoRows({ envId, version, sdkVersion }) {
  return [
    { label: t('about.envLabel'), value: envId || t('about.notConfigured'), copy: !!envId },
    { label: t('about.appVersion'), value: version || t('about.unknown'), copy: false },
    { label: t('about.sdkVersion'), value: sdkVersion || t('about.unknown'), copy: false }
  ];
}

// 额度说明：四个文本模型来自 config/models.js
function quotaParagraphs() {
  const names = MODELS.map((m) => m.name).join(t('about.nameSep'));
  return [
    t('about.quota1', { n: MODELS.length, names }),
    t('about.quota2'),
    t('about.quota3'),
    t('about.quota4', { day: retireDay(), fallback: getModel(DEFAULT_MODEL).name }),
    t('about.quota5')
  ];
}

// 说明文案按当前语言现取，页面在切换语言后重新调用
const limitNote = () => t('about.limitNote');

const LIBS = [
  { name: 'qrcode-generator', version: '1.4.4', get use() { return t('about.libQrcode'); }, license: 'MIT', author: 'Kazuhiko Arase', source: 'https://github.com/kazuhikoarase/qrcode-generator' }
];
const libs = () => LIBS.map((x) => Object.assign({}, x));

const privacy = () => [1, 2, 3, 4].map((i) => t('about.privacy' + i));

module.exports = {
  infoRows, quotaParagraphs, limitNote, libs, LIBS, privacy, retireDay,
  get LIMIT_NOTE() { return limitNote(); },
  get PRIVACY() { return privacy(); }
};
