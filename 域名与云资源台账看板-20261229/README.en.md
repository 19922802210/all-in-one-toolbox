# Domain & Cloud Ledger

[中文](README.md) | English

A front-end-only single-page app with no external dependencies that works offline. Data is stored in the browser's localStorage, with JSON import and export.

## Features
- Domain ledger: domain, registrar, registration date, expiry date, auto-renew, DNS host, purpose, annual fee (optional) and note. Domains are validated, IDNs and punycode are supported, names are lowercased and a trailing dot is removed. Each domain can appear only once, counting its IDN and punycode forms as the same domain.
- Cloud ledger: provider, type (VPS / cloud desktop / free tier), spec, expiry date, cost, billing cycle (monthly / yearly), auto-renew and note.
- Countdown colors: grey when expired, red at ≤3 days, yellow at ≤7, blue at ≤30 and green beyond that. It uses plain local calendar-day differences, so it is correct across year boundaries.
- Sorted by expiry date (undated items last), or by name. Searchable.
- Summary tab: lists of items due in 30 and 90 days, and an estimated yearly cost (see "How the summary works").
- Import merges and never overwrites: domains already in the ledger and identical items are skipped. A cloud item whose id clashes but whose content differs gets a new id. Invalid entries are skipped and the reasons are listed. Limit: 2 MB or 2,000 entries. Export downloads a file or copies to the clipboard.
- Several open tabs stay in sync. Countdowns refresh when you come back to the page after midnight.
- Demo data (only example.com-style domains and made-up providers; clicking again doesn't add duplicates), a three-way theme, layouts for phones and large screens, and empty, loading and error states.
- Chinese and English UI: the language button in the header switches between 中文 and English. It follows the browser language by default and the choice is saved in `domain-cloud-ledger:lang`. Switching redraws the page right away without a reload or losing unsaved input. User data is never translated, the data format is unchanged, and old backups import as before. See `docs/i18n-2026-12.md`.

## UI and theme
- Colors and components follow the repo's shared UI spec v1 (orange theme). CSS variable names match the other web tools; see the top of `css/style.css`.
- Theme: the header button cycles System → Light → Dark and shows the current choice. It is saved in `domain-cloud-ledger:theme`, the same key as before, so an old light/dark value still works. Choosing System removes the key, and system changes then apply at once. A script in the `<head>` of `index.html` sets the theme before the stylesheet loads, so dark-mode users don't see a light flash.
- Countdown labels: red at ≤3 days, yellow at ≤7, blue at ≤30, green otherwise, grey when expired and neutral when there is no expiry date. The card's left border uses the same color.
- Empty states have working buttons (add, load demo data, import JSON; "Clear search" when a search finds nothing). The summary tab shows the same buttons when there is no data. If the page fails to render, a red error area lets you export a JSON backup or reload.
- Phones (≤640px): header buttons fill two columns, dialogs sit at the bottom almost full screen, and buttons are at least 44px tall. Summary tables scroll sideways inside their own box. Long domains and specs wrap.
- Dialogs close on a click outside or Esc. If the add/edit form has unsaved changes, you are asked first.
- Printing uses black text on white and hides the action buttons.

## How the summary works
- 30/90-day lists: 0–30 or 0–90 days left, including items due today and on exactly day 30 or 90. Expired and undated items are left out.
- The estimated yearly cost is what your current items cost over a year. It is not a bill for a calendar year such as 2027.
  - Counted: items that have not expired (due today still counts) and cost more than 0, including undated items. Monthly × 12, yearly × 1, domains at their annual fee. Each currency is totaled separately, in whole cents.
  - Items without auto-renew are counted too (on the assumption that you renew them by hand). The summary shows that part separately so you can subtract it.
  - Left out: expired items (if you renewed, update the expiry date) and items with no cost or cost 0, including free tiers. A free tier with a cost entered is counted at that cost.
- Amounts are kept to the cent. Currencies are 3 letters, such as CNY or USD.

## Running and importing
- Run: open `index.html` in a browser. No server is needed.
- Import: click "Import JSON", then choose a file or paste text. It accepts the export format `{app,version,items:[...]}` or a plain array. Each entry needs `kind` (`domain` or `cloud`), and dates use `yyyy-mm-dd`.

## Backing up your data
Data lives only in the current browser and the current file origin (file:// and http:// don't share it). Clearing site data deletes it. Click "Export JSON" regularly to save a copy, and import it on a new device.

## Tests
- Unit tests: `node --test test/*.test.js` (Node 18+, 42 tests: 7 in `core.test.js`, 12 in `review.test.js`, 12 UI checks in `ui.test.js` and 11 bilingual checks in `i18n.test.js`).
- `ui.test.js` checks that the spec's variable names and colors are all present, that text/background contrast is at least 4.5:1 in both themes, that the old blue primary is gone, `color-scheme`, `:focus-visible`, reduced motion, white print background, the `[hidden]` rule, countdown colors, long-text wrapping, the position of the theme script, and that Chinese text uses no half-width commas, colons, semicolons, question marks or parentheses. After the bilingual change this checks the Chinese dictionary; the English dictionary uses normal English punctuation.
- `i18n.test.js` checks that the Chinese and English dictionaries have the same keys, no empty values and matching placeholders; that English has no Chinese; that every `data-i18n*` key in the HTML exists and every piece of static Chinese has a key; that the JS source has no user-facing Chinese strings (temporarily adding one makes it fail); and that countdowns, validation and import errors are in English when the UI is.
- Optional jsdom smoke test: `NODE_PATH=<node_modules with jsdom> node test/smoke/smoke-jsdom.js` (jsdom is only for testing, isn't shipped, MIT license).

## Test results (as run)
- After the Dec 2026 review: 19 unit tests (dates across years and leap years, validation, export and re-import, sorting, summary, corrupted and unavailable storage; dirty local data, prototype-chain keys, type coercion, summing in cents, repeated imports and duplicate domains, import limits and BOM, recovering after storage was full, domain formats, registration dates, summary edge cases, stable sorting). 44 jsdom smoke assertions.
- Headless Chromium by hand: no horizontal overflow at 280px, the summary no longer shows the list, two-tab sync, IDN duplicate detection, dark banner and date inputs, no console errors.
- UI polish round (Dec 2026, branch ui-ledger): 31 unit tests and 69 smoke assertions passed. 40 screenshots (5 views × 320/375/768/1440 × light/dark) with no overflow or console errors, reviewed by hand.
- Bilingual round (Dec 2026, branch i18n-ledger): 31 → 42 unit tests, all passing. 69 → 133 smoke assertions, all passing (English by default, no Chinese on any view, switching with the form open keeps input, banners and errors redraw on switch, no duplicate demo data after switching, the language survives a reload, importing an old Chinese backup in English). In a real browser, 10 views × 320/375/768/1440 × light/dark in each language, with no overflow and no console errors. Fixed: the desktop banner was 24px wider than the content on each side, the English search placeholder was cut off, card dates broke at the hyphen, and the English summary table broke domain names.
- Not tested: midnight rollover and full storage only under simulation; picking files over 2 MB; file download and clipboard; Safari and Firefox; real touch devices; high-contrast mode; screen readers. See `docs/review-2026-12.md` and `docs/ui-2026-12.md`.

## Known issues
- The yearly estimate doesn't predict renewal price changes and has no one-off costs. Domain fees are entered by hand.
- Import never updates an existing domain: a domain already in the ledger is always skipped. Edit it on the page instead.
- Malformed domains saved by older versions are kept with a prompt to fix them, but if you export before fixing them, those entries are skipped when the file is imported.
- While this page can't write to storage (unavailable or full), it ignores changes from other tabs, so the two can drift apart. Export a backup as prompted.
- The backup key for corrupted data keeps only the latest copy.
- The copy button may not work without clipboard permission. Select all and copy by hand.
- There are no expiry notifications. Open the page to check.
- The file picker button, date inputs and confirm dialog buttons are drawn by the browser, so their text follows the browser language, not the page language.

## Next steps
One-off and multi-year costs, an expiry calendar (ICS) export, and bulk editing.
