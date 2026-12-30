# 需求文档：综合工具箱（微信小程序）

来源：`dinglaoban-toolbox-work/request.md`（原始需求，以它为准）+ `request-addendum.md`（补充规则）。
术语：「系统」= 小程序；「AI 服务」= `services/ai.js`；「公共件」= B 组产出的公共组件/工具/存储。

## 0. 已核实的外部事实（影响需求，来源见 design.md §12）

| 事实 | 结论 |
|---|---|
| 赠送 Token 覆盖的模型 | 仅 hy4-flash、hy4、deepseek-v4.1-flash、deepseek-v4.1-flash-1017 |
| 额度来源治理（2026-12-24 起） | 只认小程序基础库、小程序调云函数/云托管、云开发控制台 |
| 基础库下限 | 生文 3.15.1；生图 3.17.4 |
| 模型下线 | deepseek-v4.1-flash 与 -1017 于 2027-01-22 00:00(UTC+8) 下线，官方替代 deepseek-v4.1-flash-1214（不在赠送清单，未核实是否扣赠送额度） |
| 个人主体 | 官方文档：「深度合成-AI 问答」服务类目个人主体不可用，仅适合体验版自用，不能正式发布 |
| 隐私接口 | wx.setClipboardData / getClipboardData、wx.saveImageToPhotosAlbum 属于隐私接口，需在隐私保护指引中声明 |

## R1 项目约束与合规
用户故事：作为使用者，我要一个只在小程序内正常调用 AI、不泄露密钥、不产生费用的工具箱。

验收（EARS）：
1. 系统 SHALL 使用原生 WXML/WXSS/JS，不使用 uni-app/Taro。
2. 系统 SHALL 在 `app.js` 中以唯一常量定义环境 ID（具体值只写在 `app.js` 的 `ENV_ID` 常量里，文档不重复）并调用 `wx.cloud.init({ env, traceUser: true })`；环境 ID SHALL NOT 在其他源文件中出现（About 页通过 `getApp().globalData.envId` 读取）。
3. 系统 SHALL NOT 包含 API Key、AppSecret、密码、access token 或任何真实个人数据；仓库中 SHALL NOT 存在 API 网关、反代、token 转发或 OpenAI 兼容转发代码。
4. 系统 SHALL NOT 部署云函数、SHALL NOT 创建云数据库；历史数据只存本地 storage 与本地文件。
5. 系统 SHALL NOT 引导开通付费服务、绑卡或自动续费；任何需要付费或注册新账号的步骤，开发者 SHALL 停下来询问用户。
6. 模型名 SHALL 只使用 hy4-flash、hy4、deepseek-v4.1-flash、deepseek-v4.1-flash-1017，SHALL NOT 使用 hy3、hy4-preview。
7. `project.config.json` SHALL 设置 `libVersion` ≥ 3.17.4，不写死 `appid`（2026-12 改：写死 `touristappid` 会让导入时改不了 AppID），由使用者在导入弹窗或 `scripts/set-appid.js` 填写；README SHALL 强调游客模式不能用云开发，必须填自己的 AppID。
8. 演示/示例/占位数据 SHALL 全部使用假数据（张三、李四、示例公司）。

## R2 首页
用户故事：作为用户，我打开首页就能看到问候、额度概览和常用入口。

1. WHEN 首页显示 THEN 系统 SHALL 显示按时段变化的问候语（早上/中午/下午/晚上）与今日日期（含星期）。
2. 系统 SHALL 显示额度概览卡：本地估算已用 Token、生图张数、调用次数，并标注「本地估算，以云开发控制台为准」。
3. 系统 SHALL 以宫格展示功能入口：AI 对话、AI 生图、文案工坊、工具箱（及 11 个工具直达）、我的；每个入口点击后 SHALL 跳转到真实页面。
4. WHEN 存在使用记录 THEN 系统 SHALL 显示「最近使用」（最多 6 条，去重，按时间倒序）；WHEN 无记录 THEN 显示空状态。
5. WHEN 存在收藏的提示词 THEN 系统 SHALL 显示收藏快捷入口，点击后带入对话或生图输入框；WHEN 无收藏 THEN 显示空状态并说明如何收藏。

## R3 AI 对话
用户故事：作为用户，我要像聊天一样使用大模型，可多会话、可流式、可复制重试。

