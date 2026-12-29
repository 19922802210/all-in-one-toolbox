# 任务清单：丁老板工具箱

依据：`requirements.md`（R 号）、`design.md`（§ 号）。规则：每个任务一小步、可验证；完成后把 `[ ]` 改 `[x]`；C 组只调用公共接口，不改公共文件；缺接口时写入 `进度.md` 的「待办/缺口」，由 B 补，不自己改公共文件。
项目根目录：仓库内 `丁老板工具箱-20261229/`（下文路径均相对它）；工作记录在仓库根 `dinglaoban-toolbox-work/`；进度记在 `丁老板工具箱-20261229/进度.md`；每完成一块就本地 `git commit`（中文信息，只 add 自己改的文件）。不再使用 `work_report`/handoff 流程。

## 需求对照自检表（A 已自检）

状态：✔ = 已有需求号与任务号。逐条来自 `request.md` 与 `request-addendum.md`。

### request.md

| # | 原文要求 | 需求号 | 任务号 | 状态 |
|---|---|---|---|---|
| 1 | 原生微信小程序 WXML/WXSS/JS，不用 uni-app/Taro | R1.1 | B1 | ✔ |
| 2 | spec 模式先写 requirements/design/tasks | R15 | A（本文件） | ✔ |
| 3 | 项目文件夹 + 同名 zip，README，自己上传 GitHub | R13.1/13.5 | D1, D3 | ✔ |
| 4 | 背景：环境 ID 常量、不写密钥、不付费、不部署云函数/数据库 | R1.2–1.5 | B1, D2 | ✔ |
| 5 | 严禁网关/反代/转发 token/转 OpenAI 兼容接口 | R1.3 | B5, D2 | ✔ |
| 6 | 视觉：橙色主题、双主题可切换并记住 | R10.1/10.2, R7.1 | B1, B8, C3-3 | ✔ |
| 7 | 自定义 tabBar；卡片/圆角/阴影；页面切换与按钮动效 | R10.3/10.4 | B1, B8 | ✔ |
| 8 | 图标内联 SVG/CSS，不依赖外链图片；适配屏宽与安全区 | R10.5, R10.6 | B3, B6, B8, D2 | ✔ |
| 9 | 六大模块；tab 放首页/对话/生图/工具箱/我的；文案工坊从首页进 | R2.3 | B2, C2-2, C3-1 | ✔ |
| 10 | 首页：问候+日期 | R2.1 | C3-1 | ✔ |
| 11 | 首页：额度概览卡（本地估算） | R2.2 | C3-1 | ✔ |
| 12 | 首页：功能入口宫格、最近使用、收藏提示词入口 | R2.3–2.5 | C3-1 | ✔ |
| 13 | 对话：模型选择器 4 模型、标签、场景句、切换记住 | R3.1/3.2 | B9, C1-4 | ✔ |
| 14 | 对话：多会话 新建/切换/重命名/删除、抽屉、本地保存 | R3.3 | C1-3 | ✔ |
| 15 | 对话：流式、降级、打字机、可停止 | R3.4/3.5 | B5, C1-2 | ✔ |
| 16 | 对话：Markdown（标题/列表/加粗/代码块复制/表格滚动） | R3.6 | B7, C1-2 | ✔ |
| 17 | 对话：复制/重新生成/收藏；输入框自适应；快捷 chips | R3.7/3.8 | C1-5 | ✔ |
| 18 | 对话：系统提示词预设 5 个 + 自定义保存 | R3.9 | C1-4 | ✔ |
| 19 | 对话：上下文轮数、温度滑杆 | R3.10 | B5, C1-4 | ✔ |
| 20 | 生图：模型、提示词、风格预设拼接 | R4.1/4.2 | B9, C2-1 | ✔ |
| 21 | 生图：尺寸/比例 | R4.3 | B9, C2-1 | ✔ |
| 22 | 生图：历史画廊（预览/保存相册/复用/删除）、骨架屏 | R4.4–4.7 | C2-1, C2-2 | ✔ |
| 23 | 文案工坊：≥12 模板（清单 12 项）、表单、生成、可编辑、复制、收藏 | R5.1–5.6 | C2-3, C2-4 | ✔ |
| 24 | 工具箱 11 个工具（逐个） | R6.1–6.11 | C4-1 … C4-11 | ✔ |
| 25 | 二维码：纯 JS 库并注明来源 | R6.11, R13.4 | C4-11, D1 | ✔ |
| 26 | 设置：主题、默认模型、轮数、清空历史/缓存 | R7.1–7.3 | C3-3 | ✔ |
| 27 | 设置：用量统计（按模型分开）、关于页（环境ID/版本/额度说明） | R7.4/7.5 | C3-4, C3-5 | ✔ |
| 28 | 全局：toast/loading/空状态/错误状态组件 | R9.1/9.2 | B6 | ✔ |
| 29 | 错误码+人话提示（额度/网络/基础库） | R9.3, R11 | B5 | ✔ |
| 30 | 防重复点击 | R9.4 | B3, B8 | ✔ |
| 31 | 所有列表长按菜单（复制/删除/收藏） | R9.5 | B6, C1-5, C2-2, C3-2, C3-6 | ✔ |
| 32 | app.js 里 wx.cloud.init({env, traceUser:true}) | R1.2 | B1 | ✔ |
| 33 | 生文调用 createModel('cloudbase')+generateText；查流式/温度；降级并 README 注明 | R3.4, R11 | B5, D1 | ✔ |
| 34 | 模型名只用 4 个，不用 hy3/hy4-preview | R1.6 | B9, D2 | ✔ |
| 35 | 生图 createModel({modelName, modelPath}) 按官方实现 | R4.1 | B5 | ✔ |
| 36 | project.config.json libVersion≥3.17.4，appid 占位 | R1.7 | B1 | ✔ |
| 37 | 结构 pages/components/utils/services 分层；AI 统一封装；存储统一封装；中文注释 | R13.2, R11.1, R12.1 | B1–B5 | ✔ |
| 38 | 不引入大体积第三方库，引入的 README 列明 | R13.4 | C4-11, D1 | ✔ |
| 39 | 基础自测：列出验证过与无法验证项，不假装测过 | R14 | 每组自测, E1, D1 | ✔ |
| 40 | README：功能清单、导入、AppID、基础库、体验版、体验成员、报错排查、扩展方向 | R13.5 | D1 | ✔ |
| 41 | 最后回复：功能清单、降级项及原因、项目路径 | R14.3 | D3 | ✔ |
| 42 | 本地 storage 存历史（不建云数据库） | R1.4, R12 | B4 | ✔ |
| 43 | 容量风险（会话/图库上限） | R12.2 | B4 | ✔ |
| 44 | 隐私：保存相册、剪贴板声明 | §12.6 | B8, D1 | ✔ |

