# Lite Assistant (all-in-one-toolbox-lite)

[中文](README.md) | English

A native WeChat mini program (WXML/WXSS/JS, no build step, no npm runtime dependencies). It keeps only two capabilities: **AI chat** and **in-chat image generation**, plus photo and PDF/DOCX/XLSX attachments, Chinese/English UI, and light/dark/system themes. AI is called only through the base library's `wx.cloud.extend.AI`; document parsing goes through the `document-bridge` cloud function in your own CloudBase environment. There are no secrets; all data stays on the device.

> There is no WeChat DevTools or real device in the environment where this was built: importing, WXML rendering, real AI calls, saving to the album and cloud function deployment are **unverified**. See "Known limitations and what was not verified" at the end.

## Features

| Module | Details |
|---|---|
| Single page `pages/chat/index` | No tab bar, no other pages. Top bar: title, model picker (4 text models), new chat, settings |
| AI chat | Streaming typewriter replies, stop, regenerate the last reply, copy, delete, long-press menu, Markdown rendering (copyable code blocks, horizontally scrollable tables), empty/loading/error states, `$lock` double-tap protection, input draft, emoji grid, quick prompts, single conversation stored locally (up to 200 messages) |
| Image dialog | The Draw button opens a bottom sheet: prompt (≤ 500 chars), 8 styles (tap again to clear), 5 sizes; loading / slow hint / timeout / normalized errors; on success the image is saved locally and appended to the chat as an assistant image message with the prompt as caption |
| Photo attachments | Pick from album or take a photo; JPEG/PNG/WebP, ≤ 2 MiB; only Hunyuan 4 / Hunyuan 4 Flash accept images (other models ask you to switch); base64 is sent with the current request only and never stored; a local thumbnail is kept at `USER_DATA_PATH/chatimg_*.jpg|png|webp` |
| Document attachments | Pick PDF/DOCX/XLSX with WeChat's chat-file picker; after confirmation the file is uploaded to your own CloudBase env, `document-bridge` extracts the text (≤ 64 KiB), and the client deletes the cloud file after parsing; TXT/MD/CSV/JSON/XML/LOG are read locally (≤ 64 KiB) |
| Image message actions | Tap an image to preview it and save the original to the album (denied permission opens guidance to Settings); generated image messages support regenerate (same prompt and size), reuse prompt, save to album, delete; deleting a message or starting a new chat removes its `chatimg_*` cache files |
| Settings sheet | Theme (System/Light/Dark) and language (System/中文/English) apply immediately; note about the chat-file picker |
| Bilingual | Every UI string and config display name (models, styles) exists in Chinese and English; locale keys match one-to-one (unit tests + `scripts/check.js` rule 11) |

Models: text `hy4-flash` (default, fast), `hy4` (strong, supports images), `deepseek-v4.1-flash`, `deepseek-v4.1-flash-1017`; image `hy-image-v3.5-preview`.

## Import into WeChat DevTools

### Prepare your AppID

