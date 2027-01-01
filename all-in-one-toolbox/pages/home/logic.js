// 首页纯函数：问候、额度概览、入口、最近使用、收藏提示词（不访问 wx，可在 Node 测试）
const { greeting, formatDate, weekday, formatNumber } = require('../../utils/format');
const { VISIBLE_TOOLS } = require('../../config/tools');

// 主入口：tab 页由 $go 自动用 switchTab
const MAIN_ENTRIES = [
  { id: 'chat', name: 'AI 对话', icon: 'chat', path: '/pages/chat/index' },
  { id: 'image', name: 'AI 生图', icon: 'image', path: '/pages/image/index' },
  { id: 'copy', name: '文案工坊', icon: 'edit', path: '/pages/copy/index' },
  { id: 'tools', name: '工具箱', icon: 'toolbox', path: '/pages/tools/index' },
  { id: 'mine', name: '我的', icon: 'user', path: '/pages/mine/index' }
];

// 11 个工具直达入口
const toolEntries = () => VISIBLE_TOOLS.map((t) => ({ id: t.id, name: t.name, icon: t.icon, path: t.path }));

function greetingInfo(now = new Date()) {
  return { greeting: greeting(now), dateText: `${formatDate(now.getTime())} ${weekday(now)}` };
}

// 额度概览：把 usage.summary() 整形成界面文案，调用次数全是估算时才标全部估算
function overviewFrom(summary) {
  const total = (summary && summary.total) || {};
  const calls = Number(total.calls) || 0;
  const estimated = Number(total.estimatedCalls) || 0;
  const timeouts = Number(total.timeouts) || 0;
  const hints = [];
  if (estimated > 0) hints.push(`其中 ${estimated} 次 Token 为估算值`);
  if (timeouts > 0) hints.push(`${timeouts} 次等待超时，可能仍已计费`);
  return {
    tokens: formatNumber(total.tokens),
    images: Number(total.images) || 0,
    calls,
    note: '本地估算，以云开发控制台为准',
    estimateHint: hints.join('；')
  };
}

const RECENT_ICONS = { copy: 'edit', chat: 'chat', image: 'image', tool: 'toolbox' };

// 最近使用：最多 6 条，按 key 去重、时间倒序
function recentRows(list, max = 6) {
  const seen = new Set();
  const rows = [];
  (Array.isArray(list) ? list : []).slice().sort((a, b) => (b.ts || 0) - (a.ts || 0)).forEach((x) => {
    if (!x || !x.key || !x.path || seen.has(x.key)) return;
    if (x.type === 'tool' && !VISIBLE_TOOLS.some((t) => t.path === x.path)) return;
    seen.add(x.key);
    rows.push({ key: x.key, title: x.title || x.key, path: x.path, icon: RECENT_ICONS[x.type] || 'clock' });
  });
  return rows.slice(0, max);
}

// 收藏提示词入口：prompt 带入对话，image-prompt 带入生图
const PROMPT_TARGET = { prompt: 'chat', 'image-prompt': 'image' };

function promptRows(favs, max = 5) {
  return (Array.isArray(favs) ? favs : [])
    .filter((f) => PROMPT_TARGET[f.type])
    .slice().sort((a, b) => (b.ts || 0) - (a.ts || 0))
    .slice(0, max)
    .map((f) => ({ id: f.id, title: f.title || String(f.content).slice(0, 20), text: f.content, target: PROMPT_TARGET[f.type], targetName: PROMPT_TARGET[f.type] === 'chat' ? '对话' : '生图' }));
}

// 带入目标页的约定对象，目标页 onShow 读取后清空
const pendingFor = (row) => ({ target: row.target, text: row.text });
const targetPath = (row) => (row.target === 'image' ? '/pages/image/index' : '/pages/chat/index');

module.exports = { MAIN_ENTRIES, toolEntries, greetingInfo, overviewFrom, recentRows, promptRows, pendingFor, targetPath };

