# 设计

- lib.js：纯函数（报价计算、报价文案、变量替换、逾期判断、默认模板），UMD 导出，Node 可测。
- app.js：界面与存储（localStorage 键 fk_*），事件委托，防重复点击（busy 锁，操作结束后再锁 400ms）。
- 存储：fk_works / fk_prices / fk_tpls / fk_orders / fk_theme。写入失败时捕获异常并提示；作品图片写入失败时自动降级为不带图片保存。
- 图片：createImageBitmap（回退 img.decode / FileReader）解码 -> canvas 缩放至最长边 ≤1024 -> toBlob 异步编码 JPEG 0.7 -> FileReader 转 dataURL。列表用 IntersectionObserver 懒加载。
- 数据校验：导入备份与读取本地存储共用 lib.normalize*；多标签页用 storage 事件同步。
- 报价公式见 README。
- 复制：navigator.clipboard，失败回退 textarea + execCommand。
