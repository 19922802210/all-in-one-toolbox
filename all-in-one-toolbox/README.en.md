# Toolbox (WeChat mini program, personal edition)

[中文](README.md) | English

> **Bilingual interface (Chinese / English).** The interface follows the system language by default and can be switched under Me → Language or in Settings. The deluxe edition translates the main pages; the 8 hidden legacy tool pages remain Chinese only. This document is an English translation of [README.md](README.md).
>
> Two more editions live in this repository: the lite edition `all-in-one-toolbox-lite/` (chat + image generation only) and the private deluxe edition exported by `scripts/export-private.js`; see [docs/private-edition.md](docs/private-edition.md).

A native WeChat mini program (WXML/WXSS/JS, no build step, no npm dependencies). AI features only call CloudBase AI models through the base library's `wx.cloud.extend.AI`; document parsing/export (PDF/DOCX/XLSX) optionally uses the repository's `cloudfunctions/document-bridge` cloud function, and everything else works without deploying it. No database, no keys. All data stays on the device (storage and local files). Theme: light / dark / follow system.

> This environment has no WeChat DevTools, so importing, WXML rendering and on-device behaviour have never been verified. See "Test results" at the end.

## Features

| Module | Contents |
|---|---|
| Home | Greeting and date by time of day, local quota overview, 7 main entries (chat, image generation, copy workshop, toolbox, photo OCR, photo translate, me), recently used (long-press to delete), shortcuts to saved prompts |
| AI chat | 4 text models to choose from, streaming typewriter output, stop, multiple sessions (drawer: new / switch / rename / delete), Markdown rendering (copyable code blocks, horizontally scrollable tables), copy / regenerate / save / export to DOCX·XLSX·PDF, long-press menu, system prompt presets and custom prompts, context turns and temperature, quick questions; attachments: images (JPEG/PNG/WebP ≤ 2 MiB, requires Hunyuan 4 or Hunyuan 4 Flash), text files, and PDF/DOCX/XLSX parsed by the cloud function; assistant images open in a preview and save to the album; **draw mode**: describe an image and the image model generates it as an assistant message you can save or regenerate; deleting a session or message cleans up `chatimg_*` temp files |
| AI images | hy-image-v3.5-preview, 8 style keywords, 5 sizes (with a size help note; draw mode uses 1024×1024), skeleton loading, retry on timeout, gallery (up to 100 images), preview, save to album, reuse prompt |
| Photo OCR | Pick or take a photo; a multimodal model recognizes the text, with copy and retake; the image is sent as base64 for that request only and is never stored or added to history |
| Photo translate | Same picker; translates into Chinese / English / Japanese / Korean. Default target follows the UI language (Chinese UI → English, English UI → Chinese) and can be switched to re-run |
| Copy workshop | 12 templates (weekly report, notice, safety inspection report, shift notes, meeting minutes, leave request, work summary, WeChat Moments post, product title, short video script, Chinese–English translation, text polishing), fill-in forms, streaming generation, editable result, copy, save, remembers the last input |
| Tools | Only 3 are shown on the home/tools page: unit converter, word count, currency converter (Frankfurter free rates with data date and source, cached snapshot marked when offline). The other 8 legacy local tools (timestamp, JSON, dedupe/sort, case, URL encode/decode, Base64, random password, date difference, QR code) keep their pages and routes but are hidden from the home entries and remain Chinese only |
| Me | Theme (light / dark / follow system), language (follow system / Chinese / English), default model / turns / temperature, clear history (each item confirmed twice), usage stats, saved items, data backup / restore, about |

Models: `hy4-flash` (default, fast), `hy4` (strong), `deepseek-v4.1-flash`, `deepseek-v4.1-flash-1017`. Images: `hy-image-v3.5-preview`.

## Importing into WeChat DevTools and running

### Get your AppID first
The AppID is your own mini program's ID. Sign in to the [WeChat Official Accounts Platform](https://mp.weixin.qq.com/) and go to **Development → Development Settings → Developer ID → AppID**. It looks like `wx` followed by 16 letters and digits.
This project calls CloudBase AI, so **you must use your own AppID**. Tourist mode and test accounts can't use CloudBase, and AI calls will fail.

### Get the project folder (pick one)
- **Option A: download the repository zip.** On GitHub, "Code → Download ZIP". After unzipping you get the whole repository; **import the `all-in-one-toolbox` folder inside it**, not the repository root.
- **Option B: build a stand-alone import package.** Run `node scripts/pack.js` in this folder. It creates `all-in-one-toolbox.zip` one level up. Unzipped, it holds a single `all-in-one-toolbox/` folder you can import directly. Tests, scripts and your local `project.private.config.json` are left out.

