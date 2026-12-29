// 我的页：入口清单与主题快捷项（路径必须都在 app.json 里，测试会校验）
const ENTRIES = [
  { id: 'favorites', name: '我的收藏', desc: '提示词与文案收藏', icon: 'star', path: '/pages/favorites/index' },
  { id: 'usage', name: '用量统计', desc: '本地估算的调用与 Token', icon: 'doc', path: '/pages/usage/index' },
  { id: 'backup', name: '数据备份与恢复', desc: '导出或导入你的文字数据', icon: 'backup', path: '/pages/backup/index' },
  { id: 'settings', name: '设置', desc: '主题、默认模型、清空数据', icon: 'settings', path: '/pages/settings/index' },
  { id: 'setup', name: '配置说明', desc: '演示模式、config.js 与环境 ID', icon: 'doc', path: '/pages/setup/index' },
  { id: 'about', name: '关于', desc: '额度说明、第三方库、隐私', icon: 'info', path: '/pages/about/index' }
];

const THEME_QUICK = [
  { key: 'system', name: '跟随系统' },
  { key: 'light', name: '浅色' },
  { key: 'dark', name: '深色' }
];

const themeRows = (current) => THEME_QUICK.map((t) => ({ key: t.key, name: t.name, selected: t.key === current }));

module.exports = { ENTRIES, THEME_QUICK, themeRows };
