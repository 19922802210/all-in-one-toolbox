// 写入画廊失败后留在本机的图片文件（第三轮 R17）。
// 生图成功、文件已存进本机（wxfile://），但画廊记录没写进去（多半是存储满）时，页面仍要显示这张图，
// 所以不能马上删文件。做法：把路径记进 orphanFiles 待清理清单；
// - 页面上这张图被新结果替换、页面卸载时，由页面调用 release() 删除（预览打开期间推迟到预览关闭后）；
// - 进程被杀等情况下没来得及删的，下次启动时 app.js 调用 sweep() 清理。
// 只删清单里、且确实不在画廊里的文件；不会去遍历或删除本机其他已保存文件。
// 清单本身很小（几十字节一条），画廊写不进去时通常仍能写进去；写不进去时文件会留在本机（README 已知问题）。
const KEY = 'orphanFiles';
const MAX = 50;

const isSavedFile = (p) => typeof p === 'string' && /^wxfile:\/\//.test(p);

function list(storage) {
  const v = storage.get(KEY, []);
  return Array.isArray(v) ? v.filter(isSavedFile) : [];
}

// 记入待清理清单，返回 storage.set 的结果
function mark(storage, path) {
  if (!isSavedFile(path)) return { ok: false, code: 'E_PARAM' };
  const next = list(storage).filter((p) => p !== path);
  next.push(path);
  return storage.set(KEY, next.slice(-MAX));
}

function unmark(storage, path) {
  const cur = list(storage);
  const next = cur.filter((p) => p !== path);
  if (next.length === cur.length) return { ok: true };
  return next.length ? storage.set(KEY, next) : storage.remove(KEY);
}

// 画廊里正在用的本机文件
function galleryPaths(storage) {
  return new Set(storage.listGallery().map((g) => g.path).filter(isSavedFile));
}

// 删除一个孤儿文件并移出清单；文件其实在画廊里时只移出清单不删。返回是否删了
function release(storage, path, removeFile) {
  if (!isSavedFile(path)) return false;
  const inGallery = galleryPaths(storage).has(path);
  if (!inGallery && removeFile) removeFile(path);
  unmark(storage, path);
  return !inGallery;
}

// 启动时清理：清单里不在画廊的文件全部删除，然后清空清单
function sweep(storage, removeFile) {
  const paths = list(storage);
  if (!paths.length) return { removed: 0, kept: 0 };
  const used = galleryPaths(storage);
  let removed = 0;
  let kept = 0;
  paths.forEach((p) => {
    if (used.has(p)) { kept += 1; return; }
    try { removeFile(p); } catch (e) { /* 文件已不存在时忽略 */ }
    removed += 1;
  });
  storage.remove(KEY);
  return { removed, kept };
}

module.exports = { KEY, MAX, isSavedFile, list, mark, unmark, release, sweep };
