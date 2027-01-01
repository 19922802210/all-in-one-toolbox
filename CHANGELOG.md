# 变更记录

整个仓库的变更按日期记录。各子项目内部的细节见它们自己的 `进度.md`、`docs/review-2026-12.md`；开源模板另有自己的 [CHANGELOG](cloudbase-miniapp-ai-starter/CHANGELOG.md)。

> New entries (from #30 on) are bilingual, written as “中文 / English”. Older entries are in Chinese only; for an English overview of each project, see [README.en.md](README.en.md).

## 未发布

- 验收（云电脑 `bash acceptance.sh` 一条命令全过）：根目录 `acceptance.sh` 现在会自动装小程序文档测试依赖——Python 的 python-docx / openpyxl / reportlab / pypdf 按 `all-in-one-toolbox/scripts/requirements-documents.txt` 的精确版本（1.2.0 / 3.1.5 / 4.5.1 / 7.4.2）装进 `tools/acceptance/.venv`（已有可用解释器或设置 `DOCS_PYTHON` 时跳过，venv 建不了时退回 `pip --user`），云函数 `document-bridge` 的 Node 依赖按它自己的 `package-lock.json` 用 `npm ci` 装到 `tools/acceptance/cloud/node_modules` 并通过 `NODE_PATH` 提供给测试（不在简洁版仓库里放 `node_modules`）；简洁版 `all-in-one-toolbox-lite` 纳入根目录验收（`mini` / `lite` / `starter`）；`scripts/test-documents.js` 依次尝试 `DOCS_PYTHON`、`tools/acceptance/.venv`、`python3` / `python`，缺依赖时打印安装提示并明确失败；`.gitignore` 忽略 `tools/acceptance/.venv/` 与 `tools/acceptance/cloud/`；Git Bash 下用 `cygpath` 转换路径并按平台取 `NODE_PATH` 分隔符。本机实测 `bash acceptance.sh mini lite` 全部通过（精装版 393 通过 / 1 跳过 / 0 失败，简洁版 107 通过 / 0 失败）。 / Acceptance (`bash acceptance.sh` on a cloud machine now passes in one command): the root `acceptance.sh` now installs the mini-program document test dependencies itself — Python's python-docx / openpyxl / reportlab / pypdf at the exact versions in `all-in-one-toolbox/scripts/requirements-documents.txt` (1.2.0 / 3.1.5 / 4.5.1 / 7.4.2) into `tools/acceptance/.venv` (skipped when a usable interpreter exists or `DOCS_PYTHON` is set; falls back to `pip --user` if a venv can't be created), and the `document-bridge` cloud function's Node dependencies with `npm ci` from its own `package-lock.json` into `tools/acceptance/cloud/node_modules`, exposed to the tests through `NODE_PATH` (no `node_modules` inside the lite edition); the lite edition `all-in-one-toolbox-lite` is now part of the root acceptance (`mini` / `lite` / `starter`); `scripts/test-documents.js` tries `DOCS_PYTHON`, then `tools/acceptance/.venv`, then `python3` / `python`, and fails clearly with an install hint when packages are missing; `.gitignore` ignores `tools/acceptance/.venv/` and `tools/acceptance/cloud/`; under Git Bash paths are converted with `cygpath` and the `NODE_PATH` delimiter follows the platform. Locally `bash acceptance.sh mini lite` passed every step (deluxe 393 pass / 1 skipped / 0 fail, lite 107 pass / 0 fail).

