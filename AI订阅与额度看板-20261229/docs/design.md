# 设计

- `js/core.js`:纯逻辑(UMD,浏览器与 node 共用)。日期用本地 yyyy-mm-dd 字符串,天数差用 Date.UTC(y,m-1,d) 相减,避免时区与夏令时导致差一天。
- `js/store.js`：localStorage 读写，可注入 storage；数据损坏时原值复制到 `ai-quota-board:v1:corrupt-backup`，列表显示为空并提示，下次保存才覆盖主键；存储不可用时整页用内存；写入失败（写满）时暂存内存，下次保存重试，成功后恢复。
- 读取后用 `Core.sanitizeList` 逐条规范化，无效条目忽略并备份；`storage` 事件触发时重新读取，实现多标签页同步。
- `js/app.js`:界面渲染与事件。所有渲染用 textContent,防 XSS;官网链接只允许 http/https。
- 数据格式:`{app:"ai-quota-board",version:1,items:[...]}`;导入也接受纯数组。导入按 id 去重,冲突则生成新 id。
- 防重复点击：固定按钮点击后禁用 400ms；卡片按钮每次渲染会重建，改为按「动作 + 卡片 id」加 600ms 时间锁。
- 跨午夜：`visibilitychange`、`focus` 和每 60 秒检查本地日期，变化即重新渲染。
- 金额：价格规范化为两位小数；月支出按分整数累加，年付合计后除以 12，只舍入一次。
