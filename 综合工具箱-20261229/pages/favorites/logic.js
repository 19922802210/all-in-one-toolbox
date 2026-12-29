// 收藏页纯函数：类型筛选、行整形、菜单
const { formatDateTime } = require('../../utils/format');

const FILTERS = [
  { key: 'all', name: '全部' },
  { key: 'prompt', name: '对话提示词' },
  { key: 'image-prompt', name: '生图提示词' },
  { key: 'copy', name: '文案' }
];
const TYPE_NAMES = { prompt: '对话提示词', 'image-prompt': '生图提示词', copy: '文案' };
// 能带入输入框的类型 → 目标页
const CARRY = { prompt: { target: 'chat', name: '对话', path: '/pages/chat/index' }, 'image-prompt': { target: 'image', name: '生图', path: '/pages/image/index' } };

const filterRows = (current) => FILTERS.map((f) => ({ key: f.key, name: f.name, selected: f.key === current }));

// 按类型筛选并整形；storage.listFavs 已按时间倒序，这里再保证一次
function toRows(favs, type = 'all') {
  return (Array.isArray(favs) ? favs : [])
    .filter((f) => type === 'all' || f.type === type)
    .slice().sort((a, b) => (b.ts || 0) - (a.ts || 0))
    .map((f) => ({
      id: f.id,
      title: f.title || String(f.content).slice(0, 20),
      content: f.content,
      preview: String(f.content).replace(/\s+/g, ' ').slice(0, 80),
      typeName: TYPE_NAMES[f.type] || '其他',
      canCarry: !!CARRY[f.type],
      carryName: CARRY[f.type] ? CARRY[f.type].name : '',
      timeText: formatDateTime(f.ts)
    }));
}

function menuItems(row) {
  const items = [{ key: 'copy', text: '复制', icon: 'copy' }];
  if (row.canCarry) items.push({ key: 'carry', text: `带入${row.carryName}`, icon: 'send' });
  items.push({ key: 'delete', text: '删除', icon: 'trash', danger: true });
  return items;
}

// 带入：返回 pendingPrompt 对象与跳转路径，不能带入返回 null
function carryPlan(fav) {
  const c = fav && CARRY[fav.type];
  return c ? { pending: { target: c.target, text: fav.content }, path: c.path } : null;
}

module.exports = { FILTERS, filterRows, toRows, menuItems, carryPlan };
