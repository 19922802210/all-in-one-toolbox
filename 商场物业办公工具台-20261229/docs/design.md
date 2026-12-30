# 设计说明 / Design

## 1 技术选型 / Stack
纯静态:HTML + CSS + 原生 JS,无构建。唯一第三方库为 SheetJS(`lib/xlsx.full.min.js`,0.18.5,Apache-2.0),只用于 Excel 读写。统一用经典 `<script>` 加载(不用 ES module),以便 `file://` 直接打开。
Fully static: HTML + CSS + plain JS, no build step. The only third-party library is SheetJS (`lib/xlsx.full.min.js`, 0.18.5, Apache-2.0), used only for reading and writing Excel. Everything loads through classic `<script>` tags (no ES modules) so the page opens directly from `file://`.

## 2 目录 / Layout
```
index.html          外壳:导航、页面容器、弹窗容器 / shell: navigation, page container, dialog container
css/style.css       主题变量、布局、组件、响应式 / theme variables, layout, components, responsive rules
css/print.css       打印样式(A4 横向),media=print / print styles (A4 landscape)
js/i18n.js          中英字典、t()/tn()、内置值显示映射、演示数据文字(2026-12)/ zh-en dictionary, t()/tn(), display mapping for built-in values, demo data text
js/core.js          纯逻辑(UMD,无DOM):日期、班次、统计、考勤、档案盒校验与导入解析、抽查、备份校验 / pure logic (UMD, no DOM)
js/store.js         存储(UMD):localStorage 读写、版本迁移、内存降级、备份提醒 / storage (UMD)
js/xlsx-export.js   Excel 构造(UMD):把数据转成 SheetJS 的二维数组/工作簿 / builds SheetJS arrays and workbooks
js/ui.js            通用 UI:toast、确认框、弹窗、防重复点击、下载 / shared UI helpers
js/page-*.js        各页面(dashboard/schedule/attendance/boxes/inspection/data)/ one file per page
js/app.js           路由(hash)、主题、语言、启动 / hash routing, theme, language, startup
test/*.test.js      node --test 单测 / unit tests
```
UMD:`(function(root,f){ if(typeof module==='object'&&module.exports) module.exports=f(); else root.PMCore=f(); })(this,...)`。
UMD wrapper as above, so the same file runs in the browser and in Node.

## 3 数据模型 / Data model(localStorage 键 `pm_toolbox_v1`,整体一个 JSON / one JSON document under the key `pm_toolbox_v1`)
```
{
  version: 1,
  staff: [{id, name}],                      // 数组顺序即显示顺序 / array order = display order
  shiftTypes: [{id, name, color, kind, abbr?}],    // kind: work|night|rest|leave;数组顺序即点击循环顺序;abbr 可选,格子显示的 1-2 个字(第二轮新增,缺省取名称首字,数据版本仍为 1)
  schedule: { "2026-12": { <staffId>: { "1": <shiftId>, "2": ... } } },
  adjustments: { "2026-12": { <staffId>: { work, night, rest, leave, note, base } } }, // 数值为天数增减;base 为保存时的自动值快照(2026-12 评审新增,用于"请核对"提示)
  boxes: [{id, code, name, location, status, borrower, borrowDate, remark}],
  inspection: {
    points: [{id, name}],
    slots: ["22:00-23:00", ...],
    records: { "2026-12-29": { rows: [{slot, point, situation, action, inspector}], updatedAt } }
  },
  meta: { lastBackupAt, lastChangeAt, theme }  // theme: auto|light|dark
}
```
`kind` is the "counts as" category; `abbr` is an optional 1–2 character grid label (added in round 2, defaulting to the first character of the name; data version is still 1). Adjustments store day differences, and `base` is a snapshot of the automatic values when the adjustment was saved (added in the 2026-12 review, used for the "please check" warning).
- 版本号 `version`:读取时若低于当前版本走 `migrate`,高于当前版本拒绝并提示。
  `version`: older data is migrated on load; newer data is rejected with a message.
- 抽查行内保存点位名称文本(快照),所以改点位不影响历史。
  Check rows store the checkpoint name as text (a snapshot), so editing checkpoints doesn't change history.
- 统计类别 kind 决定统计,班次改名/改色不影响统计;删除被引用的班次时,单元格会变为空,删除前确认并提示涉及月份和格数。
  `kind` drives the totals, so renaming or recoloring a shift doesn't change them. Deleting a shift that is in use blanks those cells; the confirmation lists the affected months and cell count.