1. 系统 SHALL 提供模型选择器，含 4 个模型；hy4-flash 默认并标注「快」，hy4 标注「强」；每个模型显示一句适用场景。WHEN 切换模型 THEN 立即对下一次请求生效并持久化。
2. WHEN 当前时间 ≥ 模型的 `retireAt` THEN 选择器 SHALL 把该模型置灰不可选、不可发送（官方：到期后旧模型自动转 1214 并按其计费，1214 不在赠送清单）；settings/会话里存的旧值 SHALL 在发请求前换成 `hy4-flash` 并提示，`services/ai.js` SHALL 拦截；SHALL NOT 使用 1214。WHEN 距下线 ≤ 30 天 THEN 显示「即将下线」提示。
3. 系统 SHALL 支持会话：新建、切换、重命名、删除（删除前二次确认），会话列表以抽屉展示；数据存本地，重启不丢。每会话最多 200 条消息，超出时 SHALL 丢弃最旧消息并 toast 提示。
4. WHEN 用户发送消息 THEN 系统 SHALL 优先走流式（`streamText`），以打字机效果逐步显示；WHEN 流式接口缺失或迭代器不可用 THEN 系统 SHALL 自动降级为 `generateText` 整段返回，并在界面角标「已降级整段」；超时、额度、审核、认证等错误 SHALL NOT 降级重发（避免重复扣费）。
5. WHILE 正在生成 THEN 系统 SHALL 显示「停止」按钮；WHEN 点击停止 THEN 系统 SHALL 丢弃后续内容并保留已生成部分（不承诺取消服务端计算）。
6. 系统 SHALL 渲染 Markdown：标题、有序/无序列表、加粗、斜体、行内代码、代码块（等宽字体 + 「复制代码」按钮）、表格（横向滚动）、引用、链接文本、分隔线。
7. 每条助手回复 SHALL 提供：复制、重新生成、收藏；长按消息 SHALL 弹出菜单（复制/删除/收藏）。
8. 输入框 SHALL 多行自适应高度（1–5 行）；SHALL 提供快捷提问 chips（写周报、改通知、翻译、起标题等 ≥ 6 个）。
9. 系统 SHALL 提供系统提示词预设：通用助手、办公文案、安全检查、翻译官、代码助手；SHALL 允许自定义并保存（≤ 5 个自定义，每个 ≤ 2000 字）。
10. 系统 SHALL 支持「上下文轮数」设置（1–20，默认 6）：请求只带最近 N 轮；SHALL 支持温度滑杆（0–1，默认 0.7），温度被服务端拒绝时 SHALL 自动去掉温度重试且 README 说明。
11. WHILE 正在生成 WHEN 用户切换 tab THEN 系统 SHALL 继续生成；WHEN 小程序进后台（`wx.onAppHide`）或对话页被卸载 THEN 系统 SHALL 停止消费流并保存已生成内容。
12. WHEN 发送内容为空或正在生成 THEN 系统 SHALL 忽略发送（防重复）。

## R4 AI 生图
1. 系统 SHALL 使用模型 hy-image-v3.5-preview，通过 `createModel({modelName, modelPath, extractPath})` 调用（见 design.md §12）。
2. 系统 SHALL 提供提示词输入（≤ 500 字，显示计数）与风格预设（写实/插画/海报/国风/赛博朋克/水彩/3D 渲染/像素风）；点击风格 SHALL 把风格词拼接到提示词末尾，再次点击 SHALL 取消。
3. 系统 SHALL 提供尺寸/比例选择：1:1 1024x1024、3:4 960x1280、4:3 1280x960、9:16 720x1280、16:9 1280x720，通过官方 `size` 参数（`${宽}x${高}`）传递。
4. WHILE 生成中 THEN 系统 SHALL 显示骨架屏动画并禁用生成按钮；SHALL 在 90 秒时提示「耗时较长」，在 150 秒超时后显示错误状态与「重试」按钮。
5. WHEN 生成成功 THEN 系统 SHALL 先把结果图下载并 `wx.saveFile` 到永久路径再入库（URL 仅 12 小时有效）；WHEN 下载失败（如 downloadFile 域名未配置）THEN 系统 SHALL 保留远程 URL 并标注「12 小时内有效」。
6. WHEN 画廊项文件缺失（导入备份后的 `missingFile`）或远程链接过期 THEN 显示占位图，只保留「复用提示词」和「删除」；远程图保存相册前 SHALL 先下载，域名不合法时提示要添加的 downloadFile 域名。画廊长按 SHALL 可把提示词收藏为 `image-prompt`；对话里用户消息长按 SHALL 可收藏为 `prompt`。画廊 SHALL 保存图片路径、提示词、尺寸、时间，上限 100 张（超出删最旧并删文件）；点击 SHALL 预览（`wx.previewImage`）；SHALL 支持保存相册、复用提示词、删除（二次确认）、长按菜单。
7. WHEN 保存相册被用户拒绝授权 THEN 系统 SHALL 引导打开设置页（`wx.openSetting`）。
8. 基础库低于 3.17.4 时 SHALL 显示「请升级微信/基础库」错误状态，不崩溃。

