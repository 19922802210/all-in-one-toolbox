// AI 生图：纯函数与生成流程（不访问 wx，Node 里可直接测试）
const { STYLES, SIZES } = require('../../config/image-options');

const MAX_PROMPT_CHARS = 500; // 提示词上限（字）
const REMOTE_TTL = 12 * 3600 * 1000; // 远程图片地址有效期 12 小时（design §8.5）

const chars = (s) => Array.from(String(s || ''));

// ---------- 提示词与风格 ----------

// 校验用户输入：去首尾空白，空内容和超长都给出人话提示
function validatePrompt(text) {
  const s = String(text || '').trim();
  if (!s) return { ok: false, message: '先写一句想要的画面吧' };
  if (chars(s).length > MAX_PROMPT_CHARS) return { ok: false, message: `提示词最多 ${MAX_PROMPT_CHARS} 字` };
  return { ok: true, text: s };
}

// 点同一个风格再点一次即取消
function toggleStyle(current, key) {
  return current === key ? '' : key;
}

function styleWords(key) {
  const s = STYLES.find((x) => x.key === key);
  return s ? s.words : '';
}

// 把风格词拼在用户文字后面；没选风格时原样返回
function composePrompt(text, styleKey) {
  const base = String(text || '').trim();
  const words = styleWords(styleKey);
  return words ? `${base}，${words}` : base;
}

// 带入的文本超过上限时截断，避免输入框里出现超长内容
function clampPrompt(text) {
  const list = chars(text);
  return list.length > MAX_PROMPT_CHARS ? list.slice(0, MAX_PROMPT_CHARS).join('') : String(text || '');
}

function styleRows(selected) {
  return STYLES.map((s) => ({ key: s.key, name: s.name, selected: s.key === selected }));
}

// ---------- 尺寸 ----------

function sizeFor(ratio) {
  const s = SIZES.find((x) => x.ratio === ratio);
  return s ? s.size : SIZES[0].size;
}

function sizeRows(selected) {
  return SIZES.map((s) => ({ ratio: s.ratio, size: s.size, selected: s.ratio === selected }));
}

// 画廊格子的宽高比样式，如 960x1280 → 960 / 1280
function aspectOf(size) {
  const m = /^(\d+)x(\d+)$/.exec(String(size || ''));
  return m ? `${m[1]} / ${m[2]}` : '1 / 1';
}

// ---------- 画廊项 ----------

// 生成成功后构造入库的画廊项。saved 是 ai.saveImage 的结果
function buildGalleryItem({ prompt, size, image, saved, now = Date.now() }) {
  const persisted = !!(saved && saved.persisted);
  const item = {
    prompt,
    size,
    path: persisted ? saved.path : image.url,
    persisted,
    width: image.width || 0,
    height: image.height || 0,
    ts: now
  };
  if (!persisted) {
    item.remoteUrl = image.url;
    item.expiresAt = now + REMOTE_TTL;
  }
  return item;
}

// 画廊项状态：ok 可用；missing 导入备份后文件不在本机；expired 远程地址已过期
function itemStatus(item, now = Date.now()) {
  if (item.missingFile || !item.path) return 'missing';
  if (!item.persisted && item.expiresAt && item.expiresAt <= now) return 'expired';
  return 'ok';
}

const STATUS_TEXT = { missing: '图片文件不在本机', expired: '图片地址已过期' };

// 给界面用的画廊：补状态、占位文案、宽高比
function decorateGallery(list, now = Date.now()) {
  return list.map((g) => {
    const status = itemStatus(g, now);
    return {
      id: g.id,
      prompt: g.prompt,
      size: g.size,
      src: status === 'ok' ? g.path : '',
      status,
      usable: status === 'ok',
      notice: STATUS_TEXT[status] || '',
      remote: status === 'ok' && !g.persisted,
      aspect: aspectOf(g.size)
    };
  });
}

// 长按菜单：图片不可用时只留复用提示词和删除（spec-review #9）
function menuItems(item, faved) {
  const reuse = { key: 'reuse', text: '复用提示词', icon: 'refresh' };
  const del = { key: 'delete', text: '删除', icon: 'trash', danger: true };
  if (!item.usable) return [reuse, del];
  return [
    reuse,
    { key: 'copy', text: '复制提示词', icon: 'copy' },
    { key: faved ? 'unfav' : 'fav', text: faved ? '取消收藏提示词' : '收藏提示词', icon: faved ? 'star-fill' : 'star' },
    { key: 'save', text: '保存到相册', icon: 'download' },
    del
  ];
}

