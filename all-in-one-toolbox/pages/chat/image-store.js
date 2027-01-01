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
module.exports = { owned, save, remove, cleanup };