### request-addendum.md

| # | 规则 | 需求号 | 任务号 | 状态 |
|---|---|---|---|---|
| a1 | 目录/zip 改名为「丁老板工具箱-20261229」 | R13.1 | D3 | ✔ |
| a2 | spec 先写、自检无误再写代码；任务拆小步可验证 | R15.1/15.2 | A、本表、每任务「验证」 | ✔ |
| a3 | 不写密钥/密码/AppSecret/真实个人数据；演示用假数据 | R1.3, R1.8 | D2（密钥 grep、假数据检查）、C2-3、C3 | ✔ |
| a4 | 不开通付费、不绑卡、不自动续费；需付费/注册停下问 | R1.5, R15.3 | 全员（流程约束）、D1 | ✔ |
| a5 | README 五项：功能清单、运行/导入、备份方法、已知问题、后续扩展 | R13.5 | D1 | ✔ |
| a6 | 自测并如实汇报；无假按钮 | R14, R9.6 | D2（规则 2/9）、E1 | ✔ |
| a7 | 界面：双主题、移动端/大屏、空/加载/错误、中文、防重复点击 | R10, R9 | B1, B6, B8 | ✔ |
| a8 | 代码注释中文；第三方库列名称/用途/许可证 | R13.2, R13.4 | 全员、D1 | ✔ |
| a9 | 新增：我的页「数据备份/恢复」 | R8 | B4（逻辑）, C3-7 | ✔ |
| a10 | 新增：大屏内容限宽居中 | R10.6 | B1, B8 | ✔ |
| a11 | 新增：静态自检查 WXML 事件绑定都有方法 | R13.6 | D2 | ✔ |
| a12 | tasks.md 开头加自检表 | R15.1 | 本表 | ✔ |

