// 文档解析与回复导出：把用户选中的 PDF/DOCX/XLSX 上传到用户自己的云开发环境，调用 document-bridge 云函数提取文字，解析后删除云端副本。
// 只在用户确认后调用；不自动上传任何文件。需要在小程序云开发环境部署 document-bridge 云函数并安装依赖（npm install）。
const NAME = 'document-bridge';
const MAX_FILE = 8 * 1024 * 1024;
const DOC_RE = /\.(pdf|docx|xlsx)$/i;

const coded = (code, message) => { const e = new Error(message); e.code = code; return e; };
const callWx = (fn, opts) => new Promise((resolve, reject) => fn(Object.assign({}, opts, { success: resolve, fail: reject })));

function extOf(name) {
  const m = DOC_RE.exec(String(name || ''));
  return m ? m[1].toLowerCase() : '';
}

// 云函数未部署 / 名称写错时 wx.cloud.callFunction 的报错（-501000、FunctionName ... not found 等）
function isDeployError(err) {
  const msg = String((err && (err.errMsg || err.message)) || err || '');
  return /-501000|FUNCTION_NOT_FOUND|FunctionName parameter could not be found|function not found|cloud function.{0,20}not (found|exist)|函数不存在|未部署/i.test(msg);
}

async function invoke(w, data) {
  if (!w.cloud || !w.cloud.callFunction) throw coded('E_DOC_CLOUD', '云开发不可用，请先配置并部署文档云函数 document-bridge');
  let r;
  try {
    r = await callWx(w.cloud.callFunction.bind(w.cloud), { name: NAME, data });
  } catch (e) {
    throw coded(isDeployError(e) ? 'E_DOC_DEPLOY' : 'E_DOC_CALL', '调用 document-bridge 云函数失败，请确认已部署并安装依赖');
  }
  if (!r || !r.result || typeof r.result !== 'object') throw coded('E_DOC_RESULT', '云函数返回异常');
  return r.result;
}

async function parse(w, file) {
  const ext = extOf(file && file.name);
  if (!ext || !file.path || !Number.isFinite(file.size) || file.size <= 0 || file.size > MAX_FILE) throw coded('E_DOC_FILE', '仅支持不超过 8 MB 的 PDF、DOCX、XLSX（老版 DOC 请另存为 DOCX）');
  const prepared = await invoke(w, { action: 'prepare', ext });
  if (!prepared.cloudPath || !w.cloud.uploadFile) throw coded('E_DOC_UPLOAD', '云存储不可用');
  let upload;
  try {
    upload = await callWx(w.cloud.uploadFile.bind(w.cloud), { cloudPath: prepared.cloudPath, filePath: file.path });
  } catch (e) {
    throw coded('E_DOC_UPLOAD', '上传失败');
  }
  if (!upload || !upload.fileID) throw coded('E_DOC_UPLOAD', '上传失败');
  try {
    const result = await invoke(w, { action: 'parse', ext, fileID: upload.fileID });
    if (typeof result.text !== 'string' || !result.text.trim()) throw coded('E_DOC_EMPTY', '文档没有可提取的文字');
    return result.text;
  } finally {
    // 客户端再删一次上传的文件：云函数解析后已尝试删除，这里兜底
    if (w.cloud.deleteFile) {
      try { await callWx(w.cloud.deleteFile.bind(w.cloud), { fileList: [upload.fileID] }); } catch (e) { /* 删除失败不影响已提取的文字 */ }
    }
  }
}

async function exportReply(w, text, ext) {
  if (!/^(docx|xlsx|pdf)$/.test(ext)) throw coded('E_DOC_FILE', '不支持的格式');
  const result = await invoke(w, { action: 'export', text, ext });
  if (!result.base64 || !w.env || !w.env.USER_DATA_PATH) throw coded('E_DOC_RESULT', '文件生成失败');
  const filePath = w.env.USER_DATA_PATH + '/reply-' + Date.now() + '.' + ext;
  try {
    await callWx(w.getFileSystemManager().writeFile.bind(w.getFileSystemManager()), { filePath, data: result.base64, encoding: 'base64' });
  } catch (e) {
    throw coded('E_DOC_WRITE', '文件写入失败');
  } finally {
    if (result.fileID) {
      try { await invoke(w, { action: 'cleanup', ext, fileID: result.fileID }); } catch (_) { /* 清理失败不影响导出 */ }
    }
  }
  return filePath;
}

module.exports = { parse, exportReply, extOf, MAX_FILE };