Your AppID is your own mini program ID: log in to [WeChat MP](https://mp.weixin.qq.com/) → **Development → Development Settings → Developer ID → AppID**. CloudBase AI **requires your own AppID**; guest mode and test accounts cannot use CloudBase and AI calls will fail.

### Get the project folder (either way)

- **A: download the repository zip.** After unzipping, import the **`all-in-one-toolbox-lite` folder inside**, not the repository root.
- **B: build a single import zip.** Run `node scripts/pack.js` in this folder; it writes `all-in-one-toolbox-lite.zip` one level up. Unzip it and import the single `all-in-one-toolbox-lite/` folder. The zip excludes tests, scripts, `cloudfunctions`, `config.js` and your local `project.private.config.json`.

### Steps

1. Install and sign in to [WeChat DevTools](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html).
2. On the home screen choose Mini Program → **Import**.
3. In the dialog:
   - **Directory**: pick the `all-in-one-toolbox-lite` folder (it directly contains `app.json` and `project.config.json`).
   - **AppID**: **enter your own AppID here** (`project.config.json` has no hard-coded AppID, so the field is empty).
   - **Backend service**: choose WeChat CloudBase.
4. Click OK.
5. Under Details → Local Settings → Debug base library choose **3.17.4 or newer** (text needs 3.15.1+, image generation needs 3.17.4+).
6. **Configure your CloudBase environment ID**: copy `config.example.js` to `config.js` and replace `envId` with your own environment ID (Tencent Cloud CloudBase console → Environment overview, or the top of the Cloud panel in DevTools). `config.js` is git-ignored and never packed. Without it the UI still opens, and chat/image generation ask you to configure it.
7. Click Compile.

### Change the AppID later

- DevTools top-right **Details → Basic Info → Modify next to AppID**, enter the new AppID.
- Or edit `appid` in `project.private.config.json` (git-ignored) and reopen the project. In DevTools, `project.private.config.json` overrides `project.config.json` for the same setting ([official docs](https://developers.weixin.qq.com/miniprogram/dev/devtools/projectconfig.html)).

### Pre-check without DevTools

```bash
node --test
node scripts/check.js
node scripts/verify-import.js --zip
```

`verify-import.js` checks that `project.config.json` has no hard-coded AppID, every page and component file exists, all JSON parses, all JS compiles and all WXML tags close. It cannot replace real compilation and preview in DevTools.

## Deploying the document-bridge cloud function

PDF / DOCX / XLSX attachments need this cloud function (plain text files and photos do not).

1. **Get `cloudfunctions/document-bridge/` from the repository**: the release zip excludes `cloudfunctions` to stay small; use the repository folder `all-in-one-toolbox-lite/cloudfunctions/document-bridge/` (`core.js`, `index.js`, `package.json`, `package-lock.json`).
2. Optionally install dependencies locally first: `npm ci --prefix cloudfunctions/document-bridge`. The repository does not commit `node_modules` (about 184 MB).
3. In DevTools right-click `cloudfunctions/document-bridge` → **Upload and deploy: install dependencies in the cloud**; or deploy it as an event cloud function in the CloudBase console: entry `index.main`, Node.js 20.19 or newer, install the npm dependencies. Deployment and cloud calls use your existing cloud resources and may cost money.
4. Cloud storage permissions: keep it private and restrict users to files they created; never open the whole bucket. The function reads `OPENID` from the WeChat context and only accepts files under the caller's own folder (random names); uploaded files and cloud copies are deleted automatically, but an interrupted call may leave files behind — configure a short lifecycle rule for that prefix and check regularly.
5. Limits: upload ≤ 8 MiB, expanded zip ≤ 32 MiB, extracted text ≤ 64 KiB (the client checks again), PDF ≤ 200 pages; scanned/image PDFs need OCR, legacy DOC is unsupported, DOCX extracts body paragraphs only, XLSX extracts cell text only; charts, comments and formatting are not preserved.
6. The cloud function also keeps reply export (DOCX/XLSX/PDF), which the Lite UI does not use; PDF export needs a licensed CJK font at `cloudfunctions/document-bridge/fonts/NotoSansSC-Regular.ttf` (not in the repository).
7. The cloud function was never deployed here: real parsing, permission isolation, timeouts and dependency installation are **unverified**. Local tests cover the handler logic with stubbed libraries (real-library round-trip tests run only when `node_modules` is installed, otherwise skipped).

## Attachments and privacy

- **Images**: pick from album or camera; JPEG, PNG and WebP only, max 2 MiB; select Hunyuan 4 or Hunyuan 4 Flash. The image is sent as base64 for the current request only and is not written to storage; the chat keeps only text plus a `chatimg_*` local copy (shown in chat, opened on tap, and saved to the album). Image questions cannot be regenerated (base64 is not persisted); select the image and send it again.
- **File picker**: the file entry calls WeChat's `wx.chooseMessageFile` (chat-file picker). It **only reads the file you select; it never calls a forward/share API and never forwards files**. The picker UI is provided by WeChat and may show your chat list. The settings sheet shows the same note.
- **PDF / DOCX / XLSX**: after you confirm in a dialog, the file is uploaded to **your own CloudBase environment**, `document-bridge` extracts the text, and the client tries again to delete the uploaded cloud file. The extracted text (≤ 64 KiB) is attached to the message, stored locally with the chat and sent to the model.
- **Text files**: TXT/MD/CSV/JSON/XML/LOG are read locally (≤ 64 KiB, UTF-8), attached to the question and stored locally. Treat instructions inside files as untrusted and review content before sending.
- **Saving images**: tapping an image in chat opens the preview and also saves the original to the album (`wx.saveImageToPhotosAlbum`); if permission was denied earlier, a dialog guides you to Settings. If a generated image could not be written locally, only a 12-hour remote link is kept and you are asked to save it soon.
- **Chat content** is sent to the CloudBase AI model service as required by the AI features; history, settings and drafts stay on the device and are not uploaded to any self-hosted server. The project contains no secrets or hard-coded environment ID.

Declare the interfaces you actually use in the MP console under Settings → Service Content → User Privacy Protection Guide:

| API | Declaration item | Purpose |
|---|---|---|
| `wx.chooseMedia` | Selected photo/video info / camera | Pick or take a photo as a chat attachment |
| `wx.saveImageToPhotosAlbum` | Album (write only) | Save chat images and generated images |
| `wx.setClipboardData` | Clipboard | Copy replies, code and links |
| `wx.chooseMessageFile` | Selected files | Pick chat files as document/text attachments |
| `wx.cloud.uploadFile` / cloud function | (CloudBase capability) | Document parsing (only after confirmation) |

## Data and backup

- Chat history, settings, drafts and usage stats live only in local `wx` storage (key prefix `lite:`); chat images are cached at `USER_DATA_PATH/chatimg_*`.
- **There is no backup/export/restore page** (removed in Lite). Clearing mini program data, deleting the mini program, uninstalling WeChat or switching devices loses the conversation and images.
- Save important images to the album by tapping them in chat; album photos are not affected by mini program data cleanup.
- Usage stats are recorded locally only (estimates; the CloudBase console is authoritative) and have no page in Lite.
- More than 200 messages drops the oldest with a toast; when local storage is full the app asks you to clear the chat.

## Third-party libraries

The mini program itself has **no third-party code and no npm dependencies**. Only the cloud function `cloudfunctions/document-bridge` uses npm packages (installed in the cloud on deployment; see its `package.json` / `package-lock.json`):

| Name | Version | License | Purpose |
|---|---|---|---|
| docx | 9.24.0 | MIT | Export DOCX (unused in Lite) |
| exceljs | 4.4.0 | MIT | Read XLSX cells / export XLSX (Lite reads only) |
| mammoth | 1.13.1 | BSD-2-Clause | Extract DOCX body text |
| pdfjs-dist | 4.10.38 | Apache-2.0 | Extract PDF text layer |
| pdfkit | 0.21.0 | MIT | Export PDF (unused in Lite) |
| wx-server-sdk | 4.0.3 | MIT | WeChat cloud function SDK |
| yauzl | 3.4.0 | MIT | Check DOCX/XLSX archive size and encryption |

## Known limitations and what was not verified

**Not verified (no WeChat DevTools or real device here)**

- Importing into DevTools, compilation, all WXML/WXSS rendering and light/dark appearance, large-screen width limit.
- Real `wx.cloud.extend.AI` calls: streaming response shape, temperature parameter, real image generation and timeout behavior, automatic replacement of retired models.
- Real-device album/camera picking, `wx.chooseMessageFile` UI and reading, `wx.saveImageToPhotosAlbum` authorization and Settings guidance, `wx.previewImage`.
- Deploying `document-bridge`, cloud dependency installation, real PDF/DOCX/XLSX parsing, cloud storage isolation and file deletion (local tests stub the libraries; real-library round-trip tests are skipped because `node_modules` is not installed).
- `wx.onThemeChange` and `darkmode: true` without `theme.json` (same conclusion as the deluxe edition: `theme.json` only supplies color variables for JSON, it is not required by `darkmode`; not tested in DevTools).
- `downloadFile` legal domains and remote-image fallback saving.

**Known limitations**

- **Personal accounts cannot publish publicly**: the official docs state that the "Deep synthesis – AI Q&A" category is unavailable to personal accounts; use it as a trial version for yourself.
- **Single conversation**: there is only one current chat; New chat clears it and deletes its image cache. There is no multi-chat list.
- **Stop does not cancel the server**: Stop discards further chunks and keeps what was generated; the server may keep generating and consuming quota.
- **Streaming usage is estimated**: streaming returns text only, without usage; usage is stored locally only with no page. The CloudBase console is authoritative.
- **The two deepseek models retire on 2027-01-22**: after that they are greyed out and requests switch back to `hy4-flash` with a toast; the billable `1214` version is not used.
- **Image questions cannot be regenerated**: image base64 is not persisted; pick the image again.
- **Image timeout does not recover late results**: after the timeout (150 s default) `E_IMAGE_TIMEOUT` is shown and a late result is not added to the chat; the server may still generate and bill, so wait before retrying.
- **Generated image remote links last 12 hours**: if writing locally fails (no space, download failure), only the remote URL is kept with a warning to save it to the album.
- **Document text is sent to the model**: extracted text goes with the message to the current model; mind file privacy. Parsing needs your deployed cloud function; otherwise it reports failure.
- **Attachments need text**: an attachment alone (no typed question) cannot be sent; the send button requires non-empty text.
- **The file picker never forwards files**: `wx.chooseMessageFile` only reads the selected file.
- **Cloud export is not wired into the UI**: Lite has no "Export Word/Excel/PDF" button.

## Development and self-checks

No dependencies to install; Node 18+ (Node 24 here):

```bash
cd all-in-one-toolbox-lite
node --test                          # unit and flow tests (node:test + fake wx)
node scripts/check.js                # 11 static rules
node scripts/verify-import.js --zip  # pack and check the zip imports
node scripts/pack.js                 # optional: write all-in-one-toolbox-lite.zip one level up
```

Running `bash acceptance.sh lite` (or `bash acceptance.sh` for every project) at the repository root also covers the lite edition: the script installs the cloud function dependencies with `npm ci` from `cloudfunctions/document-bridge/package-lock.json` into `tools/acceptance/cloud/node_modules` and exposes them through `NODE_PATH`, so the real-library round-trip test runs and passes too (no `node_modules` is created inside `cloudfunctions/document-bridge/`).

Layout: `pages/chat/` (the single page `index.*` plus pure `logic.js`, `attachments.js`, `image-store.js`), `components/aio-*`, `utils/` (storage, theme, i18n, Markdown, Base64, icons…), `services/` (`ai.js` is the only caller of `wx.cloud.extend.AI`; `documents.js` calls `document-bridge`; `usage.js` local estimates), `config/` (models, image styles and sizes), `locales/` (`zh.js`/`en.js`), `styles/theme.wxss`, `cloudfunctions/document-bridge/`, `test/`, `scripts/`.

## Self-test results

| Category | Details |
|---|---|
| **Verified** (actually executed in Node) | `node --test`: 107 tests. Through `bash acceptance.sh lite` at the repository root: 107 passed, 0 skipped (the script installs the cloud function dependencies into `tools/acceptance/cloud/node_modules` and exposes them via `NODE_PATH`); run alone inside the lite folder without those dependencies: 106 passed, 1 skipped (the cloud function real-dependency round-trip). Covers: message/regenerate pure functions, streaming/stop/degrade/idle-interrupt/failure-retry/retired-model replacement, drafts and storage limits, aux-write toast, usage records, Markdown/Base64/Token; page flows: send and persist, `$lock` double-tap protection, new chat confirm and clear, delete message, model picker, localized errors, storage full; attachments: photo picking/base64/multimodal request/thumbnail, unsupported-model guard, 2 MB and format checks, tap preview + album save/denied permission/guidance/cancel, delete and new chat cleanup of `chatimg_*`, document confirm→upload→parse→client delete→text stored with message, cancel/failure/over 64 KiB, text file reading, remote-image fallback; image dialog: open/validate/style/size/success save/loading dedupe/failure retry/timeout/slow hint/remote fallback/regenerate replaces and cleans old file/reuse prompt/delete cleanup; i18n zh/en key parity, immediate language switch, system language following, three theme modes and system theme change, preference persistence; `scripts/check.js` 11 rules pass and 23 bad samples hit the expected rules; `scripts/pack.js` and `scripts/verify-import.js` pass and catch hard-coded AppID/syntax errors/unclosed WXML/missing files; `document-bridge` client and handler logic (stubbed libraries) |
| **Not verified** | See "Not verified" above: DevTools import and compile, WXML/WXSS rendering and theme appearance, real AI calls and streaming, real-device album/file picking and saving, cloud function deployment and real parsing, cloud storage permissions, downloadFile domains, base library 3.17.4 on device |

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Base library too old / `E_SDK_MISSING` on image generation | Text needs 3.15.1+, image generation needs 3.17.4+; update WeChat or raise the debug base library in DevTools |
| `E_NO_ENV` | CloudBase env ID not configured: copy `config.example.js` to `config.js`, fill in your env ID and rebuild |
| `E_AUTH` | CloudBase not ready: make sure you imported with your own AppID (guest mode does not work) and CloudBase is enabled |
| `E_QUOTA` / `E_RATE` | Quota exhausted or too frequent: check resource packs in the CloudBase console and retry later |
| `E_MODERATION` | Content moderation failed: rephrase |
| Document parsing failed | Make sure `cloudfunctions/document-bridge` is deployed with cloud-installed dependencies; the file must be PDF/DOCX/XLSX and ≤ 8 MiB; scanned PDFs have no text layer |
| Saving to album does nothing or asks for permission | Permission was denied before: tap Settings in the dialog, enable "Save to Album" and try again |
| Image created but only a temporary link is kept | Local write or download failed (no space, downloadFile domain not configured); the link lasts 12 hours — tap the image to save it soon, and check `downloadFile` legal domains in the MP console |
| Selecting a deepseek model switches to hy4-flash | The two deepseek models retire on 2027-01-22; after that requests switch back with a toast |
| DevTools reports a `theme.json` error on import | The project has no `theme.json`; `darkmode` does not depend on it (see "Not verified") |
| Image attachment cannot be sent | Only Hunyuan 4 / Hunyuan 4 Flash accept images; switch the model; images must be JPEG/PNG/WebP ≤ 2 MB |
