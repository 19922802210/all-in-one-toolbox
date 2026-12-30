# Freelance Portfolio & Quote Kit

[中文](README.md) | English

A local web page for freelance designers: a portfolio, a quote calculator, English message templates and an order log. No external dependencies, works offline, and data stays in this browser's localStorage. Nothing is uploaded.

## Features
- Portfolio: add, edit and delete cards; categories Logo / Brand identity / Poster / Other; local image preview (never uploaded); search titles and notes and filter by category.
- Quote calculator: service, number of deliverables, revision rounds, delivery days and rush give a price range plus an English quote message you can copy in one click. Unit prices, included revision rounds, the extra revision fee, rush surcharge, currency and standard days per service can be changed and saved.
- 8 English message templates: order confirmation, brief check, first draft, revision policy, delay notice, final delivery, feedback request and polite decline. You can edit, save and restore each one. Fill in "Client name" and "Project name", and Copy replaces `{name}` and `{project}` before copying the full text (empty values leave the placeholder as it is; `{name}`, `$&` and similar text inside a value stays unchanged). If automatic copying fails, a dialog opens with the text already selected.
  - The "Feedback request" template only politely asks for honest feedback. On Fiverr and similar platforms, don't offer discounts, gifts or extra work for reviews, and don't ask for five stars or a positive review. That breaks their review policies.
