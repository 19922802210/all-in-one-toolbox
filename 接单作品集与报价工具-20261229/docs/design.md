# 设计 / Design

- i18n.js：中英字典与 `t()` / `tn()`、`apply()`（按 `data-i18n*` 换静态文字），语言存 `fk_lang`；UMD 导出，Node 里默认中文。
  i18n.js: the zh/en dictionary with `t()` / `tn()` and `apply()` (swaps static text marked with `data-i18n*`). The language is stored in `fk_lang`. UMD export; Node defaults to Chinese.
- lib.js：纯函数（报价计算、报价文案、变量替换、逾期判断、默认模板），UMD 导出，Node 可测。提示和错误文字从 i18n.js 取；分类和订单状态在数据里存中文，`svcLabel()` / `statusLabel()` 负责显示。
  lib.js: pure functions (quote calculation, quote message, placeholder replacement, overdue checks, default templates), UMD export, testable in Node. Warnings and errors come from i18n.js; categories and order statuses are stored in Chinese and displayed through `svcLabel()` / `statusLabel()`.
- app.js：界面与存储（localStorage 键 fk_*），事件委托，防重复点击（busy 锁，操作结束后再锁 400ms）。切换语言时只改文字，不重建表单。
  app.js: UI and storage (localStorage keys fk_*), event delegation, double-click protection (a busy lock held for 400 ms after an action ends). Switching language only updates text and never rebuilds forms.
- 存储：fk_works / fk_prices / fk_tpls / fk_orders / fk_theme / fk_lang。写入失败时捕获异常并提示；作品图片写入失败时自动降级为不带图片保存。
  Storage: fk_works / fk_prices / fk_tpls / fk_orders / fk_theme / fk_lang. Write failures are caught and reported; if a work's image doesn't fit, it is saved without the new image.
- 图片：createImageBitmap（回退 img.decode / FileReader）解码 -> canvas 缩放至最长边 ≤1024 -> toBlob 异步编码 JPEG 0.7 -> FileReader 转 dataURL。列表用 IntersectionObserver 懒加载。
  Images: decode with createImageBitmap (falling back to img.decode / FileReader) -> scale on a canvas to a longest side ≤ 1024 -> encode JPEG 0.7 asynchronously with toBlob -> convert to a dataURL with FileReader. The list lazy-loads with IntersectionObserver.
- 数据校验：导入备份与读取本地存储共用 lib.normalize*；多标签页用 storage 事件同步。
  Validation: importing backups and reading local storage share lib.normalize*; tabs sync through the storage event.
- 报价公式见 README。
  The quote formula is in the README.
- 复制：navigator.clipboard，失败回退 textarea + execCommand。
  Copying: navigator.clipboard, falling back to a textarea + execCommand.
