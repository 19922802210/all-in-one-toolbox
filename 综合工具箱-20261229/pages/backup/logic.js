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
  if (s.dropped) lines.push(`有 ${s.dropped} 条记录格式不对，导入时会跳过`);
  return lines;
}

const confirmContent = (s) => `${summaryLines(s).join('\n')}\n\n导入会覆盖现有的全部数据，建议先复制一份当前备份。确定导入吗？`;

// 覆盖导入：applyBackup 失败会自行回滚并核对，这里转成统一结果
// rolledBack=false 表示回滚也没写全，rescue 是原数据的备份文本，页面要让用户先复制保存
function runImport(storage, backup) {
  const res = backupLib.applyBackup(storage, backup);
  if (res.ok) return { ok: true };
  return { ok: false, error: res.error || '导入失败', rolledBack: res.rolledBack !== false, untouched: !!res.untouched, rescue: res.rescue || '', lost: res.lost || [] };
}

// 导入失败的说明：回滚是否完整要如实说
function failText(res) {
  if (res.untouched) return `导入失败：${res.error}`;
  if (res.rolledBack) return `导入失败，已恢复原数据：${res.error}`;
  return `导入失败，而且原数据没能全部写回（${res.lost.length} 项，多半是存储空间不足）。请先点「复制原数据备份」保存到安全的地方，清理空间后再导入它。`;
}

module.exports = { buildExport, currentSummary, parseImport, summaryLines, confirmContent, runImport, failText };
