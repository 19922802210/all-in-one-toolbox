# 设计说明

## 1 技术选型
纯静态:HTML + CSS + 原生 JS,无构建。唯一第三方库为 SheetJS(`lib/xlsx.full.min.js`,0.18.5,Apache-2.0),只用于 Excel 读写。统一用经典 `<script>` 加载(不用 ES module),以便 `file://` 直接打开。

## 2 目录
```
index.html          外壳:导航、页面容器、弹窗容器
css/style.css       主题变量、布局、组件、响应式
css/print.css       打印样式(A4 横向),media=print
js/core.js          纯逻辑(UMD,无DOM):日期、班次、统计、考勤、档案盒校验与导入解析、抽查、备份校验
js/store.js         存储(UMD):localStorage 读写、版本迁移、内存降级、备份提醒
js/xlsx-export.js   Excel 构造(UMD):把数据转成 SheetJS 的二维数组/工作簿,浏览器下载由 UI 负责
js/ui.js            通用 UI:toast、确认框、弹窗、防重复点击、下载
js/page-*.js        各页面(dashboard/schedule/attendance/boxes/inspection/data)
js/app.js           路由(hash)、主题、启动
test/*.test.js      node --test 单测
```
UMD:`(function(root,f){ if(typeof module==='object'&&module.exports) module.exports=f(); else root.PMCore=f(); })(this,...)`。

## 3 数据模型(localStorage 键 `pm_toolbox_v1`,整体一个 JSON)
```
{
  version: 1,
  staff: [{id, name}],                      // 数组顺序即显示顺序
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
- 版本号 `version`:读取时若低于当前版本走 `migrate`,高于当前版本拒绝并提示。
- 抽查行内保存点位名称文本(快照),所以改点位不影响历史。
- 统计类别 kind 决定统计,班次改名/改色不影响统计;删除被引用的班次时,单元格会变为空,删除前确认并提示涉及月份和格数。
- 读取和导入时 `normalizeData` 调用 `cleanData`:清掉不存在的人员/班次、超出当月天数的日号、非法颜色;非借出状态的档案盒清空借出人和日期。

## 4 纯逻辑(core.js)要点
- `daysInMonth(ym)`、`weekday(ym,d)`、`prevMonth(ym)`、`pad` 等日期工具,不用时区相关解析。
- `countShifts(monthSchedule, staffId, shiftTypes, daysInMonth)` 返回 `{byShift:{id:天数}, work, night, rest, leave, attend, empty}`;`attend = work + night`;`night`=夜班次数。
- `attendance(...)`:自动值 + 微调 = 最终值,`attend` 最终值 = 最终 work + 最终 night;最终值不低于 0。微调必须有标注(`validateAdjustment`)。
- `copyMonth(data, fromYm, toYm)`:按日号复制,目标月超出的日号(如 31 日)丢弃,返回新数据与复制格数。
- 档案盒:`validateBox`、`parseBoxText`(识别制表符/逗号分隔、表头别名、状态别名)、`parseBoxRows`(Excel 读出的二维数组)、`mergeBoxes`(skip/overwrite)。
- 抽查:`buildInspectionRows(slots, points, existing)`:预填时间段×点位,并合并已有手填内容;`nightDate(now)`:0-8 点算作前一天晚上。
- 备份:`validateBackup(obj)` 返回 `{ok, errors}`;`needBackupReminder(meta, now)`。

## 5 存储(store.js)
- `createStore(storage)` 注入 storage,node 测试用假对象。读失败/JSON 损坏:不覆盖原文,返回错误并以默认数据运行(内存模式);写失败:提示并标记内存模式。
- `update(fn)` 修改后写盘并更新 `lastChangeAt`,监听者(订阅)重绘。
- 导出备份:生成 JSON 文件并写 `lastBackupAt`。导入:先 `validateBackup`,再确认,再替换。清空:二次确认后恢复默认(带演示数据选项:清空后为空数据,另提供"载入演示数据")。

## 6 页面
导航(hash 路由):首页 `#/`、排班 `#/schedule`、考勤 `#/attendance`、档案盒 `#/boxes`、抽查 `#/inspection`、数据与设置 `#/data`。
- 首页:四个卡片(R5),备份提醒条。
- 排班:月份切换、人员管理弹窗、班次管理弹窗、表格(粘性首列和表头,可横向滚动)、统计列、复制上月、导出、打印。
- 考勤:月份切换、汇总表、微调弹窗(必填标注)、导出。
- 档案盒:工具栏(搜索、状态筛选、新增、批量导入、导出),表格/卡片(手机下转卡片),编辑弹窗,导入弹窗(粘贴/文件 → 预览 → 确认)。
- 抽查:日期选择、生成/打开、表格手填、点位与时间段维护弹窗、历史列表、导出、打印。
- 数据与设置:主题、导出/导入 JSON、载入演示数据、清空、关于(SheetJS 来源)。

## 7 交互约定
- 状态:加载(页面首次渲染与导入解析时显示"加载中")、空(带引导文字)、错误(红色提示条,含原因)。
- 防重复点击:`guard(btn, fn)` 执行期间禁用按钮,完成后恢复;弹窗确认同理。
- 单元格长按 500ms 触发班次菜单,移动超过 8px 取消;`contextmenu` 事件也触发菜单。
- 用户输入一律用 `textContent` 或转义后渲染,避免注入。

## 8 打印与响应式
- `print.css` 使用 `@page { size: A4 landscape; margin: 10mm }`,隐藏导航/按钮,表格 `table-layout: fixed`、字号缩小、`tr { page-break-inside: avoid }`,表头重复(`thead { display: table-header-group }`),颜色保留(`print-color-adjust: exact`)。抽查表打印同样使用 A4 横向。
- 响应式:`<=720px` 导航变底部栏,档案盒表格变卡片,排班表保持横向滚动。

## 9 降级
- 浏览器无 localStorage:内存模式,提示"刷新会丢失,请及时导出备份"。
- 长按在鼠标环境不可用时用右键;触屏用长按。
- Excel 导出依赖 `XLSX` 全局;未加载则按钮提示错误而非静默失败。
- 浏览器真机/打印预览无法在本环境自动化验证,README 如实标注。
