# CloudBase AI Starter

[English](README.en.md) | 简体中文

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![CI](https://img.shields.io/badge/CI-github%20actions-lightgrey.svg)](.github/workflows/ci.yml)

> 徽章是占位：CI 徽章在仓库发布后换成 `https://github.com/<owner>/<repo>/actions/workflows/ci.yml/badge.svg`。

**English summary.** CloudBase AI Starter is a native WeChat mini program template that calls Tencent CloudBase AI models through the built-in `wx.cloud.extend.AI` API. It has no cloud functions, no database, no build step and no secrets. It ships chat (4 text models, streaming, Markdown), image generation, 12 copywriting templates, 11 local tools, light/dark themes and a Chinese/English UI. Without a config file it runs in demo mode with built-in sample replies, so you can try every page before connecting your own CloudBase environment. See [README.en.md](README.en.md) for the full English documentation.

## 项目简介

原生微信小程序（WXML/WXSS/JS，无构建，运行时无 npm 依赖）。AI 能力只通过小程序基础库的 `wx.cloud.extend.AI` 调用云开发 AI 模型，不部署云函数、不建数据库、不含任何密钥。数据全部存在本机（storage 与本地文件）。

没有配置环境 ID 时自动进入**演示模式**：对话返回预置示例回复，生图返回本地占位图，不调用云端，不消耗额度，适合先看效果再决定要不要接入自己的环境。

> 本项目的开发环境没有微信开发者工具，导入、WXML 渲染、真机行为都没有验证过，详见文末「自测结果」。

## 功能清单

| 模块 | 内容 |
|---|---|
| 首页 | 按时段问候与日期、本地额度概览、功能宫格、最近使用（长按删除）、收藏提示词快捷入口 |
| AI 对话 | 4 个文本模型可选、流式打字机、停止、多会话（抽屉，新建/切换/重命名/删除）、Markdown 渲染（代码块可复制、表格可横滑）、复制/重新生成/收藏、长按菜单、系统提示词预设与自定义、上下文轮数与温度、快捷提问 |
| AI 生图 | hy-image-v3.5-preview、8 种风格词、5 种尺寸、骨架屏、超时重试、画廊（最多 100 张）、预览、保存相册、复用提示词 |
| 文案工坊 | 12 个模板（工作周报、通知公告、邮件草稿、活动策划、会议纪要、请假条、工作总结、朋友圈文案、商品标题、短视频脚本、中英翻译、文章润色），填空表单、流式生成、可编辑结果、复制、收藏、记住上次填写 |
| 工具箱 | 11 个纯本地工具：时间戳、JSON、字数统计、文本去重/排序、大小写、URL 编解码、Base64、随机密码、日期间隔、单位换算、二维码 |
| 演示模式 | 无需配置即可体验全部页面；顶部提示条、配置说明页、示例会话与画廊（带「示例」标记，可一键清除） |
| 中英双语界面 | 全部界面文案、页面标题、tabBar、错误提示、模板、预设、工具名称都有中文与英文两套；英文界面下发给模型的提示词也是英文。切换方法：**我的 → 语言 / Language**，选「跟随系统 / 中文 / English」，立即生效，无需重启；「跟随系统」按微信语言判断，读不到时用中文 |
| 我的 | 主题（浅色/深色/跟随系统）、界面语言、默认模型/轮数/温度、清空历史（逐项二次确认）、用量统计、收藏、数据备份/恢复、关于 |

模型：`hy4-flash`（默认，快）、`hy4`（强）、`deepseek-v4.1-flash`、`deepseek-v4.1-flash-1017`。生图：`hy-image-v3.5-preview`。

## 界面截图

截图放在 `docs/screenshots/`（目前只有占位文件 `.gitkeep`）。建议截以下 6 张，开发者工具里选 iPhone 6/7/8（375x667）并按 2 倍导出，或真机截图后统一裁成 **750x1334**：

1. `home.png`：首页
2. `chat.png`：AI 对话，含一段 Markdown 回复
3. `image.png`：AI 生图，含画廊
4. `copy.png`：文案工坊的模板表单与生成结果
5. `tools.png`：工具箱列表或某个工具
6. `settings-en.png`：设置页，界面切到 English

## 快速开始

### 第 1 步：克隆

```bash
git clone https://github.com/<owner>/cloudbase-miniapp-ai-starter.git
cd cloudbase-miniapp-ai-starter
```

`<owner>` 换成实际仓库所在账号。运行项目本身不需要 `npm install`，只有开发时跑 ESLint 才需要。

### 第 2 步：填配置

1. 复制 `config.example.js` 为 `config.js`（已被 `.gitignore` 忽略，不会提交）。
2. 填 `appid`：微信公众平台 → 开发管理 → 开发设置 → AppID(小程序ID)。
3. 填 `envId`：腾讯云 CloudBase 控制台 → 环境概览 → 环境 ID。该环境需要已开通云开发并有 AI 额度。
4. 把 `project.config.json` 里的 `appid`（占位 `your-appid-here`）也改成自己的 AppID。

不创建 `config.js`，或 `envId` 仍是占位符，就是演示模式，可以跳过这一步先体验。

### 第 3 步：导入微信开发者工具

1. 安装并登录[微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)。
2. 导入项目，目录选本仓库根目录（里面有 `app.json`）。
3. **AppID 必须填自己的小程序 AppID，不能用游客模式**：游客模式（`touristappid`）不能使用云开发，AI 调用会失败。
4. 「详情 → 本地设置 → 调试基础库」选 **3.17.4 或更高**（文本对话最低 3.15.1，生图最低 3.17.4）。
5. 编译运行。「我的 → 关于」和配置说明页能看到当前模式。

### 第 4 步：上传体验版

1. 开发者工具右上角「上传」，填版本号和备注。
2. 登录[小程序后台](https://mp.weixin.qq.com/)，「管理 → 版本管理」，在开发版本里把刚上传的版本「选为体验版」。
3. 「管理 → 成员管理 → 体验成员」添加微信号，被添加的人用体验版二维码打开。
4. 个人主体的小程序只能走体验版自用，见「已知问题」。

## 成长计划报名与领取

云开发为小程序提供 AI 额度赠送活动（成长计划）。本 README 记录的内容来自开发时的资料，**具体入口名称、页面路径与活动细则未核实，以腾讯云官方页面为准**。

- 入口：登录腾讯云 CloudBase 控制台，在活动或「小程序成长计划」相关页面报名并关联自己的小程序（入口名称未核实）。
- 额度内容：10 亿 Token 与 10 万张生图（以官方页面为准）。
- 限制：**一个小程序只能参加一次**。报名前确认关联的是准备长期使用的那个小程序。
- 领取后在云开发控制台查看余额，首页的数字只是本地估算。

### 额度来源规则提醒

赠送额度只认下面三类调用来源：

1. 小程序基础库直接调用（本项目走这一种）。
2. 小程序调用的云函数或云托管。
3. 云开发控制台。

第三方 API 调用（例如从自己的服务器或其他客户端直接请求）扣的是套餐资源点，**需要开通套餐抵扣**，不会消耗赠送额度。

## 配置说明

| 位置 | 字段 | 说明 |
|---|---|---|
| `config.js`（由 `config.example.js` 复制） | `appid` | 小程序 AppID，可选，用于关于页展示 |
| `config.js` | `envId` | 云开发环境 ID。空值或占位符（`your-xxx`、`<xxx>`）即演示模式 |
| `project.config.json` | `appid` | 开发者工具读取，占位 `your-appid-here`，导入时改成自己的 |
| `project.config.json` | `libVersion` | 调试基础库，3.17.4 |
| `app.json` | `darkmode` | 已设为 true，「跟随系统」主题才有效 |
| 我的 → 语言 | 界面语言 | 跟随系统 / 中文 / English |

配置统一由 `utils/config.js` 读取，源码里没有其他地方硬编码环境 ID。

## 模型清单

| 模型 | 类型 | 说明 | 备注 |
|---|---|---|---|
| `hy4-flash` | 文本 | 默认，响应快 | |
| `hy4` | 文本 | 能力更强 | |
| `deepseek-v4.1-flash` | 文本 | | 2027-01-22 下线，到期自动换回 `hy4-flash` |
| `deepseek-v4.1-flash-1017` | 文本 | | 同上 |
| `hy-image-v3.5-preview` | 生图 | 8 种风格词、5 种尺寸 | 基础库 3.17.4+ |

## 两种模式与判断方法

| | 演示模式 | 真实模式 |
|---|---|---|
| 触发条件 | 没有 `config.js`，或 `envId` 为空/占位符 | `config.js` 里有真实 `envId` |
| 对话 | 预置示例回复（按提问语言选择），打字机分块输出 | 调用云开发 AI |
| 生图 | 本地占位图，带「示例」角标 | 调用生图模型 |
| 额度 | 不消耗 | 消耗赠送额度 |
| 界面标志 | 各页顶部有提示条 | 无提示条 |

判断方法：看页面顶部有没有演示提示条；或「我的 → 关于」里环境 ID 一栏是否显示「未配置」；或打开「配置说明」页看「当前模式」。

## 常见问题 FAQ

**1. 模型下拉是空的怎么办？**
先确认不是演示模式以外的异常：当前版本的模型列表写在 `config/models.js`，不依赖云端。如果下拉为空，多半是页面没编译成功，清缓存重新编译；仍为空请带上控制台报错提 Issue。

**2. 调用失败，错误码怎么看？**
页面会显示错误码和提示。常见：422 内容审核未通过，换一种说法；429 请求过于频繁，稍等再试；超时（对话 60 秒、生图 150 秒）点重试；提示额度不足见第 5 条。其余见下面「常见报错排查」。

**3. 基础库需要多少版本？**
文本对话最低 3.15.1，生图最低 3.17.4。开发者工具里调高调试基础库，真机升级微信。

**4. 生图点了没反应？**
先看基础库是否 3.17.4+，页面会提示「请升级微信/基础库」。演示模式下返回的是本地占位图，不是 AI 结果。真实模式下检查环境是否有生图额度；保存相册失败多半是 downloadFile 合法域名没配置或拒绝了相册授权。

**5. 额度扣的是哪一笔？**
赠送额度只认小程序基础库、小程序调用的云函数/云托管、云开发控制台三类来源。本项目走小程序基础库，属于第一类。第三方 API 调用扣的是套餐资源点，需要开套餐抵扣。首页数字是本地估算，以云开发控制台为准。

**6. 能不能商用？**
代码是 MIT 许可，可以商用、修改和再分发，保留版权声明即可。但个人主体的小程序没有「深度合成 - AI 问答」服务类目，不能提交审核上线；企业主体上线前需要自行确认类目、备案和内容安全要求。AI 额度与活动规则以腾讯云官方为准。

**7. 能不能换环境？**
可以。改 `config.js` 里的 `envId`（必要时同时改 `appid` 与 `project.config.json`），重新编译。环境必须属于该小程序所关联的账号并已开通云开发。本地数据不跟着环境走。

**8. 演示模式怎么关？**
复制 `config.example.js` 为 `config.js` 并填入真实 `envId`，重新编译，顶部提示条消失即成功。演示模式预置的示例会话和图片可在配置说明页「清除演示数据」，只删带示例标记的数据，不动你自己的内容。

**9. 怎么切换英文界面？**
「我的 → 语言 / Language」选 English，立即生效。已经显示在页面上的一次性结果（例如工具算出的结果行、已生成的回复）不会重译，下次操作时用新语言。

**10. 提示「游客模式不能用云开发」？**
`touristappid` 不支持云开发。换成自己的 AppID。

## 常见报错排查

| 现象 | 原因与处理 |
|---|---|
| 提示基础库过低、生图页显示「请升级微信/基础库」 | 文本需要基础库 3.15.1+，生图需要 3.17.4+。升级微信，开发者工具里调高调试基础库 |
| AI 调用一直失败、提示云开发未初始化或环境不可用 | 用了游客模式或没开通云开发。换成自己的 AppID，并确认 `config.js` 的 `envId` 属于该小程序 |
| 提示额度不足 | 额度只认小程序基础库、小程序调云函数/云托管、云开发控制台三种来源（2026-12-24 起）。去云开发控制台查额度；首页的数字是本地估算，仅供参考 |
| 提示内容审核未通过（422） | 换一种说法，去掉敏感内容 |
| 提示请求过于频繁（429） | 稍等再试，生图同时只能有限并发 |
| 提示超时 | 对话 60 秒无响应、生图 150 秒无结果会判超时，点重试。小程序侧的超时上限没有官方说明（**未核实**） |
| 保存相册、复制、导入文件报 `privacy` 相关错误 | 没在隐私保护指引里声明对应接口，按下面的隐私清单补充并重新提交体验版 |
| 保存相册没反应或提示无权限 | 之前拒绝过授权，页面会引导打开设置页，打开「保存到相册」权限 |
| 生图成功但保存相册失败、图片显示「12 小时内有效」 | 远程图片 URL 只有 12 小时有效；下载失败多半是 downloadFile 合法域名没配置。页面提示的域名需要加到小程序后台「开发管理 → 开发设置 → 服务器域名 → downloadFile 合法域名」（图片域名**未核实**，以实际提示为准） |
| 回复显示「已降级整段」 | 当前基础库没有流式接口或迭代器不可用，自动改为整段返回，内容不受影响，只是没有打字机效果 |
| 调节温度后报参数错误 | 小程序基础库是否接受所有模型的 `temperature` **未核实**。应用在温度被拒时会自动去掉温度重试一次；仍失败请把温度设置恢复默认 |
| 选了 deepseek 模型被换成 hy4-flash | 这两个模型 2027-01-22 下线，到期后自动换回 `hy4-flash` 并提示 |
| 开发者工具导入报 `theme.json` 相关错误 | 项目没有 `theme.json`，见下面「深色模式配置」 |

### 深色模式配置

`app.json` 里设了 `"darkmode": true`，这样 `wx.getAppBaseInfo().theme` 才会返回系统主题，「跟随系统」才有效。按[官方文档](https://developers.weixin.qq.com/miniprogram/dev/framework/ability/darkmode.html)，`theme.json` 与 `themeLocation` 只用来让 `app.json`/页面 json 里的颜色用 `@变量` 随主题切换，不是 `darkmode` 的前置条件，所以本项目没有提供。导航栏、窗口背景和 tabBar 的深色由代码里的 `wx.setNavigationBarColor`、`wx.setBackgroundColor` 和自定义 tabBar 处理。这一结论来自文档，没有在开发者工具里实测。

## 数据备份

在「我的 → 数据备份」：

- **导出**：生成 JSON（版本号、导出时间、设置、会话、收藏、用量、自定义提示词、生图画廊的元数据）。可以「复制 JSON」自己保存，也可以写成文件后「分享到文件传输助手」。
- **导入**：粘贴 JSON 或从聊天记录里选 `.json` 文件。先校验格式与版本并显示摘要，确认后才覆盖；校验失败不会改动现有数据，写入中途失败会回滚。
- **图片文件不在备份中**：生图画廊只备份提示词、尺寸、时间等元数据。恢复后这些图片显示占位图，只能「复用提示词」或删除。重要的图请先保存到相册。
- 备份里没有任何密钥。旧备份没有语言字段时按「跟随系统」处理。

## 已知问题

- **个人主体不能正式发布**：官方文档写明「深度合成 - AI 问答」服务类目个人主体不可用，所以只适合体验版自用，不能提交审核上线。
- **deepseek 两个模型 2027-01-22 下线**：`deepseek-v4.1-flash` 与 `-1017` 于 2027-01-22 00:00（UTC+8）下线，官方会自动转到 `deepseek-v4.1-flash-1214`，而它**不在赠送额度清单里，可能开始计费**（是否扣赠送额度未核实）。本项目到期后会把这两个模型置灰，并在请求前换成 `hy4-flash`，不使用 1214。
- **停止不取消服务端**：点「停止」只是丢弃后续内容、保留已生成部分，基础库文档没有提供取消请求的方法，服务端仍可能继续生成并消耗额度。
- **流式用量是估算**：流式接口只返回文本，没有 usage，用量按字数估算并标记「估算」；以云开发控制台为准。
- **温度参数未核实**：靠「被拒后去参重试」兜底。
- **工作日不含法定节假日**：日期间隔里的工作日只排除周六日。
- **切换语言不重译已显示的一次性结果**，见 FAQ 第 9 条。
- **本环境没有微信开发者工具**：导入、WXML/WXSS 渲染、深浅主题的实际外观、canvas 绘制、真机上的流式、生图、保存相册、剪贴板、`wx.shareFileMessage`、`wx.chooseMessageFile` 都没有验证过。

## 路线图

- 在开发者工具和真机上走一遍全部页面，修渲染与交互问题，补 downloadFile 域名。
- 如果拿到额度来源和计费细则，增加按官方 usage 的精确用量。
- 对话支持图片输入、会话搜索与导出为 Markdown。
- 备份增加图片文件打包（受体积限制，需要分片或云存储）。
- 工具箱追加更多纯本地小工具；工作日计算支持节假日表。
- 更多界面语言。

## 合规声明

本项目只做小程序内的正常调用。**不提供 API 网关、反向代理、access token 转发等绕过成长计划来源治理的功能**，源码中也没有这类代码。请勿把本项目用于违反微信、腾讯云平台规则或当地法律法规的用途。AI 生成内容需要自行审核后再使用。

## 隐私清单

小程序后台「设置 → 服务内容声明 → 用户隐私保护指引」需要声明：

| 接口 | 声明项 | 用途 |
|---|---|---|
| `wx.setClipboardData` / `wx.getClipboardData` | 剪切板 | 一键复制结果 |
| `wx.saveImageToPhotosAlbum` | 相册（仅写入） | 保存生成的图片、二维码 |
| `wx.chooseMessageFile` | 选中的照片或文件 | 导入备份 JSON |

其他说明：

- 对话内容、提示词会发送给云开发 AI 模型服务处理，这是 AI 功能本身所需。
- 历史、收藏、设置、用量只存在本机，不上传到任何自建服务器。
- 本项目没有设置 `__usePrivacyCheck__`。官方正文里没有直接查到这一开关的说明，**未核实**。

## 第三方库

| 名称 | 许可证 | 用途 | 来源 |
|---|---|---|---|
| qrcode-generator 1.4.4（作者 Kazuhiko Arase） | MIT | 二维码生成，文件 `utils/qrcode.js`，仅在文件头加了来源与许可说明，库代码未改 | [https://unpkg.com/qrcode-generator@1.4.4/qrcode.js](https://unpkg.com/qrcode-generator@1.4.4/qrcode.js) |
| eslint（开发依赖，不进小程序包） | MIT | 代码检查 | [https://eslint.org](https://eslint.org) |
| @eslint/js、globals（开发依赖，不进小程序包） | MIT | ESLint 推荐规则与全局变量表 | [https://www.npmjs.com/package/globals](https://www.npmjs.com/package/globals) |

运行时没有 npm 依赖。

## 开发与自检

Node 20 推荐（CI 使用 Node 20）：

```bash
npm install            # 只安装 ESLint 等开发依赖
npm run lint           # ESLint，要求 0 报错 0 警告
node --test            # 单元与流程测试
node scripts/check.js  # 静态自检（12 条规则：页面文件、事件绑定、密钥、环境 ID、模型名白名单、语言包 key 一致等）
node scripts/pack.js   # 可选：在上一级目录生成 zip（不提交到仓库）
```

目录：`pages/`（页面，每页 `index.*` 加纯函数 `logic.js`）、`components/`（`dl-*` 公共组件）、`custom-tab-bar/`、`utils/`（存储、主题、备份、Markdown、i18n 等）、`services/`（`ai.js` 是唯一调用 `wx.cloud.extend.AI` 的地方）、`config/`（模型、工具、模板、演示数据）、`locales/`（中英语言包）、`test/`、`scripts/`。设计文档在 `docs/specs/`。

## 贡献

欢迎提 Issue 和 PR，流程与代码风格见 [CONTRIBUTING.md](CONTRIBUTING.md)。版本记录见 [CHANGELOG.md](CHANGELOG.md)。

## 许可证

[MIT](LICENSE)，Copyright (c) 2026 Xiaoding Studio。

## 自测结果

自测日期 2026-12-29，环境 Node 24、无微信开发者工具。

| 类别 | 内容 |
|---|---|
| **已验证**（Node 里真实执行） | `node --test` 325 项全部通过：Markdown 解析、存储上限与去重、备份导出/校验/导入/回滚往返、token 估算、Base64、主题解析、模型下线判断、AI 错误归一化、11 个工具与 12 个模板的纯函数、二维码库生成矩阵与中文 UTF-8、演示模式分流与示例数据、中英语言包 key 一致与切换流程；`node scripts/check.js` 12 条静态规则通过；`npx eslint .` 0 报错 0 警告（`utils/qrcode.js` 为第三方原文，不检查）；`wx.cloud.extend` 只在 `services/ai.js`，源码里没有硬编码环境 ID；脱敏搜索结果见 [docs/脱敏自查.md](docs/脱敏自查.md) |
| **模拟验证**（假 `wx`、注入假 AI、真实页面对象，不是真机） | 对话流式落块、停止、降级、错误重试、重新生成、多会话；生图成功/超时/保存/画廊；文案生成与收藏；首页、收藏、设置、用量、备份、关于、我的页的数据与点击逻辑；工具页的复制与最近使用；演示模式下对话与生图的完整流程；页面卸载与进后台时停止生成 |
| **未验证** | 导入开发者工具；全部 WXML/WXSS 渲染与深浅主题外观；基础库 3.17.4 实机；`wx.cloud.extend.AI` 真实返回形状、真实流式与温度参数；真实生图与保存相册；真实云调用与额度扣减；剪贴板、`chooseMessageFile`、`shareFileMessage` 真机表现；canvas 2d 二维码绘制；英文界面下的 WXML 排版、导航栏标题与自定义 tabBar 随语言刷新；长按手势、`textarea` 自适应高度、`showModal editable`；真实额度/审核错误对象；`darkmode` 无 `theme.json` 的实际表现；downloadFile 域名；GitHub Actions 实际运行 |
