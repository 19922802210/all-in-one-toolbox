# 任务拆分 / Task breakdown

每步完成后提交,可验证。
Each step is committed once done and can be verified.

- [x] T1 纯逻辑 core.js:日期、班次统计、考勤、复制上月 + 单测(自测数据:张三/李四 2026 年 12 月)
  Pure logic in core.js: dates, shift counts, attendance, copy last month, plus unit tests (test data: Zhang San / Li Si, Dec 2026)
- [x] T2 纯逻辑:档案盒校验/导入解析/合并、抽查行生成、备份校验、备份提醒 + 单测
  Pure logic: box validation / import parsing / merging, check-sheet rows, backup validation, backup reminder, plus unit tests
- [x] T3 store.js(注入 storage、迁移、降级)+ 单测
  store.js (injectable storage, migration, fallback) plus unit tests
- [x] T4 xlsx-export.js + node 用 SheetJS 写出 xlsx 并读回验证
  xlsx-export.js, verified by writing xlsx with SheetJS in Node and reading it back
- [x] T5 外壳 index.html、style.css、print.css、ui.js、app.js(路由、主题、toast、确认框)
  Shell: index.html, style.css, print.css, ui.js, app.js (routing, theme, toasts, confirm dialogs)
- [x] T6 数据与设置页(备份导出/导入校验/清空二次确认/演示数据/主题)
  Data & settings page (backup export, checked import, clear with second confirmation, demo data, theme)
- [x] T7 排班页(月历、点击循环、右键/长按、人员与班次管理、统计、复制上月、导出、打印)
  Schedule page (month grid, click to cycle, right-click / long-press, staff and shift management, totals, copy last month, export, print)
- [x] T8 考勤页(汇总、微调+标注、导出)
  Attendance page (summary, adjustments with notes, export)
- [x] T9 档案盒页(增删改查、搜索筛选、批量导入、导出、状态标签)
  Archive boxes page (CRUD, search and filter, bulk import, export, status tags)
- [x] T10 抽查页(按日生成、点位维护、手填、历史、导出、打印)
  Night check page (create per day, checkpoint maintenance, manual entry, history, export, print)
- [x] T11 首页仪表盘与备份提醒
  Home dashboard and backup reminder
- [x] T12 检查:node --check、node --test、index.html 引用文件存在、无外链、无空按钮;如有浏览器做冒烟
  Checks: node --check, node --test, files referenced by index.html exist, no external links, no empty buttons; smoke test in a browser if available
- [x] T13 README
  README
- [x] T14(2026-12 双语轮)i18n.js 字典与语言切换、内置值显示映射、英文演示数据、英文表头导入、`test/i18n.test.js`、冒烟双语段、README.en.md
  (2026-12 bilingual round) i18n.js dictionary and language switch, display mapping for built-in values, English demo data, English header import, `test/i18n.test.js`, bilingual smoke checks, README.en.md

## 自检(对照 requirements) / Self-check against the requirements
R1→T1/T7,R2→T1/T8,R3→T2/T9,R4→T2/T10,R5→T11,R6→T2/T3/T6,R0→T5 及各页,验收→T12/T13。无遗漏。
R1→T1/T7, R2→T1/T8, R3→T2/T9, R4→T2/T10, R5→T11, R6→T2/T3/T6, R0→T5 and every page, acceptance→T12/T13. Nothing is missing.