## R5 文案工坊
1. 系统 SHALL 提供 ≥ 12 个模板：工作周报、通知公告、安全检查报告、排班说明、会议纪要、请假条、工作总结、朋友圈文案、商品标题、短视频脚本、中英翻译、文章润色。
2. 每个模板 SHALL 有填空式表单（字段类型：单行、多行、单选；含必填标记与占位示例，示例为假数据）。
3. WHEN 必填项未填 THEN 系统 SHALL 阻止生成并定位提示到该字段。
4. WHEN 点击生成 THEN 系统 SHALL 调用 AI 服务（流式优先），结果显示在可编辑文本框；SHALL 提供一键复制、存为收藏、重新生成。
5. WHEN 存为收藏 THEN 系统 SHALL 以统一收藏结构（type='copy'）保存，首页与收藏页可见。
6. 系统 SHALL 记住每个模板上次的填写内容（本地）。

## R6 工具箱（纯本地，不调 AI）
系统 SHALL 提供 11 个独立子页，每页输入/输出清晰、结果一键复制、空输入给出提示、非法输入给出人话错误：
1. 时间戳转换（秒/毫秒 ↔ 日期时间，含「现在」按钮）。
2. JSON 格式化/压缩/校验（错误显示行列位置）。
3. 字数统计（字符、不含空格、中文字、英文词、行数、段落数）。
4. 文本去重/排序（去重、正/倒序、去空行、trim、保留首次出现顺序）。
5. 大小写转换（大写、小写、首字母大写、驼峰、下划线、短横线）。
6. URL 编解码（encodeURIComponent/decodeURIComponent，含整串模式）。
7. Base64 编解码（UTF-8 安全，纯函数实现，不依赖 atob）。
8. 随机密码生成（长度 4–64，字符集可选，至少含所选每类一个；使用 `wx.getRandomValues`。~~不可用时降级 Math.random 并标注~~ 2026-12 第二轮改为：不可用或调用失败时拒绝生成并说明原因，见 `docs/review-2026-12.md` L14）。
9. 日期间隔计算（天数、周数、月/年差、工作日数）。
10. 单位换算（长度、重量、温度）。
11. 二维码生成（文本 → canvas 2d；使用 MIT 许可的 qrcode-generator 单文件库并注明来源；可保存相册）。

## R7 我的/设置
1. 系统 SHALL 提供主题切换：浅色/深色/跟随系统，立即生效并持久化。
2. 系统 SHALL 提供默认模型、上下文轮数、温度默认值设置。
3. 系统 SHALL 提供「清空历史/缓存」：分别清空对话、生图画廊（含文件）、用量、收藏；每项二次确认；SHALL NOT 误清设置。
4. 系统 SHALL 提供本地用量统计页：调用次数、估算 Token、生图张数，按模型分开；标注「估算」与有无官方 usage。
5. 系统 SHALL 提供关于页：环境 ID、版本号、基础库版本、额度说明（四个模型/生图额度、来源治理说明）、隐私与数据说明、第三方库清单。
6. 系统 SHALL 提供收藏页：按类型筛选、复制、删除、长按菜单、带入对话/生图。

## R8 数据备份/恢复
1. WHEN 点击「导出备份」THEN 系统 SHALL 生成 JSON（含版本号、导出时间、设置、会话、收藏、用量、自定义提示词、生图画廊的元数据，不含图片二进制）并提供「复制 JSON」与「写入文件后分享给文件传输助手」（`wx.shareFileMessage`）两种方式。
2. WHEN 点击「导入恢复」THEN 系统 SHALL 允许从粘贴文本或 `wx.chooseMessageFile` 选择的 .json 文件读取，校验格式与版本，展示摘要（会话数、收藏数……），二次确认后覆盖；校验失败 SHALL 不改动现有数据。
3. WHEN 导入 THEN 系统 SHALL 先自动在内存保留旧数据快照，写入失败 SHALL 回滚。
4. 备份内容 SHALL NOT 含任何密钥；README SHALL 写明备份方法与「图片文件不在备份中」。

## R9 全局组件与状态
1. 系统 SHALL 提供统一 toast、loading、空状态、错误状态、长按菜单、Markdown 组件（属性/事件见 design.md §5）。
2. 所有异步页面 SHALL 具备：加载中、空、错误（含重试）三种状态。
3. WHEN AI 调用失败 THEN 系统 SHALL 显示「错误码 + 人话提示」（额度、网络、基础库版本、内容审核、频率限制、超时等，见 design.md §8.3）。
4. 所有会触发异步操作的按钮 SHALL 防重复点击（`guard.lock`），并显示忙碌状态。
5. 所有列表（会话、消息、收藏、画廊、最近使用）SHALL 支持长按菜单（复制/删除/收藏，按适用）。
6. 界面中 SHALL NOT 存在无响应的按钮或入口：每个可点元素要么实现，要么不出现。