function favPayload(item) {
  return { type: 'image-prompt', title: chars(item.prompt).slice(0, 20).join(''), content: item.prompt };
}

// ---------- 保存到相册 ----------

// 本地文件直接存；远程图要先下载再存；data 地址（示例数据）无法保存
function albumPlan(g) {
  if (!g.usable) return 'unavailable';
  if (/^data:/.test(g.src)) return 'unavailable';
  return g.remote ? 'download' : 'local';
}

// 用户拒绝了相册授权（errMsg 形如 saveImageToPhotosAlbum:fail auth deny）
function isAuthDenied(errMsg) {
  return /auth deny|authorize no response|auth denied|permission/i.test(String(errMsg || ''));
}

function isUserCancel(errMsg) {
  return /cancel/i.test(String(errMsg || ''));
}

function hostOf(url) {
  const m = /^https?:\/\/([^/?#]+)/.exec(String(url || ''));
  return m ? m[1] : '';
}

// 下载失败时给的提示；域名不合法要告诉用户该添加哪个域名
function downloadFailText(errMsg, url) {
  const host = hostOf(url);
  if (/domain/i.test(String(errMsg || ''))) {
    return `下载域名未配置：请在小程序后台「downloadFile 合法域名」添加 ${host || '图片所在域名'}，开发调试可勾选“不校验合法域名”`;
  }
  return '图片下载失败，可能地址已过期或网络不通，请重试';
}

function savedFilePath(item) {
  return item.persisted && /^wxfile:\/\//.test(item.path || '') ? item.path : '';
}

// ---------- 生成流程 ----------

// 生图 → 保存文件 → 入库。ai、storage、removeFile 由调用方注入，页面和测试共用。
// 入库失败不抛错：图已经生成并扣了额度，返回 stored:false 和图片地址，页面照常展示并提示
// onLate：生图超时后原请求晚到的结果（同样走保存与入库），拿不到时回调 null
async function generate({ ai, storage, removeFile, prompt, size, onSlow, onLate, timeoutMs, lateWaitMs, now = Date.now }) {
  const store = async (image) => {
    const saved = await ai.saveImage(image.url);
    const item = buildGalleryItem({ prompt, size, image, saved, now: now() });
    const res = storage.addGallery(item);
    if (!res.ok) {
      return { item: null, saved, image, stored: false, storeError: { code: res.code || 'E_STORAGE', message: res.message || '保存图片记录失败' } };
    }
    // 超出 100 张被挤掉的旧图，把文件一并删除
    const dropped = (res.dropped || []).map(savedFilePath).filter(Boolean);
    if (removeFile) dropped.forEach((p) => removeFile(p));
    return { item: res.data, saved, image, stored: true };
  };
  const opts = { prompt, size, onSlow };
  if (timeoutMs) opts.timeoutMs = timeoutMs;
  if (lateWaitMs) opts.lateWaitMs = lateWaitMs;
  if (onLate) {
    opts.onLate = (img) => {
      if (!img) return onLate(null);
      return store(img).then(onLate, () => onLate(null));
    };
  }
  const image = await ai.image(opts);
  return store(image);
}

// 没能入库的图：页面单独展示一张卡片，可预览、保存到相册
function unsavedCard(r, prompt, size) {
  const persisted = !!(r.saved && r.saved.persisted);
  const src = persisted ? r.saved.path : r.image.url;
  return {
    src,
    prompt,
    aspect: aspectOf(size),
    remote: !persisted,
    usable: true,
    notice: `图片已生成，但没能存进画廊：${(r.storeError && r.storeError.message) || '保存失败'}。请先保存到相册${persisted ? '' : '（地址 12 小时内有效）'}`
  };
}

const LATE_CONFIRM_MS = 10 * 60 * 1000; // 生图超时后这段时间内再点生成，先确认

module.exports = {
  MAX_PROMPT_CHARS, REMOTE_TTL,
  validatePrompt, toggleStyle, styleWords, composePrompt, clampPrompt, styleRows,
  sizeFor, sizeRows, aspectOf,
  buildGalleryItem, itemStatus, decorateGallery, menuItems, favPayload,
  albumPlan, isAuthDenied, isUserCancel, hostOf, downloadFailText, savedFilePath,
  generate, unsavedCard, LATE_CONFIRM_MS
};