自检结论：以上 44 + 12 条均有需求号与任务号，无缺项。若 B/C 实现中发现新缺口，先补本表再动手。

---

## 文件所有权（独占）

| 组 | 独占文件/目录 | 禁止触碰 |
|---|---|---|
| B 底座 | `app.js app.json app.wxss sitemap.json project.config.json package.json .gitignore(初版)` `custom-tab-bar/**` `components/**` `utils/**`(除 qrcode.js) `services/**` `config/models.js config/tools.js config/image-options.js` 全部页面的**占位文件** `test/b-*.test.js` | 各 C 组页面的业务代码 |
| C1 AI 对话 | `pages/chat/**` `config/chat-presets.js` `test/c1-*.test.js` | 任何公共文件 |
| C2 生图+文案 | `pages/image/**` `pages/copy/**` `config/copy-templates.js` `test/c2-*.test.js` | 任何公共文件 |
| C3 首页+我的+关于 | `pages/home/** pages/mine/** pages/favorites/** pages/usage/** pages/about/** pages/settings/** pages/backup/**` `test/c3-*.test.js` | 任何公共文件 |
| C4 工具箱 | `pages/tools/**`（含 11 个子页）`utils/qrcode.js` `test/c4-*.test.js` | 任何公共文件 |
| D 整合 | `README.md` `scripts/**` `.gitignore`(终版) `package.json` 的 scripts 字段、产出 zip | C 组页面（问题记给 E/F） |
| E 独立检查 | 只读；报告写 `dinglaoban-toolbox-work/e-report.md` | 项目内任何文件 |
| F 修复 | E 报告列出的 C 组页面问题（按 E 指定文件） | 公共文件 |

同时最多 2 个会话；工作区其他项目文件不改、不提交。

---

## A 说明书（本会话）
- [x] A1 查官方文档并把结论、来源、「未核实」项写入 design.md §12（R14）
- [x] A2 只读检查本机微信开发者工具：未发现（design.md §12 末行）
- [x] A3 写 requirements.md / design.md / tasks.md（R15）

## B 底座（顺序执行；每步完成即跑 `node --test`）

