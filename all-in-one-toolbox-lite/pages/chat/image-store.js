// 聊天图片本机缓存：只管理本功能在 USER_DATA_PATH 下创建的 chatimg_* 文件，绝不删除选择器返回的原始路径。
const PREFIX = 'chatimg_';
const EXT_RE = /\.(jpg|png|webp)$/i;

const rand = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
const newName = (ext) => PREFIX + rand() + '.' + ext;

function root(w) {
  return w && w.env && w.env.USER_DATA_PATH;
}

// 只允许删除本功能创建、且位于应用用户目录下的文件
function owned(w, path) {
  const r = root(w);
  if (typeof r !== 'string' || typeof path !== 'string' || !path.startsWith(r + '/')) return false;
  const name = path.slice(r.length + 1);
  return /^chatimg_[a-z0-9]+\.(jpg|png|webp)$/.test(name);
}

// 把用户选中的图片（临时路径）复制进应用目录，返回新的 chatimg_* 路径
function save(w, source, mime) {
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[mime];
  const r = root(w);
  if (!r || !ext || !source || !w.getFileSystemManager) return Promise.reject(new Error('cannot save image'));
  const dest = r + '/' + newName(ext);
  return new Promise((resolve, reject) => {
    try {
      w.getFileSystemManager().copyFile({ srcPath: source, destPath: dest, success: () => resolve(dest), fail: reject });
    } catch (e) {
      reject(e);
    }
  });
}

function writeBase64(w, dest, data) {
  return new Promise((resolve, reject) => {
    try {
      w.getFileSystemManager().writeFile({ filePath: dest, data, encoding: 'base64', success: () => resolve(dest), fail: reject });
    } catch (e) {
      reject(e);
    }
  });
}

// data:image/...;base64,... → chatimg_*.ext
function saveDataUrl(w, dataUrl) {
  const m = /^data:image\/(png|jpe?g|webp);base64,([\s\S]+)$/i.exec(String(dataUrl || ''));
  const r = root(w);
  if (!m || !r || !w.getFileSystemManager) return Promise.reject(new Error('bad data url'));
  const ext = m[1].toLowerCase() === 'png' ? 'png' : m[1].toLowerCase() === 'webp' ? 'webp' : 'jpg';
  return writeBase64(w, r + '/' + newName(ext), m[2].replace(/\s+/g, ''));
}

// 远程图片地址 → 下载后复制进应用目录；失败不抛错，返回 persisted:false 与原因
function saveRemote(w, url) {
  const bad = (reason) => ({ path: '', persisted: false, remoteUrl: url, reason });
  const r = root(w);
  if (!r || !w.downloadFile || !w.getFileSystemManager) return Promise.resolve(bad('download'));
  return new Promise((resolve) => {
    try {
      w.downloadFile({
        url,
        success: (res) => {
          if (!res || res.statusCode !== 200 || !res.tempFilePath) return resolve(bad('download'));
          const dest = r + '/' + newName('png');
          w.getFileSystemManager().copyFile({
            srcPath: res.tempFilePath,
            destPath: dest,
            success: () => resolve({ path: dest, persisted: true }),
            fail: () => resolve(bad('write'))
          });
        },
        fail: (e) => resolve(bad(/domain/.test((e && e.errMsg) || '') ? 'domain' : 'download'))
      });
    } catch (e) {
      resolve(bad('download'));
    }
  });
}

// 生图结果落盘：data URL 直接写文件；http(s) 先下载再复制；其他格式无法保存
function saveGenerated(w, url) {
  if (/^data:/i.test(String(url || ''))) {
    return saveDataUrl(w, url).then((path) => ({ path, persisted: true }), () => ({ path: '', persisted: false, remoteUrl: url, reason: 'write' }));
  }
  if (/^https?:\/\//i.test(String(url || ''))) return saveRemote(w, url);
  return Promise.resolve({ path: '', persisted: false, remoteUrl: url, reason: 'format' });
}

function remove(w, path) {
  if (!owned(w, path) || !w.getFileSystemManager) return Promise.resolve(false);
  return new Promise((resolve) => {
    try {
      w.getFileSystemManager().unlink({ filePath: path, success: () => resolve(true), fail: () => resolve(false) });
    } catch (e) {
      resolve(false);
    }
  });
}

// 删除一批缓存文件；删不掉的记在 storage 里，下次清理时重试
async function cleanup(w, storage, paths = []) {
  const previous = storage.get('chat-image-cleanup', []);
  const candidates = [...new Set((Array.isArray(previous) ? previous : []).concat(paths).filter((p) => owned(w, p)))];
  const done = await Promise.all(candidates.map((p) => remove(w, p)));
  const failed = candidates.filter((_, i) => !done[i]);
  const saved = failed.length ? storage.set('chat-image-cleanup', failed) : storage.remove('chat-image-cleanup');
  return { failed, saved: !!saved.ok };
}

module.exports = { owned, save, saveDataUrl, saveRemote, saveGenerated, remove, cleanup, EXT_RE };