- 小程序三个版本（2027-01，基于草稿 #54 分支继续）：精装版 `all-in-one-toolbox/` 全面中英双语（`locales/zh|en` 分区字典 + `utils/page.js` 页面工厂注入 `t`/`lang`，跟随系统 / 中文 / English，设置与「我的」可切换；8 个隐藏旧工具页保留中文）并补齐：对话内生图（画图模式，结果作为助手消息可保存相册/重新生成）、拍照识字 `pages/ocr`、拍照翻译 `pages/translate`（`services/vision.js`，多模态模型 `hy4-flash`，图片仅本次请求发送）、助手图片点开预览并保存相册、点选文件前先弹窗说明 `chooseMessageFile` 只读不转发、删会话/消息清理 `chatimg_*` 临时图片、工具/模板/模型名走 `i18n.localized`；新增简洁版 `all-in-one-toolbox-lite/`（只要对话 + 生图，支持照片/图片与 Excel/Word/PDF 经云函数互发，生图从对话框调用并回发对话，同样双语与三档主题）；新增 `scripts/export-private.js` 导出私有精装版（只复制已公开源码，不含真实 envId/AppID）；文档补 `docs/ocr-translate.md`、`docs/private-edition.md`，更新 `docs/chat-attachments.md`、`docs/借鉴成熟项目.md`（cloudbase-agent-ui MIT 只学方法）与 README。 / Three mini-program editions (2027-01, continuing from draft #54): the deluxe `all-in-one-toolbox/` is now fully bilingual (per-section `locales/zh|en` dictionaries + the `utils/page.js` page factory injecting `t`/`lang`, follow-system / Chinese / English, switchable in Settings and Me; the 8 hidden legacy tool pages stay Chinese) and adds in-chat image generation (draw mode; result posted back as an assistant message you can save or regenerate), photo OCR (`pages/ocr`), photo translate (`pages/translate`) via `services/vision.js` with the `hy4-flash` multimodal model and per-request images, tapping an assistant image to preview and save to the album, an upfront dialog explaining that `chooseMessageFile` only reads and never forwards, cleaning `chatimg_*` temp files when deleting a session or message, and `i18n.localized` for tool/template/model names; a new lite edition `all-in-one-toolbox-lite/` (chat + image generation only, photos/images and Excel/Word/PDF via the cloud function, draw invoked from the composer and posted back, bilingual and three themes too); a new `scripts/export-private.js` to export the private deluxe edition (copies only already-public source, no real envId/AppID); and docs: new `docs/ocr-translate.md` and `docs/private-edition.md`, updated `docs/chat-attachments.md`, `docs/借鉴成熟项目.md` (cloudbase-agent-ui MIT, methods only) and READMEs.

- 文档导出：`scripts/export-document.py` 生成 PDF 时优先嵌入本机中文字体（Windows msyh/simsun/simhei、macOS PingFang、Linux Noto/wqy，可用 `EXPORT_PDF_FONT` 指定），失败才退回 CID 字体映射；PDF 往返测试改用 `pypdf` 读文字层（`requirements-documents.txt` 追加 `pypdf>=4,<8`），测试用 `sys.executable` 调 Python，`.gitignore` 忽略 `__pycache__/`、`*.pyc`。 / Document export: `scripts/export-document.py` now prefers embedding a local CJK font when exporting PDF (Windows msyh/simsun/simhei, macOS PingFang, Linux Noto/wqy; override with `EXPORT_PDF_FONT`) and falls back to CID font mapping; the PDF round-trip test reads the text layer with `pypdf` (`pypdf>=4,<8` added to `requirements-documents.txt`), tests call Python via `sys.executable`, and `.gitignore` ignores `__pycache__/` and `*.pyc`.

- 测试：两个小程序的打包测试改为在临时副本里放 config.js 和 project.private.config.json，不再往真实项目目录写文件；原来开源模板的单测并行运行时，「演示模式」测试会读到这个临时 config.js 而失败（几乎每次都失败），测试中断还可能把示例文件留在使用者的项目里。`pack()` 增加可选的源目录参数，命令行用法不变。 / Tests: the pack tests in both mini programs now put config.js and project.private.config.json in a temporary copy instead of the real project folder. Before, the starter's demo-mode test read that temporary config.js when files ran in parallel and failed almost every time, and an interrupted run could leave sample files in the user's project. `pack()` takes an optional source folder; the command line is unchanged.

- 迁移：物业办公工具台（`商场物业办公工具台-20261229/` 和 `docs/screenshots/office-*.jpg`）已迁至私有仓库，本仓库不再包含；README 项目地图和验收清单只留一行说明，一键验收（`tools/acceptance/`、`acceptance.sh` 示例）去掉 `office`，截图说明和第三方代码表随之更新；网页项目从 5 个变为 4 个。 / Moved: the Property Office Toolbox (`商场物业办公工具台-20261229/` and `docs/screenshots/office-*.jpg`) now lives in a private repository and is no longer part of this one; the README project map and the acceptance checklist keep a one-line note, the one-click acceptance drops `office`, and the screenshot notes and third-party table are updated; the web projects go from 5 to 4.

- Xiaoding Studio 网站已迁至私有仓库：本仓库删除该站文件夹、8 张截图和一键验收里的该站配置，README、验收清单、截图说明、脱敏复查只保留一句说明；网页项目从 6 个变为 5 个。 / The Xiaoding Studio website moved to a private repository: its folder, 8 screenshots and acceptance entries are removed here, and the READMEs, acceptance checklist, screenshot notes and redaction review keep a one-line note; web projects go from 6 to 5.

- 验收（Muse 云电脑反馈）：找不到 Chromium 时自动下载无头 Chromium，不再跳过；办公工具台、接单工具的冒烟测试把固定等待改为等完成信号（路由 hashchange、导入完成、图片压缩完成），慢机器和 America/Los_Angeles 时区下稳定通过。 / Acceptance (Muse feedback): Chromium is downloaded automatically when missing; office and freelance smoke tests wait for completion signals instead of fixed sleeps, so they pass on slow machines and in the America/Los_Angeles timezone.

