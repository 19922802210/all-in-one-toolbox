# 简洁助手（all-in-one-toolbox-lite）

中文 | [English](README.en.md)

原生微信小程序（WXML/WXSS/JS，无构建、无 npm 运行时依赖）。只保留两个能力：**AI 对话** 和 **对话内画图**；支持图片与 PDF/DOCX/XLSX 文档附件、中英双语、浅色/深色/跟随系统。AI 能力只通过小程序基础库的 `wx.cloud.extend.AI` 调用云开发 AI 模型；文档解析通过你自己云开发环境里的 `document-bridge` 云函数；没有任何密钥，数据全部存在本机。

> 本环境没有微信开发者工具，也没有真机：导入、WXML 渲染、真实 AI 调用、保存相册、云函数部署都没有验证过，详见文末「已知限制与未验证」。

## 功能清单

| 模块 | 内容 |
|---|---|
| 唯一页面 `pages/chat/index` | 没有 tabBar、没有其他页面；顶栏：标题、模型选择（4 个文本模型）、新对话、设置 |
| AI 对话 | 流式打字机回复、停止、重新生成最后一条回复、复制、删除、长按菜单、Markdown 渲染（代码块可复制、表格可横滑）、空/加载/错误状态、`$lock` 防重复点击、输入草稿、表情网格、快捷提问、单会话本机保存（最多 200 条） |
| 画图对话框 | 对话内「画图」按钮打开底部弹层：提示词（≤500 字）、8 种风格（可取消）、5 种尺寸；加载/慢提示/超时/错误归一化；成功后保存到本机并作为助手图片消息（提示词作说明）追加到对话 |
| 图片附件 | 相册选图或拍照；JPEG/PNG/WebP，≤ 2 MiB；仅混元 4 / 混元 4 Flash 支持图片输入（其他模型会提示切换）；base64 只随本次请求发送、不落盘；本机缩略图存 `USER_DATA_PATH/chatimg_*.jpg|png|webp` |
| 文档附件 | 微信聊天文件选择器选 PDF/DOCX/XLSX，确认后上传到你的云开发环境由 `document-bridge` 提取文字（≤ 64 KiB），客户端解析后删除云端文件；TXT/MD/CSV/JSON/XML/LOG 直接本机读取（≤ 64 KiB） |
| 图片消息操作 | 点图片预览并保存原图到相册（拒绝授权时引导去设置）；画图消息支持重新生成（同提示词与尺寸）、复用提示词、保存相册、删除；删除消息/新对话会清理对应 `chatimg_*` 缓存文件 |
| 设置弹层 | 主题（跟随系统/浅色/深色）、语言（跟随系统/中文/English）立即生效；文件选择器说明 |
| 双语 | 全部界面文案与配置显示名（模型、风格）中英双语，语言包 key 一一对应（单测 + `scripts/check.js` 规则 11） |

模型：文本 `hy4-flash`（默认，快）、`hy4`（强，支持图片）、`deepseek-v4.1-flash`、`deepseek-v4.1-flash-1017`；生图 `hy-image-v3.5-preview`。

## 导入微信开发者工具并运行

### 先准备 AppID