- 读取和导入时 `normalizeData` 调用 `cleanData`:清掉不存在的人员/班次、超出当月天数的日号、非法颜色;非借出状态的档案盒清空借出人和日期。
  On load and import, `normalizeData` calls `cleanData`, which removes references to missing staff or shifts, day numbers past the end of the month and invalid colors; boxes that aren't checked out lose their borrower and borrow date.
- 双语(2026-12):数据里直接存中文的内置值(班次名"白班/夜班/休息/请假"、档案盒状态"在库/借出/待整改/已整改"、默认点位)**不改格式**,显示时由 `i18n.js` 映射翻译,未知值(用户自定义)原样显示。英文界面新建数据时默认点位用英文名称。
  Bilingual (2026-12): built-in values that are stored in Chinese (shift names, box statuses, default checkpoints) **keep their format**; `i18n.js` maps them to display labels, and unknown (user-defined) values are shown as entered. New data created in the English UI gets English default checkpoint names.

## 4 纯逻辑(core.js)要点 / Pure logic highlights
- `daysInMonth(ym)`、`weekday(ym,d)`、`prevMonth(ym)`、`pad` 等日期工具,不用时区相关解析。
  Date helpers such as `daysInMonth`, `weekday`, `prevMonth` and `pad` avoid time-zone-dependent parsing.
- `countShifts(monthSchedule, staffId, shiftTypes, daysInMonth)` 返回 `{byShift:{id:天数}, work, night, rest, leave, attend, empty}`;`attend = work + night`;`night`=夜班次数。
  `countShifts` returns per-shift days plus work / night / rest / leave / attend / empty; `attend = work + night`, and `night` is the number of night shifts.
- `attendance(...)`:自动值 + 微调 = 最终值,`attend` 最终值 = 最终 work + 最终 night;最终值不低于 0。微调必须有标注(`validateAdjustment`)。
  `attendance`: automatic + adjustment = final; final attend = final work + final night; finals never go below 0. Adjustments require a note (`validateAdjustment`).
- `copyMonth(data, fromYm, toYm)`:按日号复制,目标月超出的日号(如 31 日)丢弃,返回新数据与复制格数。
  Copying a month matches day numbers; days that don't exist in the target month (e.g. the 31st) are dropped, and the result reports the copied cell count.
- 档案盒:`validateBox`、`parseBoxText`(识别制表符/逗号分隔、表头别名、状态别名)、`parseBoxRows`(Excel 读出的二维数组)、`mergeBoxes`(skip/overwrite)。2026-12 起表头和状态也识别英文(ID / Name / Location / Status / Borrower / Date / Note,In storage / Checked out …)。
  Boxes: `validateBox`, `parseBoxText` (tab/comma separated, header and status aliases), `parseBoxRows` (2-D arrays read from Excel), `mergeBoxes` (skip/overwrite). Since 2026-12 English headers and statuses are recognized too.
- 抽查:`buildInspectionRows(slots, points, existing)`:预填时间段×点位,并合并已有手填内容;`nightDate(now)`:0-8 点算作前一天晚上。
  Night checks: `buildInspectionRows` pre-fills time slots × checkpoints and merges existing entries; `nightDate(now)` treats 00:00–08:00 as the previous night.
- 备份:`validateBackup(obj)` 返回 `{ok, errors}`;`needBackupReminder(meta, now)`。
  Backups: `validateBackup(obj)` returns `{ok, errors}`; `needBackupReminder(meta, now)`.
- 所有给用户看的文字(校验、警告、读屏文字)用 `t()` 按当前语言生成。
  All user-facing text (validation, warnings, screen-reader labels) is produced with `t()` in the current language.

## 5 存储(store.js) / Storage
- `createStore(storage)` 注入 storage,node 测试用假对象。读失败/JSON 损坏:不覆盖原文,返回错误并以默认数据运行(内存模式);写失败:提示并标记内存模式。
  `createStore(storage)` takes an injectable storage (a fake one in Node tests). Read failures or corrupt JSON don't overwrite the original; the store reports an error and runs on default data (memory mode). Write failures show a message and switch to memory mode.
- `update(fn)` 修改后写盘并更新 `lastChangeAt`,监听者(订阅)重绘。
  `update(fn)` writes to disk, updates `lastChangeAt` and notifies subscribers to redraw.
- 导出备份:生成 JSON 文件并写 `lastBackupAt`。导入:先 `validateBackup`,再确认,再替换。清空:二次确认后恢复默认(清空后为空数据,另提供"载入演示数据")。
  Export writes a JSON file and records `lastBackupAt`. Import runs `validateBackup`, asks for confirmation, then replaces. Clear asks twice and resets to empty data ("Load demo data" is a separate action).