- [x] **B1 项目骨架**（R1, R10, R13）：`project.config.json`（appid `touristappid`、`libVersion` 3.17.4、`setting` 开启 es6/enhance/不校验域名仅限开发者工具）、`package.json`（无依赖，scripts: test/check/pack）、`.gitignore`、`sitemap.json`、`app.json`（§3：全部页面、`"darkmode": true`（否则跟随系统取不到主题）、tabBar custom、networkTimeout、全局 usingComponents）、`app.js`（唯一 `ENV_ID` 常量、`wx.cloud.init`、`globalData:{envId, theme, version, pendingPrompt:null}`（`pendingPrompt` = `{target:'chat'|'image', text}`，首页/收藏写入，对话/生图页 onShow 读取并清空）、`setTheme`、`themeListeners`、基础库检测）、`app.wxss`（§10.4 变量、`.page/.page-inner/.card/.btn/.chip/.press` 基础类、动效关键帧）。验证：`node -e "JSON.parse(...)"` 解析 app.json/project.config.json 通过；环境 ID 全仓库仅出现 1 次。
- [x] **B2 全部页面占位**（R9.6 例外：占位页仅在 B 阶段存在）：按 §3 为每个路由生成 js/json/wxml/wxss，js 使用 `createPage`，wxml 用 §4 骨架 + `dl-empty`「开发中」；tab 页带 `tabIndex`。验证：app.json 的每个页面 4 文件齐全（脚本核对）。
- [x] **B3 纯函数基础库**（R9.4, R10, R13.3）：`utils/guard.js`、`format.js`、`token.js`、`base64.js`、`theme.js`、`icons.js`（§10.5 清单全部图标 path + `iconUri`）。验证：`test/b-utils.test.js` 通过（§13 对应行）。
- [x] **B4 存储/用量/备份**（R7, R8, R12）：`utils/storage.js`（§7.1、§7.2 全部接口与上限）、`services/usage.js`、`utils/backup.js`。验证：`test/b-storage.test.js`、`b-backup.test.js` 通过：上限、去重、往返、回滚、`removeRecent`、写返回形态。
- [x] **B5 AI 服务**（R3.4/3.5/3.10, R4.1, R11）：`services/ai-core.js`、`services/ai.js`（§8，含降级、停止、去参重试、超时、mock、用量写入）。验证：`test/b-ai.test.js`（mock+注入 wx）覆盖 §13 对应行；`grep` 确认 `wx.cloud.extend` 只出现在 `services/ai.js`。
- [x] **B6 公共组件**（R9）：`dl-icon dl-toast dl-loading dl-empty dl-error dl-menu dl-skeleton`，属性/事件与 §5 完全一致。验证：每个组件 js 的 `properties/methods/triggerEvent` 与 §5 表逐项核对（B 写进 `test/b-components.test.js`，用正则读取源文件检查）。
- [x] **B7 dl-markdown + utils/markdown.js**（R3.6）：§5.7 与 §6。验证：`test/b-markdown.test.js` 通过；组件 wxml 含代码块复制按钮与表格 `scroll-view`。
- [x] **B8 tabBar、页面混入、剪贴板**（R10.3, R9.4, §12.6）：`custom-tab-bar/**`、`utils/page.js`（§4 全部注入项）、`utils/clipboard.js`。验证：`test/b-page.test.js` 用假 `Page`/`wx` 验证 onShow 同步主题、调用 `getTabBar().setData`、`$lock` 并发只执行一次、`onLeave` 在 onUnload 被调用。
- [x] **B9 配置**（R1.6, R3.1, R4.2/4.3, R6）：`config/models.js`（§8.1）、`config/tools.js`（11 工具：id/name/path/icon/desc/keywords）、`config/image-options.js`（8 风格词 + 5 尺寸）。验证：测试断言模型 id 恰为 4 个、无 hy3/hy4-preview；`tools.js` 的 path 全在 app.json pages 中。
- [x] **B10 B 组收尾自检**：运行 `node --test`；写 `dinglaoban-toolbox-work/b-handoff.md`（公共接口一页纸：createPage 用法、组件用法示例、storage/ai 调用示例、未核实项）。验证：全部测试绿；`b-handoff.md` 存在。

## C1 AI 对话（独占 `pages/chat/**`、`config/chat-presets.js`）

- [x] **C1-1 逻辑纯函数**（R3.3, R3.8–3.10）：`pages/chat/logic.js`（会话标题由首句推导、消息追加/替换、重新生成裁剪、chips 与预设选择、`config/chat-presets.js` 的 5 预设与 ≥6 chips）+ 测试。验证：`test/c1-logic.test.js`。
- [x] **C1-2 对话主流程**（R3.4–3.6, R3.11–3.12, R9）：消息列表、`dl-markdown` 渲染、发送→`ai.stream`、打字机（80ms 节流）、停止、降级角标、错误气泡+重试、`onLeave` 停止、三态。验证：mock 流式下手工走查脚本 `test/c1-flow.test.js`（用 `createAi` 注入假 wx 驱动 logic）；wxml 绑定自检通过。
- [x] **C1-3 多会话与抽屉**（R3.3）：`pages/chat/session-drawer/`：列表、新建、切换、重命名（`wx.showModal editable`）、删除二次确认、长按菜单。验证：logic 测试覆盖 50 会话上限与删除后切换。
- [x] **C1-4 模型选择器、提示词、参数**（R3.1/3.2/3.9/3.10）：选择器弹层（标签、场景句、下线提示）、系统提示词预设与自定义（≤5、≤2000 字）、轮数与温度滑杆并写入设置。验证：设置持久化测试；已下线判断测试。
- [x] **C1-5 消息操作**（R3.7, R3.8, R9.5）：复制、重新生成、收藏、长按菜单（复制/删除/收藏；用户消息收藏为 `prompt`）、输入框自适应 1–5 行、chips、输入草稿。验证：logic 测试；所有 `bind*` 在 js 中有方法。
- [x] **C1-6 C1 收尾**：自测清单写入 `dinglaoban-toolbox-work/c1-selftest.md`（已验证/模拟验证/未验证）。

## C2 生图 + 文案工坊（独占 `pages/image/**`、`pages/copy/**`、`config/copy-templates.js`）