- 验收：锁定 jsdom 26.1.0 / playwright-core 1.66.1，`acceptance.sh` 自动安装并优先使用，不再依赖外部 NODE_PATH 的版本；Chromium 优先无头 shell 并关闭 crashpad，启动失败标为跳过；报告开头写明 Node、jsdom、playwright-core 版本。 / Acceptance: pinned jsdom and playwright-core, auto-installed and preferred over external NODE_PATH; robust Chromium launch with skip-on-failure; versions printed in the report.

- 安全：自用版小程序的云开发环境 ID 移出代码，改为本机 `config.js`（已忽略、不打包），仓库只放占位 `config.example.js`；未配置时 AI 功能给出明确提示；check.js 规则 6 防止再写死。公开前复查结果见 docs/脱敏复查-2026-12.md。 / Security: the env ID moved out of the code into a local, ignored `config.js`; only a placeholder example is committed; clear message when unconfigured; rule 6 prevents regressions. See the redaction report for the pre-publication scan.

- Xiaoding Studio 主题改为三档（跟随系统 / 浅色 / 深色，默认跟随系统，本地记忆），6 个网页项目主题行为一致；一键验收新增主题三档的浏览器检查（电脑与手机）和 `--install` 选项。 / Studio theme is now three-way (system / light / dark, defaults to system, remembered locally), matching the other 5 web tools; acceptance adds a browser check of the three-way theme (desktop and mobile) and an `--install` option.

- 展示名中性化：仓库总览「工具箱中枢 / Toolbox Hub」，小程序与网页工具集「综合工具箱 / All-in-One Toolbox」，办公台「物业办公工具台 / Property Office Toolbox」；README、界面标题、文档、截图说明同步，截图重新生成；仓库 slug 与文件夹名待确认后再改。 / Neutral display names: Toolbox Hub, All-in-One Toolbox, Property Office Toolbox; READMEs, UI titles, docs and screenshots updated; repo slug and folder names await confirmation.

- 收尾终版（#38）：#35、#36 已合并，项目地图、验收清单、截图说明更新为最终状态；根 README.en 链接到办公工具台和综合工具箱（网页版）的英文 README；已合并的 35 个远程分支已删除，不留半成品分支。 / Final wrap-up (#38): #35 and #36 merged; project map, checklist and screenshot notes updated to the final state; root README.en links the Office Toolbox and All-in-One Toolbox (Web) English READMEs; the 35 merged remote branches were deleted, leaving no half-finished branches.

- 新增 24 张英文界面截图（`-en` 后缀），README.en.md 画廊改用英文截图。 / Added 24 English UI screenshots (`-en` suffix); the README.en.md gallery now uses them.

### 中英双语界面 / Chinese & English interface
- AI 订阅与额度看板（#32）：界面可在中文 / English 间切换，默认按浏览器语言，首屏不闪烁；字典 `i18n.js`，英文演示数据，新增双语单测与冒烟断言；README.en.md，需求 / 设计 / 任务改为中英对照。 / AI Subscriptions & Quotas (#32): the interface switches between Chinese and English, defaults to the browser language and doesn't flash on load; `i18n.js` dictionary, English demo data, new bilingual unit tests and smoke assertions; README.en.md, and requirements / design / tasks now Chinese and English side by side.
- 域名与云资源台账看板（#33）：同上；另外修正英文窄屏的搜索框占位文字、日期断行和汇总表列宽，以及桌面端提示条对齐。 / Domain & Cloud Ledger (#33): the same; also fixes the English search placeholder, date wrapping and the summary column width on narrow screens, and aligns the desktop banner.
- 接单作品集与报价工具（#34）：同上；分类和订单状态只在显示时翻译，存储的数据格式不变；修正窄屏报价明细断行。 / Freelance Portfolio & Quote Kit (#34): the same; categories and order statuses are translated only for display, so the stored data format is unchanged; fixes line breaks in the quote breakdown on narrow screens.
- 综合工具箱（网页版）（#35）：中英双语界面与 README.en.md。 / All-in-One Toolbox (Web) (#35): Chinese & English interface and README.en.md.
- 物业办公工具台（#36）：中英双语界面与 README.en.md；旧的中文班次、状态、点位在英文界面里按内置词表显示，姓名原样。 / Property Office Toolbox (#36): Chinese & English interface and README.en.md; older Chinese shift, status and checkpoint names are shown through a built-in glossary in the English interface, and people's names stay as entered.

