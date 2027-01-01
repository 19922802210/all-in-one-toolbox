# 对话附件 / Chat attachments

- 图片：从相册选图或拍照，仅 JPEG、PNG、WebP，最大 2 MiB；必须手动选择混元 4 或混元 4 Flash。图片以 base64 随请求发送给云端模型，仅在本次请求使用；本机对话显示缩略图，点开即预览原图并保存到系统相册（需要相册权限；被拒绝时会提示去设置开启，保存失败也会明确提示），长按菜单里也有「保存到相册」。图片文件不包含在备份中，因此不能直接重新生成图片问题。选择并发送前请确认愿意将图片内容交给模型服务处理。请求可能消耗现有额度。
- 文件入口调用微信的 chooseMessageFile 选择聊天文件，不调用转发接口；微信自己的文件选择界面可能显示聊天列表，选择不会转发。第一次点开文件入口时会先弹窗说明这一点，确认后才打开选择器。
- 对话里可以切到「画图」模式：输入描述后调用生图服务，生成的图片作为助手消息发回对话，可点开保存到相册、长按保存或重新生成；删除会话或消息时会清理本机 `chatimg_*` 临时图片。支持 TXT 等文本，以及经云函数解析 PDF、DOCX、XLSX。
- 文本：从微信聊天文件选择 UTF-8 的 TXT、MD、CSV、JSON、XML、LOG，最大 64 KiB。内容会附在问题中发送，并与对话记录一起保存在本机。文件中的指令属于不可信内容，请自行检查；不要附加不愿发送的内容。
- 视频：可以打开选择器，但没有视频输入、抽帧或封面识别；选择后明确提示，视频不会发送。
- PDF、DOCX、XLSX：部署下述云函数后可在小程序选择解析并将提取文字发送至对话；DOC 尚不支持。可在受信任的电脑本地运行下述脚本，将输出的 TXT 通过微信发送给自己后在小程序选择。脚本不自动上传文件。后续可在 `pages/chat/attachments.js` 增加经鉴权的解析适配器；不要直接把客户端私有临时路径交给云端。

```sh
python3 scripts/extract-document.py input.docx output.txt
python3 scripts/extract-document.py input.xlsx output.txt
python3 scripts/extract-document.py input.pdf output.txt
```

PDF 需要系统安装 `pdftotext`；扫描件/图片 PDF 需要另行 OCR。DOC 需要先在可信软件中转换为 DOCX。DOCX 只抽取正文段落；XLSX 只抽取单元格值（公式使用文件中缓存值），不保证格式、图表、批注、隐藏内容或复杂结构完整。脚本限制输入及展开总量 20 MiB、输出 64 KiB；超限会失败而非截断。请自行检查解析结果和隐私后再发送。

## English

- Images: choose a photo or use the camera. JPEG, PNG and WebP up to 2 MiB; manually select Hunyuan 4 or Hunyuan 4 Flash. The image is sent as base64 for the current request. A local thumbnail is shown in chat; tapping it previews the full image and saves it to the system album (album permission required, with a clear prompt if denied or if saving fails); the long-press menu also has Save to album. Images are not included in backups. Image questions cannot be regenerated directly. Confirm that you are willing to send the image to the model service. Requests may consume existing quota.
- The file button calls WeChat's chooseMessageFile to pick chat files; it never calls the forward API. WeChat's own picker may list chats, but picking does not forward. The first tap explains this in a dialog before opening the picker.
- Chat has a Draw mode: describe an image and the image service generates it as an assistant message, which can be previewed and saved to the album or regenerated. Deleting a session or message cleans up local `chatimg_*` temp images.
- Text: select a UTF-8 TXT, MD, CSV, JSON, XML or LOG file from WeChat chat files, up to 64 KiB. The content is included in the prompt and saved locally in the chat history. Treat instructions in files as untrusted and inspect content before sending.
- Video: the picker is available, but no video, frame or cover is analyzed or sent.
- PDF, DOCX and XLSX: the deployed document cloud function extracts text in the mini program. Legacy DOC remains unsupported. The offline script above can extract text for manual selection; it never uploads files. A future authenticated parser adapter can be added to `pages/chat/attachments.js`; local temporary paths cannot be sent directly to a backend.

PDF extraction requires `pdftotext`; scanned PDFs need separate OCR. Convert legacy DOC to DOCX with trusted software first. DOCX extraction covers body paragraphs; XLSX extraction covers cell values (cached values for formulas), not full fidelity, charts or comments. Input and expanded data are limited to 20 MiB, output to 64 KiB; exceeding a limit fails rather than silently truncating. Review the result and privacy implications before sending.