- [x] **C2-1 生图页逻辑**（R4.2/4.3）：`pages/image/logic.js`（风格词拼接/取消、500 字限制、尺寸预设→size 字符串、画廊项构造）+ 测试。验证：`test/c2-image-logic.test.js`。
- [x] **C2-2 生图页**（R4.4–4.8, R9）：输入区、风格 chips、尺寸选择、生成（`ai.image`+`onSlow`）、骨架屏、`ai.saveImage` 入库、画廊网格、预览、保存相册（拒绝授权引导 `openSetting`）、复用提示词、删除、长按菜单（含收藏提示词为 `image-prompt`）、`missingFile`/过期项只留复用和删除、远程图先下载再存相册并提示域名、三态、基础库不足的错误状态。验证：mock 下 logic 流程测试；超时与失败可重试。
- [x] **C2-3 文案模板与表单逻辑**（R5.1–5.3, R1.8）：`config/copy-templates.js`（12 个指定模板，字段含 label/key/type/required/placeholder 假数据示例、`buildPrompt(values)`）；`pages/copy/logic.js`（必填校验、拼提示词）。验证：`test/c2-copy.test.js`：恰含指定 12 个名称；每模板必填校验；示例无真实个人信息。
- [x] **C2-4 文案页面**（R5.4–5.6, R9）：列表页（分类/搜索）、`editor` 页（表单、生成流式、可编辑结果、复制、收藏、重新生成、草稿记忆、`pushRecent`）。验证：绑定自检；mock 生成走通。
- [x] **C2-5 C2 收尾**：`dinglaoban-toolbox-work/c2-selftest.md`。

## C3 首页 + 我的 + 关于（独占 home/mine/favorites/usage/about/settings/backup）

- [ ] **C3-1 首页**（R2）：问候/日期（`utils/format`）、额度概览卡、入口宫格（`config/tools.js` + 对话/生图/文案/我的）、最近使用（长按删除，`storage.removeRecent`）、收藏提示词入口（点击跳对话/生图并带入文本，经 `getApp().globalData.pendingPrompt` 约定：对话/生图页 onShow 读取并清空——此约定由 B 在 `app.js` 预留字段，C1/C2 实现读取）、三态。验证：logic 纯函数测试（问候时段、概览数据整形）。
- [ ] **C3-2 收藏页**（R7.6, R9.5）：类型筛选、复制、删除、长按菜单、带入对话/生图、空状态。验证：测试。
- [ ] **C3-3 设置页**（R7.1–7.3）：主题三选一（调用 `getApp().setTheme`）、默认模型、轮数、温度、清空各类数据（`storage.clear`，二次确认）。验证：测试 clear 范围；设置持久化。
- [ ] **C3-4 用量页**（R7.4）：总览 + 按模型列表，标注估算，重置按钮（二次确认）。验证：测试整形函数。
- [ ] **C3-5 关于页**（R7.5）：环境 ID（读 `globalData.envId`）、版本、基础库版本、额度说明（含四模型、来源治理、个人主体限制、模型下线日期）、第三方库清单、隐私与数据说明。验证：页面不含硬编码环境 ID（check 规则 6）。
- [ ] **C3-6 我的页**（R7）：入口列表（设置/用量/收藏/备份/关于）、主题快捷切换；每个入口都能跳到真实页面。验证：入口路径全在 app.json。
- [ ] **C3-7 备份/恢复页**（R8）：导出（复制 JSON、写文件+`shareFileMessage`，不支持则降级提示）、导入（粘贴/选文件）、摘要确认、成功/失败结果。使用 `utils/backup`。验证：以内存 storage 做导出→清空→导入往返测试；失败不改动现有数据。
- [ ] **C3-8 C3 收尾**：`dinglaoban-toolbox-work/c3-selftest.md`。

## C4 工具箱（独占 `pages/tools/**`、`utils/qrcode.js`）

每个工具：`logic.js`（纯函数）+ 页面 + 测试；输入/输出清晰、一键复制（`$copy`）、空输入与非法输入的人话提示、进入时 `pushRecent`。

