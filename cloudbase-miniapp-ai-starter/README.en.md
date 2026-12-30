# CloudBase AI Starter

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-339933.svg)](package.json)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![CI](https://img.shields.io/badge/CI-github%20actions-lightgrey.svg)](.github/workflows/ci.yml)

[中文](README.md) | **English**

> The badges are static shields.io images. They only appear in the README and are not part of the mini program package (`*.md` is excluded in `packOptions.ignore`). The CI badge is a placeholder: after the repository is published, point it to `https://github.com/<owner>/<repo>/actions/workflows/ci.yml/badge.svg`. The Node badge matches `engines` in `package.json` and the Node 20 used by CI. Node is only needed for linting and tests during development, not to run the mini program.

CloudBase AI Starter is a native WeChat mini program template (WXML/WXSS/JS, no build step, no runtime npm dependencies). It calls Tencent CloudBase AI models only through the built-in `wx.cloud.extend.AI` API, so there are no cloud functions to deploy, no database to create and no secrets in the code. Everything you create is stored on the device.

Without a config file the app starts in **demo mode**: chat returns built-in sample replies and image generation returns local placeholder images. No cloud call is made and no quota is used, so you can try every page before connecting your own environment.

> The environment this project was developed in had no WeChat DevTools. Importing, WXML rendering and real-device behavior have not been verified. See "Self-test results" at the end.

## Features

| Module | What it does |
|---|---|
| Home | Greeting and date, local quota overview, feature grid, recent items (long press to remove), shortcuts to favorite prompts |
| AI chat | 4 text models, streaming typewriter output, stop, multiple sessions (drawer: create, switch, rename, delete), Markdown rendering (copyable code blocks, scrollable tables), copy / regenerate / favorite, long-press menu, system prompt presets and custom prompts, context rounds and temperature, quick questions |
| AI image | hy-image-v3.5-preview, 8 style keywords, 5 aspect sizes, skeleton loading, timeout retry, gallery (up to 100 images), preview, save to album, reuse prompt |
| Copywriting | 12 templates (weekly report, announcement, email draft, event plan, meeting minutes, leave request, work summary, social post, product title, short-video script, CN/EN translation, article polish), fill-in forms, streaming generation, editable result, copy, favorite, remembers last input |
| Toolbox | 11 local-only tools: timestamp, JSON, word count, dedupe/sort lines, case conversion, URL encode/decode, Base64, random password, date difference, unit conversion, QR code |
| Demo mode | Try every page with no configuration; top banner, setup page, sample sessions and gallery (marked "Sample", removable in one tap) |
| Chinese / English UI | All UI text, page titles, tab bar, error messages, templates, presets and tool names exist in both Chinese and English. In English the prompts sent to the model are English too. **To switch: Me → Language / 语言**, choose "Follow system / 中文 / English"; it takes effect immediately without restart. "Follow system" uses the WeChat language and falls back to Chinese if it cannot be read |
| Me | Theme (light / dark / follow system), UI language, default model / rounds / temperature, clear history (confirm per item), usage stats, favorites, backup and restore, about |

Models: `hy4-flash` (default, fast), `hy4` (stronger), `deepseek-v4.1-flash`, `deepseek-v4.1-flash-1017`. Image: `hy-image-v3.5-preview`.

## Screenshots

There are no screenshots in the repository yet. This project was built without WeChat DevTools, so screenshots have to be **taken by hand in WeChat DevTools** (or on a real device), saved in `docs/screenshots/` (currently only a `.gitkeep` placeholder), and linked here with a relative path such as `![Home](docs/screenshots/home.png)`. Use demo mode so no environment ID, AppID or personal data shows up. Please capture these 6, exported at **750x1334** (for example the iPhone 6/7/8 simulator at 375x667 exported at 2x, or real-device shots cropped to that size):

1. `home.png`: Home
2. `chat.png`: AI chat with a Markdown reply
3. `image.png`: AI image with the gallery
4. `copy.png`: a copywriting template form and its result
5. `tools.png`: toolbox list or one tool
6. `settings-en.png`: settings page with the UI switched to English

## Quick start

### Step 1: Clone

```bash
git clone https://github.com/<owner>/cloudbase-miniapp-ai-starter.git
cd cloudbase-miniapp-ai-starter
```

Replace `<owner>` with the account that hosts the repository. Running the mini program needs no `npm install`. It is only needed for ESLint during development.

### Step 2: Fill in the config

1. Copy `config.example.js` to `config.js` (git-ignored, never committed).
2. Fill in `envId`: Tencent Cloud CloudBase console → Environment overview → Environment ID. The environment needs CloudBase enabled and AI quota.
3. `appid` is optional and only shown on the About page. **The AppID used for importing into DevTools is not entered here**; see step 3.

Without `config.js`, or when `envId` is still the placeholder or obviously malformed (spaces, Chinese characters, quotes, a whole URL and so on), the template runs in demo mode, so you can skip this step to try it out. The setup page explains why demo mode is on, and also reports a `config.js` with a syntax error.

> Without `config.js`, `utils/config.js` tries to load it and falls back to `config.example.js`. The failure is caught and doesn't affect anything; whether the DevTools console prints a "module not found" message for it is **not verified**. It goes away once `config.js` exists.

### Step 3: Import into WeChat DevTools

**Where the AppID comes from**: [WeChat Official Accounts Platform](https://mp.weixin.qq.com/) → **Development → Development Settings → Developer ID → AppID**. It looks like `wx` followed by 16 letters and digits.

**Project folder**: the `cloudbase-miniapp-ai-starter` folder from your clone or unzipped "Download ZIP". If it sits inside a bigger repository, import this sub-folder. You can also run `node scripts/pack.js` to build a stand-alone import package (one `cloudbase-miniapp-ai-starter/` folder; no `config.js`, `project.private.config.json`, tests or scripts).

1. Install and sign in to [WeChat DevTools](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html).
2. On the start screen choose "Mini Program" and click **Import**.
3. In the import dialog:
   - **Directory**: choose the `cloudbase-miniapp-ai-starter` folder (`app.json` and `project.config.json` are directly inside).
   - **AppID**: **enter your own AppID in this field**, or pick it from the drop-down. `project.config.json` doesn't hard-code an AppID, so the field starts empty and whatever you enter is used. To just look at demo mode you can choose "Test account", since demo mode makes no cloud calls; real AI needs your own AppID (tourist mode and test accounts can't use CloudBase).
   - **Backend service**: choose "WeChat Cloud Development".
4. Click OK.
5. Under "Details → Local Settings → Debug base library" choose **3.17.4 or later** (chat needs 3.15.1, image generation 3.17.4).
6. Compile and run. "Me → About" and the setup page show the current mode.

**Changing the AppID after import**: **"Details" (top right) → "Basic Info" → "Modify" next to AppID**; or run `node scripts/set-appid.js wxYOURAPPID` (writes only the git-ignored `project.private.config.json`), then close and reopen the project.

**Self-check without DevTools**: `node scripts/verify-import.js` (add `--zip` to check the packed result) checks that no AppID is hard-coded, page and component files are present, JSON parses, JS has no syntax errors and WXML tags are closed. It can't replace a real compile and preview.

### Step 4: Upload a trial version

1. Click "Upload" in the top right of DevTools and fill in version and notes.
2. Sign in to the [mini program console](https://mp.weixin.qq.com/), go to Manage → Version management, and set the uploaded build as the trial version.
3. Under Manage → Member management → Trial members, add WeChat IDs. Those people open the app through the trial QR code.
4. A mini program owned by an individual can only be used as a trial version. See "Known issues".

## Growth Plan sign-up and claiming

CloudBase offers an AI quota giveaway for mini programs (the Growth Plan). The details below come from the material available during development. **The exact entry name, page path and rules have not been verified. Follow the official Tencent Cloud page.**

- Entry: sign in to the Tencent CloudBase console and sign up on the campaign or "Mini Program Growth Plan" page, then link your mini program (entry name not verified).
- Quota: 1 billion tokens and 100,000 generated images (per the official page).
- Limit: **one mini program can join only once.** Make sure you link the one you plan to keep using.
- After claiming, check the balance in the CloudBase console. The number on the Home page is only a local estimate.

### Quota source rules

The free quota only counts calls from these three sources:

1. The mini program base library calling directly (this project uses this one).
2. Cloud functions or cloud hosting called by the mini program.
3. The CloudBase console.

Third-party API calls (for example from your own server or another client) consume plan resource points instead. **You need to enable a plan to cover them**, and they do not use the free quota.

## Configuration

| Where | Field | Description |
|---|---|---|
| `config.js` (copied from `config.example.js`) | `appid` | Mini program AppID. Optional, shown on the About page |
| `config.js` | `envId` | CloudBase environment ID. Empty, placeholder (`your-xxx`, `<xxx>`) or clearly malformed means demo mode. The format check is loose: letters, digits, hyphens or underscores, 3 to 64 characters (the official rule is not verified) |
| Import dialog in DevTools (saved by DevTools) | AppID | Not hard-coded in `project.config.json`; enter it in the import dialog, or use `node scripts/set-appid.js` (writes the git-ignored `project.private.config.json`) |
| `project.config.json` | `libVersion` | Debug base library, 3.17.4 |
| `app.json` | `darkmode` | Set to true so "follow system" theme works |
| Me → Language | UI language | Follow system / 中文 / English |

All configuration is read through `utils/config.js`. No other source file hardcodes an environment ID.

## Models

| Model | Type | Description | Notes |
|---|---|---|---|
| `hy4-flash` | Text | Default, fast | |
| `hy4` | Text | Stronger | |
| `deepseek-v4.1-flash` | Text | | Retired 2027-01-22, then replaced by `hy4-flash` |
| `deepseek-v4.1-flash-1017` | Text | | Same as above |
| `hy-image-v3.5-preview` | Image | 8 style keywords, 5 sizes | Base library 3.17.4+ |

## The two modes and how to tell them apart

| | Demo mode | Real mode |
|---|---|---|
| Trigger | No `config.js`; `envId` empty, placeholder or malformed; or `config.js` fails to load | `config.js` has a well-formed `envId` |
| Chat | Built-in sample replies (chosen by the language of your question), typewriter output | Calls CloudBase AI |
| Image | Local placeholder images marked "Sample" | Calls the image model |
| Quota | Not used | Uses the free quota |
| UI sign | A banner at the top of each page | No banner |

To tell: look for the demo banner at the top of a page, check whether Me → About shows "Not configured" for the environment ID, or open the setup page and read "Current mode".

## FAQ

**1. The model dropdown is empty. What now?**
The model list is defined in `config/models.js` and does not depend on the cloud. An empty dropdown usually means the page did not compile properly. Clear the cache and recompile. If it is still empty, open an issue with the console error.

**2. A call failed. How do I read the error code?**
The page shows the code and a hint. Common ones: 422 means content moderation rejected the input, so rephrase; 429 means too many requests, so wait; a chat timeout (no first chunk within 60 s) means tap retry; for images the app stops waiting after 150 s, but the server may still be generating, so a late image is added to the gallery automatically and generating again in that window asks for confirmation first to avoid using quota twice; insufficient quota is covered in question 5. See "Troubleshooting" below for more.

**3. Which base library version do I need?**
Text chat needs 3.15.1+, image generation needs 3.17.4+. Raise the debug base library in DevTools, and update WeChat on a real device.

**4. Image generation does nothing when I tap it.**
First check the base library is 3.17.4+; the page tells you to upgrade if not. In demo mode the result is a local placeholder, not an AI image. In real mode check that the environment has image quota. If saving to the album fails, the downloadFile domain is probably not configured or album permission was denied.

**5. Which quota is charged?**
The free quota only counts three sources: the mini program base library, cloud functions / cloud hosting called by the mini program, and the CloudBase console. This project uses the base library, the first one. Third-party API calls consume plan resource points and need a plan to cover them. The Home page number is a local estimate, so trust the CloudBase console.

**6. Can I use it commercially?**
The code is MIT licensed, so you can use, modify and redistribute it commercially if you keep the copyright notice. However, an individual-owned mini program cannot use the "Deep synthesis - AI Q&A" service category and cannot be submitted for release. A company-owned one must check categories, filing and content-safety requirements itself. Quota and campaign rules follow Tencent Cloud's official pages.

**7. Can I switch environments?**
Yes. Change `envId` in `config.js` (and `appid` plus `project.config.json` if needed) and recompile. The environment must belong to the account linked to the mini program and have CloudBase enabled. Local data does not move with the environment.

**8. How do I turn demo mode off?**
Copy `config.example.js` to `config.js`, fill in a real `envId`, and recompile. The banner disappears when it works. Sample sessions and images can be removed from the setup page ("Clear demo data"), which only deletes items marked as samples.

**9. How do I switch to the English UI?**
Me → Language / 语言, choose English. It applies immediately. One-off results already on screen (for example a tool's result line or a generated reply) are not re-translated; the next action uses the new language.

**10. "Tourist mode cannot use CloudBase".**
`touristappid` does not support CloudBase. Use your own AppID.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Base library too old, image page asks to upgrade | Text needs base library 3.15.1+, images need 3.17.4+. Update WeChat and raise the debug base library in DevTools |
| AI calls keep failing, CloudBase not initialized or environment unavailable | Tourist mode, or CloudBase is not enabled. Use your own AppID and make sure `envId` in `config.js` belongs to that mini program |
| Insufficient quota | Quota only counts the three sources above (from 2026-12-24). Check the CloudBase console; the Home number is a local estimate |
| Content moderation failed (422) | Rephrase and remove sensitive content |
| Too many requests (429) | Wait and retry. Image generation has limited concurrency |
| Timeout | Chat times out when no first chunk arrives within 60 s; tap retry. Image generation stops waiting after 150 s and says the server may still be generating: the original request is awaited for up to 5 more minutes and a late image is added to the gallery automatically; generating again in that window shows a confirmation. The mini program side timeout limit is not documented (**not verified**) |
| Reply ends with "Interrupted" | Part of the reply arrived, then nothing new came for 30 s, or the stream failed midway. The received part is kept and can be copied, favorited or retried. 30 s is a rule of thumb (**not verified**) |
| "The request was sent, but no streamed text came back" (E_NO_STREAM) | The request reached the server but the result had no readable text stream. It is not resent automatically to avoid being charged twice; tap retry if you still need it |
| Image says it "could not be added to the gallery" | Writing to local storage failed (usually full). The image still shows in the generate area; tap to preview and long-press to save. It disappears when you leave the page. Clear some history and try again |
| `privacy` errors when saving to album, copying or importing a file | The API is not declared in the privacy guide. Add it per the privacy list below and resubmit the trial version |
| Saving to album does nothing or says no permission | Authorization was denied earlier. The page guides you to the settings page; enable "Save to album" |
| Image generated but saving fails, or "valid for 12 hours" | Remote image URLs are valid for 12 hours. A failed download is usually an unconfigured downloadFile domain. Add the domain shown on the page under mini program console → Development → Development Settings → Server domain → downloadFile (the image domain is **not verified**, follow the actual message) |
| Reply shows "Returned in one piece" | Before sending, the app found that the base library has no streaming interface (or the runtime has no async iterator), so the whole reply returns at once. Content is unaffected, only the typewriter effect is lost. Once a request has been sent it is never downgraded and resent |
| Parameter error after changing temperature | Whether the base library accepts `temperature` for every model is **not verified**. The app retries once without temperature if it is rejected. If it still fails, reset temperature to default |
| A deepseek model was replaced by hy4-flash | Both models retire on 2027-01-22. After that the app switches back to `hy4-flash` and tells you |
| DevTools import reports a `theme.json` error | The project has no `theme.json`. See "Dark mode setup" below |

### Dark mode setup

`app.json` sets `"darkmode": true` so that `wx.getAppBaseInfo().theme` returns the system theme and "follow system" works. According to the [official docs](https://developers.weixin.qq.com/miniprogram/dev/framework/ability/darkmode.html), `theme.json` and `themeLocation` only let colors in `app.json` and page json switch with `@variables`. They are not a prerequisite of `darkmode`, so this project does not include them. Dark navigation bar, window background and tab bar are handled in code with `wx.setNavigationBarColor`, `wx.setBackgroundColor` and the custom tab bar. This conclusion comes from the docs and was not tested in DevTools.

## Data backup

Me → Data backup:

- **Export**: produces JSON (version, export time, settings, sessions, favorites, usage, custom prompts, image gallery metadata). Copy the JSON to keep it, or write it to a file and share it to File Transfer.
- **Import**: paste JSON or pick a `.json` file from a chat. The format and version are validated and a summary is shown, and existing data is only overwritten after you confirm. A failed validation changes nothing, and a failure during writing rolls back.
- **Per-entry validation**: every session, message, favorite, gallery item, recent entry, draft, usage record and setting is checked for fields and types. Malformed, duplicate or over-limit entries are skipped and the confirmation says "N malformed entries will be skipped". If every entry is malformed the import is refused. Gallery file paths and remote URLs are never taken from a backup, and recents only accept paths starting with `/pages/`.
- **Rollback failure**: every rollback step is checked too. If some items could not be restored the import result says how many; do not clear the mini program data, and import a backup again.
- **Image files are not in the backup**: the gallery only backs up prompts, sizes and times. After restore those images show a placeholder and you can only reuse the prompt or delete them. Save important images to the album first. Demo-mode sample images are files inside the mini program package, so the backup stores their package path and they still show after a restore. Older backups without that path are matched by the sample prompt.
- The backup contains no secrets. Older backups without a language field are treated as "Follow system".

## Known issues

- **Individual-owned mini programs cannot be released**: the official docs say the "Deep synthesis - AI Q&A" category is not available to individuals, so this is for personal trial use only and cannot be submitted for review.
- **Two deepseek models retire on 2027-01-22**: `deepseek-v4.1-flash` and `-1017` go offline at 2027-01-22 00:00 (UTC+8) and are forwarded to `deepseek-v4.1-flash-1214`, which is **not in the free quota list and may be billed** (whether it uses the free quota is not verified). After that date this project greys out both models and switches to `hy4-flash` before sending a request. It never uses 1214.
- **Stop does not cancel the server**: "Stop" discards later content and keeps what was generated. The base library docs offer no way to cancel, so the server may keep generating and using quota.
- **Image timeout does not cancel the server**: after 150 s the app only stops waiting; the server may still generate and use quota. The app keeps waiting for the original request for up to 5 minutes and stores a late image automatically; retrying in that window asks for confirmation. Results that arrive later than that are lost.
- **The streaming idle timeout is a rule of thumb**: 30 s without new text after the first chunk counts as interrupted, keeping what arrived. There is no official basis for this value (not verified) and a very slow network may trigger it.
- **The envId format check is loose**: letters, digits, hyphens or underscores, 3 to 64 characters, not checked against the official rule. If your real environment ID is rejected as malformed, please open an issue.
- **Image files that could not be added to the gallery are deleted later**: if the image was saved on the phone but its gallery record could not be written (usually because storage is full), the page still shows it. Its file is deleted once the next image replaces it, when the page unloads, or on the next launch, and never while the preview is open. If even the small cleanup list cannot be written (storage completely full), the file stays on the phone with no way to remove it individually. Whether `onShow` always fires when the preview closes is **not verified on a real device**.
- **The timestamp unit is guessed from the length**: about 10 digits are seconds, 13 milliseconds, 16 microseconds and 19 nanoseconds. There is no manual unit switch, and millisecond timestamps before March 1973 are read as seconds.
- **Grapheme counting and word splitting are home-made**: they do not use `Intl.Segmenter`. They cover combined emoji, flags, skin tones and combining accents, but rare scripts may differ from the system's segmentation. JS engines without `\p{...}` support fall back to code point ranges for common scripts. Support across WeChat's engines is **not verified on real devices**.
- **The CI workflow only runs in a standalone repository**: `.github/workflows/ci.yml` lives inside this project folder. GitHub Actions picks it up once this is published as its own repository; inside a subfolder of a larger repository it does not run.
- **Streaming usage is an estimate**: the streaming API returns text only, no usage. Usage is estimated from character count and marked "estimated". Trust the CloudBase console.
- **Temperature support is not verified**: handled by retrying without it when rejected.
- **Working days ignore public holidays**: the date-difference tool only skips Saturday and Sunday.
- **Switching language does not re-translate one-off results already shown**, see FAQ 9.
- **No WeChat DevTools was available**: import, WXML/WXSS rendering, the real look of light/dark themes, canvas drawing, and on a real device streaming, image generation, saving to album, clipboard, `wx.shareFileMessage` and `wx.chooseMessageFile` are all unverified.

## Roadmap

- Walk through every page in DevTools and on a real device, fix rendering and interaction issues, add the downloadFile domain.
- Exact usage from official usage data, if quota source and billing details become available.
- Image input in chat, session search, export to Markdown.
- Image files in backups (size-limited, needs chunking or cloud storage).
- More local tools; holiday table for working-day calculation.
- More UI languages.

## Compliance statement

This project only makes normal calls from inside the mini program. **It does not provide an API gateway, reverse proxy, access token forwarding or any other feature that bypasses the Growth Plan's quota source governance**, and the source contains no such code. Do not use it for anything that violates WeChat or Tencent Cloud platform rules or local law. Review AI-generated content before you use it.

## Privacy list

Declare these in the mini program console under Settings → Service content declaration → User privacy protection guide:

| API | Item to declare | Purpose |
|---|---|---|
| `wx.setClipboardData` / `wx.getClipboardData` | Clipboard | One-tap copy of results |
| `wx.saveImageToPhotosAlbum` | Album (write only) | Save generated images and QR codes |
| `wx.chooseMessageFile` | Selected photos or files | Import backup JSON |

Notes:

- Chat content and prompts are sent to the CloudBase AI model service. That is required for AI features.
- History, favorites, settings and usage stay on the device. Nothing is uploaded to any server of ours.
- This project does not set `__usePrivacyCheck__`. The official text has no direct description of that switch, so this is **not verified**.

## Third-party libraries

| Name | License | Purpose | Source |
|---|---|---|---|
| qrcode-generator 1.4.4 (by Kazuhiko Arase) | MIT | QR code generation, file `utils/qrcode.js`. Only a source and license note was added to the file header; the library code is unchanged | [https://unpkg.com/qrcode-generator@1.4.4/qrcode.js](https://unpkg.com/qrcode-generator@1.4.4/qrcode.js) |
| eslint (dev dependency, not in the mini program package) | MIT | Linting | [https://eslint.org](https://eslint.org) |
| @eslint/js, globals (dev dependencies, not in the package) | MIT | ESLint recommended rules and global variable tables | [https://www.npmjs.com/package/globals](https://www.npmjs.com/package/globals) |

There are no runtime npm dependencies.

## Development and self-check

Node 20 is recommended (CI uses Node 20):

```bash
npm ci                 # installs dev dependencies such as ESLint from package-lock.json (same as CI)
npm run lint           # ESLint, must be 0 errors and 0 warnings
node --test            # unit and flow tests
node scripts/check.js  # static checks (13 rules: page files, event bindings, secrets, environment ID, model allowlist, locale key parity, community files, etc.)
node scripts/pack.js   # optional: build a zip in the parent folder (not committed)
```

Layout: `pages/` (each page has `index.*` plus pure-function `logic.js`), `components/` (shared `dl-*` components), `custom-tab-bar/`, `utils/` (storage, theme, backup, Markdown, i18n, etc.), `services/` (`ai.js` is the only place that calls `wx.cloud.extend.AI`), `config/` (models, tools, templates, demo data), `locales/` (Chinese and English packs), `test/`, `scripts/`. Design docs are in `docs/specs/`.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for the process and code style, and [CHANGELOG.md](CHANGELOG.md) for release notes. New issues must use a template (bug report or feature request). For how-to questions, use Discussions (the link is in `.github/ISSUE_TEMPLATE/config.yml`; replace `<owner>/<repo>` once the repository is published).

## Security

Please **do not** report security vulnerabilities in public issues. Follow [SECURITY.md](SECURITY.md) to report them privately through GitHub Private vulnerability reporting, which a maintainer has to enable in the repository settings. This project has no server and no cloud functions, and stores no secrets in the source.

## Code of conduct

By taking part in this project you agree to follow [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) (Contributor Covenant 2.1, English original plus the official Chinese translation).

## License

[MIT](LICENSE), Copyright (c) 2026 Xiaoding Studio.

## Self-test results

Run on 2026-12-30 (round 3) with Node 24 (and once more on Node 20 in a clean clone, following the CI steps), with no WeChat DevTools. The review fixes are recorded in [docs/review-2026-12.md](docs/review-2026-12.md) (Chinese).

| Category | Content |
|---|---|
| **Verified** (really executed in Node) | `node --test`: all 437 tests pass (round 3 adds tool alignment, orphan file cleanup, demo image restore and community file checks; Markdown parsing, storage limits and dedupe, backup export / validate / import / rollback round trip with per-entry filtering and rollback failure reporting, no resend after a stream request, streaming idle timeout, late image results and retry confirmation, demo mode when envId is malformed, nav bar titles of background pages after a language switch, token estimation, Base64, theme resolution, model retirement, AI error normalization, pure functions of the 11 tools and 12 templates, QR matrix generation and Chinese UTF-8, demo-mode routing and sample data, locale key parity and language switching flows). `node scripts/check.js`: 13 static rules pass (rule 13 checks the community files). `npx eslint .`: 0 errors, 0 warnings (`utils/qrcode.js` is third-party source and is not linted). `wx.cloud.extend` appears only in `services/ai.js` and no source file hardcodes an environment ID. The sanitization search results are in [docs/脱敏自查.md](docs/脱敏自查.md) (Chinese) |
| **Simulated** (fake `wx`, injected fake AI, real page objects, not a device) | Chat streaming chunks, stop, downgrade, error retry, regenerate, multiple sessions, interrupted marker; image success / timeout / late arrival / shown even when the gallery write fails / save / gallery; setup page reason text and copy feedback; copywriting generation and favorites; data and tap logic of Home, favorites, settings, usage, backup, About and Me; copy and recents in tool pages; full chat and image flows in demo mode; stopping generation on page unload and when going to background |
| **Not verified** | Rendering of the round-3 additions (the "Encode (URL-safe)", "Indent with tabs" and "PascalCase" buttons and the "UTF-8 bytes" count); whether `onShow` fires after the preview closes and when orphan files get deleted; `removeSavedFile` on a real device; support for `\p{...}`, sticky regexes and `Intl.Collator` across WeChat's JS engines; importing into DevTools; all WXML/WXSS rendering and the real look of light/dark themes; real device on base library 3.17.4; the real return shape of `wx.cloud.extend.AI`, real streaming and temperature handling; real image generation and saving to album; real cloud calls and quota deduction; clipboard, `chooseMessageFile` and `shareFileMessage` on a device; canvas 2d QR drawing; WXML layout in the English UI, navigation bar titles and custom tab bar refresh on language change; long-press gestures, `textarea` auto height, `showModal editable`; real quota and moderation error objects; real behavior of `darkmode` without `theme.json`; downloadFile domain; an actual GitHub Actions run; the real effect of `packOptions.ignore` in DevTools; whether DevTools logs a "module not found" message when `config.js` is missing; long-press save in `wx.previewImage`; real server idle gaps while streaming and late image arrivals |
