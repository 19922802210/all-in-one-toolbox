# 需求 / Requirements

范围：纯本地网页（index.html），零外部依赖，断网可用，数据存 localStorage。

Scope: a purely local web page (index.html) with no external dependencies. It works offline and stores data in localStorage.

1. 作品集：卡片增删改；分类 Logo/品牌识别/海报/其他；FileReader 本地图片预览（不上传，入库前 canvas 压缩最长边 ≤1024）；按关键字和分类筛选。
   Portfolio: add, edit and delete cards; categories Logo / Brand identity / Poster / Other; local image preview with FileReader (never uploaded; compressed with a canvas to a longest side of 1024 or less before saving); filter by keyword and category.
2. 报价计算器：服务类型、交付物数量、修改次数、交付天数、加急；输出报价区间；生成英文报价文案并一键复制；单价、含修改次数、加急比例、币种可设置并保存。
   Quote calculator: service, deliverables, revision rounds, delivery days and rush; outputs a price range; generates an English quote message with one-click copy; unit prices, included revisions, rush surcharge and currency can be set and saved.
3. 英文沟通模板 8 个：接单确认、需求确认、初稿交付、修改说明、延期说明、交付完成、邀请反馈（原“催评价”，2026-12 评审改名）、婉拒接单；可编辑保存、恢复默认、一键复制；{name}、{project} 变量可填入替换。
   8 English message templates: order confirmation, brief check, first draft, revision policy, delay notice, final delivery, feedback request (renamed from "review reminder" in the Dec 2026 review) and polite decline. Each can be edited, saved, restored and copied in one click; the {name} and {project} placeholders can be filled in.
4. 订单记录：客户昵称、项目、金额、状态、截止日；逾期（未完成且截止日早于今天）高亮并在顶部提醒。
   Order log: client name, project, amount, status and due date. Overdue orders (not finished and due before today) are highlighted and listed at the top.
5. 通用：深浅主题、手机/大屏适配、空/加载/错误状态、中文界面、按钮防重复点击、数据导出/导入备份。
   General: light and dark themes, phone and large-screen layouts, empty / loading / error states, a Chinese interface, double-click protection, and backup export / import.
6. 中英双语（2026-12 新增）：界面可在中文 / English 之间切换，默认按浏览器语言；英文报价文案和模板正文不随界面语言变化；数据格式不变。
   Bilingual UI (added Dec 2026): the interface switches between Chinese and English and defaults to the browser language; the English quote message and template bodies don't change with the UI language; the data format is unchanged.

验收：报价公式写入 README；模板复制完整；图片预览不卡（压缩 + 异步加载）；英文界面无中文残留（用户数据除外）。

Acceptance: the quote formula is in the README; templates copy in full; image preview doesn't stall (compression plus async loading); the English UI shows no leftover Chinese (except user data).
