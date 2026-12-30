# Toolbox (综合工具箱)

[中文](README.md) | English

Ding Laoban's personal tool repository: one WeChat mini program, its open-source template, five local web tools and one studio website.
Each sub-project lives in its own folder and none depends on another. The web tools need no build step: double-click `index.html` and they work, and their data stays in your own browser.

> Keep the repository **private**. The personal edition of the mini program contains a cloud environment ID; see [docs/脱敏复查-2026-12.md](docs/脱敏复查-2026-12.md) (privacy review, in Chinese).

Folder names are in Chinese and are kept as they are; the English names below are the names used in each project's English README.

## Project map

| Project | Folder | Type | Entry point | Status |
|---|---|---|---|---|
| Toolbox mini program (personal edition) | [`综合工具箱-20261229/`](综合工具箱-20261229/) | WeChat mini program | Import the folder into WeChat DevTools | Usable; two review rounds merged (#13, #26); Chinese-only interface (personal edition), use the open-source template for English |
| CloudBase AI Starter (open-source template) | [`cloudbase-miniapp-ai-starter/`](cloudbase-miniapp-ai-starter/) | WeChat mini program template | Import into WeChat DevTools; demo mode when not configured | Usable; three review rounds merged (#14, #29, #31); Chinese & English interface; not public, no release yet |
| Mall Property Office Toolbox | [`商场物业办公工具台-20261229/`](商场物业办公工具台-20261229/) | Local web page | `index.html` | Usable; review, orange theme and round two merged (#12, #20, #28); Chinese & English interface pending merge (#36) |
| Xiaoding Studio website (new version) | [`XiaodingStudio网站新版-20261229/`](XiaodingStudio网站新版-20261229/) | Static website | `index.html`, `about.html` | Usable; review and round two merged (#11, #25); Chinese & English interface (bilingual from the start); **not deployed**, placeholders still to be replaced |
| AI Subscriptions & Quotas | [`AI订阅与额度看板-20261229/`](AI订阅与额度看板-20261229/) | Local web page | `index.html` | Usable; review and orange theme merged (#15, #21); Chinese & English interface merged (#32) |
| Freelance Portfolio & Quote Kit | [`接单作品集与报价工具-20261229/`](接单作品集与报价工具-20261229/) | Local web page | `index.html` | Usable; review and orange theme merged (#17, #23); Chinese & English interface merged (#34) |
| Personal Toolkit (web) | [`个人工具集网页版-20261229/`](个人工具集网页版-20261229/) | Single-file web page | `index.html` | Usable; review and orange theme merged (#16, #24); Chinese & English interface pending merge (#35) |
| Domain & Cloud Ledger | [`域名与云资源台账看板-20261229/`](域名与云资源台账看板-20261229/) | Local web page | `index.html` | Usable; review and orange theme merged (#18, #22); Chinese & English interface merged (#33) |
| Work records | [`dinglaoban-toolbox-work/`](dinglaoban-toolbox-work/) | Documents | [`总单.md`](dinglaoban-toolbox-work/总单.md) | Original requests and process notes (Chinese), read-only |

"Usable" means the features are done and the automated tests pass. The "Known issues" and "Test results" sections of each project's README state honestly what has not been verified on real devices. "Pending merge" means the PR is not merged yet, so on this branch that project still has a Chinese-only interface.

Item-by-item acceptance results, test counts and the things you need to do yourself are in [docs/验收清单-2026-12.md](docs/验收清单-2026-12.md) (acceptance checklist, Chinese and English side by side).

## How to use each project

### Toolbox mini program (personal edition)
- What it does: AI chat, AI images, a copy workshop (12 templates), 11 local tools, plus themes, usage, saved items and backup / restore.
- Run: WeChat DevTools → import `综合工具箱-20261229/` → enter your own AppID → preview or upload a trial version. Step by step in the [README](综合工具箱-20261229/README.md) / [README.en](综合工具箱-20261229/README.en.md).
- Tests: in that folder run `node --test` and `node scripts/check.js`.
- Limits: an individual-owned mini program can only be used as a trial version; behaviour on real devices is not verified; the interface is Chinese only (the open-source template has English).

### CloudBase AI Starter (cloudbase-miniapp-ai-starter)
- What it does: a CloudBase AI mini program template derived from the personal edition with personal data removed. Chinese and English, MIT license.
- Run: copy `config.example.js` to `config.js` and fill in the envId; without it the template starts in demo mode. See the [README](cloudbase-miniapp-ai-starter/README.md) / [README.en](cloudbase-miniapp-ai-starter/README.en.md).
- Tests: `npm ci && npx eslint . && node --test && node scripts/check.js`.

### Mall Property Office Toolbox
- What it does: shift rota, attendance stats, archive box register, night patrol sheet and a dashboard; export to Excel and print on landscape A4.
- Run: double-click `index.html`; works offline. Data is stored in the browser's localStorage.
- Backup: "导出备份（JSON）" (export backup) on the page; on a new computer use "导入备份" (import backup).
- Tests: `node --test test/*.test.js`.
- English: the English interface and English README arrive with #36.

### Xiaoding Studio website (new version)
- What it does: website for a brand identity and visual design studio, in Chinese and English with light and dark themes. The work section shows concept pieces labelled Concept Work.
- Run: double-click `index.html` to preview locally. Deployment is described in the [README](XiaodingStudio网站新版-20261229/README.md) / [README.en](XiaodingStudio网站新版-20261229/README.en.md) (Cloudflare Pages; this repository has not deployed it).
- Tests: `node --test test/*.test.js` and `node --check js/*.js`. The jsdom behaviour tests and the browser tests need `NODE_PATH` and `CHROMIUM_PATH`; see the project README.
- Before going live: replace `{{SITE_URL}}`, `{{CONTACT_EMAIL}}` and `{{FIVERR_URL}}` using the table in the README, and change the sample prices to real ones.
- Lighthouse (measured on the home page with headless Chromium): performance / accessibility / best practices are all 100. SEO is 83 with the placeholders and 100 once a real domain is filled in. Details under "Lighthouse" in the project README.

### AI Subscriptions & Quotas
- What it does: tracks subscriptions, free quotas and API balances across AI platforms, counts down to due dates, and totals monthly spend (each currency separately).
- Run: double-click `index.html`. Backup: export / import JSON.
- Tests: `node --test test/*.test.js`.

### Freelance Portfolio & Quote Kit
- What it does: portfolio cards (local images, never uploaded), a quote calculator (formula in the README), 8 English message templates, and an order log with overdue reminders.
- Run: double-click `index.html`. Backup: export / import JSON.
- Tests: `node --test test/lib.test.js test/ui.test.js test/i18n.test.js`; the jsdom smoke test is described in the project README.

### Personal Toolkit (web)
- What it does: 11 tools: timestamp, JSON, character count, dedupe / sort, letter case, URL, Base64, random password, date difference, unit conversion and QR code.
- Run: a single `index.html` that you can copy to a USB stick or phone and open offline. There is no data to back up (only the theme preference is stored).
- Tests: `node --test` (no arguments) and `node scripts/check.js`.
- English: the English interface and English README arrive with #35.

### Domain & Cloud Ledger
- What it does: expiry reminders for domains and cloud resources (VPS, cloud desktops, free tiers), lists of items due in 30 / 90 days, and an estimated yearly cost.
- Run: double-click `index.html`. Backup: export / import JSON.
- Tests: `node --test test/*.test.js`.

## Screenshots

Desktop dark / mobile light. All screenshots and how they were made are in [docs/screenshots/](docs/screenshots/). All current screenshots show the Chinese interface; English screenshots will be generated together after #35 and #36 are merged.

**Mall Property Office Toolbox** (shift rota, demo data)

<img src="docs/screenshots/office-desktop-dark-en.jpg" width="640" alt="Mall Property Office Toolbox, desktop, dark"> <img src="docs/screenshots/office-mobile-light-en.jpg" width="180" alt="Mall Property Office Toolbox, mobile, light">

**Xiaoding Studio website** (home page)

<img src="docs/screenshots/studio-desktop-dark-en.jpg" width="640" alt="Xiaoding Studio website, desktop, dark"> <img src="docs/screenshots/studio-mobile-light-en.jpg" width="180" alt="Xiaoding Studio website, mobile, light">

**AI Subscriptions & Quotas** (after loading the demo data)

<img src="docs/screenshots/aiboard-desktop-dark-en.jpg" width="640" alt="AI Subscriptions & Quotas, desktop, dark"> <img src="docs/screenshots/aiboard-mobile-light-en.jpg" width="180" alt="AI Subscriptions & Quotas, mobile, light">

**Freelance Portfolio & Quote Kit** (quote calculator: Alex, Logo × 2, 4 revisions)

<img src="docs/screenshots/freelance-desktop-dark-en.jpg" width="640" alt="Freelance Portfolio & Quote Kit, desktop, dark"> <img src="docs/screenshots/freelance-mobile-light-en.jpg" width="180" alt="Freelance Portfolio & Quote Kit, mobile, light">

**Personal Toolkit (web)** (JSON formatting example)

<img src="docs/screenshots/toolset-desktop-dark-en.jpg" width="640" alt="Personal Toolkit, desktop, dark"> <img src="docs/screenshots/toolset-mobile-light-en.jpg" width="180" alt="Personal Toolkit, mobile, light">

**Domain & Cloud Ledger** (summary tab, demo data)

<img src="docs/screenshots/ledger-desktop-dark-en.jpg" width="640" alt="Domain & Cloud Ledger, desktop, dark"> <img src="docs/screenshots/ledger-mobile-light-en.jpg" width="180" alt="Domain & Cloud Ledger, mobile, light">

## Data and privacy

- The web tools keep their data only in the current browser's localStorage and upload nothing. Switching browsers, clearing the cache or moving the files (a different `file://` path) all make the old data invisible, so save a JSON file regularly with each tool's backup export.
- Demo data only uses made-up names and companies such as 张三, 李四, Alex, 示例公司 (Example Co.) and example.com.
- The repository contains no keys, passwords or AppSecret. The review record is in [docs/脱敏复查-2026-12.md](docs/脱敏复查-2026-12.md).

## Third-party code

| Name | Version | Used in | License |
|---|---|---|---|
| SheetJS (xlsx) | 0.18.5 | Excel export / import in the Mall Property Office Toolbox | Apache-2.0 |
| qrcode-generator (Kazuhiko Arase) | 1.4.4 | QR codes in the mini program, the open-source template and the Personal Toolkit | MIT |

Each project's README gives the exact source. The open-source template's development dependency (ESLint) is only used during development and is not packaged into the mini program.

## Changelog

See [CHANGELOG.md](CHANGELOG.md).