### Import steps
1. Install and sign in to [WeChat DevTools](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html) (scan with a WeChat account that manages the mini program).
2. On the start screen choose "Mini Program" and click **Import**.
3. In the import dialog:
   - **Directory**: choose the `all-in-one-toolbox` folder (you should see `app.json` and `project.config.json` directly inside).
   - **AppID**: **enter your own AppID in this field** (or pick it from the drop-down of mini programs your account manages). This project's `project.config.json` has no hard-coded AppID, so the field starts empty and whatever you enter is used.
   - **Backend service**: choose "WeChat Cloud Development".
4. Click OK. DevTools saves the AppID you entered to the project config.
5. Under "Details → Local Settings → Debug base library" choose **3.17.4 or later** (chat needs 3.15.1, image generation 3.17.4).
6. **Set your CloudBase environment ID**: copy `config.example.js` in this folder to `config.js` and replace `envId` with your own environment ID (Tencent Cloud CloudBase console → Environment overview, or the top of the Cloud panel in DevTools). `config.js` is git-ignored, never committed and never packed by `scripts/pack.js`. Without it the app still opens and the local tools work; AI chat and image generation ask you to configure it first. The environment needs CloudBase enabled and AI quota.
7. Click "Compile" to run.

### Changing the AppID after import
- In DevTools: **"Details" (top right) → "Basic Info" → "Modify" next to AppID**, enter the new AppID and confirm.
- Or run `node scripts/set-appid.js wxYOURAPPID` in this folder. It only writes `project.private.config.json` (git-ignored, never committed). Then close and reopen the project in DevTools. `node scripts/set-appid.js --clear` removes it.
- In DevTools, settings in `project.private.config.json` override the same settings in `project.config.json` ([official docs](https://developers.weixin.qq.com/miniprogram/dev/devtools/projectconfig.html)).

### Self-check without DevTools (Linux cloud machines: see [docs/Linux云电脑测试方式.md](../docs/Linux云电脑测试方式.md))
Run `node scripts/verify-import.js` in this folder (add `--zip` to check the packed result). It checks that `project.config.json` doesn't hard-code an AppID, that every page and component file referenced by `app.json` exists, that all JSON parses, that all JS has no syntax errors and that all WXML tags are closed. It can't replace a real compile and preview in DevTools.

## Uploading a trial version and adding testers

1. Click "上传" (Upload) at the top right of DevTools and fill in a version number and note.
2. Sign in to the [mini program admin console](https://mp.weixin.qq.com/), go to "管理 → 版本管理" (Management → Versions), and under development versions set the upload as the trial version ("选为体验版").
3. Under "管理 → 成员管理 → 体验成员" (Management → Members → Testers), add WeChat IDs. Testers need to follow or have access to the mini program, then open it from the trial version QR code.
4. A mini program owned by an individual can only be used as a trial version for yourself; see "Known issues".

## Data backup

In "我的 → 数据备份" (Me → Data backup):

- **Export**: produces JSON (version, export time, settings, sessions, saved items, usage, custom prompts, and metadata for the image gallery). You can "复制 JSON" (copy the JSON) and keep it yourself, or write it to a file and share it to the WeChat File Transfer helper.
- **Import**: paste JSON, or pick a `.json` file from a chat. The format and version are validated first and a summary is shown; data is only overwritten after you confirm. If validation fails, nothing changes.
- **How import writes data**: new data is first written to a staging area and read back item by item. The original data is replaced only after that check passes. If the staging area doesn't fit (out of storage), the import is abandoned and the original data is untouched, so leave room for one extra backup's worth of space when importing. If the mini program is closed during the replacement, it finishes the import on the next launch and says "上次导入备份被中断，已自动完成" (the last import was interrupted and has been completed). If a write fails during the replacement, the original data is written back and checked; if that can't be written in full, a "复制原数据备份" (copy the original data backup) button is offered.
- **Image files are not in the backup**: the gallery only backs up metadata such as prompt, size and time. After a restore, those images show a placeholder and can only be reused by prompt or deleted. Save important images to the album first.
- The backup contains no keys.

## Third-party libraries

| Name | License | Purpose | Source |
|---|---|---|---|
| qrcode-generator 1.4.4 (by Kazuhiko Arase) | MIT | QR code generation, file `utils/qrcode.js`. Only a source and license note was added at the top; the library code is unchanged | [https://unpkg.com/qrcode-generator@1.4.4/qrcode.js](https://unpkg.com/qrcode-generator@1.4.4/qrcode.js) |

There is no other third-party code and no npm dependency.

## Privacy declarations

In the admin console, "设置 → 服务内容声明 → 用户隐私保护指引" (Settings → Service declarations → User privacy guide) must declare:

| API | Declared item | Purpose |
|---|---|---|
| `wx.setClipboardData` / `wx.getClipboardData` | Clipboard | One-tap copy of results |
| `wx.saveImageToPhotosAlbum` | Album (write only) | Save generated images and QR codes |
| `wx.chooseMessageFile` | Selected photos or files | Import a backup JSON |

Other notes:

- Chat content and prompts are sent to the CloudBase AI model service for processing; the AI features need this.
- History, saved items, settings and usage stay on the device and are not uploaded to any self-hosted server.
- The project does not set `__usePrivacyCheck__`. The official docs were not found to describe this switch directly (community posts say checks are only enforced once it is set). **Not confirmed.**

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Base library too old; the image page says "请升级微信/基础库" (update WeChat / base library) | Text needs base library 3.15.1+, images need 3.17.4+. Update WeChat and raise the debug base library in DevTools |
| AI calls always fail; CloudBase not initialised or environment unavailable | Tourist mode is in use, or CloudBase is not enabled. Switch to your own AppID and make sure `ENV_ID` in `app.js` belongs to that mini program |
| Out of quota | Since 2026-12-24 the quota only counts three sources: the mini program base library, cloud functions / Cloud Run called from the mini program, and the CloudBase console. Check the quota in the CloudBase console; the numbers on the home page are local estimates for reference only |
| Content moderation rejected (422) | Rephrase and remove sensitive content |
| Too many requests (429) | Wait and retry; image generation allows only limited concurrency |
| Timeout | Chat times out if no first chunk arrives within 60 seconds; tap retry. Image generation times out after 150 seconds without a result (`E_IMAGE_TIMEOUT`). The server may still be generating and may already have charged quota, so the app keeps waiting on the original request for up to 10 minutes and puts a late image into the gallery automatically; generating again within those 10 minutes asks for confirmation first. The mini program's own timeout limit is not documented officially (**not confirmed**) |
| The reply shows "已中断" (interrupted) | After part of the reply arrived, nothing new came for 30 seconds. The app stops waiting and keeps what it received; tap retry (this sends the request again) |
| "请求已发出，但返回格式不是流式" (request sent, but the response is not a stream) (`E_STREAM_SHAPE`) | The streaming request was sent but the response had no readable stream. To avoid charging the same question twice, the app does not resend through the non-streaming API automatically; retry by hand if needed |
| Importing a backup says "存储空间不足：导入时要临时多占一份备份大小的空间" (not enough storage: import temporarily needs one extra backup's worth of space) | The original data is unchanged. Clear the gallery or history under "设置" (Settings) (export a backup first if you like), then import again |
| On launch: "上次导入没有完成" (the last import did not finish) | The last import was interrupted during replacement, and there was still not enough space to finish it. Clear the gallery or history and reopen the mini program to continue; you can also import the backup again |
| "存储空间不足，最近使用/草稿/用量统计没能保存" (not enough storage; recent items / drafts / usage stats were not saved) | Device storage is nearly full. Losing this auxiliary data doesn't affect use, but clearing history or the gallery under "设置" is recommended. The same kind of notice appears at most once per 60 seconds |
| Random password says "没有系统安全随机数接口" (no secure system random API) or "获取失败" (failed to get) | To avoid guessable passwords, nothing is generated without `wx.getRandomValues` (available from base library 2.15.0). Update WeChat, or tap again |
| After generating an image: "没能存进画廊" (could not save to the gallery) | Device storage is full. The image is still shown on the page; "保存到相册" (save to album) first, then clear the gallery or history in settings |
| Importing a backup says "原数据没能全部写回" (the original data could not be fully written back) | Both the import and the rollback failed for lack of storage. Tap "复制原数据备份" first and keep the content somewhere safe, free up space, then import it |
| Saving to the album, copying or importing a file reports a `privacy` error | The API was not declared in the privacy guide. Add it according to the privacy declarations above and resubmit the trial version |
| Saving to the album does nothing or reports no permission | Permission was denied earlier. The page guides you to the settings page; turn on "保存到相册" |
| The image was generated but saving to the album fails; the image says "12 小时内有效" (valid for 12 hours) | Remote image URLs are valid for only 12 hours. A download failure is most likely a missing downloadFile domain. Add the domain shown on the page under "开发管理 → 开发设置 → 服务器域名 → downloadFile 合法域名" (Development → Settings → Server domains → downloadFile domains) in the admin console (the image domain is **not confirmed**; use what the page shows) |
| The reply says "当前环境不支持流式，已整段返回" (streaming not supported here; returned in one piece) | Before sending, the app found that the base library has no streaming API or iterator, so it returned the whole reply at once. The content is the same, just without the typewriter effect. Once a request has been sent, the app never falls back |
| A parameter error after changing temperature | Whether the base library accepts `temperature` for every model is **not confirmed**. When temperature is rejected, the app retries once without it; if it still fails, reset temperature to the default |
| A deepseek model was switched to hy4-flash | Those two models are retired on 2027-01-22. After that date the app switches back to `hy4-flash` and tells you |
| DevTools import reports a `theme.json` error | The project has no `theme.json`; see "Dark mode configuration" below |

### Dark mode configuration

`app.json` sets `"darkmode": true`, which is what makes `wx.getAppBaseInfo().theme` return the system theme so that "follow system" works. According to the [official docs](https://developers.weixin.qq.com/miniprogram/dev/framework/ability/darkmode.html), `theme.json` and `themeLocation` only let colours in `app.json` / page json use `@variables` that change with the theme; they are not a prerequisite for `darkmode`, so the project doesn't include them. The dark navigation bar, window background and tabBar are handled in code by `wx.setNavigationBarColor`, `wx.setBackgroundColor` and the custom tabBar. This conclusion comes from the docs and was not tested in DevTools.

## Known issues

- **Bilingual coverage**: the main pages of the deluxe edition (home, chat, image, copy workshop, the three visible tools, photo OCR, photo translate, me, settings, favorites, usage, about, backup, the custom tab bar and shared components) read from the `locales/zh|en` dictionaries and follow the system language by default, switchable under Me → Language or in Settings. The 8 hidden legacy tool pages stay Chinese; model/tool/template config names go through `i18n.localized`. English copy is a hand-trimmed translation and long English wrapping/truncation has not been checked on a device.
- **An individual-owned mini program can't be published**: the official docs state that the "深度合成 - AI 问答" (deep synthesis – AI Q&A) service category is not available to individuals, so this is only suitable for personal use as a trial version and can't be submitted for review.
- **Two deepseek models retire on 2027-01-22**: `deepseek-v4.1-flash` and `-1017` go offline at 2027-01-22 00:00 (UTC+8). The platform will move them to `deepseek-v4.1-flash-1214` automatically, which **is not on the free quota list and may start charging** (whether it draws on the free quota is not confirmed). After that date the project greys out both models and switches requests to `hy4-flash`; it doesn't use 1214.
- **Stop doesn't cancel on the server**: "停止" (stop) only discards further output and keeps what was generated. The base library docs offer no way to cancel a request, so the server may keep generating and using quota.
- **Streaming usage is estimated**: the streaming API returns only text, without usage, so usage is estimated from character count and marked "估算" (estimate). The CloudBase console is authoritative.
- **How usage is counted**: calls = requests sent, including ones the user stopped and ones where the client timed out (timeouts are counted separately with a "可能仍已计费" (may still be charged) note and no tokens). A late success after an image timeout only adds the image count and doesn't count another call.
- **Quota may be charged after an image timeout**: the client can't cancel the request, so after a timeout the app keeps waiting for up to 10 minutes and puts a late result into the gallery; generating again in that time asks for confirmation first. The late-result behaviour has not been verified on a device.
- **30-second streaming idle timeout**: once the first chunk has arrived, 30 seconds without new content marks the reply "已中断". The threshold was chosen by this project; the real gap between chunks is **not confirmed**.
- **Importing a backup needs one extra backup's worth of space**: import writes to a staging area first and replaces data only after checking it. If interrupted, it finishes on the next launch and never stops on half a data set. The cost is that the staging area takes one extra backup's worth of space; if there isn't enough, the import is abandoned (original data untouched). Behaviour with full storage or a killed process is **not verified on a device**. Backup entries with wrong field types are skipped and the count is shown in the confirmation dialog.
- **Timestamp units are guessed from the number of digits**: millisecond timestamps before March 1973 are treated as seconds, and millisecond timestamps after the year 5138 are treated as microseconds.
- **Random passwords don't fall back**: without `wx.getRandomValues` the app refuses and explains why (since round two in 2026-12; it no longer falls back to `Math.random`).
- **URL decoding treats `+` as a space by default**: this matches the web toolkit and can be turned off on the page. Whole-URL encoding mode doesn't escape `+`, so turn the switch off when decoding such text.
- **Copy workshop temperature is fixed per template type**: office 0.5, marketing 0.9, translation 0.3, polishing 0.5, as noted on the edit page. It doesn't follow the chat temperature in settings and can't be changed on the page.
- **Temperature parameter not confirmed**: see the table above; the fallback is "retry without it after rejection".
- **Workdays don't exclude public holidays**: the date difference tool only excludes Saturdays and Sundays.
- **Month-end rule in date differences**: "add whole months to the start date; past the end of a month, use the last day". 31 January to 1 March (2024) is 1 month 1 day, the same as the web version.
- **Full storage for auxiliary data only shows a light notice**: when recent items, drafts or usage stats can't be written, a notice appears once (at most once per 60 seconds per kind) without interrupting.
- **Some regex features are detected at runtime**: case splitting and combining-mark detection in character count prefer `\p{...}`. If the engine doesn't support it, common script code points are used instead, and rare scripts (such as minority scripts without letter case) may be treated as separators in that mode. Engine support on each platform is **not verified on a device**.
- **This environment has no WeChat DevTools**: importing, WXML/WXSS rendering, the actual look of the light and dark themes, canvas drawing, and on-device streaming, image generation, saving to the album, clipboard, `wx.shareFileMessage` and `wx.chooseMessageFile` are all unverified.

## Next steps

- Walk through every page in DevTools and on a device, fix rendering and interaction problems, and add the downloadFile domain.
- If the quota sources and billing rules become available, add exact usage based on the official usage data.
- Image input in chat, session search and export to Markdown.
- Pack image files into backups (size limits mean chunking or cloud storage would be needed).
- More purely local tools; a holiday table for workday calculation.

## Development and self-checks

Nothing to install; Node 18+ is enough:

```bash
cd all-in-one-toolbox
node --test            # unit and flow tests
node scripts/check.js  # static checks (10 rules: page files, event bindings, keys, environment ID, model name allowlist, etc.)
node scripts/verify-import.js --zip  # import preflight + zip check
node scripts/pack.js   # optional: builds a zip in the parent folder (not committed)
node scripts/export-private.js <outDir>  # optional: export the private deluxe edition (outDir outside the repo)
node scripts/test-documents.js  # Python tests for document parsing/export (packages pinned in scripts/requirements-documents.txt; bash acceptance.sh at the repo root installs those exact versions)
```

Layout: `pages/` (pages; each has `index.*` plus pure functions in `logic.js`), `components/` (shared `dl-*` components), `custom-tab-bar/`, `utils/` (storage, theme, backup, Markdown, etc.), `services/` (`ai.js` is the only place that calls `wx.cloud.extend.AI`), `config/` (models, tools, templates), `test/`, `scripts/`. The design documents are in `.kiro/specs/all-in-one-toolbox/`.

## Test results

| Category | Details |
|---|---|
| **Verified** (actually run in Node) | `node --test`: 394 tests, 393 pass, 1 skipped (the skipped one is the PDF export case in `test/document-bridge.test.js` that needs a CJK font you provide at `cloudfunctions/document-bridge/fonts/NotoSansSC-Regular.ttf`, not shipped in the repo), 0 fail (265 before the first 2026-12 review round, 298 after round one, 329 after round two; new this round (2027-01): `test/i18n.test.js` 22 cases (771 zh/en keys in parity, no Chinese characters in en, every dynamic key checked, language-change listeners on pages, components and the tab bar), `test/ocr-translate.test.js` 10 cases (photo OCR and photo translate flows, album save/denied/failed, chat draw mode generate/save/regenerate/delete cleanup), `test/c1-logic.test.js` 15, `test/c1-flow.test.js` 36, `test/attachments.test.js` 2, `test/document-bridge.test.js` 5 (4 pass, 1 skipped) and `scripts/test-documents.js` 3 Python document parse/export tests (reading the PDF text layer with `pypdf`); the rest are round-two and earlier cases, see `docs/review-2026-12.md`). Added in round two: staged backup import and commit (including recovery after a simulated process kill at each step), finishing on launch, full-storage notices for auxiliary data, copy template temperature, the URL `+` switch and error positions, refusing a password fallback, month-end dates compared case by case against the web version's algorithm, case splitting (including a simulated engine without `\p{}`), grapheme cluster counts (checked against `Intl.Segmenter`), URL-safe Base64 and finer error messages, JSON duplicate keys / BOM / error positions, timestamp truncation and pasting ISO back, QR code capacity limits. Round one: no resend once a stream was sent, idle timeout between chunks, image timeout and late results, showing images when saving to the gallery fails, deep cleaning of backups and checking rollbacks, large JSON numbers kept as is, microsecond / nanosecond timestamps, dates across months and leap years, QR capacity, link protocols in Markdown. Existing coverage: Markdown parsing, storage limits and dedupe, backup export / validation / import / rollback round trips, token estimates, Base64, theme resolution, model retirement checks, AI error normalisation, pure functions for the 11 tools and 12 templates, the QR library's matrices and Chinese UTF-8. `node scripts/check.js`: all 10 static rules pass (bad samples make it report and exit with code 1); `node scripts/verify-import.js --zip` passes (26 pages, 108 JS, 36 WXML, 226 files); `node scripts/export-private.js <dir outside repo>` exported 234 files with no `config.js` in a real run; `bash acceptance.sh mini lite` at the repo root passed every step in a real run (it creates `tools/acceptance/.venv` with the pinned Python document packages, installs the cloud function dependencies with `npm ci` from `package-lock.json` into `tools/acceptance/cloud/node_modules` and exposes them through `NODE_PATH`: deluxe 393 pass / 1 skipped / 0 fail, lite 107 pass / 0 fail); no environment ID is hard-coded anywhere (only the placeholder `config.example.js`), there are no key-like strings, and `wx.cloud.extend` appears only in `services/ai.js` |
| **Simulated** (fake `wx`, injected fake AI, real page objects; not a device) | This round: photo OCR/translate picking, recognition, copy, retry and target language switching; chat draw mode send, slow hint, save to album, regenerate and delete-session cleanup; assistant image long-press save and tap-to-save; language switching combined with the three theme modes in Settings and Me; template/tool/model config names following the language. Earlier: streaming chunks into chat, stop, fallback, idle interruption, error retry, regenerate, multiple sessions, syncing back to the chat page after clearing settings or importing a backup, full-storage notices; image timeout confirmation and late results saved, images still shown when saving to the gallery fails; rescue backup when a rollback fails; image success / timeout / save / gallery; copy generation and saving; data and tap logic for the home, saved items, settings, usage, backup, about and Me pages; copy and recently used on the tool pages; `$lock` against double taps; stopping generation when a page unloads or goes to the background |
| **Not verified** | This round (2027-01): photo OCR and photo translate picking/camera/real model output (only exercised in Node with a fake wx and fake model), real image generation and album saving in chat draw mode, tapping a thumbnail to save to the album and the denied-permission flow, bilingual layout and navigation title truncation on a device, language switching combined with the three theme modes, importing the `scripts/export-private.js` output into DevTools, and a real deployment of `cloudfunctions/document-bridge` with two-account isolation. Round two: staged import near the total storage limit, how storage is flushed when the process is killed, when `app.onLaunch` finishes an import; how the `wx.showToast` auxiliary notices look; rendering of the new switches and buttons ("解码时把 + 当作空格" (treat + as space when decoding), "编码（URL 安全）" (encode, URL-safe), "缩进 Tab" (indent with tabs)); engine support for `\p{}`, sticky regexes and `Intl.Collator` on each platform; what `wx.getRandomValues` returns on a device. Round one: rendering of the UI added in the 2026-12 review (the "没能存进画廊" card, the "已中断" notice, the "复制原数据备份" button, the dark slider track); the real gap between stream chunks and whether 30 seconds is a good idle threshold; whether the original request returns late after an image timeout; when `wx.onThemeChange` fires on a device; the real error from `wx.setStorageSync` when storage is full; importing into DevTools; all WXML/WXSS rendering and the look of both themes; base library 3.17.4 on a device; the real response shape, streaming and temperature handling of `wx.cloud.extend.AI`; real image generation and saving to the album; clipboard, `chooseMessageFile` and `shareFileMessage` on a device; canvas 2d QR drawing; long-press gestures, `textarea` auto height, `showModal editable`; real quota / moderation error objects; how `darkmode` behaves without `theme.json`; the downloadFile domain |
