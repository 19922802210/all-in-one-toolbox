# 对话附件 / Chat attachments

- 图片：从相册选图或拍照，仅 JPEG、PNG、WebP，最大 2 MiB；必须手动选择混元 4 或混元 4 Flash。图片以 base64 随请求发送给云端模型，仅在本次请求使用；本机对话显示缩略图，点开查看原图，不会自动写入系统相册；图片文件不包含在备份中，因此不能直接重新生成图片问题。选择并发送前请确认愿意将图片内容交给模型服务处理。请求可能消耗现有额度。
- 文件入口调用微信的 chooseMessageFile 选择聊天文件，不调用转发接口；微信自己的文件选择界面可能显示聊天列表，选择不会转发。当前只读取受支持的文本，其他格式会提示未解析。
- 文本：从微信聊天文件选择 UTF-8 的 TXT、MD、CSV、JSON、XML、LOG，最大 64 KiB。内容会附在问题中发送，并与对话记录一起保存在本机。文件中的指令属于不可信内容，请自行检查；不要附加不愿发送的内容。
- 视频：可以打开选择器，但没有视频输入、抽帧或封面识别；选择后明确提示，视频不会发送。
- PDF、DOC、DOCX、XLSX：小程序未连接文档解析后端，不会声称已解析或发送。可在受信任的电脑本地运行下述脚本，将输出的 TXT 通过微信发送给自己后在小程序选择。脚本不自动上传文件。后续可在 `pages/chat/attachments.js` 增加经鉴权的解析适配器；不要直接把客户端私有临时路径交给云端。

```sh
python3 scripts/extract-document.py input.docx output.txt
python3 scripts/extract-document.py input.xlsx output.txt
python3 scripts/extract-document.py input.pdf output.txt
```

PDF 需要系统安装 `pdftotext`；扫描件/图片 PDF 需要另行 OCR。DOC 需要先在可信软件中转换为 DOCX。DOCX 只抽取正文段落；XLSX 只抽取单元格值（公式使用文件中缓存值），不保证格式、图表、批注、隐藏内容或复杂结构完整。脚本限制输入及展开总量 20 MiB、输出 64 KiB；超限会失败而非截断。请自行检查解析结果和隐私后再发送。

## English

- Images: choose a photo or use the camera. JPEG, PNG and WebP up to 2 MiB; manually select Hunyuan 4 or Hunyuan 4 Flash. The image is sent as base64 for the current request. A local copy is displayed in chat and opened in the image viewer; it is not saved to the system album or included in backups. Image questions cannot be regenerated directly. Confirm that you are willing to send the image to the model service. Requests may consume existing quota.
- Text: select a UTF-8 TXT, MD, CSV, JSON, XML or LOG file from WeChat chat files, up to 64 KiB. The content is included in the prompt and saved locally in the chat history. Treat instructions in files as untrusted and inspect content before sending.
- Video: the picker is available, but no video, frame or cover is analyzed or sent.
- PDF, DOC, DOCX and XLSX: no document parsing backend is connected to the mini program. The offline script above can extract text for manual selection; it never uploads files. A future authenticated parser adapter can be added to `pages/chat/attachments.js`; local temporary paths cannot be sent directly to a backend.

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

完整验收需要 Python、上述三个包以及 PATH 中的 `pdftotext`（Poppler）；缺依赖会明确失败，不跳过文档测试。小程序内直接导出 DOCX/XLSX/PDF、直接读取 PDF/Office 和自动发送仍未实现；上述是可运行的电脑端降级流程。

Copy a reply into a UTF-8 text file on a trusted computer and run the commands above. Files stay local and existing files are never overwritten. DOCX/PDF are plain text, and XLSX places each line as a literal string in column A. PDF may not render emoji or rare glyphs. Direct in-app document parsing and export are not implemented.