AppID 是你自己小程序的 ID：登录 [微信公众平台](https://mp.weixin.qq.com/) → **开发管理 → 开发设置 → 开发者 ID → AppID(小程序ID)**。调用云开发 AI **必须用自己的 AppID**；游客模式和测试号不能用云开发，AI 调用会失败。

### 拿到项目文件夹（二选一）

- **方式 A：下载仓库 zip**。解压后**要导入的是里面的 `all-in-one-toolbox-lite` 文件夹**，不是仓库最外层。
- **方式 B：打一个单独的导入包**。在本文件夹运行 `node scripts/pack.js`，会在上一级生成 `all-in-one-toolbox-lite.zip`。解压后只有一个 `all-in-one-toolbox-lite/` 文件夹，直接导入它。包里不含测试、脚本、`cloudfunctions`、`config.js` 和你本机的 `project.private.config.json`。

### 导入步骤

1. 安装并登录 [微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)。
2. 首页选「小程序」→ **「导入」**。
3. 导入弹窗里：
   - **目录**：选 `all-in-one-toolbox-lite` 文件夹（里面直接能看到 `app.json` 和 `project.config.json`）。
   - **AppID**：**在这一栏填你自己的 AppID**（`project.config.json` 没有写死 AppID，这里是空的）。
   - **后端服务**：选「微信云开发」。
4. 点「确定」。
5. 「详情 → 本地设置 → 调试基础库」选 **3.17.4 或更高**（文本对话最低 3.15.1，生图最低 3.17.4）。
6. **配置你的云开发环境 ID**：把 `config.example.js` 复制一份改名为 `config.js`，把 `envId` 换成你自己的环境 ID（腾讯云 CloudBase 控制台 → 环境概览，或开发者工具「云开发」面板顶部）。`config.js` 已被 `.gitignore` 忽略，不会提交，也不会被打进 zip。不配置也能打开界面，AI 对话和画图会提示先配置。
7. 点「编译」运行。

### 导入后想换 AppID

- 开发者工具右上角 **「详情」→「基本信息」→ AppID 一行右侧的「修改」**，填新的 AppID 后确定。
- 或手动编辑 `project.private.config.json`（已被 `.gitignore` 忽略）里的 `appid`，然后关闭项目重新打开。开发者工具里 `project.private.config.json` 的同名设置优先于 `project.config.json`（[官方说明](https://developers.weixin.qq.com/miniprogram/dev/devtools/projectconfig.html)）。

### 没有开发者工具时先自检

在本文件夹运行：

```bash
node --test
node scripts/check.js
node scripts/verify-import.js --zip
```

`verify-import.js` 检查 `project.config.json` 没有写死 AppID、`app.json` 的页面和组件文件都在、所有 JSON 能解析、所有 JS 没有语法错误、所有 WXML 标签闭合。它不能代替开发者工具的真实编译和预览。

## 文档解析云函数 document-bridge 部署

PDF / DOCX / XLSX 附件需要先部署云函数（纯 TXT/MD 等文本文件和图片不需要）。

1. **从仓库获取 `cloudfunctions/document-bridge/`**：发行 zip 为减小体积不包含 `cloudfunctions`，请用仓库里的 `all-in-one-toolbox-lite/cloudfunctions/document-bridge/` 目录（含 `core.js`、`index.js`、`package.json`、`package-lock.json`）。
2. 在项目根目录安装依赖（本地测试或上传前预装，可选）：`npm ci --prefix cloudfunctions/document-bridge`。本仓库没有提交 `node_modules`（约 184 MB）。
3. 在微信开发者工具里右键 `cloudfunctions/document-bridge` → **「上传并部署：云端安装依赖」**；或在 CloudBase 控制台部署为事件云函数：入口 `index.main`，运行环境 Node.js 20.19 或更新版本，安装目录里的 npm 依赖。部署及云调用会使用现有云资源，可能产生费用。
4. 云存储权限：设为非公开、限制用户读写自己创建的文件；不要对外开放整个存储桶。函数从微信上下文读取 `OPENID`，只允许解析/删除自己目录下的文件（路径带随机串），上传文件与云端副本都会尝试自动删除；异常中断可能残留，建议为该前缀配置短期生命周期清理并定期检查。
5. 限制：上传文件 ≤ 8 MiB，解压总量 ≤ 32 MiB，提取文字 ≤ 64 KiB（客户端也会再检查一次），PDF ≤ 200 页；扫描件/图片 PDF 需要 OCR，旧版 DOC 不支持，DOCX 只抽正文段落，XLSX 只抽单元格文本，图表、批注、公式格式等不保证完整。
6. 云函数还保留了回复导出（DOCX/XLSX/PDF）能力，简洁版界面未使用；PDF 导出需要把有使用权的中文字体放到 `cloudfunctions/document-bridge/fonts/NotoSansSC-Regular.ttf`（默认不在仓库中）。
7. 本环境没有部署过云函数，真实解析、权限隔离、超时与依赖安装都**未验证**；本地测试用打桩模块覆盖了处理逻辑（本机装了 `node_modules` 时会自动跑真实库往返测试，否则跳过）。

## 附件与隐私

- **图片**：从相册选图或拍照，仅 JPEG、PNG、WebP，最大 2 MiB；必须选择混元 4 或混元 4 Flash。图片以 base64 随本次请求发送给云端模型，不写入本机存储；本机对话只保留文字和一份 `chatimg_*` 缩略图副本（用于聊天里显示、点开预览与保存相册）。图片问题暂不支持「重新生成」（base64 未落盘），请重新选图发送。
- **文件选择器**：文件入口调用微信的 `wx.chooseMessageFile`（聊天文件选择器），**只读取你选中的文件，不调用转发接口，不会把文件转发给任何人**；选择器界面由微信提供，可能显示聊天列表。设置弹层底部也有同样说明。
- **PDF / DOCX / XLSX**：选择后先弹确认框，确认后才上传到**你自己的云开发环境**，调用 `document-bridge` 提取文字，客户端解析后再次尝试删除云端上传文件；提取的文字（≤ 64 KiB）附在消息里，随对话保存在本机并发送给模型。
- **文本文件**：TXT/MD/CSV/JSON/XML/LOG 直接本机读取（≤ 64 KiB，仅 UTF-8），内容附在问题中并保存在本机。文件中的指令属于不可信内容，发送前请自行检查。
- **图片保存**：点聊天里的图片会打开预览，并同时把原图保存到相册（`wx.saveImageToPhotosAlbum`）；之前拒绝过授权会弹窗引导去设置页打开「保存到相册」。画图结果如果没能在本机落盘，只保留 12 小时内有效的远程地址，并提示尽快保存相册。
- **对话内容**会发送给云开发 AI 模型服务处理，这是 AI 功能本身所需；历史、设置、草稿只存在本机，不上传到任何自建服务器；项目没有任何密钥或写死的环境 ID。

小程序后台「设置 → 服务内容声明 → 用户隐私保护指引」需要按实际使用声明：

| 接口 | 声明项 | 用途 |
|---|---|---|
| `wx.chooseMedia` | 选中的照片或视频信息 / 摄像头 | 从相册选图或拍照作为对话附件 |
| `wx.saveImageToPhotosAlbum` | 相册（仅写入） | 保存聊天图片和生成的图片 |
| `wx.setClipboardData` | 剪切板 | 复制回复、代码、链接 |
| `wx.chooseMessageFile` | 选中的文件 | 选择聊天文件作为文档/文本附件 |
| `wx.cloud.uploadFile` / 云函数 | —（云开发能力） | 文档解析（仅确认后上传） |

## 数据与备份

- 对话历史、设置、草稿、用量统计只保存在本机 `wx` 存储（键前缀 `lite:`）；聊天图片缓存在 `USER_DATA_PATH/chatimg_*`。
- **没有备份/导出/恢复页面**（简洁版已移除）。清理小程序缓存、删除小程序、卸载微信或换设备都会丢失对话和图片。
- 重要的图片请在聊天里点图保存到相册；相册里的图片不受小程序数据清理影响。
- 用量统计只在本地记录（估算值，以云开发控制台为准），简洁版没有展示页面。
- 消息超过 200 条会丢弃最旧的并提示；本机存储写满时会提示清理对话。

## 第三方库

小程序本体**没有第三方代码，也没有 npm 依赖**。只有云函数 `cloudfunctions/document-bridge` 使用以下 npm 包（部署时由云端安装，见其 `package.json` / `package-lock.json`）：

| 名称 | 版本 | 许可证 | 用途 |
|---|---|---|---|
| docx | 9.24.0 | MIT | 导出 DOCX（简洁版未用） |
| exceljs | 4.4.0 | MIT | 读取 XLSX 单元格 / 导出 XLSX（简洁版只用读取） |
| mammoth | 1.13.1 | BSD-2-Clause | 提取 DOCX 正文 |
| pdfjs-dist | 4.10.38 | Apache-2.0 | 提取 PDF 文字层 |
| pdfkit | 0.21.0 | MIT | 导出 PDF（简洁版未用） |
| wx-server-sdk | 4.0.3 | MIT | 微信云函数 SDK |
| yauzl | 3.4.0 | MIT | 检查 DOCX/XLSX 压缩包大小与加密 |

## 已知限制与未验证

**未验证（本环境没有微信开发者工具与真机）**

- 导入开发者工具、编译、全部 WXML/WXSS 渲染与浅色/深色外观、大屏限宽。
- 真实的 `wx.cloud.extend.AI` 调用：流式返回形状、温度参数、真实生图与超时行为、模型下线后的自动替换。
- 真机相册/摄像头选择、`wx.chooseMessageFile` 界面与读取、`wx.saveImageToPhotosAlbum` 授权与拒绝后的设置引导、`wx.previewImage`。
- `document-bridge` 云函数的部署、云端依赖安装、真实 PDF/DOCX/XLSX 解析、云存储权限隔离与文件删除（本地只用打桩模块测试了处理逻辑；真实库往返测试因未安装 `node_modules` 被跳过）。
- `wx.onThemeChange`、`darkmode: true` 且不提供 `theme.json` 的实际表现（沿用豪华版结论：`theme.json` 只用于 json 配色变量，不是 `darkmode` 的前置条件，未实测）。
- `downloadFile` 合法域名与远程图片兜底保存。

**已知限制**

- **个人主体不能正式发布**：官方文档写明「深度合成 - AI 问答」服务类目个人主体不可用，适合体验版自用。
- **单会话**：只有一个当前对话；「新对话」会清空当前对话并删除其图片缓存，没有多会话列表。
- **停止不取消服务端**：点「停止」只丢弃后续内容并保留已生成部分，服务端可能继续生成并消耗额度。
- **流式用量是估算**：流式接口只返回文本，没有 usage；用量只在本地记录且无页面展示，以云开发控制台为准。
- **deepseek 两个模型 2027-01-22 下线**：到期后选择器置灰、请求前自动换回 `hy4-flash` 并提示；不使用会计费的 `1214` 版本。
- **图片问题不能重新生成**：图片 base64 不落盘，只能重新选择图片发送。
- **画图超时不自动取回晚到结果**：超时（默认 150 秒）后显示 `E_IMAGE_TIMEOUT` 提示，不再自动把晚到的图放进对话；服务端可能仍在生成并已扣额度，建议稍后再试。
- **生图远程地址 12 小时有效**：本机写入失败（空间不足、下载失败）时只保留远程地址并提示尽快保存相册。
- **文档内容会发给模型**：提取的文字随消息发送给当前模型，注意文件隐私；文档解析需要自己部署云函数，未部署时会提示解析失败。
- **附件需配文字**：只选附件不输入文字时不能发送（发送按钮要求有文字）。
- **文件选择器不转发文件**：`wx.chooseMessageFile` 只读取所选文件，不会转发。
- **云函数导出能力未接入界面**：简洁版没有「导出 Word/Excel/PDF」按钮。

## 开发与自检

不需要安装依赖，Node 18+ 即可（本机 Node 24）：

```bash
cd all-in-one-toolbox-lite
node --test                   # 单元与流程测试（node:test + 假 wx）
node scripts/check.js         # 静态自检 11 条规则
node scripts/verify-import.js --zip   # 打包并检查 zip 可导入
node scripts/pack.js          # 可选：在上一级目录生成 all-in-one-toolbox-lite.zip
```

在仓库根目录运行 `bash acceptance.sh lite`（或 `bash acceptance.sh` 跑全部项目）也会把简洁版纳入验收：脚本按 `cloudfunctions/document-bridge/package-lock.json` 用 `npm ci` 把云函数依赖装到 `tools/acceptance/cloud/node_modules` 并通过 `NODE_PATH` 提供，所以云函数真实库往返那一项也会执行并通过（`cloudfunctions/document-bridge/` 里不会出现 `node_modules`）。

目录：`pages/chat/`（唯一页面 `index.*` + 纯函数 `logic.js`、附件 `attachments.js`、图片缓存 `image-store.js`）、`components/aio-*`（公共组件）、`utils/`（存储、主题、i18n、Markdown、Base64、图标等）、`services/`（`ai.js` 是唯一调用 `wx.cloud.extend.AI` 的地方；`documents.js` 调 `document-bridge`；`usage.js` 本地估算）、`config/`（模型、生图风格与尺寸）、`locales/`（`zh.js`/`en.js`）、`styles/theme.wxss`、`cloudfunctions/document-bridge/`、`test/`、`scripts/`。

## 自测结果

| 类别 | 内容 |
|---|---|
| **已验证**（Node 里真实执行） | `node --test`：107 项。在仓库根目录 `bash acceptance.sh lite` 里 107 通过、0 跳过（脚本把云函数依赖装到 `tools/acceptance/cloud/node_modules` 并通过 `NODE_PATH` 提供）；单独在简洁版目录跑且本机没装云函数依赖时 106 通过、1 项跳过（云函数真实依赖往返）。覆盖：消息与重新生成纯函数、流式/停止/降级/空闲中断/失败重试/模型下线替换、草稿与存储上限、辅助数据写满提示、用量记录、Markdown/Base64/Token；页面流程：发送落库、`$lock` 防重复、新对话确认与清空、删除消息、模型选择、错误本地化、存储写满；附件：图片选择/base64/多模态请求/缩略图、模型不支持图片拦截、2 MB 与格式校验、点图预览并保存相册/拒绝授权去设置/取消静默、删除与新对话清理 `chatimg_*`、文档确认上传→解析→客户端删除→文字随消息保存、取消/失败/超 64 KiB、文本文件读取、远程图下载兜底；画图对话框：打开/校验/风格/尺寸/成功落盘/loading 防重复/失败重试/超时/慢提示/远程地址兜底/重新生成替换旧图并清理/复用提示词/删除清理；i18n 中英 key 完全一致、切换语言立即生效、跟随系统语言、主题三态与系统切换、偏好持久化；`scripts/check.js` 11 条规则通过且 23 个坏样例命中对应规则；`scripts/pack.js` 与 `scripts/verify-import.js` 通过并拦截写死 AppID/语法错/未闭合 WXML/缺文件；`document-bridge` 客户端与处理逻辑（依赖打桩） |
| **未验证** | 见上面「未验证」：开发者工具导入与编译、WXML/WXSS 渲染与主题外观、真实 AI 调用与流式、真机相册/文件选择与保存、云函数部署与真实解析、云存储权限、downloadFile 域名、基础库 3.17.4 实机 |

## 常见问题排查

| 现象 | 原因与处理 |
|---|---|
| 提示基础库过低、画图提示 `E_SDK_MISSING` | 文本需要基础库 3.15.1+，生图需要 3.17.4+；升级微信或在开发者工具调高调试基础库 |
| 提示 `E_NO_ENV` | 没配置云开发环境 ID：复制 `config.example.js` 为 `config.js` 并填入你的环境 ID，重新编译 |
| 提示 `E_AUTH` | 云开发未就绪：确认导入时填了自己的 AppID（游客模式不行），并已开通云开发 |
| 提示 `E_QUOTA` / `E_RATE` | 额度不足或请求太频繁：到云开发控制台查看资源包，稍等再试 |
| 提示 `E_MODERATION` | 内容审核未通过：换个说法 |
| 文档解析失败 | 确认 `cloudfunctions/document-bridge` 已部署且云端依赖安装成功；确认文件是 PDF/DOCX/XLSX 且 ≤ 8 MiB；扫描件 PDF 无文字层 |
| 保存相册没反应或提示需要权限 | 之前拒绝过授权：弹窗点「去设置」，打开「保存到相册」权限后再试 |
| 画图成功但提示只保留临时地址 | 本机写入或下载失败（空间不足、downloadFile 域名未配置）；图片地址 12 小时内有效，尽快点图保存相册，并检查小程序后台 `downloadFile` 合法域名 |
| 选了 deepseek 模型被换成 hy4-flash | 两个 deepseek 模型 2027-01-22 下线，到期后自动换回并提示 |
| 开发者工具导入报 `theme.json` 相关错误 | 项目没有 `theme.json`，`darkmode` 不依赖它（见「未验证」） |
| 图片附件发不出去 | 只有混元 4 / 混元 4 Flash 支持图片，切模型后再发；图片需 JPEG/PNG/WebP 且 ≤ 2 MB |
