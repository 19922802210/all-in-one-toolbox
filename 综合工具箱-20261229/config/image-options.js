// 生图风格词与尺寸
const STYLES = [
  { key: 'photo', name: '写实', words: '写实摄影风格，自然光，细节清晰' },
  { key: 'illust', name: '插画', words: '扁平插画风格，色彩明快' },
  { key: 'poster', name: '海报', words: '海报设计风格，构图醒目，留出标题位置' },
  { key: 'guofeng', name: '国风', words: '中国风，水墨与工笔结合' },
  { key: 'cyber', name: '赛博朋克', words: '赛博朋克风格，霓虹灯光' },
  { key: 'water', name: '水彩', words: '水彩画风格，柔和晕染' },
  { key: 'render3d', name: '3D 渲染', words: '3D 渲染风格，柔和打光' },
  { key: 'pixel', name: '像素风', words: '像素艺术风格' }
];

const SIZES = [
  { ratio: '1:1', size: '1024x1024' },
  { ratio: '3:4', size: '960x1280' },
  { ratio: '4:3', size: '1280x960' },
  { ratio: '9:16', size: '720x1280' },
  { ratio: '16:9', size: '1280x720' }
];

module.exports = { STYLES, SIZES };