### 开源模板 / Open-source template
- 第三轮（#31）：补齐社区标配文件；JSON、Base64、时间戳、大小写、字数、去重排序、二维码与自用版对齐；写入画廊失败后清理本机图片文件（R17）；备份恢复后演示图照常显示（R18）。 / Round three (#31): community files completed; JSON, Base64, timestamp, letter case, character count, dedupe / sort and QR code aligned with the personal edition; local image files are cleaned up when saving to the gallery fails (R17); demo images still show after restoring a backup (R18).

### 文档 / Docs
- `docs/screenshots/` 补齐 6 个网页项目的截图（桌面 / 手机 × 浅色 / 深色，共 24 张 JPEG，约 1.4MB），根 README 加截图画廊，项目地图状态更新到 #29（#30）。截图都是中文界面。 / Screenshots for the 6 web projects in `docs/screenshots/` (desktop / mobile × light / dark, 24 JPEGs, about 1.4MB), a screenshot gallery in the root README, and the project map updated to #29 (#30). All screenshots show the Chinese interface.
- 收尾文档：新增根目录 README.en.md、Studio 网站与自用版小程序的 README.en.md、[docs/验收清单-2026-12.md](docs/验收清单-2026-12.md)；项目地图状态更新到 #36；自用版小程序 README 写明界面仅中文。 / Wrap-up docs: new root README.en.md, README.en.md for the Studio website and the personal-edition mini program, and [docs/验收清单-2026-12.md](docs/验收清单-2026-12.md) (acceptance checklist); project map status updated to #36; the personal-edition README now states that its interface is Chinese only.

### 安全
- 脱敏复查报告第一版（#19）写出了真实云环境 ID、小程序原始 ID 和个人邮箱，已改为掩码，复查命令改为运行时读取，不再含真实片段。`toolbox-hub-work/request*.md` 里的环境 ID 和原始 ID 也已掩码。当前文件中只剩 `all-in-one-toolbox/app.js` 一处运行所需的环境 ID。这些值仍在 git 历史中，按要求未改写历史，公开前的处理见 [docs/脱敏复查-2026-12.md](docs/脱敏复查-2026-12.md) 第 3 节。

### 文档
- 根 README 改为项目地图：每个子项目的入口、运行方法、测试命令、状态，第三方代码清单，截图位。
- 新增 [docs/脱敏复查-2026-12.md](docs/脱敏复查-2026-12.md)：全分支、全历史的密钥 / 环境 ID / 原始 ID / 邮箱 / 手机号搜索结果与处理建议。
- 小程序需求文档 `requirements.md` 不再重复写真实环境 ID，改为引用 `app.js` 的常量。


## 2026-12-30

### 评审修复（独立语义评审，每个项目都有 `docs/review-2026-12.md`）
- **Xiaoding Studio 网站**（#11）：42 个问题。CSP 收紧并去掉 `unsafe-inline`；脚本失败时内容仍可见；首屏语言不闪烁；弹窗焦点；对比度达标；SEO 地址与 Cloudflare Pages 路由一致；去掉失实或暗示客户数据的文案。补测 Lighthouse：性能 / 无障碍 / 最佳实践 100，SEO 83（占位符所致，替换后 100）。
- **物业办公工具台**（#12）：33 个问题。CSV / xlsx 导入保留编号前导 0；导入与清空写盘失败回滚；备份深层校验；触屏长按误切班次；凌晨抽查归属前一晚；Excel 公式注入防护；深色主题打印白底。
- **综合工具箱小程序**（#13）：流式请求不再降级重发（避免重复计费）；生图超时防误重试并接收晚到结果；画廊写入失败仍显示图片；30 秒空闲超时；备份逐条校验与回滚核对；JSON 大数保留；时间戳识别微秒 / 纳秒。
- **开源模板**（#14）：同上几类问题独立修复；envId 格式错误或 `config.js` 加载失败时进入演示模式；语言切换后导航栏标题正确刷新；打包排除开发文件。
- **AI 订阅与额度看板**（#15）：读取数据逐条校验并拦截 `javascript:` 链接；多标签页同步；金额按分累加；价格排序按币种分组；跨午夜刷新倒计时；防重复点击在重渲染后仍有效。

### 新项目（任务 3–7）
- Xiaoding Studio 网站新版（#6）、AI 订阅与额度看板（#7）、接单作品集与报价工具（#8）、综合工具箱（网页版）（#9）、域名与云资源台账看板（#10）。

### 任务 1 开源版与任务 2
- 小程序开源模板 `cloudbase-miniapp-ai-starter`（#4）：脱敏、演示模式、中英双语、MIT 许可证、CI。
- 物业办公工具台（#5）。

## 2026-12-29

- 上传任务 1 半成品：说明书与底座（#1）。
- 完成任务 1 微信小程序（#2）。
- 文件夹与对外名称由旧名改为「综合工具箱」（#3）。
