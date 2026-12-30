// 配置说明页纯逻辑：文案来自 config/demo.js，这里只负责组装界面数据
const demo = require('../../config/demo');

// 演示模式的原因 → 文案 key（demoUi 分区）
const REASON_KEYS = { missing: 'reasonMissing', placeholder: 'reasonPlaceholder', invalid: 'reasonInvalid', broken: 'reasonBroken' };

/**
 * 生成页面数据。isDemo：当前是否演示模式；reason：utils/config.getStatus().reason；counts：演示数据条数 {sessions, images}
 */
function viewModel({ isDemo, reason = '', lang = 'zh', counts = { sessions: 0, images: 0 } }) {
  const ui = demo.ui(lang);
  return {
    ui,
    modeText: isDemo ? ui.modeDemo : ui.modeReal,
    reasonText: isDemo && REASON_KEYS[reason] ? ui[REASON_KEYS[reason]] : '',
    reasonWarn: reason === 'invalid' || reason === 'broken', // 填了但没生效：用醒目颜色
    isDemo: !!isDemo,
    steps: ui.steps.map((text, i) => ({ no: i + 1, text })),
    hasDemoData: counts.sessions + counts.images > 0
  };
}

module.exports = { viewModel };
