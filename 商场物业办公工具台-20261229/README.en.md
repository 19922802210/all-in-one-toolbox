# Mall Property Office Toolbox

[中文](README.md) | English

A local web tool for a shopping mall's property security team: shift scheduling, attendance, an archive box register and night checks. Double-click `index.html` to use it. It works offline and loads nothing from the internet. Demo data only uses Zhang San, Li Si and Example Co. (张三, 李四, 示例公司 in the Chinese UI).

## Features

- **Home dashboard**: this month's schedule overview, who is on duty today (between 00:00 and 08:00 a "last night" line is added), archive box status counts and recent night checks. Each card explains how it counts. Backup reminder.
- **Schedule**: monthly calendar grid. Add, rename, delete and reorder staff. Shift types have custom names, short grid labels (1–2 characters; the first character of the name by default, D / N / R / L for the built-in shifts in English, with a warning when two shifts look the same), colors and a "counts as" category (Day / Night / Rest / Leave are built in). Click a cell to cycle shifts; right-click or long-press to pick one. Keyboard support (arrow keys move, Enter/Space cycles, Delete clears, Shift+F10 picks a shift); screen readers hear "Zhang San, Dec 3, Thu, Day". Shares the selected month with Attendance. Per-person totals per shift and night-shift counts. Copy last month in one click (matched by day number; asks first if the month already has data). Excel export. A4 landscape print styles.
- **Attendance**: days worked (day type + night type), night shifts (night-type days), rest days and leave days from the schedule. Manual adjustments per person, with a required note; if the schedule changes afterwards you're asked to check. Total row. Excel export (automatic values, adjustments, final values, notes, warnings, totals). Printable.
- **Archive boxes**: ID, name, location, status (In storage / Checked out / Needs fixing / Fixed), borrower, borrow date, note. Create, edit, delete, keyword search and status filter, natural sorting by ID (DA-2 before DA-10). Bulk import by pasting text or choosing an Excel/CSV file (preview first, rows with errors are listed, existing IDs can be skipped or overwritten). Excel export (the file name ends in "-filtered" when a filter is active). Colored status tags. Cells with line breaks pasted from Excel are handled. Checked-out boxes need a borrower and borrow date; IDs must be unique.
- **Night check sheet**: created per date and pre-filled as time slots × checkpoints (opened between 00:00 and 08:00 it defaults to the previous night). Findings, action taken and checked-by are filled in by hand and saved as you pause typing. Checkpoints and time slots are editable (saved records don't change; "Fill in checkpoints" on a past date asks first and says how many checkpoints and rows it adds). History by date. Excel export. A4 landscape printing.
- **Data & settings**: theme (System / Light / Dark); JSON backup export and import (imports are checked for format and version; after an export you confirm in the notice bar before it counts as backed up); load demo data; clear all data (type "CLEAR" in the English UI, "清空" in the Chinese UI, to confirm).
- Excel: every sheet has frozen headers (Schedule and Attendance also freeze the name column); file names include the month or date.
- **Chinese / English UI**: the language button next to the theme button switches between 中文 and English. The default follows the browser language and your choice is remembered; switching redraws the page immediately without reloading. The data format is unchanged: built-in shift names, box statuses and default checkpoints are still stored in Chinese and translated for display, while anything you type is shown as entered. The English UI loads English demo data (Zhang San, Li Si, Example Co.). Box import also understands English headers and statuses. Excel headers and file names follow the UI language. See `docs/i18n-2026-12.md`.
- General: works on phones and large screens, empty/loading/error states, double-click protection on buttons.
- UI: orange theme from the repo's UI spec v1, with light and dark palettes and text contrast of at least 4.5:1 (computed by `test/ui.test.js`). System theme changes apply instantly and the first paint doesn't flash. On phones the navigation is a scrolling tab row, box tables become cards, and touch targets are at least 44 px. See `docs/ui-2026-12.md` (Chinese, with an English summary).

## Running and importing

1. Open `index.html` in a modern browser such as Chrome, Edge or Safari (double-click it; nothing to install, no internet needed).
2. To try it out, go to "Data & settings" and click "Load demo data", then "Clear all data" when you're ready to use it for real.
3. Bulk importing archive boxes: on "Boxes", click "Import" and either
   - paste a block of cells copied from Excel into the text box, or
   - choose an `.xlsx` / `.xls` / `.csv` file (CSV must be UTF-8; in Excel choose "CSV UTF-8").
   The column order is ID, Name, Location, Status, Borrower, Borrow date, Note. If the first row is a header, columns are matched by name and can be in any order. Chinese headers (编号, 名称, …) and English headers (ID, Name, Location, Status, Borrower, Date / Borrow date, Note, case-insensitive) both work, and so do Chinese and English status values (In storage, Checked out, Needs fixing, Fixed). Click "Preview", check the result, then click "Import". Error row numbers match the original text or Excel rows (blank rows count). Borrower and borrow date are dropped for boxes that aren't checked out.
4. Development and tests (optional): with Node 18 or later, run `node --test test/*.test.js` in this folder. Smoke test: `NODE_PATH=<node_modules containing jsdom> node test/smoke/smoke-jsdom.js` (jsdom isn't in the repo).

## Data backup

- Data lives in the browser's localStorage, only on this computer and in this browser. Clearing browser data or switching computers loses it.
- Use "Data & settings" → "Export backup (JSON)" to save a file, and "Check and import" to restore it on another machine.
- When data has changed and hasn't been backed up for more than 7 days (or ever), a reminder appears at the top of the page.
- The browser can't tell whether a downloaded file was really saved, so after an export the notice bar asks you to confirm. Only "It's saved" records the backup (using the export time); "Not now" records nothing.
- The shift "short label" field was added in round 2 and is optional; the data version didn't change. Old backups without it import normally, and cells show the first character of the name.
- Imported JSON is checked for structure (including the inner structure of schedules, adjustments and check records, and duplicate IDs), version and status values. A file that fails changes nothing. Importing replaces all current data and asks first. If writing to local storage fails (e.g. it's full), the import doesn't take effect and current data is kept.
- If local data is corrupt and can't be read, the original is saved as `pm_toolbox_v1_broken_<timestamp>` so a later import doesn't lose it.
- With two tabs open, changes in one tab sync to the other automatically.
- Switching languages never changes the data, and backups made in either language import in the other.

## Schedule test data and results

December 2026 (31 days), data from `test/core.test.js`:

| Person | Schedule | Day | Night | Rest | Leave | Blank | Days worked | Night shifts |
|---|---|---|---|---|---|---|---|---|
| Zhang San (张三) | Day 1–10, Night 11–15, Rest 16–20, Leave 21–22, 23–31 blank | 10 | 5 | 5 | 2 | 9 | 15 | 5 |
| Li Si (李四) | Night, Rest, Day, Day repeating all month | 15 | 8 | 8 | 0 | 0 | 23 | 8 |

Also tested: renaming a shift doesn't change totals; copying into a 28-day month drops the extra days; attendance adjustments (Zhang San day +1, leave −1, days worked becomes 16); final values never go below 0. All pass.

After the 2026-12 review fixes, the numbers above **did not change**: the counting rules weren't touched, this data set has no dangling shifts or out-of-range days (so the cleanup removes nothing), and the adjustment example uses the old format (no snapshot of automatic values), so no "please check" warning appears. The review's additional tests are listed in `docs/review-2026-12.md`.

## Honest test checklist

Verified:
- After the 2026-12 bilingual round: `node --test test/*.test.js` passes 93 tests (79 before, plus 14 in `test/i18n.test.js`). The jsdom smoke test passes: the original steps run in Chinese mode as before, plus a bilingual section (no Chinese on the 6 English pages, instant redraw without losing input, language kept after reload, mapping of old Chinese data). Headless Chromium screenshots of the English UI (6 pages × 320/375/1440 px × light/dark) show no horizontal overflow and no console errors. In the English A4 print PDF, the 31-day schedule fits on one page. The Chinese top bar was rechecked at 320 and 1440 px.
- After round 2: 79 tests passed (66 before, 13 new including `test/round2.test.js`); the jsdom smoke test passed with 9 new groups of assertions (shared month, short labels, keyboard grid, last night's shift, attendance totals, backup confirmation, pasted multi-line cells, natural sorting and filtered exports, confirming past fill-ins). Headless Chromium screenshots of 6 pages × 4 widths × 2 themes showed no overflow or console errors. The schedule, attendance and check-sheet print PDFs were checked, and 2-character labels fit in 6.5 mm cells. Frozen Excel headers were only checked in the written XML.
- After the 2026-12 UI polish: 66 tests passed (7 new in `test/ui.test.js`); the jsdom smoke test passed. Headless Chromium screenshots of all 6 pages at 320/375/768/1440 px in light and dark showed no horizontal overflow and no console errors; at 1440 px the 31-day schedule with totals fits on one screen.
- `node --test test/*.test.js`: 59 tests passed (36 before the review), covering dates (leap years, Excel serials with times not rolling over, the night-check date after midnight), shift counts, attendance adjustments and "please check" warnings, copying last month (31→30 days, 28→31 days, dangling shifts), deleting shifts and staff, cleanup of dangling references, box validation and checked-out consistency, import parsing (original row numbers, BOM, quoted fields, Chinese commas, header aliases), check rows, deep backup validation and reminders, storage fallback and import rollback, corrupt-data copies, multi-tab reloads, and static checks (referenced files exist, no external links, no placeholder links, no fake button text, no innerHTML, A4 landscape printing, 31-day column widths, white background when printing in dark theme).
- Excel: xlsx files were written with the bundled SheetJS in Node and read back cell by cell (schedule, attendance, boxes, check sheet); the box sheet was re-imported through the import parser; formula-injection prefixes are added on export and removed on import; IDs with the custom format `000` read back as `001`.
- jsdom smoke test (`test/smoke/smoke-jsdom.js`; jsdom isn't in the repo, point `NODE_PATH` at an installed copy): main pages and actions run without script errors, plus review assertions: double-click exports download once, XSS text is shown as text, changing a checked-out box to in storage clears the borrower, CSV import keeps leading zeros, touch long-press follow-up events don't misfire, dashboard and schedule totals agree, stale-adjustment warnings, copy-last-month length messages, no dangling references after deleting a shift, multi-tab sync, and autosave on the check sheet.

Not verified (no real browser in this environment):
- Safari / Firefox and real touch devices (long-press, swiping the tab row).
- The long-press gesture (fires at 500 ms, cancels after moving 8 px; follow-up click/contextmenu events are ignored). The event order was only simulated in jsdom, not on real iOS/Android devices.
- Printing: A4 landscape PDFs were checked in headless Chromium (white background in both themes, 31 days and 5 total columns fit, navigation and buttons hidden); pagination on a real printer wasn't checked.
- Opening the exported .xlsx in Excel/WPS (only reading back with SheetJS was verified). Text starting with `=`, `+`, `-` or `@` is exported with a leading apostrophe, which Excel will show.
- English text was checked in screenshots and by tests, but not reviewed by a native English-speaking user of this kind of tool.

## Known issues

- Data stays in this browser only; there is no multi-user sync.
- If the browser can't use local storage (private mode, etc.), the tool switches to memory-only mode, shows a notice, and data is lost on reload.
- Different ways of opening the page (`file://` vs. a web address) have separate localStorage; use a backup file to move data between them.
- Non-UTF-8 CSV files (e.g. GBK) can't be read; the import asks you to save as "CSV UTF-8" or use xlsx.
- On phones the schedule scrolls horizontally, with the name column fixed.
- There is no paging for large numbers of boxes or check records (check history lists the latest 60).
- Attendance adjustments are stored as differences: if you change the schedule after adjusting, final = new automatic value + difference. The page only asks you to check; it doesn't change numbers by itself.
- Deleting a shift blanks every cell that uses it in all months, including past ones, so past totals go down. Keep shifts you no longer use.
- Copying last month matches day numbers (not weekdays). Days that exist last month but not this month are dropped, extra days this month stay blank, and the message says so.
- "On duty today" on the dashboard uses the calendar day (a night shift counts on the day it starts). Between 00:00 and 08:00 a "last night" line is added; after 08:00 it disappears.
- The selected month is only kept while the page is open; after a reload it goes back to the current month.
- "It's saved" is your own statement; the tool still can't check that the file was really saved.
- Frozen Excel headers are patched into the file SheetJS writes. If a future SheetJS version changes its output, files still export but without frozen headers. Not checked by opening in Excel/WPS.
- Keyboard use and screen-reader labels haven't been tried with a real screen reader.
- In the English UI, exported Excel files show built-in shift names, box statuses and default checkpoints in English (as on screen); anything you typed is unchanged. Box import accepts both Chinese and English statuses, so these files can be imported back.
- In the corrupt-data notice, the specific reason in brackets is generated in the language active when the data was loaded and doesn't change when you switch languages.

## Next steps

- Schedule templates and copying by week; holiday markers.
- Converting attendance into working hours per shift.
- Borrowing history and overdue reminders for archive boxes.
- Photo attachments and an exceptions summary for night checks.
- Automatic scheduled backup downloads.

## Third-party library

- **SheetJS (xlsx 0.18.5)**: used to export and read Excel/CSV. File `lib/xlsx.full.min.js`, from the npm package `xlsx@0.18.5` (downloaded via jsDelivr), Apache-2.0 license; the license text is in `lib/SheetJS-LICENSE.txt`. Unmodified.

## Layout

```
index.html        entry point
css/              style.css theme and layout; print.css print styles (A4 landscape)
js/               i18n.js zh/en dictionary; core.js pure logic; store.js storage; xlsx-export.js Excel content;
                  ui.js shared UI; page-*.js one file per page; app.js routing
lib/              SheetJS
test/             node --test unit tests; smoke/ holds the jsdom smoke script
docs/             requirements.md, design.md, tasks.md (Chinese and English); i18n-2026-12.md bilingual round notes;
                  review-2026-12.md, ui-2026-12.md (Chinese, with English summaries)
进度.md           progress and test log (Chinese, with English summary lines)
```
