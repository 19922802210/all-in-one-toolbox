// 生图风格词与尺寸；显示名随界面语言变化
const i18n = require('../utils/i18n');

const STYLES = ['photo', 'illust', 'poster', 'guofeng', 'cyber', 'water', 'render3d', 'pixel']
  .map((key) => i18n.localized({ key }, `styles.${key}`, ['name', 'words']));

const SIZES = [
  { ratio: '1:1', size: '1024x1024' },
  { ratio: '3:4', size: '960x1280' },
  { ratio: '4:3', size: '1280x960' },
  { ratio: '9:16', size: '720x1280' },
  { ratio: '16:9', size: '1280x720' }
];

module.exports = { STYLES, SIZES };
