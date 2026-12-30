# 设计 / Design

- `js/core.js`:纯逻辑(UMD,Node 可测)。日期 yyyy-mm-dd 本地日历日,用 Date.UTC 做日差,不用 toISOString。
  Pure logic (UMD, testable in Node). Dates are local yyyy-mm-dd calendar days. Day differences use Date.UTC, never toISOString.
- `js/store.js`:localStorage 封装,可注入 storage。存储不可用时降级内存;某次写入失败(写满)只标记失败,之后每次保存重试,成功即恢复。整体损坏或有无效条目时把原文备份到 `domain-cloud-ledger:v1:corrupt-backup`,下次保存才会写主键。
  A localStorage wrapper with an injectable storage. If storage is unavailable it falls back to memory. A failed write (storage full) is only flagged, every later save retries, and it recovers on the first success. When the data is corrupted or has invalid entries, the original is backed up to `domain-cloud-ledger:v1:corrupt-backup`, and the main key is only written on the next save.
- 读取后由 `Core.sanitizeList` 逐条校验;无效条目不显示,旧版不规范域名宽松保留并提示。
  After loading, `Core.sanitizeList` validates each entry. Invalid entries are hidden; malformed domains from older versions are kept with a warning.
- 多标签页:监听 `storage` 事件重新读取;日期变化(回到页面/获得焦点/每 60 秒检查)时重新渲染。
  Multiple tabs: a `storage` event triggers a reload. The page re-renders when the date changes (checked on return, on focus and every 60 seconds).
- `js/app.js`:界面。三个标签页:域名 / 云资源 / 汇总。
  The UI, with three tabs: Domains, Cloud and Summary.
- `js/i18n.js`(2026-12):中英字典、`t()` / `tn()`、语言切换与 `data-i18n*` 静态文字替换。数据里只存代码(`domain` / `cloud`、`vps` / `desktop` / `free`、`month` / `year`),显示时查字典;core 的倒计时、校验和导入错误按当前语言生成。详见 `docs/i18n-2026-12.md`。
  `js/i18n.js` (Dec 2026): the zh/en dictionary, `t()` / `tn()`, language switching and `data-i18n*` static text. Data stores only codes (`domain` / `cloud`, `vps` / `desktop` / `free`, `month` / `year`) and labels come from the dictionary. Countdowns, validation and import errors in core are generated in the current language. See `docs/i18n-2026-12.md`.
- 记录统一存一个数组,字段 `kind: 'domain'|'cloud'`。
  All entries are stored in one array, with `kind: 'domain'|'cloud'`.
- 年度费用估算规则:按当前在用条目折算一年,不是日历年;统计未过期(含今天到期、含未设到期日)且费用>0 的条目;月付×12,年付×1;按币种分开;按分整数累加;单列未开自动续费部分。域名使用"年费"字段。已知局限:不预测到期后续费价格变化。
  Yearly estimate: what current items cost over a year, not a calendar year. It counts items that haven't expired (including those due today and undated ones) with a cost above 0. Monthly × 12, yearly × 1, per currency, summed in whole cents, with the part without auto-renew shown separately. Domains use their annual fee. Known limit: renewal price changes aren't predicted.
- 域名:`Core.domainInfo` 规范化(NFKC、小写、去末尾点、中文句号视为点)并校验;判重键为 punycode 小写形式(浏览器 `URL` 转换)。
  Domains: `Core.domainInfo` normalizes (NFKC, lowercase, no trailing dot, Chinese full stops treated as dots) and validates. Duplicates are matched on the lowercase punycode form (converted with the browser's `URL`).
- 导入合并:域名同名跳过不覆盖;云资源 id 与内容都相同才跳过;上限 2MB / 2000 条。
  Import merge: a domain already in the ledger is skipped, never overwritten. A cloud item is skipped only if both id and content match. Limit: 2 MB / 2,000 entries.
- 导出格式:`{app:'domain-cloud-ledger', version:1, exportedAt, items:[...]}`;导入也接受纯数组。
  Export format: `{app:'domain-cloud-ledger', version:1, exportedAt, items:[...]}`. Import also accepts a plain array.
- 状态:加载中/空/错误横幅(存储不可用或写满、数据损坏、无效条目、重复域名、导入结果);对话框关闭后的重复提交被忽略,读取文件期间禁用导入。
  States: loading, empty, and error banners (storage unavailable or full, corrupted data, invalid entries, duplicate domains, import results). A repeated submit after the dialog closes is ignored, and import is disabled while a file is being read.
