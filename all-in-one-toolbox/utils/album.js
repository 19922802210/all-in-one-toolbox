// 保存图片到系统相册：统一处理授权拒绝与失败（页面只负责提示）
function save(w, filePath) {
  return new Promise((resolve) => {
    if (!w || !w.saveImageToPhotosAlbum) return resolve({ ok: false, reason: 'unsupported' });
    if (!filePath) return resolve({ ok: false, reason: 'empty' });
    try {
      w.saveImageToPhotosAlbum({
        filePath,
        success: () => resolve({ ok: true }),
        fail: (err) => {
          const msg = String((err && err.errMsg) || '');
          if (/auth|deny|denied|privacy|permission/i.test(msg)) return resolve({ ok: false, reason: 'denied' });
          resolve({ ok: false, reason: 'failed' });
        }
      });
    } catch (e) {
      resolve({ ok: false, reason: 'failed' });
    }
  });
}
module.exports = { save };
