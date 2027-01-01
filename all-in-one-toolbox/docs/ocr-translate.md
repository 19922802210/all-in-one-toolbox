# 拍照识字与拍照翻译 / Photo OCR & Photo translate

两个新页面都在首页主入口：`pages/ocr/index`（拍照识字）和 `pages/translate/index`（拍照翻译）。两者都复用 `services/vision.js`：从相册选图或拍照，读取为 base64（单张不超过 2 MiB），交给多模态模型（默认 `hy4-flash`）返回文字。

- 拍照识字：识别图片里的文字并显示结果，可一键复制或换一张重来。
- 拍照翻译：识别后直接翻译成目标语言（中文、English、日本語、한국어）。默认目标语言跟随界面语言：界面中文时译为 English，界面英文时译为中文；也可手动切换后重译。
- 图片只在本次请求里以 base64 发给模型，不上传到云存储，也不写入对话记录；识别结果留在当前页面，离开页面即丢弃，不进入历史与备份。
- 权限与失败：相册/相机被拒绝时提示去设置开启；模型调用失败时显示错误并可重试；选图取消不会清空已有结果。
- 局限：依赖模型的多模态能力与网络，手写体、倾斜、模糊、密集表格或小字号可能识别错误；不做离线 OCR，不做版面还原（表格/多栏会变成纯文本）；不保证模型对图片中文字的指令视而不见，请勿上传包含敏感信息的图片。
- 未验证：本机没有微信开发者工具和真机，选图、拍照、真实模型调用与识别效果都只在 Node 里用假 wx / 假模型跑过流程，需要在真机复核。

## English

Both pages live under the home main entries: `pages/ocr/index` (photo OCR) and `pages/translate/index` (photo translate). They share `services/vision.js`: pick an image or take a photo, read it as base64 (up to 2 MiB), and send it to a multimodal model (default `hy4-flash`).

- Photo OCR shows the recognized text with a copy button and a retake action.
- Photo translate recognizes then translates into Chinese, English, Japanese or Korean. The default target follows the UI language: Chinese UI → English, English UI → Chinese; you can switch the target and re-run.
- Images are sent as base64 for that one request only: not uploaded to cloud storage and not saved to chat history. Results stay on the page and are dropped when you leave; they are not part of history or backups.
- Errors: denied album/camera permission explains how to enable it; model failures show the error with a retry; cancelling the picker keeps the current result.
- Limits: depends on the model's multimodal ability and network; handwriting, skew, blur, dense tables and small print can be misread; no offline OCR and no layout reconstruction (tables/columns come back as plain text). Don't upload images with sensitive content.
- Unverified: there is no WeChat DevTools or real device here, so image picking, camera, real model calls and recognition quality were only exercised in Node with a fake `wx` and fake model; verify on a real device.
