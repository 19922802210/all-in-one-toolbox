// Cloud document bridge. Only user-selected files are uploaded.
const NAME = 'document-bridge';
const MAX_FILE = 8 * 1024 * 1024;
function callWx(fn, opts) { return new Promise((resolve, reject) => fn(Object.assign({}, opts, { success: resolve, fail: reject }))); }
function extOf(name) { const m = /\.(pdf|docx|xlsx)$/i.exec(String(name || '')); return m ? m[1].toLowerCase() : ''; }
async function invoke(w, data) {
  if (!w.cloud || !w.cloud.callFunction) throw new Error('云开发不可用，请先配置并部署文档云函数');
  const r = await callWx(w.cloud.callFunction.bind(w.cloud), { name: NAME, data });
  if (!r.result || typeof r.result !== 'object') throw new Error('云函数返回异常');
  return r.result;
}
async function parse(w, file) {
  const ext = extOf(file.name);
  if (!ext || !file.path || !Number.isFinite(file.size) || file.size <= 0 || file.size > MAX_FILE) throw new Error('仅支持不超过 8 MiB 的 PDF、DOCX、XLSX');
  const prepared = await invoke(w, { action: 'prepare', ext });
  if (!prepared.cloudPath || !w.cloud.uploadFile) throw new Error('云存储不可用');
  const upload = await callWx(w.cloud.uploadFile.bind(w.cloud), {cloudPath: prepared.cloudPath, filePath: file.path});
  if (!upload.fileID) throw new Error('上传失败');
  try {
    const result = await invoke(w, { action: 'parse', ext, fileID: upload.fileID });
    if (typeof result.text !== 'string' || !result.text.trim()) throw new Error('文档没有可提取的文字');
    return result.text;
  } finally {
    if (w.cloud.deleteFile) { try { await callWx(w.cloud.deleteFile.bind(w.cloud), {fileList:[upload.fileID]}); } catch (_) {} }
  }
}
async function exportReply(w, text, ext) {
  if (!/^(docx|xlsx|pdf)$/.test(ext)) throw new Error('不支持该格式');
  const result = await invoke(w, {action:'export', text, ext});
  if (!result.base64 || !w.env || !w.env.USER_DATA_PATH) throw new Error('文件生成失败');
  const filePath = w.env.USER_DATA_PATH + '/reply-' + Date.now() + '.' + ext;
  try { await callWx(w.getFileSystemManager().writeFile.bind(w.getFileSystemManager()), {filePath, data:result.base64, encoding:'base64'}); }
  finally { if (result.fileID) { try { await invoke(w, {action:'cleanup', ext, fileID:result.fileID}); } catch (_) {} } }
  return filePath;
}
module.exports = {parse, exportReply, extOf, MAX_FILE};
