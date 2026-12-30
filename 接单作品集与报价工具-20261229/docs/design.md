# 设计

- lib.js：纯函数（报价计算、报价文案、变量替换、逾期判断、默认模板），UMD 导出，Node 可测。
- app.js：界面与存储（localStorage 键 fk_*），事件委托，防重复点击（busy 锁）。
- 存储：fk_works / fk_prices / fk_tpls / fk_orders / fk_theme。写入失败时捕获异常并提示；作品图片写入失败时自动降级为不带图片保存。
- 图片：FileReader 读取 -> Image 解码 -> canvas 缩放至最长边 ≤1024 -> JPEG 0.7。列表用 loading=lazy。
- 报价公式见 README。
- 复制：navigator.clipboard，失败回退 textarea + execCommand。
