// Only copies owned by this feature may be removed; never unlink a picker path.
function owned(w, path) {
  const root = w && w.env && w.env.USER_DATA_PATH;
  return typeof root === 'string' && typeof path === 'string' && path.startsWith(root + '/chatimg_') && /^chatimg_[a-z0-9]+\.(jpg|png|webp)$/.test(path.slice(root.length + 1));
}
function save(w, source, mime) {
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[mime];
  const root = w && w.env && w.env.USER_DATA_PATH;
  if (!root || !ext || !source || !w.getFileSystemManager) return Promise.reject(new Error('无法保存图片'));
  const dest = root + '/chatimg_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12) + '.' + ext;
  return new Promise((resolve, reject) => w.getFileSystemManager().copyFile({ srcPath: source, destPath: dest, success: () => resolve(dest), fail: reject }));
}
function remove(w, path) {
  if (!owned(w, path) || !w.getFileSystemManager) return Promise.resolve(false);
  return new Promise((resolve) => {
    try { w.getFileSystemManager().unlink({ filePath: path, success: () => resolve(true), fail: () => resolve(false) }); } catch (_) { resolve(false); }
  });
}
async function cleanup(w, storage, paths = []) {
  const previous = storage.get('chat-image-cleanup', []);
  const candidates = [...new Set((Array.isArray(previous) ? previous : []).concat(paths).filter((p) => owned(w, p)))];
  const done = await Promise.all(candidates.map((p) => remove(w, p)));
  const failed = candidates.filter((_, i) => !done[i]);
  const saved = failed.length ? storage.set('chat-image-cleanup', failed) : storage.remove('chat-image-cleanup');
  return { failed, saved: !!saved.ok };
}

// 保存生图结果（data URL 或远程地址）为本机聊天图片，返回 chatimg_* 路径
function saveRemote(w, url) {
  const root = w && w.env && w.env.USER_DATA_PATH;
  if (!root || typeof url !== 'string' || !url) return Promise.reject(new Error('无法保存图片'));
  const name = () => 'chatimg_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  const dataMatch = /^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/.exec(url);
  if (dataMatch) {
    const ext = dataMatch[1] === 'image/jpeg' || dataMatch[1] === 'image/jpg' ? 'jpg' : dataMatch[1] === 'image/png' ? 'png' : 'webp';
    const dest = root + '/' + name() + '.' + ext;
    return new Promise((resolve, reject) => w.getFileSystemManager().writeFile({ filePath: dest, data: dataMatch[2], encoding: 'base64', success: () => resolve(dest), fail: reject }));
  }
  if (!/^https?:\/\//i.test(url)) return Promise.reject(new Error('无法保存图片'));
  return new Promise((resolve, reject) => {
    w.downloadFile({ url, success: (res) => {
      if (!res || res.statusCode !== 200 || !res.tempFilePath) return reject(new Error('下载图片失败'));
      const ext = /\.jpe?g(?:\?|$)/i.test(url) ? 'jpg' : /\.webp(?:\?|$)/i.test(url) ? 'webp' : 'png';
      const dest = root + '/' + name() + '.' + ext;
      w.getFileSystemManager().copyFile({ srcPath: res.tempFilePath, destPath: dest, success: () => resolve(dest), fail: reject });
    }, fail: reject });
  });
}
module.exports = { owned, save, saveRemote, remove, cleanup };