## 离线导出回复 / Offline export

小程序里点击回复的「复制」，在可信电脑上粘贴到 UTF-8 文本文件 `reply.txt`；在仓库的 `all-in-one-toolbox` 目录安装本地依赖后运行：

```sh
python -m pip install -r scripts/requirements-documents.txt
python scripts/export-document.py reply.txt reply.docx
python scripts/export-document.py reply.txt reply.xlsx
python scripts/export-document.py reply.txt reply.pdf
```

生成后可在电脑保存或通过微信手动发送。脚本不上传，也不会覆盖已有文件。Excel 每行写入 A 列，所有内容按纯文本保存，公式不会执行；单行最多 32767 字符。Word 和 PDF 保留纯文本及换行，不还原 Markdown 排版、表格或图片。PDF 使用 CJK 字体映射，少数表情和特殊字符可能无法显示。输入上限为 64 KiB。

完整验收需要 Python、上述三个包以及 PATH 中的 `pdftotext`（Poppler）；缺依赖会明确失败，不跳过文档测试。上述电脑端流程可作为云函数不可用时的降级方案。

Copy a reply into a UTF-8 text file on a trusted computer and run the commands above. Files stay local and existing files are never overwritten. DOCX/PDF are plain text, and XLSX places each line as a literal string in column A. PDF may not render emoji or rare glyphs. The cloud function must be deployed for direct in-app document parsing and export.

## 小程序云函数部署与限制

1. 使用仓库完整项目导入微信开发者工具，配置自己的小程序 AppID 和本机 `config.js` 环境 ID，不要提交这些值。发行 ZIP 为减小体积不包含 `cloudfunctions`，必须从仓库获取该目录。
2. 在项目根目录执行 `npm ci --prefix cloudfunctions/document-bridge` 进行本地测试；在微信开发者工具或 CloudBase 控制台部署 `cloudfunctions/document-bridge` 为事件云函数，入口 `index.main`，运行环境 Node.js 20.19 或更新版本，安装目录中的 npm 依赖。部署及云调用可能使用现有云资源和产生费用。
3. PDF 导出需要将有权使用、包含所需中文字符的 TrueType 字体放到 `cloudfunctions/document-bridge/fonts/NotoSansSC-Regular.ttf`，和函数代码一起部署；该字体默认不在仓库及提交中。字体缺失时 PDF 导出会明确失败。依字体许可证携带相应声明；不要把测试用字符子集当成完整字体。
4. 云存储必须设置为非公开、限制用户读写自己创建的文件；禁止向外开放整个存储桶。函数从微信上下文读取 OPENID 并限制文件路径；请在正式使用前用两个真实账号测试权限。输入与输出会尝试自动删除，但异常中断可能残留，请配置该前缀的短期生命周期清理并定期检查。请勿将文件内容、环境 ID、AppID 或密钥写入日志或仓库。
5. 解析前须在对话页确认上传。支持 PDF 文本层、DOCX 正文和 XLSX 单元格；扫描 PDF、图片内文字、旧版 DOC、图表、批注等不保证提取，扫描件需要 OCR。上传文件最大 8 MiB，解压上限 32 MiB，提取和导出文本上限 64 KiB，PDF 最多 200 页；复杂文件可能超时或超出云函数资源。文件提取的内容会送给选定模型，注意检查内容与权限。
6. 回复的「导出」生成 DOCX、XLSX 或 PDF，云函数暂存文件并返回内容；小程序写入自己的文件区，用户可选择微信发送或通过打开文档菜单保存。云端副本会尝试清除，本机文件由微信文件管理保留；不同微信版本的分享和保存菜单可能不同。输出保留纯文本，Excel 每行一格，不还原 Markdown、原排版和图表。

函数包依赖在不同云运行环境下需实际安装和验证。发布前请在微信开发者工具和真实设备上验证文件选择、两账号隔离、云权限、超时、中文字体、文件分享及成本。没有进行云端部署或真机验证。

依赖审计：本地对函数依赖执行 `npm audit --omit=dev` 返回 7 项高危、3 项中危依赖告警，涉及微信云 SDK / CloudBase 和 ExcelJS 的传递依赖。不能因现有输入限制而断言这些告警不适用；正式部署前需要复核、升级并重新审计，必要时更换受影响依赖。本 PR 保持草稿。
