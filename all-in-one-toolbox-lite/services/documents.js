// 文档解析：把用户选中的 PDF/DOCX/XLSX 上传到用户自己的云开发环境，调用 document-bridge 云函数提取文字，解析后删除云端副本。
// 只在用户确认后调用；不自动上传任何文件。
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
  if (!w.cloud || !w.cloud.callFunction) throw coded('E_DOC_CLOUD', 'cloud function unavailable');
  let r;
  try {
    r = await callWx(w.cloud.callFunction.bind(w.cloud), { name: NAME, data });
  } catch (e) {
    throw coded(isDeployError(e) ? 'E_DOC_DEPLOY' : 'E_DOC_CALL', 'cloud function call failed');
  }
  if (!r || !r.result || typeof r.result !== 'object') throw coded('E_DOC_RESULT', 'bad cloud function result');
  return r.result;
}

async function parse(w, file) {
  const ext = extOf(file && file.name);
  if (!ext || !file.path || !Number.isFinite(file.size) || file.size <= 0 || file.size > MAX_FILE) throw coded('E_DOC_FILE', 'unsupported file');
  const prepared = await invoke(w, { action: 'prepare', ext });
  if (!prepared.cloudPath || !w.cloud.uploadFile) throw coded('E_DOC_UPLOAD', 'cloud storage unavailable');
  let upload;
  try {
    upload = await callWx(w.cloud.uploadFile.bind(w.cloud), { cloudPath: prepared.cloudPath, filePath: file.path });
  } catch (e) {
    throw coded('E_DOC_UPLOAD', 'upload failed');
  }
  if (!upload || !upload.fileID) throw coded('E_DOC_UPLOAD', 'upload failed');
  try {
    const result = await invoke(w, { action: 'parse', ext, fileID: upload.fileID });
    if (typeof result.text !== 'string' || !result.text.trim()) throw coded('E_DOC_EMPTY', 'no text extracted');
    return result.text;
  } finally {
    // 客户端再删一次上传的文件：云函数解析后已尝试删除，这里兜底
    if (w.cloud.deleteFile) {
      try { await callWx(w.cloud.deleteFile.bind(w.cloud), { fileList: [upload.fileID] }); } catch (e) { /* 删除失败不影响已提取的文字 */ }
    }
  }
}

module.exports = { parse, extOf, MAX_FILE };
