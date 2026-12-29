# 方案审查：丁老板工具箱

说明：docs.cloudbase.net 是动态页，web_fetch 只拿到空壳，SDK 写法未能在线核实。下面"待核实"项，A 必须自己查到再写。

## 必改（会卡住或做错）

| # | 问题 | 改法 |
|---|---|---|
| 1 | 并行 C1/C2/C3 都要用 B 的公共组件、utils、ai.js。"公共文件改动交给 D"，但页面没这些改动就跑不起来，E 才发现 | B 的验收加硬条目：公共组件(toast/loading/空状态/错误/长按菜单/markdown 解析入口)、storage、ai.js 的 chat/stream/image 接口签名，在 B 的 design.md 里写死。C 只调用，不改 |
| 2 | Markdown 组件归 C1，但 C2（文案结果）、C3（首页收藏）也要渲染 | 把 `components/markdown` 提前到 B 做（哪怕简版），C1 只增强。或 C2/C3 明确只用纯文本 |
| 3 | `app.json`、自定义 tabBar、`app.wxss` 只有 B/D 能改。C 若要新页面/子包/全局样式会撞车 | B 先注册全部页面：工具箱 11 个子工具、文案工坊、会话抽屉等路径一次列全。C 页面内样式只写自己 wxss |
| 4 | 工具箱 11 个工具归 C3，同时还要首页和我的，45 分太满，且是最大单块 | 拆 C3a 首页+我的+设置，C3b 工具箱。内存只够 2-3 个会话：C1、C2+C3a 合并、C3b 分批 |
| 5 | 二维码生成需纯 JS 库，来源与许可要注明，体积大 | 归 C3b，写自己的 QR 编码器放 `utils/qrcode.js`，README 注明来源和许可。canvas 2d 绘制 |
| 6 | 文案工坊和对话都调 AI。ai.js 由 B 写，但流式/温度/停止写法没验证 | A 必须查并在 design.md 写明结论；B 实现；B 要写 `mock` 开关供 E 的 Node 模拟 |
| 7 | 验证盲区：真机 AI、流式、生图、保存相册、剪贴板、导入开发者工具、基础库 3.17.4 | 报告里分"已验证/模拟验证/未验证"三栏，不能写"测过" |

## 技术风险（待核实，别凭记忆写）

| 项 | 风险 | 改法 |
|---|---|---|
| 流式 | 通常是 `model.streamText({data:{model,messages}})`，返回 `textStream` 异步迭代或 `eventStream`。小程序里 `for await` 需基础库支持，Symbol.asyncIterator 可能不可用 | A 查官方文档；ai.js 封装为 onChunk 回调，失败自动降级 generateText |
| 参数 | generateText 是否接收 `temperature`、`max_tokens`，位置在顶层还是 `data` 里，会因版本不同。传错会报错或被忽略 | 用 try 带温度，报参数错再去掉重试；README 注明 |
| 停止 | SDK 多半没有 abort | 停止做成"丢弃后续 chunk + 保留已出内容"，别承诺取消服务端 |
| 生图 | 返回的是临时 URL 还是 fileID，有有效期。尺寸参数名未知 | 返回后 `wx.downloadFile` 存本地再入库，URL 会过期。尺寸字段查不到就做成提示词后缀并注明 |
| token 统计 | 多数返回有 usage，流式可能没有 | 无 usage 时按字数估算，界面标"估算" |
| 基础库 | `libVersion` 3.17.4 在新建项目里要核对是否存在 | project.config.json 写 `libVersion`，README 写开发者工具里手动选 |
| 超时 | 生图长耗时，默认请求超时 | 给生图加超时提示与重试 |
| 存储 | storage 单 key 1MB，总 10MB。会话+图片路径+用量会超 | storage 封装按会话分 key，设上限（每会话 200 条，图库 100 张），README 写明 |
| 临时图 | 图片临时路径重启后失效 | 用 `saveFile` 存永久路径 |

## 漏项

- 文案工坊"存为收藏"与首页"收藏的提示词"共用收藏结构：B 先定 `favorites` 的数据格式（type/title/content/ts）。
- 深色主题要覆盖原生导航栏、tabBar、页面背景（`page` 样式、`wx.setNavigationBarColor`）。自定义 tabBar 在每个 tab 页 `onShow` 里更新选中态。B 写进公共 behavior。
- 防重复点击、长按菜单：B 做成 behavior/工具函数，C 引用。
- 隐私：个人主体不用隐私授权也要看保存相册、剪贴板是否需 `__usePrivacyCheck__`。写进 README 排错。
- `.gitignore`、`project.private.config.json` 不要打进 zip；zip 排除 `-work` 目录与 node_modules。
- 无密钥检查：D 的静态脚本要 grep AppSecret、key、token 字样。AppID 占位用 `touristappid`，注意游客模式不能用云开发，README 要强调必须填自己的 AppID。
- 环境 ID 只在 app.js 一处出现（配置常量），别散落。

## 流程

| 项 | 问题 | 改法 |
|---|---|---|
| A→B 同会话 | 上下文会变长 | 可以，但 A 结束先写 tasks.md，B 按它走，防漂移 |
| D 与 C 同时改公共文件 | D 在 C 后，不冲突；但 D 若改 C 页面会和 F 撞 | D 只改公共文件，C 页面问题记入 E 的待修，由 F 改 |
| E 的 Node 模拟 wx | 页面逻辑要可抽出测试 | B 规定：每个页面逻辑尽量放 `pages/x/logic.js` 纯函数，WXML 只绑定。E 才测得到 |
| 工时 | C1 45 分对核心页偏紧 | 保持，但 C1 先交付流式+会话，再补 Markdown 增强 |
| 假设"不等确认" | 无风险 | 可接受 |

## 建议执行序

A → B（含 markdown 简版、公共组件、全部页面占位、接口签名）→ 并行 C1 ‖ C2+C3a，C3b 紧接着其一结束后启动 → D → E → F。同时最多 2 个会话。