- Order log: client name, project, amount, currency, status (Awaiting payment / In progress / Ready to deliver / Completed / Cancelled) and due date. Unfinished orders past their due date are marked red and listed in a bar at the top. On the due date itself the order shows "Due today" and is not overdue. Completed and cancelled orders are never flagged. Sort order: overdue first, then open orders (nearest due date first, no due date last), then completed and cancelled.
- Chinese / English interface: the language button at the top right switches between 中文 and English (it shows the language you'll switch to). The default follows the browser language and the choice is saved in `fk_lang`. Switching redraws the page right away without a reload, and anything you've typed but not saved stays. The English quote message and the 8 English template bodies are client-facing text, so they don't change with the UI language. Categories and order statuses are still stored in Chinese and only translated on screen, so old backups import as before. See `docs/i18n-2026-12.md`.
- Three theme modes (System / Light / Dark), layouts for phones and large screens, empty / loading / error states, double-click protection (buttons stay locked for 0.4 s after an action finishes), and JSON backup export and import. Several open tabs stay in sync automatically.

## Running and importing
Open `index.html` in a browser (double-click it; no server or network needed).
Logic and dictionary tests: `node --test test/lib.test.js test/ui.test.js test/i18n.test.js` (Node 18+).
UI smoke tests (bring your own jsdom; it isn't included): `NODE_PATH=<node_modules containing jsdom> node --test test/smoke/smoke-jsdom.js`.
Import a backup: click "Import backup" at the top right, choose a JSON file you exported earlier and confirm. This replaces the current data. The import checks that the file comes from this tool and is version 1, then checks every record. Invalid records are skipped and counted. If writing fails halfway, everything is restored to how it was before the import. Importing the same file twice gives the same result.

## Quote formula
```
base         = unit price × deliverables
revisionFee  = max(0, revision rounds − included rounds) × revision fee % × base
rush         = Rush is ticked OR delivery days < the service's standard days (counted once even if both apply)
total        = (base + revisionFee) × (rush ? 1 + rush % : 1), rounded to the cent
range        low = total × 0.9, high = total × 1.2, both rounded to a multiple of 5
             when total > 0: low is at least 5 and high is never below low; when total = 0 (unit price 0) it shows 0 - 0 with a warning
```
Input corrections (listed under the quote):
- Deliverables: empty, invalid or below 1 counts as 1; decimals round up (never under-quote).
- Revision rounds: empty or negative counts as 0; decimals round up. Fewer rounds than included don't lower the price.
- Delivery days: empty uses the service's standard days (no rush); below 1 counts as 1 day (which triggers rush); decimals round down.
- Currency must be a 3-letter code (USD, EUR, CNY…). Amounts in the English message use thousands separators, e.g. `USD 2,105 - 2,810`.
Defaults (USD): Logo 150 each, 5 standard days; Brand identity 600 each, 10 days; Poster 100 each, 3 days; Other 80 each, 3 days; 2 revision rounds included; +10% per extra round; +30% for rush.
Example 1: Logo × 2, 4 revision rounds, 5 days, no rush: base 300, extra revisions 2 × 10% × 300 = 60, total 360, range 325 - 430 (324→325, 432→430).
Example 2: Brand identity × 3, 2 revision rounds, 1 day (under the standard 10, so rush applies automatically): base 1800, total 1800 × 1.3 = 2340, range 2,105 - 2,810.
These are only sample defaults. Set your own under "Prices and rules".

## Backing up your data
- Click "Export backup" to download `freelance-kit-backup-<date>.json` (portfolio items with images, settings, templates and orders).
- Data lives in browser storage. Clearing site data or switching browsers or computers loses it, so export regularly.

## Interface and themes
- Uses the orange theme from the "Unified UI spec for web tools v1". All colors come from the spec variables (`--bg`, `--card`, `--text`, `--primary`, `--accent-text`, `--danger`…), with a light and a dark set at the top of `style.css`.
- The theme button cycles System → Light → Dark and shows the current mode. The choice is stored in `fk_theme` (only `light` / `dark`; the key is removed for System, and values saved by older versions keep working). In System mode the page follows OS changes immediately. A small script in `<head>` sets the theme and the page language before the stylesheet loads, so dark-mode users don't see a white flash.
- Portfolio images are cropped to 4:3 with `object-fit:cover`; one column on phones, two on tablets, more on desktops. Click an image to open a preview (`object-fit:contain`, showing the stored compressed version with a longest side of 1024). Close it with Esc, by clicking the backdrop, or with "Close".
- The English quote message and template bodies use a monospace font, and long words and URLs wrap instead of breaking the layout.
- Overdue orders get a red "Overdue" tag and a red bar on the left of the card; "Due today" is a yellow tag and "Completed" a green one.
- Portfolio and order lists have empty states (with "Add your first item" / "Add your first order"), a no-results state with "Clear filters", and a loading state. If one kind of data can't be read, its area shows an error with "Try again" and "Import backup".
- Keyboard focus has an orange ring; buttons are at least 44px tall on phones and touch screens; reduced-motion settings are respected; printing uses black on white and hides buttons and navigation.

## Images and storage
A chosen image is decoded locally (preferably with `createImageBitmap`, which decodes off the main thread and applies EXIF orientation; otherwise `img.decode()`, then FileReader), scaled with a canvas so the longest side is at most 1024, and encoded asynchronously as JPEG at quality 0.7. Each image ends up roughly tens to two hundred KB. Nothing is uploaded.
JPG, PNG, WebP and GIF are supported. HEIC only works in browsers that can decode it (such as Safari); others ask you to export a JPG first. SVG isn't supported (export PNG or JPG). Files are limited to 20 MB and 60 megapixels.
Images in the list only load when scrolled near (IntersectionObserver).
localStorage usually holds about 5 MB, so many images will fill it. If a newly chosen image doesn't fit, only the text is saved and you get a warning; images already saved are never deleted. Other failed writes are rolled back with a message. At that point, export a backup and delete old items.

## Known issues
- The interface was checked with screenshots in headless Chromium (see "Self-tests"). It hasn't been checked in Safari, Firefox or on real phones; EXIF orientation, real compression time for large images and touch feel are unverified. See `docs/review-2026-12.md` and `docs/ui-2026-12.md`.
- Under `file://`, copying may fall back to execCommand, which fails in some browsers. When it does, a dialog opens with the text selected for manual copying.
- Compressed images are JPEG, so transparent backgrounds turn white; animated images keep only the first frame; there's no way to remove just the image yet.
- No currency conversion; the currency is only a label in the message. Orders saved by older versions have no currency; edit and save once to add it.
- Delete, restore and import use the browser's native confirm dialog, so its buttons (OK / Cancel) follow the browser language, not the UI language.
- If two tabs save the same kind of data within milliseconds of each other, the later save still wins (normally the `storage` event keeps tabs in sync).

## Self-tests
- Unit tests: `node --test test/lib.test.js`, 22 passing (quote edge cases, floating point, message plurals / thousands separators / currency, template replacement with special characters, template policy wording, overdue and time zones, order sorting, import validation and XSS cleaning, image allowlist).
- Bilingual checks: `node --test test/i18n.test.js`, 11 passing (zh/en keys match, no empty values, matching placeholders, no Chinese in English, every `data-i18n*` key exists, the head script sets `lang`, a JS source scan for untranslated Chinese strings with a self-check, English quote warnings and backup errors, `t()` / `tn()`).
- jsdom smoke tests: `NODE_PATH=/opt/kiro-agent/node_modules node --test test/smoke/smoke-jsdom.js`, 23 passing, including 3 bilingual cases (English by default, no Chinese on any tab, enum display mapping, English messages and imports, switching keeps unsaved input, the language survives a reload, exported data is unchanged). Canvas, createImageBitmap, IntersectionObserver and the clipboard are stubbed in jsdom.
- UI acceptance: `node --test test/ui.test.js`, 9 passing (spec variable names and values, text/background contrast ≥ 4.5:1 in both themes, no old blue primary, color-scheme, `:focus-visible`, reduced motion, white print background, anti-flash script position, English wrapping / 4:3 images / single column on phones / overdue tag style).
- Real browser (headless Chromium, Dec 2026): Chinese UI at 320 / 375 / 768 / 1440 in light and dark, 64 screenshots; English UI at 320 / 375 / 1440 in light and dark, 42 screenshots. No horizontal overflow, console errors or failed requests.
- Not verified: Safari, Firefox; real touch devices; OS theme changes while the page is open (the code listens for them, but jsdom has no matchMedia and Chromium screenshots use the start-up scheme); real printouts.

## Review notes (summary)
- `docs/review-2026-12.md` (Chinese): a full code review. High-severity fixes covered unescaped backup fields that could run script, broken backups that stopped the page from loading, image compression that could hang, empty price fields saved as 0, and partial writes during import. Medium and low items covered quote rounding and input corrections, the wording of the English message and templates (no deposits, no review pressure), double clicks, large-image decoding, lazy loading, storage-full fallbacks, multi-tab sync, and currency on orders.
- `docs/ui-2026-12.md` (Chinese): the UI unification against the spec: spec color variables and the orange theme, three theme modes with an anti-flash script, spacing and type scales, focus rings, touch sizes, empty / loading / error states, the image preview dialog and the overdue tag.
- `docs/i18n-2026-12.md` (Chinese and English): this bilingual round.

## Future ideas
Store images in IndexedDB to get past the quota; export orders as CSV; PDF quotes; multiple currencies.

## Dependencies
No third-party libraries.