- 错误信息同时保存 key(`errorKey` / `errorVars`),切换语言后提示条用新语言重新显示。
  Error messages also keep their key (`errorKey` / `errorVars`) so the notice bar can be re-rendered in a new language.

## 6 页面 / Pages
导航(hash 路由):首页 `#/`、排班 `#/schedule`、考勤 `#/attendance`、档案盒 `#/boxes`、抽查 `#/inspection`、数据与设置 `#/data`。
Navigation (hash routes): Home `#/`, Schedule `#/schedule`, Attendance `#/attendance`, Boxes `#/boxes`, Night checks `#/inspection`, Data & settings `#/data`.
- 首页:四个卡片(R5),备份提醒条。 / Home: four cards (R5) and the backup reminder.
- 排班:月份切换、人员管理弹窗、班次管理弹窗、表格(粘性首列和表头,可横向滚动)、统计列、复制上月、导出、打印。
  Schedule: month switcher, staff and shift dialogs, the grid (sticky first column and header, scrolls horizontally), totals, copy last month, export, print.
- 考勤:月份切换、汇总表、微调弹窗(必填标注)、导出。 / Attendance: month switcher, summary table, adjustment dialog (note required), export.
- 档案盒:工具栏(搜索、状态筛选、新增、批量导入、导出),表格/卡片(手机下转卡片),编辑弹窗,导入弹窗(粘贴/文件 → 预览 → 确认)。
  Boxes: toolbar (search, status filter, add, import, export), table or cards on phones, edit dialog, import dialog (paste/file → preview → confirm).
- 抽查:日期选择、生成/打开、表格手填、点位与时间段维护弹窗、历史列表、导出、打印。
  Night checks: date picker, create/open, manual entry, checkpoint and time slot dialog, history, export, print.
- 数据与设置:主题、导出/导入 JSON、载入演示数据、清空、关于(SheetJS 来源)。
  Data & settings: theme, JSON export/import, demo data, clear, about (SheetJS source).
- 顶栏:主题按钮旁边是语言按钮(显示目标语言 EN / 中文),切换后立即重绘当前页,不刷新页面。
  Top bar: the language button sits next to the theme button (showing the target language, EN / 中文); switching redraws the current page immediately without reloading.

## 7 交互约定 / Interaction rules
- 状态:加载(页面首次渲染与导入解析时显示"加载中")、空(带引导文字)、错误(红色提示条,含原因)。
  States: loading (first render and import parsing), empty (with guidance), error (red notice with the reason).
- 防重复点击:`guard(btn, fn)` 执行期间禁用按钮,完成后恢复;弹窗确认同理。
  Double-click protection: `guard(btn, fn)` disables the button while running (then a short cooldown); dialog buttons too.
- 单元格长按 500ms 触发班次菜单,移动超过 8px 取消;`contextmenu` 事件也触发菜单。
  A 500 ms long-press on a cell opens the shift menu (moving more than 8 px cancels); `contextmenu` opens it too.
- 用户输入一律用 `textContent` 或转义后渲染,避免注入。
  User input is always rendered with `textContent` to avoid injection.

## 8 打印与响应式 / Print and responsive
- `print.css` 使用 `@page { size: A4 landscape; margin: 10mm }`,隐藏导航/按钮,表格 `table-layout: fixed`、字号缩小、`tr { page-break-inside: avoid }`,表头重复(`thead { display: table-header-group }`),颜色保留(`print-color-adjust: exact`)。抽查表打印同样使用 A4 横向。英文星期表头用两个字母(Mo…Su),31 天仍放得下。
  `print.css` uses A4 landscape with 10 mm margins, hides navigation and buttons, uses a fixed table layout with smaller text, avoids breaking rows, repeats the header and keeps colors. Check sheets print in A4 landscape too. English weekday headers use two letters (Mo…Su) so 31 days still fit.
- 响应式:`<=720px` 导航变底部栏,档案盒表格变卡片,排班表保持横向滚动。
  Responsive: on narrow screens the navigation becomes a scrolling tab row, box tables turn into cards, and the schedule keeps scrolling horizontally.

## 9 降级 / Fallbacks
- 浏览器无 localStorage:内存模式,提示"刷新会丢失,请及时导出备份"。
  No localStorage: memory mode with a "data will be lost on reload, export a backup" message.
- 长按在鼠标环境不可用时用右键;触屏用长按。 / Mouse users right-click; touch users long-press.
- Excel 导出依赖 `XLSX` 全局;未加载则按钮提示错误而非静默失败。
  Excel export needs the `XLSX` global; if it didn't load, the button shows an error instead of failing silently.
- 浏览器真机/打印预览无法在本环境自动化验证,README 如实标注。
  Real devices and the print dialog can't be automated here; the README says so.
