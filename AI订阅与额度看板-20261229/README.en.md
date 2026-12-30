# AI Subscriptions & Quotas

[中文](README.md) | English

A local web page for tracking subscriptions, free quotas and API balances across AI platforms. No dependencies, works offline, and data stays in the browser's localStorage. All demo data uses fictional platform names.

## Features
- Platform cards: name, category (subscription / free quota / API), plan, total, used, quota unit, due date, renewal price, billing cycle (monthly / yearly), currency, an auto-renew switch (for your records only, nothing is charged), note, and website (http/https only).
- Countdown: blue notice within 30 days, yellow within 7, red within 3, grey once expired. After midnight it refreshes when you return to the page, or within a minute.
- Sort (due date / name / price), search (name / plan / note, ignoring case and full-width vs. half-width characters), and filter by category. Price sorting doesn't convert currencies: cards are grouped by currency, sorted by monthly price from high to low within each group, and cards without a price go last.
- Summary: monthly subscription spend (subscriptions only, not expired; each currency separately with no conversion; yearly prices count as 1/12, rounded to the cent after totalling), a list of items due within 30 days, and quota usage bars (yellow at 80%, red at 100%; when usage exceeds the total, the real percentage is shown with "over limit").
- Add, edit, delete (with confirmation) and duplicate cards. Duplicates get " (copy)", " (copy 2)", … in English or "（副本）", "（副本2）", … in Chinese, and the name stays within 40 characters.
- Bulk import by pasting JSON or choosing a file. Imported cards are added and never replace existing ones; exact duplicates are skipped; a card with an existing id but different content gets a new id; invalid items are skipped with a reason. Up to 1,000 cards or 2 MB per import. Export to JSON, which can be imported again.
- With several tabs open, saving in one tab updates the others.
- Light and dark themes, phone and large-screen layouts, empty / loading / error states, and protection against double clicks.
- Chinese and English UI: switch with the "EN / 中文" button in the header. The default follows the browser language and your choice is saved on this device. Switching redraws the page right away without reloading or losing what you've typed. Your data (platform names, notes, etc.) is shown as entered and never translated; the import/export format is unchanged and old backups import normally. In English, the demo data uses English fictional names. See `docs/i18n-2026-12.md`.
- The UI follows the repository's shared "Web tool UI spec v1" with an orange theme. The theme button cycles through system / light / dark and shows the current choice, with no flash on first load. Text contrast is at least 4.5:1 in both palettes. Countdown tags are red / yellow / blue / green / grey for ≤3 days / ≤7 days / ≤30 days / later / expired. Empty and error states include working action buttons. See `docs/ui-2026-12.md` (Chinese, with an English summary).

## Running and importing
- Run: open `index.html` in a browser. No server or internet connection needed.
- Import: click "Import JSON", then paste content or choose a file. The format is a file exported by this tool, or an array of cards, for example
  `[{"name":"Example AI","category":"sub","expireDate":"2027-01-15","price":20,"currency":"USD"}]`
  `category` is `sub` / `free` / `api`, `cycle` is `month` / `year`, dates are `yyyy-mm-dd`, numeric fields are non-negative numbers, and `autoRenew` is `true` / `false`.
- With no data yet, click "Load demo data".
- Language: click "EN" in the header to switch to English, and "中文" to switch back. The setting is stored under the localStorage key `ai-quota-board:lang`.

## Backing up data
Click "Export JSON" to get `ai-quota-board-<date>.json`, and import it to restore. Clearing site data in the browser erases localStorage, so export regularly. Use export/import to move to another browser or computer.

If local data is corrupted or contains invalid items, the original content is backed up to the localStorage key `ai-quota-board:v1:corrupt-backup` and a notice appears at the top of the page.

## Tests
- Unit tests: `node --test test/*.test.js`, 50 tests:
  - `core.test.js` (14): dates across the new year, countdown boundaries, validation, summary, sort and filter, export then import, storage persistence and fallback.
  - `review.test.js` (17): over-limit and empty totals, number and type validation, prototype-chain keys, price precision, yearly rounding, which cards count toward monthly spend, empty due dates and due today, price sorting across currencies, full-width search, duplicate naming, duplicate imports, oversized imports, dangerous links, normalizing on load, recovery after storage is full, `getItem` errors.
  - `ui.test.js` (9): spec token values, text/background contrast in both themes, no old blue accent, color-scheme / focus-visible / reduced motion, white print background, no-flash script position, countdown level colors.
  - `i18n.test.js` (10): matching keys and `{var}` placeholders in zh/en, no Chinese in English, matching demo data sets, HTML `data-i18n*` keys exist and the Chinese fallback matches the dictionary, every static Chinese string in HTML has a key, the no-flash script sets `lang`, no hard-coded Chinese strings in JS sources (with a self-test of the scanner), English output from core logic, `t()` / `tn()`.
- jsdom smoke test (install jsdom yourself; it isn't in the repo): `NODE_PATH=<node_modules containing jsdom> node test/smoke/smoke-jsdom.js`. It covers the empty state, demo data, red/yellow/grey levels, add and validation, persistence across reloads, search, bad JSON, XSS, corrupted storage, dirty data, double clicks on duplicate, over-limit display, money format, midnight rollover, multi-tab sync, duplicate imports, empty export, recovery after storage is full, the empty-state buttons, the "clear" button for empty filter results, and the three-state theme. The bilingual section checks: English by default in an English browser; no Chinese in visible text of the English empty state, demo data, form, import dialog and delete confirmation; plurals; switching with the form open keeps input; the language survives a reload; old Chinese backups import in English; the banner redraws on switch; a Chinese browser defaults to Chinese.
- The leak check was verified: temporarily adding a Chinese string to `app.js` or untagged Chinese text to the HTML makes the tests fail.
- Real browser (headless Chromium), bilingual round: 5 views (English empty state, English demo data, English form validation, English import error, switched back to Chinese) at 320 / 375 / 1440 px in light and dark, 30 screenshots, with no horizontal overflow and no console errors. The UI round before it took 24 screenshots at 320 / 375 / 768 / 1440 px with the same result. Safari / Firefox and real touch devices were not tested.
- The Dec 2026 review report is `docs/review-2026-12.md` (Chinese, with an English summary). In short, it fixed two high-severity issues (unvalidated data from storage, including `javascript:` links; tabs overwriting each other's changes) and a set of medium and low ones such as rounding, currency-aware price sorting, re-import doubling cards, import size limits, recovery after storage is full, and stale countdowns after midnight.

## Known issues
- The date picker and file picker ("Choose File / No file chosen") are drawn by the browser in the system language and don't follow the page language.
- When switching languages, a toast or form error already on screen isn't retranslated (toasts disappear after 3 seconds; form errors use the new language on the next submit).
- Layout and the dark theme were only checked in headless Chromium, not in Safari / Firefox or on real touch devices. Multi-tab sync and full storage were only simulated in jsdom.
- "Today" is the local date of this computer.
- No currency conversion, no online quota lookup, and the auto-renew switch is a record only.
- Under file://, some browsers isolate localStorage by file path, so opening the file from a different location shows empty data. Use export/import to move it.
- When some items are invalid, the import success message only shows how many were skipped; reasons are listed only when every item is invalid.
- When sorting by due date, expired cards come first.
- Only the most recent corrupted-data backup is kept.
- While this page is in memory fallback mode (storage full), it doesn't accept updates from other tabs. Export a backup first.

## Ideas for later
Custom reminder days, manual exchange rates for an estimated total, usage history charts, a due-date calendar view, CSV export.

## Dependencies
No third-party libraries and no external CDN.
