# 需求 / Requirements

本地网页,数据存 localStorage,零依赖,断网可用。演示数据全部为假平台名。

A local web page. Data lives in localStorage, with no dependencies, and it works offline. All demo data uses fictional platform names.

1. 平台卡片字段:名称、类别(订阅/免费额度/API)、套餐、总量、已用、额度单位、到期日、续费价格、计费周期(月/年)、币种、自动续费开关(仅记录,不会真的扣费)、备注、官网链接。
   Card fields: name, category (subscription / free quota / API), plan, total, used, quota unit, due date, renewal price, billing cycle (monthly / yearly), currency, auto-renew switch (for records only, nothing is charged), note, website.
2. 倒计时:到期日距今天数。≤30 天提示,≤7 天黄,≤3 天红,已过期灰。
   Countdown: days from today to the due date. Notice at ≤30 days, yellow at ≤7, red at ≤3, grey once expired.
3. 排序:到期日/名称/价格。搜索(名称、套餐、备注)。分类筛选。
   Sort by due date / name / price. Search name, plan and note. Filter by category.
4. 统计:月度订阅支出(仅订阅类、未过期;多币种分开,不换算;年付按 1/12 计)、30 天内到期清单、额度使用率进度条。
   Summary: monthly subscription spend (subscriptions only, not expired; per currency, no conversion; yearly counted as 1/12), a list of items due within 30 days, and quota usage bars.
5. 增删改查、复制卡片、粘贴 JSON 批量导入、导出 JSON、导出文件可重新导入。
   Add, edit, delete, duplicate cards; bulk import by pasting JSON; export JSON; exported files can be imported again.
6. 通用:深浅主题、手机/大屏适配、空/加载/错误状态、中英双语界面(2026-12 起,原为仅中文)、防重复点击。
   General: light/dark themes, phone and large-screen layouts, empty/loading/error states, a Chinese/English UI (since 2026-12; Chinese only before), protection against double clicks.
7. 验收:增删改刷新不丢;倒计时正确(含跨年);导出可重新导入。
   Acceptance: adds, edits and deletes survive a refresh; countdowns are correct, including across the new year; exports can be imported again.

不做:真实扣费、联网查额度、汇率换算。

Out of scope: real charges, online quota lookup, currency conversion.