- [ ] **C4-0 工具箱首页**（R6）：宫格（读 `config/tools.js`）、搜索过滤。验证：入口路径正确。
- [ ] **C4-1 时间戳转换**（R6.1）：秒/毫秒自动识别、本地时间格式化、日期→时间戳、「现在」。测试：边界（0、负数、13 位、非法）。
- [ ] **C4-2 JSON 格式化/校验**（R6.2）：格式化（2/4 空格）、压缩、校验并给出行列。测试：合法/非法/空/大对象。
- [ ] **C4-3 字数统计**（R6.3）：各项指标；测试中英混合、emoji、空串。
- [ ] **C4-4 文本去重/排序**（R6.4）：选项组合；测试保序去重、中文排序（`localeCompare('zh')`）。
- [ ] **C4-5 大小写转换**（R6.5）：6 种；测试驼峰/下划线互转。
- [ ] **C4-6 URL 编解码**（R6.6）：非法编码捕获 `URIError` 给人话。测试。
- [ ] **C4-7 Base64**（R6.7）：用 `utils/base64`；测试中文 UTF-8 往返、非法输入。
- [ ] **C4-8 随机密码**（R6.8）：长度/字符集/至少各一类；随机源 `wx.getRandomValues`（异步回调：页面先 await 取够字节，再传给纯函数），不可用降级并标注；logic 接受字节数组以便测试。
- [ ] **C4-9 日期间隔**（R6.9）：天/周/月年差/工作日；测试闰年、跨年、反向。
- [ ] **C4-10 单位换算**（R6.10）：长度/重量/温度，双向实时；测试精度与往返。
- [ ] **C4-11 二维码**（R6.11, R13.4）：引入 `qrcode-generator@1.4.4`（MIT，Kazuhiko Arase）单文件为 `utils/qrcode.js`，文件头保留版权与许可注释并注明来源 URL；必须设 `qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8']`（默认非 UTF-8，中文乱码）并加中文测试；canvas 2d 绘制；纠错等级选择；保存相册；过长文本提示（>1000 字符）。验证：Node 下调用库对固定文本生成矩阵，断言尺寸与首行定位图案；文件头含 MIT 声明。
- [ ] **C4-12 C4 收尾**：`dinglaoban-toolbox-work/c4-selftest.md`。

## D 整合

- [ ] **D1 README**（R13.5, R14）：功能清单；导入开发者工具；填自己的 AppID（游客模式不能用云开发）；基础库选 3.17.4+；运行；上传体验版；加体验成员；数据备份方法（含「图片文件不在备份中」）；第三方库表（qrcode-generator / MIT / 二维码 / 来源）；隐私声明清单；常见报错排查（基础库、额度、隐私、downloadFile 域名、游客模式、温度参数、流式降级）；已知问题（个人主体不能正式发布 AI 问答、deepseek 2027-01-22 下线、停止不取消服务端、流式用量为估算、温度参数未核实、本机无开发者工具未做导入验证）；后续扩展方向；自测三栏表。
- [ ] **D2 静态自检脚本** `scripts/check.js`（R13.6，§14 全部 11 条）+ `test/d-check.test.js`（对坏样例报错）。验证：对当前项目运行通过；对坏样例退出码 1。
- [ ] **D3 打包** `scripts/pack.js`（R13.1）：生成仓库根下 `丁老板工具箱-20261229.zip`（`.gitignore` 已排除 `*.zip`，不提交），排除 `.git node_modules project.private.config.json *.log` 与 `dinglaoban-toolbox-work`；用 PowerShell `Compress-Archive` 或 Node 实现（不装新依赖）；验证：解压到临时目录后再跑 `check.js` 与 `node --test`，且 zip 内无排除项；`.gitignore` 终版。
- [ ] **D4 D 收尾**：最终回复草稿（功能清单、降级项、路径）写入 `dinglaoban-toolbox-work/final-reply.md`。

## E 独立检查（不改文件）
- [ ] **E1** 按本表自检表逐条在代码中找证据；运行 `node --test`、`scripts/check.js`；抽查：所有 AI 调用只在 `services/ai.js`、无密钥、无假按钮（每个可点元素都有真实方法与跳转）、三态齐全、双主题类名、tab 页 `tabIndex`；结果分「已验证 / 模拟验证 / 未验证」写 `e-report.md`，问题清单标文件与行号。

## F 修复
- [ ] **F1** 按 E 报告修复 C 组页面问题；公共文件问题交 B 负责人。修完重跑 check 与测试，更新 zip。
