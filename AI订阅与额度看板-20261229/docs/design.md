# 设计 / Design

- `js/core.js`:纯逻辑(UMD,浏览器与 node 共用)。日期用本地 yyyy-mm-dd 字符串,天数差用 Date.UTC(y,m-1,d) 相减,避免时区与夏令时导致差一天。
  Pure logic (UMD, shared by the browser and Node). Dates are local yyyy-mm-dd strings; day differences subtract Date.UTC(y,m-1,d) values to avoid off-by-one errors from time zones and DST.
- `js/store.js`：localStorage 读写，可注入 storage；数据损坏时原值复制到 `ai-quota-board:v1:corrupt-backup`，列表显示为空并提示，下次保存才覆盖主键；存储不可用时整页用内存；写入失败（写满）时暂存内存，下次保存重试，成功后恢复。
  localStorage read/write with an injectable storage. Corrupted data is copied to `ai-quota-board:v1:corrupt-backup`, the list shows empty with a notice, and the main key is only overwritten on the next save. If storage is unavailable the page runs in memory; if a write fails (storage full) data is kept in memory and retried on the next save, recovering once it succeeds.
- 读取后用 `Core.sanitizeList` 逐条规范化，无效条目忽略并备份；`storage` 事件触发时重新读取，实现多标签页同步。
  After loading, `Core.sanitizeList` normalizes each item; invalid ones are skipped and backed up. A `storage` event triggers a reload, which keeps multiple tabs in sync.
- `js/app.js`:界面渲染与事件。所有渲染用 textContent,防 XSS;官网链接只允许 http/https。
  Rendering and events. Everything renders through textContent to prevent XSS; website links must be http/https.
- `js/i18n.js`（2026-12）：中英字典、`t()` / `tn()`、语言切换与 `data-i18n*` 静态文字替换。数据里只存代码（`sub` / `month` 等），显示时查字典；core 的倒计时、校验和导入错误按当前语言生成。详见 `docs/i18n-2026-12.md`。
  `js/i18n.js` (2026-12): the zh/en dictionary, `t()` / `tn()`, language switching and `data-i18n*` static text. Data stores only codes (`sub`, `month`, …) and labels come from the dictionary; countdowns, validation and import errors in core are generated in the current language. See `docs/i18n-2026-12.md`.
- 数据格式:`{app:"ai-quota-board",version:1,items:[...]}`;导入也接受纯数组。导入按 id 去重,冲突则生成新 id。
  Data format: `{app:"ai-quota-board",version:1,items:[...]}`; a plain array is also accepted on import. Imports are deduplicated by id; on conflict a new id is generated.
- 防重复点击：固定按钮点击后禁用 400ms；卡片按钮每次渲染会重建，改为按「动作 + 卡片 id」加 600ms 时间锁。
  Double-click protection: fixed buttons are disabled for 400 ms after a click. Card buttons are rebuilt on each render, so they use a 600 ms lock keyed by action + card id.
- 跨午夜：`visibilitychange`、`focus` 和每 60 秒检查本地日期，变化即重新渲染。
  Midnight: the local date is checked on `visibilitychange`, on `focus` and every 60 seconds; a change triggers a re-render.
- 金额：价格规范化为两位小数；月支出按分整数累加，年付合计后除以 12，只舍入一次。
  Amounts: prices are normalized to two decimals. Monthly spend is summed in integer cents; yearly prices are totalled, then divided by 12, and rounded only once.
