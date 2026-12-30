// 备份页纯函数：导出文本、解析校验、摘要文案。读写存储的函数都由调用方传入 storage
const backupLib = require('../../utils/backup');
const { formatDateTime, formatSize } = require('../../utils/format');
const { byteSize } = require('../../utils/storage');
const { t } = require('../../utils/i18n');

// 导出：返回 {backup, text, sizeText}
function buildExport(storage, { appVersion, now } = {}) {
  const backup = backupLib.buildBackup(storage, { appVersion, now });
  const text = JSON.stringify(backup);
  return { backup, text, sizeText: formatSize(byteSize(text)) };
}

// 当前数据概况，用于导出区提示
function currentSummary(storage) {
  const { backup } = buildExport(storage);
  const s = backupLib.validateBackup(backup).summary;
  return s && Object.assign({}, s, { skipped: 0 }); // 本机现有数据只做统计，不提示「将被跳过」
}

// 解析导入文本：不写任何数据。失败返回 {ok:false, error}
function parseImport(text) {
  const raw = String(text || '').trim();
  if (!raw) return { ok: false, error: t('backup.empty') };
  let obj;
  try {
    obj = JSON.parse(raw);
  } catch (e) {
    return { ok: false, error: t('backup.badJson') };
  }
  const check = backupLib.validateBackup(obj);
  if (!check.ok) return { ok: false, error: check.errors.join(t('backup.sep')) };
  return { ok: true, backup: obj, summary: check.summary };
}

function summaryLines(s) {
  if (!s) return [];
  const lines = [t('backup.sumSessions', { s: s.sessions, m: s.messages }), t('backup.sumFavs', { n: s.favs }), t('backup.sumGallery', { n: s.gallery })];
  if (s.exportedAt) lines.push(t('backup.sumExported', { t: formatDateTime(s.exportedAt) }));
  if (s.skipped) lines.push(t('backup.sumSkipped', { n: s.skipped }));
  return lines;
}

const confirmContent = (s) => `${summaryLines(s).join('\n')}\n\n${t('backup.confirmTail')}`;

// 覆盖导入：applyBackup 先暂存核对再提交，失败时自行回滚，这里只转成统一结果
function runImport(storage, backup) {
  const res = backupLib.applyBackup(storage, backup);
  if (res.ok) return { ok: true, skipped: res.skipped || 0 };
  return { ok: false, error: res.error || t('backup.importFailed'), untouched: !!res.untouched, rollbackFailed: !!res.rollbackFailed };
}

// 导入失败时的结果文字和轻提示：原数据是没动过、已恢复，还是没能全部恢复，要如实说
function failTexts(res) {
  if (res.untouched) return { result: t('backup.importFailedUntouched', { err: res.error }), toast: t('backup.importFailedToastUntouched') };
  if (res.rollbackFailed) return { result: t('backup.importFailedLost', { err: res.error }), toast: t('backup.importFailedToastLost') };
  return { result: t('backup.importFailedResult', { err: res.error }), toast: t('backup.importFailedToast') };
}

module.exports = { buildExport, currentSummary, parseImport, summaryLines, confirmContent, runImport, failTexts };
