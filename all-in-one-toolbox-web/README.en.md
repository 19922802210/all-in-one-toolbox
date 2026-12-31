# All-in-One Toolbox (Web)

[中文](README.md) | English

A single `index.html` file with all CSS, JS and the QR code library inlined. **Works offline.** No backend, no account, and nothing is uploaded.

## Features
| Tool | What it does |
| --- | --- |
| Timestamp Converter | Detects second / millisecond / microsecond / nanosecond timestamps by digit count (or pick the unit), and shows local time (with offset), UTC, seconds and milliseconds. Converts date text (including ISO `Z` and `+08:00`) to timestamps. "Use current time" button |
| JSON Tools | Format (indent 2 / 4 / Tab), minify and validate. Numbers and strings are kept exactly as written (big integers and `1e400` don't change). Warns about duplicate keys, ignores a BOM, and reports errors with line and column |
| Word Count | Characters (an emoji counts as one), without whitespace, Chinese characters, English words, digits, lines, UTF-8 bytes |
| Dedupe & Sort | Remove duplicates (optionally ignoring case), sort ascending or descending (Chinese by pinyin, numbers by value), remove blank lines, trim spaces |
| Case Converter | UPPERCASE, lowercase, Title Case, camelCase, PascalCase, snake_case, kebab-case. Splits acronyms and digits correctly and keeps Chinese text |
| URL Encode/Decode | encodeURIComponent (parameter values), encodeURI (full URLs) and decode (optionally treating `+` as a space). Points to the position of a malformed `%` |
| Base64 | UTF-8 encode and decode, URL-safe variant, missing padding and `data:` prefixes. Binary results are shown as hex |
| Password Generator | Length 4-64, four character classes, optional look-alike exclusion. Uses `crypto.getRandomValues` with rejection sampling, guarantees one of each chosen class, and shows the entropy in bits |
| Date Difference | Days and years/months/days between two dates, optional end-date inclusion (counted in whole months), Monday-Friday count (public holidays not excluded), reverse ranges, and adding or subtracting days |
| Unit Converter | Length, weight, area, volume and temperature (reports an error below absolute zero) |
| QR Code Generator | Handles Chinese (UTF-8), four error correction levels, reports byte count and limit when content is too long, always black on white, PNG download (file name includes the time) |
| Chinese and English UI | One-click switch between 中文 and English. The default follows the browser language and the choice is saved; switching doesn't reload or lose input |

General: results update as you type (200 ms debounce; 600 ms above 50,000 characters with a "Processing" state; above 300,000 characters live updates pause and a "Run now" button appears). One-click copy (falls back to execCommand when the clipboard API fails, and asks you to copy by hand if both fail). Light / dark / system theme (with `color-scheme`). Phone tab bar and desktop sidebar. Empty, processing and error states. Buttons can't be double-clicked. The UI never uses innerHTML.

**Chinese and English UI.** The language button next to the theme button switches between 中文 and English. The default follows the browser language (`zh*` gives Chinese, anything else English), and the choice is saved. Switching redraws the page at once without a reload and keeps what you typed. Error messages, results, unit names, sample inputs and the QR download file name all follow the language. Unit symbols (m, km, °C) stay the same.

## Running
Double-click `index.html` to open it in a browser. No network is needed.

Developer checks (Node 18+, no dependencies):
```
cd all-in-one-toolbox-web
node --test          # same as npm test; on Node 24 `node --test test/` treats the folder as a module, so run it without arguments
node scripts/check.js
# The UI smoke tests need jsdom (not committed; they are skipped when it is missing):
NODE_PATH=/opt/kiro-agent/node_modules node --test
```
Tests extract `<script id="core">`, `<script id="i18n">` and `<script id="qrlib">` from `index.html` and run them in vm.

## Data and backups
There is no user data. Browser localStorage keeps three preferences: `webtoolset.theme` (theme), `webtoolset.lang` (language) and `webtoolset.last` (last tool opened). Clearing site data resets them, so no backup is needed.

## Third-party code
- qrcode-generator 1.4.4 by Kazuhiko Arase, MIT license, from `https://unpkg.com/qrcode-generator@1.4.4/qrcode.js`, used for QR codes. The library is inlined unchanged in `<script id="qrlib">` with its copyright header. The trailing UMD wrapper is harmless in browsers and was kept. `qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8']` is set before use, otherwise Chinese text is garbled.
- No other third-party code.

## Tests
`test/tools.test.js` (13) + `test/review.test.js` (15, regression for the Dec 2026 review) = 28 unit tests; `test/i18n.test.js` has 12 bilingual tests; `test/ui.test.js` has 11 UI spec checks; `test/smoke/smoke-jsdom.js` has 10 UI smoke tests. With jsdom all 61 pass; without it 51 pass and 10 are skipped. Issue IDs are listed in `docs/review-2026-12.md`. The per-tool inputs and expected results are in the table in `README.md` (they are test data, so they are not translated).

`scripts/check.js` checks: no external links (src / href / url() / @import / network APIs), all 11 tools present, complete library attribution, valid script syntax, no innerHTML in the ui script, `color-scheme` in the dark theme, a fixed black-on-white QR code, the spec primary colors (light `#FF7A1A`, dark `#FF8A33`), identical zh and en dictionary keys, and a boot script that sets `<html lang>`.

## UI and themes
- Follows "Unified UI spec for web tools v1": orange tokens (24 variables such as `--bg`, `--primary`, `--accent-text`), spacing `--sp-1..6`, the spec font stack and no external fonts. See `docs/ui-2026-12.md` for the before/after gaps.
- Three theme states: the top-right button shows "Theme: System / Light / Dark" and cycles in that order. The preference is stored in `webtoolset.theme`; picking System removes the key, and an old stored `auto` is read as System. The boot script in `<head>` sets `data-theme` and `<html lang>` before the stylesheet, so the first frame doesn't flash. In System mode the page follows OS theme changes live.
- Three result states: empty (icon, hint and "Use example"), processing (spinner, `aria-busy`, shown above 50,000 characters) and error (red panel with "Clear and retry" or "Reset to defaults"). Very large text shows "Run now" while paused.
- JSON and other results use a monospace font, long lines wrap inside the box, and error details (with a `^` pointer) scroll sideways inside the box.
- On phones (≤640px) the nav is a sticky, horizontally scrolling tab bar and the current tab scrolls into view. Buttons, tabs and checkbox rows are at least 44px tall.
- The desktop sidebar is 212px wide in English (184px in Chinese) so the longer tool names fit on one line.
- The QR code is always black on white and ignores the dark theme. Print output is black on white without nav or buttons.
- Transitions and the spinner are turned off when reduced motion is requested.

## Test coverage and unverified items
- Tested: all pure functions (Node vm, also under UTC, America/New_York, Asia/Kolkata and Pacific/Chatham); jsdom UI smoke tests, including an English pass over all 11 tools with no Chinese in visible text, switching languages while keeping input, and keeping the language after a reload; `test/ui.test.js` contrast checks (≥4.5:1 for body, secondary, link and status colors on every background, and button text on the primary color, in both themes).
- Real browser (Dec 2026, headless Chromium): 120 screenshots in the UI round (11 tools plus JSON error, QR overflow error and phone nav, at 320 / 375 / 768 / 1440 × light / dark). The bilingual round added 90 English screenshots (15 views at 320 / 375 / 1440 × light / dark). No horizontal overflow and no console errors. Requests to anything other than localhost were blocked, and the page worked normally.
- **Not verified**: Safari and Firefox, touch on real devices, iOS date picker styling, real-device copy with `navigator.clipboard` and execCommand, PNG download (especially iOS Safari), scanning with a phone, `^` pointer alignment with real system monospace fonts, and how screen readers handle the language switch.

## Known issues
- Weekdays only exclude Saturdays and Sundays; public holidays and make-up working days aren't taken into account.
- Timestamp auto-detection goes by digit count: up to 11 digits means seconds, so millisecond timestamps before March 1973 need the unit set to milliseconds by hand.
- Month-end rule for date differences: when adding whole months lands past the end of a month, the last day is used, so Jan 31 to Feb 28 counts as 1 month 0 days.
- JSON formatting keeps strings as written (`\u4e2d` isn't shown as the character it encodes); nesting deeper than 2000 levels is an error.
- Case conversion splits mixed words that start lowercase, such as `iOS`, into `i_os`.
- Live updates pause above 300,000 characters; "Run now" still runs on the main thread, so 10 MB of text will freeze the page briefly.
- Without `Intl.Segmenter` (older browsers) characters are counted by code point, so combined emoji count as several.
- The unit converter covers common units only, with nothing that needs online data such as currencies; results keep 12 significant digits.
- Switching languages regenerates the random password, because that tool recalculates on every redraw.
- Date fields use the browser's native control, so their display format follows the browser locale rather than the page language.

## Roadmap
Time zone selection, regex tester, hash / UUID, color conversion, SVG QR download.

## Review notes in English
- `docs/review-2026-12.md`: 55 issues (3 high, 13 medium, 39 low), all fixed. The high ones were JSON reformatting big integers and `1e400`, 16-digit microsecond timestamps read as milliseconds, and case conversion dropping Chinese text. The file starts with an English summary.
- `docs/ui-2026-12.md`: gap table against the unified UI spec v1 (tokens, three-state theme, flash prevention, states, phone nav, print). The file starts with an English summary.
- `docs/i18n-2026-12.md`: this bilingual round, written in Chinese and English paragraph by paragraph.
