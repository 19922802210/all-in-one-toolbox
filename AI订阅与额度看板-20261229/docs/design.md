# 设计

- `js/core.js`:纯逻辑(UMD,浏览器与 node 共用)。日期用本地 yyyy-mm-dd 字符串,天数差用 Date.UTC(y,m-1,d) 相减,避免时区与夏令时导致差一天。
- `js/store.js`:localStorage 读写,可注入 storage;数据损坏时不覆盖原值,进入只读提示;写入失败降级为内存。
- `js/app.js`:界面渲染与事件。所有渲染用 textContent,防 XSS;官网链接只允许 http/https。
- 数据格式:`{app:"ai-quota-board",version:1,items:[...]}`;导入也接受纯数组。导入按 id 去重,冲突则生成新 id。
- 防重复点击:提交类按钮点击后短暂禁用。
