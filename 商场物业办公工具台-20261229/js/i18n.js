/* 中英双语字典与取词函数 / Bilingual dictionary and lookup
 * - 词条按 [key, 中文, English] 三元组书写,构建成 dict.zh / dict.en(两边 key 天然一致,test/i18n.test.js 仍会检查)
 * - t(key, vars):{name} 变量替换;tn(base, n, vars):按单复数取 base.one / base.other
 * - 语言选择存 localStorage 的 pm_toolbox:lang;没有保存时按 navigator.language(zh* 用中文,其他英文)
 * - 非浏览器环境(Node 单测)默认中文,保持原有断言不变
 * - 数据里直接存中文的内置值(班次名、档案盒状态、默认点位)不改格式,显示时用这里的映射表翻译;未知值原样显示
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.I18N = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var LANG_KEY = 'pm_toolbox:lang';
  var E = [
    // ---- 应用、导航、主题、语言 ----
    ['app.title', '商场物业办公工具台', 'Mall Property Office Toolbox'],
    ['app.noscript', '本工具需要启用 JavaScript。', 'This tool needs JavaScript to be enabled.'],
    ['app.notFound', '没有这个页面', 'Page not found'],
    ['app.otherTabMemory', '其他标签页修改了数据,但本页处于内存模式,未自动刷新。请先导出备份再刷新页面。', "Another tab changed the data, but this tab is in memory-only mode and didn't refresh. Export a backup before reloading."],
    ['app.otherTab', '数据已在其他标签页修改,本页已同步为最新内容', 'Data changed in another tab. This tab is now up to date.'],
    ['nav.aria', '主导航', 'Main navigation'],
    ['nav.home', '首页', 'Home'],
    ['nav.schedule', '排班表', 'Schedule'],
    ['nav.attendance', '考勤统计', 'Attendance'],
    ['nav.boxes', '档案盒', 'Boxes'],
    ['nav.inspection', '夜间抽查', 'Night checks'],
    ['nav.data', '数据与设置', 'Data & settings'],
    ['theme.auto', '跟随系统', 'System'],
    ['theme.light', '浅色', 'Light'],
    ['theme.dark', '深色', 'Dark'],
    ['theme.btn', '主题:{name}', 'Theme: {name}'],
    ['theme.aria', '切换主题,当前:{name}', 'Switch theme, current: {name}'],
    ['theme.ariaAuto', '切换主题,当前:{name}({mode})', 'Switch theme, current: {name} ({mode})'],
    ['theme.title', '点击切换:跟随系统 → 浅色 → 深色', 'Click to cycle: System → Light → Dark'],
    ['lang.toggle', 'EN', '中文'],
    ['lang.toggleAria', '切换到英文', 'Switch to Chinese'],
    ['lang.switched', '已切换到中文', 'Switched to English'],
    // ---- 通用 ----
    ['c.cancel', '取消', 'Cancel'],
    ['c.save', '保存', 'Save'],
    ['c.delete', '删除', 'Delete'],
    ['c.close', '关闭', 'Close'],
    ['c.ok', '确定', 'OK'],
    ['c.confirmTitle', '请确认', 'Please confirm'],
    ['c.up', '上移', 'Move up'],
    ['c.down', '下移', 'Move down'],
    ['c.add', '添加', 'Add'],
    ['c.edit', '编辑', 'Edit'],
    ['c.print', '打印', 'Print'],
    ['c.exportXlsx', '导出 Excel', 'Export Excel'],
    ['c.saved', '已保存', 'Saved'],
    ['c.deleted', '已删除', 'Deleted'],
    ['c.exported', '已导出', 'Exported'],
    ['c.sep', '、', ', '],
    ['c.sep2', ';', '; '],
    ['c.etc', ' 等', ', etc.'],
    ['c.name', '姓名', 'Name'],
    ['c.ops', '操作', 'Actions'],
    ['c.search', '搜索', 'Search'],
    ['c.loading', '加载中…', 'Loading…'],
    ['c.retry', '重试', 'Retry'],
    ['c.error', '出错了:{msg}', 'Something went wrong: {msg}'],
    ['c.opFail', '操作失败:{msg}', 'Action failed: {msg}'],
    ['c.nameEmpty', '名称不能为空', "Name can't be empty"],
    ['c.noStaff', '还没有人员,请先到排班表添加', 'No staff yet. Add people on the Schedule page first.'],
    ['c.noExport', '没有人员,无可导出内容', "No staff, so there's nothing to export"],
    ['c.unassigned', '未排班', 'Not scheduled'],
    ['c.filled', '已填 {done} / {total}', 'Filled {done} / {total}'],
    ['c.loadDemo', '载入演示数据', 'Load demo data'],
    ['c.auto', ' (自动{a})', ' (auto {a})'],
    // ---- 日期 ----
    ['mon.1', '1 月', 'Jan'], ['mon.2', '2 月', 'Feb'], ['mon.3', '3 月', 'Mar'], ['mon.4', '4 月', 'Apr'],
    ['mon.5', '5 月', 'May'], ['mon.6', '6 月', 'Jun'], ['mon.7', '7 月', 'Jul'], ['mon.8', '8 月', 'Aug'],
    ['mon.9', '9 月', 'Sep'], ['mon.10', '10 月', 'Oct'], ['mon.11', '11 月', 'Nov'], ['mon.12', '12 月', 'Dec'],
    // 排班表表头的短写(31 天的格子只有 6.5mm 宽,英文用两个字母)
    ['wk.0', '日', 'Su'], ['wk.1', '一', 'Mo'], ['wk.2', '二', 'Tu'], ['wk.3', '三', 'We'], ['wk.4', '四', 'Th'], ['wk.5', '五', 'Fr'], ['wk.6', '六', 'Sa'],
    ['wkf.0', '周日', 'Sun'], ['wkf.1', '周一', 'Mon'], ['wkf.2', '周二', 'Tue'], ['wkf.3', '周三', 'Wed'], ['wkf.4', '周四', 'Thu'], ['wkf.5', '周五', 'Fri'], ['wkf.6', '周六', 'Sat'],
    ['fmt.ym', '{y} 年 {mon}', '{mon} {y}'],
    ['fmt.cell', '{name} {mon} {d} 日 {wk} {shift}', '{name}, {mon} {d}, {wk}, {shift}'],
    ['fmt.dateTime', '{date} {time}', '{date} {time}'],
    // ---- 内置枚举的显示名(数据里仍存中文) ----
    ['shift.sw', '白班', 'Day'],
    ['shift.sn', '夜班', 'Night'],
    ['shift.sr', '休息', 'Rest'],
    ['shift.sl', '请假', 'Leave'],
    ['abbr.sw', '白', 'D'],
    ['abbr.sn', '夜', 'N'],
    ['abbr.sr', '休', 'R'],
    ['abbr.sl', '请', 'L'],
    ['kind.work', '白班类', 'Day type'],
    ['kind.night', '夜班类', 'Night type'],
    ['kind.rest', '休息', 'Rest'],
    ['kind.leave', '请假', 'Leave'],
    ['stat.work', '白班类天数', 'Day-type days'],
    ['stat.night', '夜班类天数', 'Night-type days'],
    ['stat.rest', '休息天数', 'Rest days'],
    ['stat.leave', '请假天数', 'Leave days'],
    ['status.0', '在库', 'In storage'],
    ['status.1', '借出', 'Checked out'],
    ['status.2', '待整改', 'Needs fixing'],
    ['status.3', '已整改', 'Fixed'],
    ['point.1', '东门岗亭', 'East Gate Booth'],
    ['point.2', '地下车库入口', 'Garage Entrance'],
    ['point.3', '负一层配电房', 'B1 Power Room'],
    ['point.4', '三层消防通道', '3F Fire Exit'],
    ['point.5', '屋顶天台', 'Rooftop'],
    // ---- 单复数 ----
    ['n.cells.one', '{n} 个格子', '{n} cell'],
    ['n.cells.other', '{n} 个格子', '{n} cells'],
    ['n.months.one', '{n} 个月份', '{n} month'],
    ['n.months.other', '{n} 个月份', '{n} months'],
    ['n.points.one', '{n} 个点位', '{n} checkpoint'],
    ['n.points.other', '{n} 个点位', '{n} checkpoints'],
    ['n.rows.one', '{n} 行', '{n} row'],
    ['n.rows.other', '{n} 行', '{n} rows'],
    // ---- 顶部提示条、备份 ----
    ['file.backup', '商场物业工具台备份-{date}.json', 'mall-office-backup-{date}.json'],
    ['notice.downloaded', '已下载备份文件:{name}', 'Backup downloaded: {name}'],
    ['notice.recorded', '已记录本次备份', 'Backup recorded'],
    ['notice.pending', '已下载备份文件({name}),请确认已保存到安全位置(如 U 盘或单位网盘)。确认后才会清除备份提醒。', "Backup downloaded ({name}). Make sure it's saved somewhere safe, such as a USB drive or a shared work drive. The backup reminder clears once you confirm."],
    ['notice.confirm', '已确认', "It's saved"],
    ['notice.later', '稍后再说', 'Not now'],
    ['notice.remind', '数据有改动但已超过 {days} 天没有导出备份(或从未备份),建议现在导出。', "Your data has changed and hasn't been backed up for over {days} days (or ever). Export a backup now."],
    ['notice.exportNow', '立即导出备份', 'Export backup now'],
    ['notice.remindLater', '稍后提醒', 'Remind me later'],
    // ---- 存储 ----
    ['store.writeFail', '写入本地存储失败(可能已满或被禁用),已切换为内存模式,刷新会丢失,请立即导出备份。', "Couldn't write to local storage (it may be full or disabled). Switched to memory-only mode: data will be lost on reload, so export a backup now."],
    ['store.none', '当前浏览器没有可用的本地存储,数据刷新后会丢失,请及时导出备份。', 'This browser has no usable local storage. Data will be lost on reload, so export backups often.'],
    ['store.readFail', '无法读取本地存储,已使用内存模式。', "Couldn't read local storage, so the tool is using memory-only mode."],
    ['store.badJson', '存储内容不是有效 JSON', 'Stored content is not valid JSON'],
    ['store.broken', '本地数据无法识别({err}),为避免覆盖原数据已使用内存模式{saved}。可在"数据与设置"导入备份后恢复。', 'Local data couldn\'t be read ({err}). To avoid overwriting it, the tool is using memory-only mode{saved}. Import a backup under "Data & settings" to recover.'],
    ['store.brokenSaved', ',原始内容已另存为 {key}', '; the original content was saved as {key}'],
    ['store.commitFail', '写入本地存储失败(可能空间已满或被禁用),操作未生效,现有数据保持不变。', "Couldn't write to local storage (it may be full or disabled). Nothing was changed."],
    // ---- 通用界面 ----
    ['ui.discardTitle', '放弃未保存的内容?', 'Discard unsaved changes?'],
    ['ui.discardMsg', '弹窗里有还没保存的输入,关闭后会丢失。', "This dialog has input that hasn't been saved. Closing it will lose that input."],
    ['ui.discardOk', '放弃并关闭', 'Discard and close'],
    ['ui.typeToConfirm', '请输入"{text}"', 'Type "{text}"'],
    ['ui.confirmTextAria', '确认文字', 'Confirmation text'],
    ['ui.typeFirst', '请输入"{text}"后再确认', 'Type "{text}" to confirm'],
    ['ui.xlsxMissing', 'Excel 组件(lib/xlsx.full.min.js)未加载', "The Excel library (lib/xlsx.full.min.js) didn't load"],
    ['ui.readFail', '读取文件失败', "Couldn't read the file"],
    ['ui.month', '选择月份', 'Choose month'],
    ['ui.prevMonth', '‹ 上月', '‹ Prev'],
    ['ui.nextMonth', '下月 ›', 'Next ›'],
    ['ui.thisMonth', '本月', 'This month'],
    ['ui.storageBroken', '本地数据读取失败,这里暂时没有内容。可导入备份恢复。', "Couldn't read local data, so nothing is shown here. Import a backup to restore it."],
    ['ui.storageNone', '本地存储不可用,这里新增的内容刷新后会丢失。', "Local storage isn't available. Anything you add here will be lost when the page reloads."],
    ['ui.gotoImport', '去导入备份', 'Import a backup'],
    // ---- 首页 ----
    ['dash.title', '首页 · {date}', 'Home · {date}'],
    ['dash.empty', '这里还没有任何数据。可以先载入演示数据(张三、李四的本月排班和示例档案盒)看看效果,之后在"数据与设置"清空。', 'There\'s no data yet. Load the demo data (this month\'s schedule for Zhang San and Li Si, plus sample archive boxes) to look around, then clear it under "Data & settings".'],
    ['dash.startSched', '直接开始排班', 'Start scheduling'],
    ['dash.ovTitle', '本月排班概览({ym})', "This month's schedule ({ym})"],
    ['dash.goSched', '去排班', 'Go to schedule'],
    ['dash.staffCount', '人员数', 'Staff'],
    ['dash.personDays.one', '{n} 人天', '{n} person-day'],
    ['dash.personDays.other', '{n} 人天', '{n} person-days'],
    ['dash.notScheduled', '本月尚未排班。', 'Nothing is scheduled this month yet.'],
    ['dash.personDaysNote', '"人天"是本月所有人员该班次的天数相加。按排班表统计(与排班表统计列一致),不含考勤页的手动微调。', '"Person-days" adds up everyone\'s days on that shift this month. Counted from the schedule (same as its totals columns), without manual adjustments from Attendance.'],
    ['dash.viewSched', '查看 {ym} 排班表', 'View the {ym} schedule'],
    ['dash.dutyTitle', '今日值班人员', 'On duty today'],
    ['dash.noStaffShort', '暂无人员', 'No staff yet'],
    ['dash.addStaff', '去添加人员', 'Add staff'],
    ['dash.noNight', '无人排夜班', 'No one on night shift'],
    ['dash.lastNight', '昨晚夜班({date})', 'Last night ({date})'],
    ['dash.dutyNote', '按排班表 {date} 这一天的格子显示;夜班记在开始的那一天。', 'Based on the schedule cells for {date}. Night shifts count on the day they start.'],
    ['dash.dutyNoteNight', '现在是凌晨,上面另列了昨晚开始的夜班。', " It's after midnight, so last night's shift is listed above as well."],
    ['dash.boxTitle', '档案盒状态统计', 'Archive box status'],
    ['dash.noBoxes', '还没有档案盒', 'No archive boxes yet'],
    ['dash.gotoBoxes', '去登记', 'Add boxes'],
    ['dash.boxTotal.one', '共 {n} 盒', '{n} box in total'],
    ['dash.boxTotal.other', '共 {n} 盒', '{n} boxes in total'],
    ['dash.inspTitle', '最近抽查记录', 'Recent night checks'],
    ['dash.noInsp', '还没有抽查记录', 'No check records yet'],
    ['dash.gotoInsp', '去生成', 'Create one'],
    ['dash.filledNote', '"已填"按"情况"一栏填写了内容的行数计算。', '"Filled" counts the rows with something in the "Findings" column.'],
    // ---- 排班表 ----
    ['sched.title', '排班表', 'Schedule'],
    ['sched.printTitle', '{month} 安全部排班表', 'Security team schedule, {month}'],
    ['sched.tableAria', '{month}排班表', 'Schedule, {month}'],
    ['sched.viewAtt', '看本月考勤', "This month's attendance"],
    ['sched.staffBtn', '人员管理', 'Staff'],
    ['sched.shiftTypes', '班次类型', 'Shift types'],
    ['sched.copyPrev', '复制上月', 'Copy last month'],
    ['sched.clear', '清空', 'Clear'],
    ['sched.nightCount', '夜班次数', 'Night shifts'],
    ['sched.empty', '还没有人员。先添加人员,再点击格子排班。', 'No staff yet. Add people first, then click cells to schedule shifts.'],
    ['sched.addStaff', '添加人员', 'Add staff'],
    ['sched.legend', '图例:', 'Legend:'],
    ['sched.legendAbbr', '{name}({abbr})', '{name} ({abbr})'],
    ['sched.hint', '点击格子切换;右键或长按选择班次。', 'Click a cell to cycle shifts; right-click or long-press to pick one.'],
    ['sched.kbdHint', '键盘:方向键移动,回车或空格切换,Delete 清空,Shift+F10 选择班次。', ' Keyboard: arrow keys move, Enter or Space cycles, Delete clears, Shift+F10 picks a shift.'],
    ['sched.clash', '格子里的「{abbr}」同时代表 {names}', '"{abbr}" in the grid stands for {names}'],
    ['sched.clashTail', '⚠ {list}。可在"班次类型"里给班次设置不同的简称。', '⚠ {list}. Give these shifts different short labels under "Shift types".'],
    ['sched.noStaffYet', '暂无人员。', 'No staff yet.'],
    ['sched.nameAria', '姓名', 'Name'],
    ['sched.nameEmpty', '姓名不能为空', "Name can't be empty"],
    ['sched.dupName', '已有同名人员,请加以区分(如 张三2)', 'Someone already has this name. Make it unique (e.g. Zhang San 2).'],
    ['sched.delStaffTitle', '删除人员', 'Delete staff member'],
    ['sched.delStaffMsg', '删除「{name}」会同时删除其所有月份的排班与考勤微调,无法恢复。', 'This removes "{name}" along with their schedule and attendance adjustments for every month. This can\'t be undone.'],
    ['sched.newStaff', '新人员姓名', 'New staff name'],
    ['sched.enterName', '请输入姓名', 'Enter a name'],
    ['sched.shiftHelp', '名称和颜色可随意改。"统计类别"决定天数算作白班类、夜班类(两者都计入出勤)、休息还是请假;改名、改色不影响统计,改统计类别会影响所有月份的统计。\n"简称"是格子里显示的 1-2 个字,不填时取名称的第一个字;首字相同的班次请设置不同的简称。Excel 导出仍写完整名称。', 'Names and colors can be changed freely. "Counts as" decides whether days count as day type or night type (both count toward attendance), rest, or leave. Renaming or recoloring doesn\'t change totals; changing "Counts as" changes the totals for every month.\nThe "short label" is the 1–2 characters shown in grid cells. If it\'s blank, the first character of the name is used (the built-in shifts use D / N / R / L in English). Give shifts that start with the same character different labels. Excel exports still use the full name.'],
    ['sched.shiftClash', '「{abbr}」同时用于 {names}', '"{abbr}" is used by {names}'],
    ['sched.shiftClashTail', '⚠ {list},格子里无法区分。', '⚠ {list}, so they look the same in the grid.'],
    ['sched.shiftName', '班次名称', 'Shift name'],
    ['sched.dupShift', '已有同名班次', 'A shift with this name already exists'],
    ['sched.abbrAria', '格子简称(1-2 个字,可不填)', 'Short label (1–2 characters, optional)'],
    ['sched.abbrTooLong', '简称最多 {n} 个字', 'Short labels can be at most {n} characters'],
    ['sched.color', '班次颜色', 'Shift color'],
    ['sched.kind', '统计类别', 'Counts as'],
    ['sched.keepOne', '至少保留一个班次', 'Keep at least one shift'],
    ['sched.delShiftUsed', '「{name}」在 {months}({list})共 {cells}里使用。删除后这些格子(包括历史月份)会变为空白,对应的排班统计和考勤自动值也会减少,无法恢复。\n如果只是不再使用,建议保留该班次。', '"{name}" is used in {cells} across {months} ({list}). Deleting it blanks those cells, including in past months, and lowers the schedule totals and automatic attendance counts. This can\'t be undone.\nIf you just don\'t use it anymore, consider keeping it.'],
    ['sched.delShiftUnused', '「{name}」没有被任何格子使用,可以放心删除。', '"{name}" isn\'t used in any cell, so it\'s safe to delete.'],
    ['sched.delShiftTitle', '删除班次', 'Delete shift'],
    ['sched.newShiftPh', '新班次名称(如 中班)', 'New shift name (e.g. Mid)'],
    ['sched.newShift', '新班次名称', 'New shift name'],
    ['sched.newShiftKind', '新班次统计类别', 'Counts as (new shift)'],
    ['sched.addShift', '添加班次', 'Add shift'],
    ['sched.enterShift', '请输入班次名称', 'Enter a shift name'],
    ['sched.addStaffFirst', '请先添加人员', 'Add staff first'],
    ['sched.noPrevData', '{ym} 没有排班数据可复制', "There's no schedule in {ym} to copy"],
    ['sched.copied.one', '已从 {from} 复制 {n} 个格子(按日号对应)。', 'Copied {n} cell from {from} (matched by day number).'],
    ['sched.copied.other', '已从 {from} 复制 {n} 个格子(按日号对应)。', 'Copied {n} cells from {from} (matched by day number).'],
    ['sched.copyDropped', '{from} 的 {days} 日在本月不存在,这 {n} 格未复制。', " Day {days} of {from} doesn't exist this month, so {n} cells weren't copied."],
    ['sched.copyBlank', '本月 {range} 日上月没有对应日期,请手动排班。', ' Day {range} this month has no matching day last month; fill it in by hand.'],
    ['sched.overwriteTitle', '覆盖本月排班', "Replace this month's schedule"],
    ['sched.overwriteMsg', '用 {from} 的排班覆盖 {to} 的全部格子,本月现有排班无法恢复。', "This replaces every cell in {to} with the schedule from {from}. The current schedule for this month can't be recovered."],
    ['sched.overwriteAdj', '\n本月已有考勤微调,覆盖后请到考勤统计页核对。', '\nThis month has attendance adjustments. Check them on the Attendance page afterwards.'],
    ['sched.overwriteOk', '覆盖', 'Replace'],
    ['sched.file', '排班表-{ym}.xlsx', 'schedule-{ym}.xlsx'],
    ['sched.exported', '已导出排班表', 'Schedule exported'],
    // ---- 考勤 ----
    ['att.title', '考勤统计', 'Attendance'],
    ['att.printTitle', '{month} 安全部考勤统计', 'Security team attendance, {month}'],
    ['att.viewSched', '看本月排班', "This month's schedule"],
    ['att.file', '考勤统计-{ym}.xlsx', 'attendance-{ym}.xlsx'],
    ['att.exported', '已导出考勤统计', 'Attendance exported'],
    ['att.gotoAdd', '去添加', 'Add staff'],
    ['att.noSched', '{ym} 还没有排班,下表自动值全为 0。', 'Nothing is scheduled for {ym} yet, so all automatic values below are 0. '],
    ['att.gotoSched', '去排班表填写 {ym}', 'Fill in the {ym} schedule'],
    ['att.foot', '出勤 = 白班类 + 夜班类;夜班次数 = 夜班类天数。底色标出的行含手动微调,括号内为排班自动值。合计行是各人最终值相加(单位:人天)。', "Days worked = day type + night type; night shifts = night-type days. Shaded rows include manual adjustments; numbers in brackets are the automatic values from the schedule. The total row adds up everyone's final values (in person-days)."],
    ['att.help', '填写要增减的天数(可为负数,如 -1)。出勤 = 白班类 + 夜班类。有微调时必须写标注说明原因。\n微调按"增减量"保存:之后如果又改了排班,最终值 = 新的自动值 + 增减量,页面会提示核对。', 'Enter how many days to add or subtract (negative numbers are fine, e.g. -1). Days worked = day type + night type. Every adjustment needs a note explaining why.\nAdjustments are saved as differences: if the schedule changes later, final value = new automatic value + difference, and the page will ask you to check.'],
    ['att.fieldLabel', '{label}(自动值 {n})', '{label} (automatic: {n})'],
    ['att.notePh', '例如:12 月 23 日补记白班', 'e.g. Day shift on Dec 23 added afterwards'],
    ['att.note', '标注', 'Note'],
    ['att.adjTitle', '微调考勤:{name}({ym})', 'Adjust attendance: {name} ({ym})'],
    ['att.adjSaved', '微调已保存', 'Adjustment saved'],
    ['att.cellTitle', '自动 {a}', 'Automatic {a}'],
    ['att.cellTitleDiff', ',最终 {f}', ', final {f}'],
    ['att.adjNote', '微调:{note}', 'Adjusted: {note}'],
    ['att.staleHint', '(核对后点"微调"重新保存即可消除提示)', ' (After checking, click "Adjust" and save again to clear this.)'],
    ['att.adjust', '微调', 'Adjust'],
    ['att.clearAdj', '清除微调', 'Clear adjustment'],
    ['att.clearMsg', '清除「{name}」在 {ym} 的考勤微调和标注,最终值恢复为排班自动值,无法恢复。', 'This clears the adjustment and note for "{name}" in {ym}, and final values go back to the automatic values. This can\'t be undone.'],
    ['att.clearOk', '清除', 'Clear'],
    ['att.total.one', '合计({n} 人)', 'Total ({n} person)'],
    ['att.total.other', '合计({n} 人)', 'Total ({n} people)'],
    ['att.col.attend', '出勤天数', 'Days worked'],
    ['att.col.night', '夜班次数', 'Night shifts'],
    ['att.col.rest', '休息天数', 'Rest days'],
    ['att.col.leave', '请假天数', 'Leave days'],
    ['att.col.note', '微调标注与提示', 'Adjustment notes & warnings'],
    ['core.stale', '微调保存后排班又有改动,请核对微调是否仍需要', "The schedule changed after this adjustment was saved. Check whether it's still needed"],
    ['core.overDays', '最终天数合计 {total} 天,超过当月 {days} 天', 'Final days add up to {total}, more than the {days} days in the month'],
    ['core.clamped', '微调后有项目小于 0,已按 0 计', 'Some values went below 0 after adjusting and are counted as 0'],
    ['core.adjInt', '{label}必须是整数', '{label} must be a whole number'],
    ['core.adjRange', '{label}超出范围(-31 到 31)', '{label} is out of range (-31 to 31)'],
    ['core.adjNote', '有微调时必须填写标注', 'A note is required when adjusting'],
    // ---- 档案盒 ----
    ['box.title', '档案盒台账', 'Archive boxes'],
    ['box.col.code', '编号', 'ID'],
    ['box.col.name', '名称', 'Name'],
    ['box.col.location', '存放位置', 'Location'],
    ['box.col.status', '状态', 'Status'],
    ['box.col.borrower', '借出人', 'Borrower'],
    ['box.col.borrowDate', '借出日期', 'Borrow date'],
    ['box.col.remark', '备注', 'Note'],
    ['box.f.code', '编号 *', 'ID *'],
    ['box.f.name', '名称 *', 'Name *'],
    ['box.f.borrower', '借出人(借出时必填)', 'Borrower (required if checked out)'],
    ['box.f.borrowDate', '借出日期(借出时必填)', 'Borrow date (required if checked out)'],
    ['box.hintLend', '借出状态必须填写借出人和借出日期。', 'Checked-out boxes need a borrower and a borrow date.'],
    ['box.hintNoLend', '非借出状态不记录借出人和借出日期,保存时会清空这两项。', "Borrower and borrow date are only kept for checked-out boxes. They'll be cleared when you save."],
    ['box.dupCode', '编号「{code}」已存在', 'ID "{code}" already exists'],
    ['box.gone', '这条记录已不存在(可能已被删除或数据已重新导入),请关闭后刷新', 'This record no longer exists (it may have been deleted, or the data was re-imported). Close this and refresh.'],
    ['box.addTitle', '新增档案盒', 'New archive box'],
    ['box.editTitle', '编辑档案盒', 'Edit archive box'],
    ['box.pastePh', '从 Excel 复制整块单元格粘贴到这里,或每行一条,用逗号/制表符分隔。\n列顺序:编号、名称、存放位置、状态、借出人、借出日期、备注(第一行可带表头)。', 'Paste a block of cells copied from Excel, or one record per line separated by commas or tabs.\nColumn order: ID, Name, Location, Status, Borrower, Borrow date, Note (the first row can be a header).'],
    ['box.fileAria', '选择 Excel 或 CSV 文件', 'Choose an Excel or CSV file'],
    ['box.modeSkip', '编号已存在:跳过', 'Existing ID: skip'],
    ['box.modeOver', '编号已存在:覆盖', 'Existing ID: overwrite'],
    ['box.previewSummary', '共 {total} 行:可导入 {ok} 行,有问题 {bad} 行(有问题的行不会导入)。', "{total} rows: {ok} can be imported, {bad} have problems (rows with problems won't be imported)."],
    ['box.previewDup', '其中 {n} 行的编号台账里已有,将按上方选择跳过或覆盖。', ' {n} of them have IDs already in the register and will be skipped or overwritten as chosen above.'],
    ['box.previewHeader', '已按第一行表头识别列。', ' Columns were matched using the header row.'],
    ['box.previewNoHeader', '未识别到表头,按默认列顺序读取。', ' No header row was found, so columns were read in the default order.'],
    ['box.errLine', '第 {line} 行:{reason}', 'Row {line}: {reason}'],
    ['box.errMore', '…另有 {n} 行', '…and {n} more rows'],
    ['box.preview', '解析预览', 'Preview'],
    ['box.parsing', '解析中…', 'Parsing…'],
    ['box.notUtf8', '文件里有无法识别的字符,可能不是 UTF-8 编码。请在 Excel 里另存为"CSV UTF-8",或直接选择 .xlsx 文件', 'The file has characters that can\'t be read, so it may not be UTF-8. In Excel, save it as "CSV UTF-8", or choose the .xlsx file instead.'],
    ['box.noSheet', '文件里没有工作表', 'The file has no worksheets'],
    ['box.pasteFirst', '请先粘贴文本或选择文件', 'Paste some text or choose a file first'],
    ['box.way1', '方式一:粘贴文本', 'Option 1: paste text'],
    ['box.way2', '方式二:选择 Excel / CSV 文件(优先使用文件)', 'Option 2: choose an Excel / CSV file (used instead of pasted text)'],
    ['box.importTitle', '批量导入档案盒', 'Import archive boxes'],
    ['box.doImport', '确认导入', 'Import'],
    ['box.needPreview', '请先解析预览,且至少有一行可导入', 'Preview first. At least one row must be importable.'],
    ['box.imported', '导入完成:新增 {added},覆盖 {over},跳过 {skipped}', 'Import done: {added} added, {over} overwritten, {skipped} skipped'],
    ['box.searchPh', '搜索编号/名称/位置/借出人/备注', 'Search ID, name, location, borrower, note'],
    ['box.filterAria', '按状态筛选', 'Filter by status'],
    ['box.allStatus', '全部状态', 'All statuses'],
    ['box.empty', '还没有档案盒。可以逐个新增,也可以从 Excel 批量导入。', 'No archive boxes yet. Add them one by one or import them from Excel.'],
    ['box.addFirst', '新增第一个档案盒', 'Add the first box'],
    ['box.import', '批量导入', 'Import'],
    ['box.add', '新增', 'Add'],
    ['box.noMatch', '没有符合条件的档案盒', 'No boxes match'],
    ['box.clearFilter', '清除搜索条件', 'Clear search'],
    ['box.delTitle', '删除档案盒', 'Delete archive box'],
    ['box.delMsg', '删除档案盒「{code} {name}」,无法恢复。', 'This deletes archive box "{code} {name}". This can\'t be undone.'],
    ['box.count', '显示 {n} / 共 {total} 盒', 'Showing {n} of {total} boxes'],
    ['box.noneToExport', '当前没有可导出的档案盒', 'There are no boxes to export'],
    ['box.file', '档案盒台账-{date}{partial}.xlsx', 'archive-boxes-{date}{partial}.xlsx'],
    ['box.filePartial', '-筛选', '-filtered'],
    ['box.exportedN.one', '已导出 {n} 条', 'Exported {n} box'],
    ['box.exportedN.other', '已导出 {n} 条', 'Exported {n} boxes'],
    ['box.exportedPartial', '(当前筛选结果,共 {total} 条)', ' (current filter; {total} in total)'],
    ['core.boxCode', '编号不能为空', 'ID is required'],
    ['core.boxName', '名称不能为空', 'Name is required'],
    ['core.boxStatus', '状态必须是:{list}', 'Status must be one of: {list}'],
    ['core.boxBorrower', '借出状态必须填写借出人', 'Checked-out boxes need a borrower'],
    ['core.boxDate', '借出状态必须填写借出日期', 'Checked-out boxes need a borrow date'],
    ['core.boxDateFmt', '借出日期格式应为 YYYY-MM-DD', 'Borrow date must be YYYY-MM-DD'],
    ['core.boxDupLine', '编号与第 {line} 行重复', 'Same ID as row {line}'],
    // ---- 夜间抽查 ----
    ['insp.title', '夜间抽查表', 'Night check sheet'],
    ['insp.printTitle', '{date} 夜间抽查表', 'Night check sheet, {date}'],
    ['insp.complete', '{date} 的抽查表已包含当前全部点位和时间段,无需补齐', 'The {date} sheet already has every current checkpoint and time slot. Nothing to fill in.'],
    ['insp.what', '新增 {pts}({list}),共 {rows}', '{pts} ({list}), {rows} in total'],
    ['insp.filledToast', '已补齐:{what}', 'Filled in: {what}'],
    ['insp.histTitle', '补齐历史抽查表', 'Fill in a past check sheet'],
    ['insp.histMsg', '{date} 是历史日期。补齐会在这一天的记录里{what},原有行和已填内容不变。补上的行是空白的,导出和打印时会出现在这一天的表里。', "{date} is a past date. Filling in adds this to that day's record: {what}. Existing rows and entries stay as they are. The new rows are blank and will appear in that day's export and printout."],
    ['insp.histOk', '补齐', 'Fill in'],
    ['insp.maintainHelp', '修改点位/时间段只影响之后生成的表;已保存的历史记录不会变(只有在那一天点"按当前点位补齐"时才会补上新增的行,原有行保留)。', 'Changing checkpoints or time slots only affects sheets created afterwards. Saved records don\'t change (new rows are only added if you click "Fill in checkpoints" on that day, and existing rows are kept).'],
    ['insp.points', '抽查点位', 'Checkpoints'],
    ['insp.pointAria', '点位名称', 'Checkpoint name'],
    ['insp.pointExists', '点位已存在', 'That checkpoint already exists'],
    ['insp.keepPoint', '至少保留一个点位', 'Keep at least one checkpoint'],
    ['insp.newPoint', '新点位名称', 'New checkpoint name'],
    ['insp.addPoint', '添加点位', 'Add checkpoint'],
    ['insp.enterPoint', '请输入点位名称', 'Enter a checkpoint name'],
    ['insp.slots', '时间段', 'Time slots'],
    ['insp.slotAria', '时间段', 'Time slot'],
    ['insp.slotEmpty', '时间段不能为空', "Time slot can't be empty"],
    ['insp.slotExists', '时间段已存在', 'That time slot already exists'],
    ['insp.keepSlot', '至少保留一个时间段', 'Keep at least one time slot'],
    ['insp.newSlotPh', '新时间段,如 23:00-24:00', 'New time slot, e.g. 23:00-24:00'],
    ['insp.newSlot', '新时间段', 'New time slot'],
    ['insp.addSlot', '添加时间段', 'Add time slot'],
    ['insp.enterSlot', '请输入时间段', 'Enter a time slot'],
    ['insp.maintain', '维护点位与时间段', 'Checkpoints & time slots'],
    ['insp.autosave', '输入后自动保存', 'Saves automatically as you type'],
    ['insp.savedAt', '已保存 {time}', 'Saved {time}'],
    ['insp.col.slot', '时间段', 'Time slot'],
    ['insp.col.point', '抽查点位', 'Checkpoint'],
    ['insp.col.situation', '情况', 'Findings'],
    ['insp.col.action', '处理', 'Action taken'],
    ['insp.col.inspector', '抽查人', 'Checked by'],
    ['insp.dateAria', '抽查日期', 'Check date'],
    ['insp.fill', '按当前点位补齐', 'Fill in checkpoints'],
    ['insp.generate', '生成当天抽查表', 'Create sheet'],
    ['insp.fillTitle', '把当前点位和时间段里还没有的行补到这一天的表里,已填内容不变;历史日期会先确认', "Adds rows for current checkpoints and time slots that this day's sheet doesn't have yet. Entries stay as they are; past dates ask first."],
    ['insp.noSheet', '这一天还没有生成抽查表', 'No sheet has been created for this day'],
    ['insp.file', '夜间抽查表-{date}.xlsx', 'night-check-{date}.xlsx'],
    ['insp.delDay', '删除当天记录', "Delete this day's record"],
    ['insp.delTitle', '删除抽查记录', 'Delete check record'],
    ['insp.delMsg', '删除 {date} 的抽查记录(含已填写的内容),无法恢复。', "This deletes the check record for {date}, including anything filled in. This can't be undone."],
    ['insp.empty', '{date} 还没有抽查表。将按 {slots} 个时间段 × {points} 个点位预填。', 'No sheet for {date} yet. It will be pre-filled as {slots} time slots × {points} checkpoints.'],
    ['insp.emptyNight', '(现在是凌晨,默认显示昨晚开始的夜班;如需其他日期请在上方日期框选择)', " (It's after midnight, so last night's shift is shown. Pick another date above if needed.)"],
    ['insp.generateFor', '生成 {date} 的抽查表', 'Create sheet for {date}'],
    ['insp.history', '历史记录', 'History'],
    ['insp.noHistory', '暂无历史记录。生成过的抽查表会按日期列在这里。', 'No history yet. Sheets you create are listed here by date.'],
    ['insp.current', '(当前)', ' (current)'],
    ['insp.open', '打开', 'Open'],
    ['insp.histLimit', '仅显示最近 60 条记录,更早的可用上方日期框查看。', 'Only the latest 60 records are shown. Use the date box above to open older ones.'],
    // ---- 数据与设置 ----
    ['data.title', '数据与设置', 'Data & settings'],
    ['data.demoMsg', '载入演示数据会覆盖当前全部数据(人员、排班、考勤微调、档案盒、抽查记录),无法恢复。\n建议先导出备份。', "Loading the demo data replaces all current data (staff, schedules, attendance adjustments, archive boxes, check records). This can't be undone.\nExport a backup first."],
    ['data.demoOk', '覆盖载入', 'Replace and load'],
    ['data.demoLoaded', '已载入演示数据', 'Demo data loaded'],
    ['data.never', '从未备份', 'Never'],
    ['data.status', '数据状态', 'Data status'],
    ['data.storage', '存储方式', 'Storage'],
    ['data.local', '浏览器本地存储', 'Browser local storage'],
    ['data.memory', '内存模式(刷新会丢失)', 'Memory only (lost on reload)'],
    ['data.lastBackup', '上次备份', 'Last backup'],
    ['data.counts', '人员 / 档案盒 / 抽查天数', 'Staff / boxes / check days'],
    ['data.localNote', '数据只保存在本机这个浏览器里,换电脑、清理浏览器数据都会丢,请定期导出备份。', 'Data is stored only in this browser on this computer. Switching computers or clearing browser data loses it, so export backups regularly.'],
    ['data.theme', '主题', 'Theme'],
    ['data.themeField', '显示主题', 'Color theme'],
    ['data.backupFile', '选择备份文件', 'Choose a backup file'],
    ['data.import', '校验并导入', 'Check and import'],
    ['data.chooseFirst', '请先选择备份文件', 'Choose a backup file first'],
    ['data.checking', '校验中…', 'Checking…'],
    ['data.badJson', '文件不是有效的 JSON', "The file isn't valid JSON"],
    ['data.moreErr', '…另有 {n} 处问题', '…and {n} more problems'],
    ['data.checkFail', '校验未通过,现有数据没有改动:', "The check failed. Your current data hasn't been changed:"],
    ['data.importTitle', '导入备份', 'Import backup'],
    ['data.importMsg', '校验通过。导入会用备份文件({staff} 名人员、{boxes} 个档案盒)覆盖当前全部数据,无法恢复。\n建议先导出一份当前备份。', "The check passed. Importing replaces all current data with the backup ({staff} staff, {boxes} archive boxes). This can't be undone.\nExport a backup of the current data first."],
    ['data.importOk', '覆盖导入', 'Replace and import'],
    ['data.imported', '导入成功', 'Import complete'],
    ['data.backupTitle', '备份与恢复', 'Backup & restore'],
    ['data.backupNote', '导出的 JSON 包含全部数据。导入前会先校验格式与版本,不合格的文件不会改动现有数据。', "The exported JSON contains all data. Imports are checked for format and version first, and a file that fails the check won't change your data."],
    ['data.export', '导出备份(JSON)', 'Export backup (JSON)'],
    ['data.demoClear', '演示数据与清空', 'Demo data & reset'],
    ['data.demoNote', '演示数据含 张三、李四 的本月排班和 4 个示例档案盒。载入演示数据和清空都会覆盖当前全部数据。', "The demo data has this month's schedule for Zhang San and Li Si and 4 sample archive boxes. Loading it and clearing data both replace all current data."],
    ['data.clearAll', '清空全部数据', 'Clear all data'],
    ['data.clearMsg', '将删除所有人员、排班、考勤微调、档案盒和抽查记录,无法恢复。\n建议先导出备份。', "This deletes all staff, schedules, attendance adjustments, archive boxes and check records. This can't be undone.\nExport a backup first."],
    ['data.clearOk', '清空', 'Clear'],
    ['data.clearWord', '清空', 'CLEAR'],
    ['data.cleared', '已清空', 'All data cleared'],
    ['data.about', '关于', 'About'],
    ['data.aboutText', '商场物业办公工具台:本地网页,断网可用。', 'Mall Property Office Toolbox: a local web page that works offline.'],
    ['data.aboutLib', 'Excel 读写使用 SheetJS(xlsx 0.18.5,Apache-2.0 许可证),随工具放在 lib/ 目录。', 'Excel files are read and written with SheetJS (xlsx 0.18.5, Apache-2.0 license), bundled in the lib/ folder.'],
    // ---- 备份校验 ----
    ['bk.notObj', '文件内容不是有效的数据对象', "The file doesn't contain a valid data object"],
    ['bk.noVersion', '缺少版本号 version', 'Missing version number (version)'],
    ['bk.tooNew', '数据版本 {v} 高于当前支持的版本 {max},请升级工具后再导入', 'Data version {v} is newer than the supported version {max}. Update the tool before importing.'],
    ['bk.badVersion', '版本号无效', 'Invalid version number'],
    ['bk.field', '字段 {name} 缺失或类型不对', 'Field {name} is missing or has the wrong type'],
    ['bk.adjType', '字段 adjustments 类型不对', 'Field adjustments has the wrong type'],
    ['bk.dup', '{label}重复:{k}', 'Duplicate {label}: {k}'],
    ['bk.lStaff', '人员 id ', 'staff id'],
    ['bk.lShift', '班次 id ', 'shift id'],
    ['bk.lBox', '档案盒编号', 'archive box ID'],
    ['bk.staff', '人员第 {i} 项缺少 id 或姓名', 'Staff item {i} is missing an id or name'],
    ['bk.noShifts', '班次类型不能为空', 'There must be at least one shift type'],
    ['bk.shift', '班次第 {i} 项缺少 id/名称或统计类别无效', 'Shift item {i} is missing an id or name, or has an invalid category'],
    ['bk.abbr', '班次第 {i} 项的简称无效(应为 1-2 个字)', 'Shift item {i} has an invalid short label (must be 1–2 characters)'],
    ['bk.ym', '排班月份键无效:{ym}', 'Invalid schedule month key: {ym}'],
    ['bk.schedStaff', '排班 {ym} 中人员 {sid} 的数据类型不对', 'Schedule {ym}: data for staff {sid} has the wrong type'],
    ['bk.schedDay', '排班 {ym} 第 {d} 日的班次值类型不对', 'Schedule {ym}: the shift value for day {d} has the wrong type'],
    ['bk.adjYm', '考勤微调月份键无效:{ym}', 'Invalid adjustment month key: {ym}'],
    ['bk.adjStaff', '考勤微调 {ym} 中人员 {sid} 的数据类型不对', 'Adjustments {ym}: data for staff {sid} has the wrong type'],
    ['bk.adjNum', '考勤微调 {ym} 的 {label} 不是数字', 'Adjustments {ym}: {label} is not a number'],
    ['bk.box', '档案盒第 {i} 项编号缺失或状态无效', 'Archive box item {i} has no ID or an invalid status'],
    ['bk.insp', '抽查数据结构不完整', 'Night check data is incomplete'],
    ['bk.point', '抽查点位第 {i} 项缺少名称', 'Checkpoint {i} has no name'],
    ['bk.slot', '时间段第 {i} 项无效', 'Time slot {i} is invalid'],
    ['bk.inspDate', '抽查日期键无效:{d}', 'Invalid check date key: {d}'],
    ['bk.inspRec', '抽查记录 {d} 的结构不对', 'Check record {d} has the wrong structure'],
    ['bk.meta', '字段 meta 类型不对', 'Field meta has the wrong type'],
    // ---- Excel ----
    ['x.schedTitle', '{ym} 排班表', 'Schedule {ym}'],
    ['x.schedSheet', '{ym} 排班', '{ym} Schedule'],
    ['x.shiftDays', '{name}天数', '{name} days'],
    ['x.attTitle', '{ym} 考勤统计', 'Attendance {ym}'],
    ['x.attSheet', '{ym} 考勤', '{ym} Attendance'],
    ['x.a.attendAuto', '出勤(自动)', 'Days worked (auto)'],
    ['x.a.nightAuto', '夜班类(自动)', 'Night type (auto)'],
    ['x.a.restAuto', '休息(自动)', 'Rest (auto)'],
    ['x.a.leaveAuto', '请假(自动)', 'Leave (auto)'],
    ['x.a.workAdj', '白班类微调', 'Day type adj.'],
    ['x.a.nightAdj', '夜班类微调', 'Night type adj.'],
    ['x.a.restAdj', '休息微调', 'Rest adj.'],
    ['x.a.leaveAdj', '请假微调', 'Leave adj.'],
    ['x.a.attendFinal', '出勤(最终)', 'Days worked (final)'],
    ['x.a.nightFinal', '夜班类(最终)', 'Night type (final)'],
    ['x.a.restFinal', '休息(最终)', 'Rest (final)'],
    ['x.a.leaveFinal', '请假(最终)', 'Leave (final)'],
    ['x.a.note', '微调标注', 'Adjustment note'],
    ['x.a.warn', '核对提示', 'Warnings'],
    ['x.boxSheet', '档案盒台账', 'Archive boxes'],
    ['x.inspSheet', '{date} 抽查', '{date} Checks']
  ];
  var dict = { zh: {}, en: {} };
  E.forEach(function (e) { dict.zh[e[0]] = e[1]; dict.en[e[0]] = e[2]; });

  // 数据里直接存中文的内置值:这些是数据,不是界面文字。显示时翻译,存储、导入导出格式不变。
  var enums = {
    boxStatus: ['在库', '借出', '待整改', '已整改'],
    // 内置班次(按默认 id 顺序)。按名称识别:用户改过名就当作自定义班次,原样显示
    shifts: [['sw', '白班'], ['sn', '夜班'], ['sr', '休息'], ['sl', '请假']],
    points: ['东门岗亭', '地下车库入口', '负一层配电房', '三层消防通道', '屋顶天台'],
    // 档案盒导入的表头别名(中文保持原有行为;英文按小写、去掉空格后比较)
    headerAlias: {
      code: ['编号', '盒号', '档案盒编号', '档案编号', 'id', 'code', 'boxid', 'no.', 'no'],
      name: ['名称', '档案名称', '盒名', '档案盒名称', 'name', 'title', 'boxname'],
      location: ['存放位置', '位置', '存放地点', 'location', 'place', 'storagelocation'],
      status: ['状态', 'status'],
      borrower: ['借出人', '借阅人', 'borrower', 'borrowedby'],
      borrowDate: ['借出日期', '借阅日期', '日期', 'date', 'borrowdate', 'borroweddate', 'borrowedon'],
      remark: ['备注', '说明', 'note', 'notes', 'remark', 'remarks']
    },
    // 状态别名 -> 存储值。英文别名按小写比较
    statusAlias: { '在库': '在库', '入库': '在库', '借出': '借出', '已借出': '借出', '待整改': '待整改', '需整改': '待整改', '已整改': '已整改', '整改完成': '已整改',
      'in storage': '在库', 'in stock': '在库', 'stored': '在库', 'checked out': '借出', 'borrowed': '借出', 'on loan': '借出',
      'needs fixing': '待整改', 'to fix': '待整改', 'fixed': '已整改', 'resolved': '已整改' }
  };
  // 演示数据(全部是假数据):中文版和英文版字段一一对应
  var demo = {
    zh: {
      staff: ['张三', '李四'],
      boxes: [
        { name: '示例公司 2025 年合同', location: 'A 区 1 排 1 层', remark: '' },
        { name: '示例公司 消防检查记录', location: 'A 区 1 排 2 层', remark: '月底归还' },
        { name: '示例公司 设备台账', location: 'B 区 2 排 1 层', remark: '标签破损' },
        { name: '示例公司 巡检单', location: 'B 区 2 排 2 层', remark: '李四已重新装订' }
      ],
      points: ['东门岗亭', '地下车库入口', '负一层配电房', '三层消防通道', '屋顶天台']
    },
    en: {
      staff: ['Zhang San', 'Li Si'],
      boxes: [
        { name: 'Example Co. 2025 contracts', location: 'Zone A, row 1, shelf 1', remark: '' },
        { name: 'Example Co. fire inspection records', location: 'Zone A, row 1, shelf 2', remark: 'Return by month end' },
        { name: 'Example Co. equipment register', location: 'Zone B, row 2, shelf 1', remark: 'Label damaged' },
        { name: 'Example Co. patrol forms', location: 'Zone B, row 2, shelf 2', remark: 'Rebound by Li Si' }
      ],
      points: ['East Gate Booth', 'Garage Entrance', 'B1 Power Room', '3F Fire Exit', 'Rooftop']
    }
  };

  var isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';
  function detect() {
    var s = null;
    if (isBrowser) { try { s = window.localStorage.getItem(LANG_KEY); } catch (e) {} }
    if (s === 'zh' || s === 'en') return s;
    if (!isBrowser) return 'zh';
    var nav = '';
    try { nav = String(navigator.language || (navigator.languages && navigator.languages[0]) || ''); } catch (e) {}
    return /^zh/i.test(nav) ? 'zh' : 'en';
  }
  var lang = detect();

  function t(key, vars) {
    var s = dict[lang][key];
    if (s === undefined) s = dict.zh[key];
    if (s === undefined) return key;
    if (vars) s = s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] !== undefined ? String(vars[k]) : m; });
    return s;
  }
  // 单复数:n 为 1 时取 .one,否则 .other;vars 默认带上 n
  function tn(base, n, vars) {
    var v = Object.assign({ n: n }, vars || {});
    return t(base + (Math.abs(n) === 1 ? '.one' : '.other'), v);
  }
  // persist=false 时只切换内存中的语言(测试用);存储失败返回 false,本次仍然生效
  function setLang(l, persist) {
    lang = l === 'en' ? 'en' : 'zh';
    var ok = true;
    if (persist !== false && isBrowser) { try { window.localStorage.setItem(LANG_KEY, lang); } catch (e) { ok = false; } }
    if (isBrowser) document.documentElement.setAttribute('lang', htmlLang());
    return ok;
  }
  function getLang() { return lang; }
  function htmlLang() { return lang === 'en' ? 'en' : 'zh-CN'; }

  // ---- 内置值的显示 ----
  function builtinShift(name) {
    for (var i = 0; i < enums.shifts.length; i++) if (enums.shifts[i][1] === name) return enums.shifts[i][0];
    return '';
  }
  function shiftName(name) { var k = builtinShift(name); return k ? t('shift.' + k) : name; }
  // 内置班次在英文界面的默认简称(D/N/R/L);中文返回 '',由调用方取名称首字(与原来一致)
  function shiftAbbrDefault(name) { var k = builtinShift(name); return k && lang === 'en' ? t('abbr.' + k) : ''; }
  function statusLabel(s) { var i = enums.boxStatus.indexOf(s); return i >= 0 ? t('status.' + i) : s; }
  function pointName(n) { var i = enums.points.indexOf(n); return i >= 0 ? t('point.' + (i + 1)) : n; }
  // 'YYYY-MM' -> '2026 年 12 月' / 'Dec 2026'
  function fmtYm(ym) { var p = String(ym).split('-'); return t('fmt.ym', { y: p[0], mon: t('mon.' + (+p[1])) }); }

  // 把 data-i18n* 属性的静态文字换成当前语言
  function apply(rootEl) {
    var r = rootEl || document;
    var each = function (attr, fn) { Array.prototype.forEach.call(r.querySelectorAll('[' + attr + ']'), function (el) { fn(el, t(el.getAttribute(attr))); }); };
    each('data-i18n', function (el, s) { el.textContent = s; });
    each('data-i18n-ph', function (el, s) { el.setAttribute('placeholder', s); });
    each('data-i18n-title', function (el, s) { el.setAttribute('title', s); });
    each('data-i18n-aria', function (el, s) { el.setAttribute('aria-label', s); });
    if (!rootEl) { document.title = t('app.title'); document.documentElement.setAttribute('lang', htmlLang()); }
  }

  return { LANG_KEY: LANG_KEY, dict: dict, enums: enums, demo: demo, t: t, tn: tn, setLang: setLang, getLang: getLang, htmlLang: htmlLang, apply: apply, detect: detect,
    shiftName: shiftName, shiftAbbrDefault: shiftAbbrDefault, statusLabel: statusLabel, pointName: pointName, fmtYm: fmtYm };
});
