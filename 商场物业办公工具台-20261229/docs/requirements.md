# 需求说明:商场物业办公工具台 / Requirements: Mall Property Office Toolbox

本地网页,双击 `index.html` 即可使用,断网可用。使用者为商场物业安全部,固定工作有排班、考勤、档案盒管理、夜间抽查。数据存浏览器 localStorage,可导入/导出 JSON 备份,表格可导出 Excel(SheetJS 本地文件 `lib/xlsx.full.min.js`)。
A local web page: double-click `index.html` to use it, and it works offline. The users are a shopping mall's property security team, whose routine work is shift scheduling, attendance, archive box management and night checks. Data is stored in the browser's localStorage and can be exported to / imported from a JSON backup. Tables can be exported to Excel (SheetJS, bundled locally as `lib/xlsx.full.min.js`).

## 通用要求 / General
- R0.1 演示数据只用张三、李四、示例公司,不含真实个人数据、密钥。
  Demo data only uses Zhang San, Li Si and Example Co.; no real personal data or secrets.
- R0.2 中文界面;代码注释中文。2026-12 起为中英双语界面(规范见仓库的《网页工具中英双语规范 v1》),数据格式不变。
  Chinese UI with Chinese code comments. Since 2026-12 the UI is bilingual (Chinese / English, following the repo's bilingual spec v1); the data format is unchanged.
- R0.3 深浅双主题(可手动切换,默认跟随系统),手机与大屏适配。
  Light and dark themes (switchable, following the system by default); works on phones and large screens.
- R0.4 每个页面有空状态、加载状态、错误状态。
  Every page has empty, loading and error states.
- R0.5 所有会写数据或导出的按钮防重复点击。
  Every button that writes data or exports is protected against double clicks.
- R0.6 不留假按钮:界面上每个按钮都有真实功能。
  No placeholder buttons: every button does something real.
- R0.7 不使用任何外链资源,断网可用。
  No external resources; works offline.

## R1 排班表 / Schedule
- R1.1 按月日历式排班:行为人员,列为当月每一天,显示星期。
  Monthly calendar: one row per person, one column per day, with the weekday shown.
- R1.2 人员增、删、改名、上移/下移排序。
  Add, delete, rename and reorder staff.
- R1.3 班次类型可自定义名称和颜色,预置白班、夜班、休息、请假。每个班次有"统计类别"(白班类/夜班类/休息/请假),改名不影响统计。
  Shift types have custom names and colors; Day, Night, Rest and Leave are built in. Each shift has a "counts as" category (day type / night type / rest / leave), so renaming doesn't change the totals.
- R1.4 点击单元格按班次顺序循环切换(含"空")。
  Clicking a cell cycles through the shifts in order (including empty).
- R1.5 右键或长按单元格弹出班次菜单直接选择。
  Right-click or long-press a cell to pick a shift from a menu.
- R1.6 统计每人各班次天数与夜班次数(夜班次数=夜班类天数)。
  Count each person's days per shift and night shifts (night shifts = night-type days).
- R1.7 一键复制上月:按"第几天"对应复制,目标月已有数据时需二次确认覆盖;上月没有数据时给出提示。
  Copy last month in one click, matched by day number. If the target month already has data, ask before replacing it; if last month is empty, say so.
- R1.8 导出 Excel(人员×日期,末尾带各班次统计列)。
  Export to Excel (staff × dates, with per-shift total columns at the end).
- R1.9 A4 横向打印样式,单独写在 `css/print.css`,打印时隐藏导航与按钮,表格不超宽、不跨页断行。
  A4 landscape print styles in a separate `css/print.css`: navigation and buttons are hidden, and the table fits the page width without rows breaking across pages.

## R2 考勤统计 / Attendance
- R2.1 按排班汇总每人当月出勤(白班类+夜班类)、夜班、休息、请假天数。
  Summarize each person's days worked (day type + night type), night shifts, rest days and leave days for the month from the schedule.
- R2.2 支持对每人每项手动微调(加减天数)并必须填写标注;微调与排班原值同时显示,可清除微调。
  Allow manual adjustments (adding or subtracting days) per person and item, with a required note. Adjusted and original values are shown together, and adjustments can be cleared.
- R2.3 导出 Excel,含自动值、微调值、最终值、标注。
  Export to Excel with automatic values, adjustments, final values and notes.

## R3 档案盒台账 / Archive boxes
- R3.1 字段:编号、名称、存放位置、状态(在库/借出/待整改/已整改)、借出人、借出日期、备注。
  Fields: ID, name, location, status (in storage / checked out / needs fixing / fixed), borrower, borrow date, note.
- R3.2 增、删、改、查;按关键字搜索(编号/名称/位置/借出人/备注);按状态筛选。
  Create, delete, edit and look up boxes; search by keyword (ID / name / location / borrower / note); filter by status.
- R3.3 编号唯一;状态为借出时必须填借出人与借出日期;非借出状态可留空。
  IDs are unique. Checked-out boxes need a borrower and borrow date; other statuses can leave them blank.
- R3.4 批量导入:粘贴文本(制表符/逗号分隔,可带表头)或选择 Excel/CSV 文件;导入前预览,列出有效行与错误行及原因,重复编号按"跳过/覆盖"处理。
  Bulk import: paste text (tab- or comma-separated, header optional) or choose an Excel/CSV file. Preview before importing, listing valid rows and rows with errors and why; existing IDs are skipped or overwritten as chosen.
- R3.5 导出 Excel(按当前筛选或全部)。
  Export to Excel (the current filter, or everything).
- R3.6 四种状态使用不同颜色标签。
  Each of the four statuses has its own colored tag.

## R4 夜间抽查表 / Night check sheet
- R4.1 按日期生成抽查表,预填时间段(可维护)× 抽查点位(可维护)。
  Create a sheet per date, pre-filled as time slots (editable) × checkpoints (editable).
- R4.2 每行"情况/处理/抽查人"手填,保存到当天记录。
  Findings, action taken and checked-by are filled in by hand per row and saved to that day's record.
- R4.3 点位可增、删、改名、排序;修改点位不改变已保存的历史记录。
  Checkpoints can be added, deleted, renamed and reordered; changing them doesn't alter saved records.
- R4.4 历史可查:按日期列表,可打开、删除某天。
  History: a list by date; any day can be opened or deleted.
- R4.5 导出 Excel,支持打印(A4,单独打印样式)。
  Export to Excel and print (A4, separate print styles).

## R5 首页仪表盘 / Home dashboard
- R5.1 本月排班概览(人员数、各班次总天数)。
  This month's schedule overview (staff count, total days per shift).
- R5.2 今日值班人员(按今天各人的班次分组,休息/请假单列)。
  Who is on duty today (grouped by today's shift, with rest and leave listed separately).
- R5.3 档案盒状态统计(四种状态各多少盒)。
  Archive box status counts (how many boxes in each of the four statuses).
- R5.4 最近抽查记录(最近 5 天,含点位完成数)。
  Recent night checks (latest 5 days, with how many rows are filled).

## R6 数据安全 / Data safety
- R6.1 导出备份提醒:有改动且距上次备份超过 7 天(或从未备份)时,首页和顶部显示提醒。
  Backup reminder: when data has changed and the last backup is more than 7 days old (or there is none), a reminder appears at the top.
- R6.2 导入 JSON 前校验格式与版本,校验失败不改动现有数据并说明原因;校验通过后需确认覆盖。
  JSON imports are checked for format and version first. A failed check changes nothing and explains why; a passed check still asks before replacing data.
- R6.3 清空全部数据需二次确认(输入"清空")。
  Clearing all data needs a second confirmation (typing "清空", or "CLEAR" in the English UI).
- R6.4 localStorage 不可用或写入失败(满/禁用)时给出错误提示并降级为内存模式。
  If localStorage is unavailable or a write fails (full / disabled), show an error and fall back to memory-only mode.

## 验收 / Acceptance
- 断网可用;排班统计数字正确(自测一组数据);导出的 Excel 能用 SheetJS 读回;打印预览不乱版(浏览器内打印预览为人工项,如实标注)。
  Works offline; schedule totals are correct (checked against a test data set); exported Excel files can be read back with SheetJS; the print preview isn't broken (the in-browser print preview is a manual check and is reported as such).