## R10 视觉、主题与适配
1. 系统 SHALL 采用橙色工具箱主题，浅色/深色两套色板（design.md §10），并记住选择。
2. 深色主题 SHALL 覆盖：页面背景、原生导航栏（`wx.setNavigationBarColor`）、窗口背景（`wx.setBackgroundColor`）、自定义 tabBar。
3. 系统 SHALL 使用自定义 tabBar（首页/对话/生图/工具箱/我的），选中态在每个 tab 页 onShow 更新，并适配底部安全区。
4. 系统 SHALL 采用卡片、圆角、柔和阴影；按钮按压动效；页面进入动效；骨架屏动效。
5. 图标 SHALL 使用内联 SVG（data URI）或 CSS 绘制，SHALL NOT 依赖外部图片链接。
6. WHEN 屏幕宽度 > 640px（iPad/PC）THEN 页面内容 SHALL 限宽 `max-width: 640px` 并水平居中；tabBar 同步限宽居中。
7. 界面语言 SHALL 为中文。

## R11 AI 服务封装
1. 所有 AI 调用 SHALL 经 `services/ai.js`；页面 SHALL NOT 直接访问 `wx.cloud.extend.AI`。
2. `services/ai.js` SHALL 提供 `chat`、`stream`、`image`、`saveImage` 与 `setMock`（design.md §8）；mock 开关 SHALL 使 Node 测试无需真实 wx 即可跑通。
3. 每次成功调用 SHALL 写入用量统计；无官方 usage 时按字数估算并标记 `estimated`。
4. WHEN 参数（temperature）被拒 THEN SHALL 去参重试一次。
5. 请求超时 SHALL 由客户端计时器处理（chat 60 秒、stream 首包 60 秒、image 150 秒）。

## R12 本地存储
1. 系统 SHALL 通过 `utils/storage.js` 访问 storage，页面 SHALL NOT 直接调用 `wx.setStorage*`。
2. 会话 SHALL 按会话分 key 存储；容量上限：每会话 200 条，会话 ≤ 50 个，画廊 ≤ 100 张，收藏 ≤ 300 条，最近使用 ≤ 20 条。
3. WHEN 写入失败（容量超限）THEN 系统 SHALL 返回错误并提示「存储空间不足，请清理历史」，SHALL NOT 静默丢数据。
4. 收藏 SHALL 使用统一结构 `{id,type,title,content,ts,meta}`。

## R13 工程与交付
1. 目录 SHALL 为仓库内 `综合工具箱-20261229/`；可打包为同名 zip（不提交到仓库，`.gitignore` 排除 `*.zip`）；zip SHALL 排除 `dinglaoban-toolbox-work`、`node_modules`、`project.private.config.json`、`.git`。
2. 代码结构 SHALL 分层：pages / components / utils / services / config；注释 SHALL 为中文。
3. 复杂逻辑 SHALL 放纯函数模块（无 wx 依赖），可用 Node 测试。
4. 引入第三方库 SHALL 仅限来源清晰、许可明确的库，并在 README 列出名称、用途、许可证、来源链接。
5. README SHALL 包含：功能清单、导入微信开发者工具、填 AppID、基础库版本、上传体验版、加体验成员、运行/导入方法、数据备份方法、常见报错排查（含隐私声明、downloadFile 域名、游客模式）、已知问题、后续扩展方向。
6. 静态自检脚本 SHALL 检查：app.json 所有页面文件齐全；WXML 中每个事件绑定（bind*/catch*/ 组件事件）都有对应方法；wxss/wxml 无外链图片；全仓库无密钥特征（AppSecret、secret、apikey、token、sk-、password= 等）；环境 ID 仅出现在 app.js；模型名白名单。
7. `.gitignore` SHALL 排除 `project.private.config.json`、`node_modules`、zip、`*.log`。

## R14 自测与如实汇报
1. 开发者 SHALL 对每个任务自测，并在最终报告中分三栏如实列出：已验证 / 模拟验证（Node + mock）/ 未验证（真机 AI、流式、生图、保存相册、剪贴板、导入开发者工具、基础库 3.17.4）。
2. 本机未发现微信开发者工具（只读检查，未安装、未登录），因此 WXML 渲染与真机行为 SHALL 标为未验证，SHALL NOT 声称已测。
3. 降级项及原因 SHALL 写入 README「已知问题」。

## R15 流程
1. 开发者 SHALL 先完成 requirements/design/tasks 并完成 tasks.md 开头「需求对照自检表」自检，无误后才写代码。
2. 任务 SHALL 拆小步，每步有可验证的完成标准。
3. WHEN 出现需要付费、注册新账号、登录、安装软件的步骤 THEN 开发者 SHALL 停下来询问用户。
