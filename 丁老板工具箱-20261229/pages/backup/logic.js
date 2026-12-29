// 备份页纯函数：导出文本、解析校验、摘要文案。读写存储的函数都由调用方传入 storage
const backupLib = require('../../utils/backup');
const { formatDateTime, formatSize } = require('../../utils/format');
const { byteSize } = require('../../utils/storage');

// 导出：返回 {backup, text, sizeText}
function buildExport(storage, { appVersion, now } = {}) {
  const backup = backupLib.buildBackup(storage, { appVersion, now });
  const text = JSON.stringify(backup);
  return { backup, text, sizeText: formatSize(byteSize(text)) };
}

// 当前数据概况，用于导出区提示
function currentSummary(storage) {
  const { backup } = buildExport(storage);
  return backupLib.validateBackup(backup).summary;
}

// 解析导入文本：不写任何数据。失败返回 {ok:false, error}
function parseImport(text) {
  const raw = String(text || '').trim();
  if (!raw) return { ok: false, error: '没有内容，请先粘贴备份 JSON 或选择文件' };
  let obj;
  try {
    obj = JSON.parse(raw);
  } catch (e) {
    return { ok: false, error: '不是有效的 JSON，可能复制不完整' };
  }
  const check = backupLib.validateBackup(obj);
  if (!check.ok) return { ok: false, error: check.errors.join('；') };
  return { ok: true, backup: obj, summary: check.summary };
}

function summaryLines(s) {
  if (!s) return [];
  const lines = [`会话 ${s.sessions} 个，消息 ${s.messages} 条`, `收藏 ${s.favs} 条`, `生图记录 ${s.gallery} 条（图片文件不在备份中）`];
  if (s.exportedAt) lines.push(`导出时间 ${formatDateTime(s.exportedAt)}`);
  return lines;
}

const confirmContent = (s) => `${summaryLines(s).join('\n')}\n\n导入会覆盖现有的全部数据，确定吗？`;

// 覆盖导入：applyBackup 失败会自行回滚，这里只转成统一结果
function runImport(storage, backup) {
  const res = backupLib.applyBackup(storage, backup);
  return res.ok ? { ok: true } : { ok: false, error: res.error || '导入失败' };
}

module.exports = { buildExport, currentSummary, parseImport, summaryLines, confirmContent, runImport };
