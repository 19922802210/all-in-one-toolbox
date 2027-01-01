# Toolbox Hub / 工具箱中枢

[中文](README.md) | English

A personal tool repository: one WeChat mini program, its open-source template and four local web tools.
Each sub-project lives in its own folder and none depends on another. The web tools need no build step: double-click `index.html` and they work, and their data stays in your own browser.

> The repository no longer contains the real cloud environment ID (it now lives in a local `config.js`), but older values remain in git history; see [docs/脱敏复查-2026-12.md](docs/脱敏复查-2026-12.md) (privacy review, in Chinese).

Folder names are in Chinese and are kept as they are; the English names below are the names used in each project's English README.

## Project map

| Project | Folder | Type | Entry point | Status |
|---|---|---|---|---|
| All-in-One Toolbox mini program (deluxe edition) | [`all-in-one-toolbox/`](all-in-one-toolbox/) | WeChat mini program | Import the folder into WeChat DevTools | Usable; two review rounds merged (#13, #26); continuing draft #54 with in-chat draw mode, photo OCR, photo translate, attachments and export, bilingual UI and three theme modes; export the private deluxe edition with `scripts/export-private.js` |
| All-in-One Toolbox mini program (lite edition) | [`all-in-one-toolbox-lite/`](all-in-one-toolbox-lite/) | WeChat mini program | Import the folder into WeChat DevTools | Usable; chat + image generation only, photos/images and Excel/Word/PDF via the cloud function, bilingual UI and three theme modes |
| CloudBase AI Starter (open-source template) | [`cloudbase-miniapp-ai-starter/`](cloudbase-miniapp-ai-starter/) | WeChat mini program template | Import into WeChat DevTools; demo mode when not configured | Usable; three review rounds merged (#14, #29, #31); Chinese & English interface; not public, no release yet |
| Property Office Toolbox | — | — | — | Moved to a private repository; not in this repository |
| Xiaoding Studio website | — | — | — | Moved to a private repository; not in this repository |
| AI Subscriptions & Quotas | [`AI订阅与额度看板-20261229/`](AI订阅与额度看板-20261229/) | Local web page | `index.html` | Usable; review and orange theme merged (#15, #21); Chinese & English interface merged (#32) |
| Freelance Portfolio & Quote Kit | [`接单作品集与报价工具-20261229/`](接单作品集与报价工具-20261229/) | Local web page | `index.html` | Usable; review and orange theme merged (#17, #23); Chinese & English interface merged (#34) |
| All-in-One Toolbox (Web) | [`all-in-one-toolbox-web/`](all-in-one-toolbox-web/) | Single-file web page | `index.html` | Usable; review and orange theme merged (#16, #24); Chinese & English interface merged (#35) |
| Domain & Cloud Ledger | [`域名与云资源台账看板-20261229/`](域名与云资源台账看板-20261229/) | Local web page | `index.html` | Usable; review and orange theme merged (#18, #22); Chinese & English interface merged (#33) |
| Work records | [`toolbox-hub-work/`](toolbox-hub-work/) | Documents | [`总单.md`](toolbox-hub-work/总单.md) | Original requests and process notes (Chinese), read-only |

"Usable" means the features are done and the automated tests pass. The "Known issues" and "Test results" sections of each project's README state honestly what has not been verified on real devices. As of #38 every PR is merged and no unmerged branches remain.

Item-by-item acceptance results, test counts and the things you need to do yourself are in [docs/验收清单-2026-12.md](docs/验收清单-2026-12.md) (acceptance checklist, Chinese and English side by side).

## How to use each project

### All-in-One Toolbox mini programs (deluxe and lite)
- Deluxe (`all-in-one-toolbox/`): AI chat (image/text/PDF/DOCX/XLSX attachments, draw mode, export, saved items, session management), AI images, a copy workshop (12 templates), a toolbox showing unit converter, word count and currency converter (8 legacy tools keep their pages but are hidden from the entries), photo OCR, photo translate, bilingual Chinese/English UI, light/dark/system themes, usage, saved items and backup / restore; the optional `cloudfunctions/document-bridge` function parses and exports documents.
- Lite (`all-in-one-toolbox-lite/`): chat + image generation only; photos/images and Excel/Word/PDF via the cloud function, with image generation invoked from the composer and posted back into the chat; bilingual and three themes too.
- Private deluxe: run `node scripts/export-private.js <outDir outside the repo>` in `all-in-one-toolbox/` and push the exported folder to your own private repo; the script never reads or writes real env IDs or AppIDs.
- Run: WeChat DevTools → import the folder → enter your own AppID → preview or upload a trial version. Details in the deluxe [README.en](all-in-one-toolbox/README.en.md) and the lite README.
- Tests: in the edition's folder run `node --test`, `node scripts/check.js`, `node scripts/verify-import.js --zip`; document tests are described in the deluxe README.
- Limits: an individual-owned mini program can only be used as a trial version; behaviour on real devices is not verified; neither edition's cloud function has been deployed for real and two-account isolation is untested.

### CloudBase AI Starter (cloudbase-miniapp-ai-starter)
- What it does: a CloudBase AI mini program template derived from the personal edition with personal data removed. Chinese and English, MIT license.
- Run: copy `config.example.js` to `config.js` and fill in the envId; without it the template starts in demo mode. See the [README](cloudbase-miniapp-ai-starter/README.md) / [README.en](cloudbase-miniapp-ai-starter/README.en.md).
- Tests: `npm ci && npx eslint . && node --test && node scripts/check.js`.

### AI Subscriptions & Quotas
- What it does: tracks subscriptions, free quotas and API balances across AI platforms, counts down to due dates, and totals monthly spend (each currency separately).
- Run: double-click `index.html`. Backup: export / import JSON.
- Tests: `node --test test/*.test.js`.

### Freelance Portfolio & Quote Kit
- What it does: portfolio cards (local images, never uploaded), a quote calculator (formula in the README), 8 English message templates, and an order log with overdue reminders.
- Run: double-click `index.html`. Backup: export / import JSON.
- Tests: `node --test test/lib.test.js test/ui.test.js test/i18n.test.js`; the jsdom smoke test is described in the project README.

### All-in-One Toolbox (Web)
- What it does: 11 tools: timestamp, JSON, character count, dedupe / sort, letter case, URL, Base64, random password, date difference, unit conversion and QR code.
- Run: a single `index.html` that you can copy to a USB stick or phone and open offline. There is no data to back up (only the theme preference is stored).
- Tests: `node --test` (no arguments) and `node scripts/check.js`.
- English: language switch in the header; see the [README.en](all-in-one-toolbox-web/README.en.md).

### Domain & Cloud Ledger
- What it does: expiry reminders for domains and cloud resources (VPS, cloud desktops, free tiers), lists of items due in 30 / 90 days, and an estimated yearly cost.
- Run: double-click `index.html`. Backup: export / import JSON.
- Tests: `node --test test/*.test.js`.

## One-click acceptance (runs on a Linux cloud machine)

```bash
bash acceptance.sh --install   # first time: install test deps (jsdom, playwright-core) and Chromium, then run everything
bash acceptance.sh             # afterwards; only some projects: bash acceptance.sh aiboard ledger
```

On Windows / macOS you can also run `node tools/acceptance/run.js`. What it checks:

- **Three mini programs** (deluxe `all-in-one-toolbox`, lite `all-in-one-toolbox-lite`, and the starter `cloudbase-miniapp-ai-starter`): unit tests, static rules and the import pre-check. The pre-check verifies that `project.config.json` has no hard-coded AppID (tourist ID included), that page and component files are all present, that JSON and JS are valid and that WXML tags are closed. `--zip` packs first, then checks the packed result.
- **Mini-program document test dependencies are installed automatically**: Python's python-docx / openpyxl / reportlab / pypdf at the exact versions in `all-in-one-toolbox/scripts/requirements-documents.txt` go into `tools/acceptance/.venv` (skipped when a usable interpreter already exists or `DOCS_PYTHON` is set); the `document-bridge` cloud function's Node dependencies are installed with `npm ci` from its own `package-lock.json` into `tools/acceptance/cloud/node_modules` and exposed to both mini-program test suites through `NODE_PATH`, so the lite edition keeps no `node_modules` in its folder.
- **The 4 web projects**: unit tests, smoke tests and a real-browser (headless Chromium) acceptance:
  - pages open without script errors;
  - every button does something when clicked;
  - no Chinese is left in the English UI;
  - no horizontal overflow at 320 / 375 / 1440 px;
  - the three-way theme cycles system → light → dark → system on desktop and mobile, and the choice survives a reload.
- **Pinned versions**: jsdom 26.1.0 and playwright-core 1.66.1, locked in `tools/acceptance/package-lock.json`; Python document packages pinned in `requirements-documents.txt`; cloud function dependencies pinned in `cloudfunctions/document-bridge/package-lock.json`. The first run installs them automatically, and those copies always win over other versions on an external NODE_PATH. Also tested with jsdom 31.3.0 on Node 24.22.1.
- **Browser**: uses `CHROMIUM_PATH`, then common folders and system installs (headless shell first), launching each candidate once to confirm it works. If none works, a **headless Chromium is downloaded automatically** into `tools/acceptance/.browsers` (~130 MB, once, git-ignored). Missing system libraries are installed automatically when running as root; otherwise the command is printed. Only if the download also fails (e.g. offline) is browser acceptance marked skipped, with the reason. `bash acceptance.sh --reinstall-browser` forces a fresh download.
- Steps with missing dependencies are marked skipped, never passed. The report is printed and written to `acceptance-report.md` in the system temp folder.
- What it can't cover: real import and compile in WeChat DevTools, real devices, and Safari / Firefox. DevTools has no official Linux build; see [docs/Linux云电脑测试方式.md](docs/Linux云电脑测试方式.md).

## Screenshots

Desktop dark / mobile light. All screenshots and how they were made are in [docs/screenshots/](docs/screenshots/). This gallery shows the English interface (files with the `-en` suffix); the Chinese set is linked from the Chinese README.

**AI Subscriptions & Quotas** (after loading the demo data)

<img src="docs/screenshots/aiboard-desktop-dark-en.jpg" width="640" alt="AI Subscriptions & Quotas, desktop, dark"> <img src="docs/screenshots/aiboard-mobile-light-en.jpg" width="180" alt="AI Subscriptions & Quotas, mobile, light">

**Freelance Portfolio & Quote Kit** (quote calculator: Alex, Logo × 2, 4 revisions)

<img src="docs/screenshots/freelance-desktop-dark-en.jpg" width="640" alt="Freelance Portfolio & Quote Kit, desktop, dark"> <img src="docs/screenshots/freelance-mobile-light-en.jpg" width="180" alt="Freelance Portfolio & Quote Kit, mobile, light">

**All-in-One Toolbox (Web)** (JSON formatting example)

<img src="docs/screenshots/toolset-desktop-dark-en.jpg" width="640" alt="All-in-One Toolbox (Web), desktop, dark"> <img src="docs/screenshots/toolset-mobile-light-en.jpg" width="180" alt="All-in-One Toolbox (Web), mobile, light">

**Domain & Cloud Ledger** (summary tab, demo data)

<img src="docs/screenshots/ledger-desktop-dark-en.jpg" width="640" alt="Domain & Cloud Ledger, desktop, dark"> <img src="docs/screenshots/ledger-mobile-light-en.jpg" width="180" alt="Domain & Cloud Ledger, mobile, light">

## Data and privacy

- The web tools keep their data only in the current browser's localStorage and upload nothing. Switching browsers, clearing the cache or moving the files (a different `file://` path) all make the old data invisible, so save a JSON file regularly with each tool's backup export.
- Demo data only uses made-up names and companies such as 张三, 李四, Alex, 示例公司 (Example Co.) and example.com.
- The repository contains no keys, passwords or AppSecret. The review record is in [docs/脱敏复查-2026-12.md](docs/脱敏复查-2026-12.md).

## Third-party code

| Name | Version | Used in | License |
|---|---|---|---|
| qrcode-generator (Kazuhiko Arase) | 1.4.4 | QR codes in the mini program, the open-source template and the All-in-One Toolbox (Web) | MIT |

Each project's README gives the exact source. The open-source template's development dependency (ESLint) is only used during development and is not packaged into the mini program.

## Changelog

See [CHANGELOG.md](CHANGELOG.md).
