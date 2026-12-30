# Xiaoding Studio website (new version)

[中文](README.md) | English

A purely static showcase site (HTML/CSS/JS) for a brand identity and visual design studio. No build step, no external dependencies, no external resources. The site itself is bilingual (Chinese / English).

## Features

- Home page: positioning, services, work, process, pricing tiers, FAQ, contact
- About page `about.html`; `404.html` (noindex; Cloudflare Pages uses it to return a real 404)
- Work: concept pieces for 6 fictional brands drawn with CSS/SVG. Every card is labelled "概念作品 / Concept Work". Clicking a card opens the details in a `<dialog>`.
- Chinese and English (`js/i18n.js` dictionary). The language choice is remembered in localStorage (if localStorage is unavailable, it is simply not remembered) and `<html lang>` is kept in sync. `js/boot.js` picks the language before first paint, so English visitors never see a flash of Chinese.
- Light and dark themes: follows `prefers-color-scheme` (also without JS), can be switched by hand, and the choice is remembered.
- Scroll reveal (IntersectionObserver) that respects `prefers-reduced-motion`. If the script fails or the browser lacks support, content is shown as normal.
- Contact form: opens the mail client with `mailto:` and never pretends to submit. The button is briefly disabled after submitting to prevent double clicks.
- Mobile header (≤520px) holds only the brand and a "Menu" button and always stays on one line. The language and theme buttons appear once the menu is open.
- Social share image `assets/og.png` (1200×630, generated locally, no people and no client logos). `twitter:card` is `summary_large_image`.
- SEO: title, description, canonical, Open Graph, Twitter Card, JSON-LD (Organization, WebSite; no reviews, ratings or awards), `robots.txt`, `sitemap.xml`
- `_headers`: security response headers for Cloudflare Pages. The CSP has no `'unsafe-inline'`; the pages have no inline scripts or inline styles, and the work SVGs are coloured through classes.
- `_redirects`: sends `test/`, `docs/`, `tools/`, `README.md` and `进度.md` to a non-existent path so they return 404 online.
- The favicon is an inline SVG.

## Running it

```bash
cd XiaodingStudio网站新版-20261229
python3 -m http.server 8000
# open http://localhost:8000/ in a browser
```

You can also double-click `index.html`, but a local server is recommended.

Tests and syntax checks (Node.js 18+, nothing to install):

```bash
node --test test/*.test.js          # static checks; jsdom and browser tests are skipped automatically
NODE_PATH=/path/to/node_modules node --test test/*.test.js   # with jsdom available, the behaviour tests run too
# add playwright-core and a local Chromium to also run test/browser.test.js (one-line header, anchors, line breaks in Chinese headings):
NODE_PATH=/a/node_modules:/b/node_modules CHROMIUM_PATH=/path/to/chrome node --test test/*.test.js
node --check js/*.js
```

### Regenerating the share image

`assets/og.png` is produced by `tools/og-image.js`. The design is HTML/CSS inside the script, and the text comes from `hero.eyebrow`, `hero.t1` and `hero.t2` in `js/i18n.js`. Rerun it after changing that text:

```bash
NODE_PATH=/path/to/node_modules CHROMIUM_PATH=/path/to/chrome node tools/og-image.js
# if the machine has no Chinese font, point it at a folder of Noto Sans SC woff2 files:
#   ... node tools/og-image.js --font-dir /path/to/@fontsource/noto-sans-sc/files
# to preview the design in a browser only: node tools/og-image.js --html /tmp/og.html
```

It needs a local Chromium (Chrome, Chromium or chrome-headless-shell) and `playwright-core`; neither ships with the repository. The script does not go online and blocks every non-data: request while rendering. The current image is rendered with Noto Sans SC and is 68KB.

After changing the Chinese text in `js/i18n.js`, run `node tools/sync-fallback.js` to copy it into the no-JS fallback text in the HTML (the tests check that both match).

## Deploying to Cloudflare Pages

1. Replace the placeholders first, using the table below.
2. Push this folder to a Git repository, create a new Cloudflare Pages project and connect it to that repository.
3. Leave the build command empty and set the output directory to this folder (or the repository root, depending on the repository layout).
4. Bind the custom domains (planned: dingshuyi.com / wanwenjiao.com). If both sites deploy the same files, set `{{SITE_URL}}` to **the same primary domain** on both, so that every canonical points at the primary domain and search engines don't treat the two sites as duplicates. Better still, 301-redirect the other domain to the primary one.
5. Cloudflare Pages picks up `_headers` automatically. The CSP is `script-src 'self'; style-src 'self'`: when adding code later, don't write inline `<script>`, `<style>`, `style=""` or `onclick=`, or they will be blocked (the tests check this).
6. Cloudflare Pages 308-redirects `/about.html` to `/about`, so canonical, og:url and the sitemap use `/about`. Links inside the site still use `about.html` so the files open directly on a local disk.
7. When the output directory is this folder, `test/`, `docs/`, `tools/` and the docs are uploaded too. Cloudflare Pages can't ignore files, and `_redirects` can't return a 404 directly, so `_redirects` sends these paths with a 302 to the non-existent `/__unpublished`, and `404.html` then returns a 404. The files are still in the deployment, they just can't be reached. Don't turn `/__unpublished` into a real page (the tests check this).
   To avoid uploading them at all, set a build command in the Pages settings that copies only the site files into `dist/`, and set the output directory to `dist` (not tested):
   `mkdir -p dist && cp -r index.html about.html 404.html css js assets robots.txt sitemap.xml _headers _redirects dist/`

## Where the placeholders are

Replace them everywhere before going live. While they are not replaced, the email shows a "not configured yet" style error and does not open the mail client, and the Fiverr link does nothing except show a notice.

| Placeholder | Meaning | Where it appears |
|---|---|---|
| `{{SITE_URL}}` | Root URL of the primary domain, e.g. `https://example.com` (no trailing `/`) | `index.html`, `about.html` (canonical, og:url, og:image, twitter:image, JSON-LD url and @id; 13 places in each), `robots.txt` (1 place), `sitemap.xml` (2 places) |
| `{{CONTACT_EMAIL}}` | Contact email | `index.html` (JSON-LD email, contact section mailto and visible text), `about.html` (JSON-LD email) |
| `{{FIVERR_URL}}` | Fiverr profile link | `index.html` (JSON-LD sameAs, contact section link), `about.html` (JSON-LD sameAs) |

Find them with: `grep -rn "{{" --include=*.html --include=*.txt --include=*.xml .`
(`test/site.test.js`, `docs/` and `进度.md` also mention the placeholders, only as explanation; they don't need replacing.)

Note: after replacing them, the "placeholders exist" assertions in `test/site.test.js` will fail. That is expected. Do the replacement only on the deployment branch, or adjust the test afterwards.

## The sample prices must be changed

The prices on the page are samples: Logo from $150, brand identity from $480, full brand system from $1,200, marked on the page as "sample, adjustable". They are not real quotes. Change them to your actual prices before going live (edit the matching text in both `js/i18n.js` and `index.html`; the two must match, and the tests check this).
The work is also fictional concept work, not real client cases.

## Backup

The site is purely static, with no user data, database or back end. The contact form does not submit to a server. localStorage only holds the language and theme preferences. Keeping the Git repository is the whole backup.

## Known issues

The full list from the 2026-12 review is in `docs/review-2026-12.md`. Still open:

- The layout has only been checked in headless Chromium (320/375/768/1440, light/dark). Safari, Firefox and real touch devices are not verified.
- The behaviour of `<dialog>` and the `:has()` card focus outline in older browsers is untested. The real effect of the CSP and `_redirects` on Cloudflare Pages is untested (after going live, check the console for CSP errors and visit `/test/site.test.js` to confirm it returns 404). The rule for `进度.md` uses a percent-encoded path; whether Cloudflare matches the encoded form is unconfirmed.
- On phones, switching language or theme takes an extra tap on "Menu". The first language is picked from the browser, so the impact is small.
- og:image has not been checked on real social platforms (WeChat, X, LinkedIn, etc.). Replace `{{SITE_URL}}`, go live, then check the preview with each platform's debugging tool. There is only one share image: mainly English with one line of Chinese, and it does not change with the page language.
- One URL for both languages: search engines will mostly index only the Chinese version. Indexing English would need separate English URLs plus hreflang.
- Prices and work are samples; the email, Fiverr link and domain are placeholders.

## Next steps

- Replace the concept work once there is real work with permission to show it.
- With real work, make a share image per piece.
- Check on real devices and in Safari / Firefox; rerun Lighthouse on the real domain after going live.
- The contact form could use Cloudflare Pages Functions or a third-party form service (privacy and external resources would need a separate review).

## Test results (as they are)

After the second polishing round in 2026-12:
- `node --test test/*.test.js`: 55 tests, 33 pass, 22 skipped (14 jsdom, 8 browser), 0 fail.
- `NODE_PATH=/opt/kiro-agent/node_modules node --test test/*.test.js`: 55 tests, 47 pass, 8 skipped (browser tests), 0 fail.
- With playwright-core and `CHROMIUM_PATH` (chrome-headless-shell 1232): all 55 pass.
- New coverage: mobile header breakpoint rules and DOM order; at 320/375 in Chinese and English the header is one line ≤64px with no overflow, and the language can be switched from the menu; the 404 page and the tablet/desktop header; anchors are not hidden under the header; large Chinese headings don't drop characters; og.png size and weight, og/twitter metadata; no external references in the share image design; `_redirects` status codes, a target that doesn't exist, and public paths left alone; SVGs don't use `var()` in presentation attributes.
- Running the browser tests against the CSS from before the change: 4 failures, which shows the tests catch a two-line header.

#### Lighthouse (round two, home page, Lighthouse 13.9.1 + chrome-headless-shell 1232)

| Condition | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| Mobile, placeholders unchanged | 100 | 100 | 100 | 83 |
| Desktop, placeholders unchanged | 100 | 100 | 100 | 83 |
| Mobile, `{{SITE_URL}}` replaced with `https://example.com` (temporary copy) | 100 | 100 | 100 | 100 |
| Desktop, `{{SITE_URL}}` replaced with `https://example.com` (temporary copy) | 100 | 100 | 100 | 100 |

SEO 83 is still caused only by the placeholders (`canonical` is not an absolute URL, and the Sitemap in `robots.txt` is invalid). The about page was not scored separately.

#### Screenshot review (headless Chromium, with Noto Sans SC injected)

- Home, about and 404 at 320/375/768/1440 × light/dark: no horizontal overflow, no console errors, no failed requests.
- The mobile header is one line, 61px high (including a 1px border). With the menu open, the language and theme buttons sit below the links.
- After switching the work SVGs to classes, the colours in cards and dialogs match the previous version.
- The screenshots showed that below 375 the Chinese home heading pushed "牌。" alone onto the next line, and the about page did the same with "画。". Both are fixed.

After the first review round in 2026-12 (kept for comparison):
- `node --test test/*.test.js`: 42 tests, 28 pass, 14 skipped (jsdom behaviour tests, skipped without NODE_PATH), 0 fail.
- `NODE_PATH=/opt/kiro-agent/node_modules node --test test/*.test.js`: all 42 pass. New coverage: CSP and inline scripts/styles, script load order, reveal fallback, button structure and accessible names, text contrast ≥4.5:1 in both themes, consistent canonical/og/sitemap/JSON-LD, 404 page, full-width Chinese punctuation, HTML fallback in sync, banned exaggerated or mistranslated words, mobile header and anchor offset. Under jsdom: English first paint, localStorage throwing, theme memory, reveal visible without IO / with reduced motion / with the script failing, dialog focus and backdrop click, Esc fallback, menu Esc, placeholder link interception, form validation and mailto encoding.
- `node --check js/*.js` passes.

#### Lighthouse scores (round one, measured 2026-12-30)

Later the headless Chromium bundled with Playwright (chrome-headless-shell 1232) was found in the environment, and Lighthouse 13.9.1 was run against the home page on a local static server:

| Condition | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| Mobile, placeholders unchanged | 100 | 100 | 100 | 83 |
| Desktop, placeholders unchanged | 100 | 100 | 100 | 83 |
| Mobile, `{{SITE_URL}}` replaced with `https://example.com` (temporary copy) | 100 | 100 | 100 | 100 |

- Both SEO deductions come from the placeholders: `canonical` is not an absolute URL, and the Sitemap URL in `robots.txt` is invalid. With a real domain the score is 100.
- The local server has none of the cache headers or compression from `_headers`, so the performance score on Cloudflare Pages may differ slightly.
- Only the home page was measured; the about page was not scored separately.

#### Real browser check (round one, headless Chromium)

- Home and about pages were captured screen by screen at 375 / 768 / 1440 wide, light / dark: no horizontal overflow, no console errors, no 404 requests.
- At 375 the header used two lines (brand and Menu on one, language and theme buttons on the other). It did not overflow but took about 88px. Round two made it a single line.
- During screenshots, reveal only shows elements once they enter the viewport, so a `fullPage` screenshot captures sections outside the viewport as blank. That comes from the screenshot method; screen-by-screen captures are fine.
- Still not verified: Safari / Firefox, real touch devices, `<dialog>` in older browsers.

First version (before the review):
- `node --test test/*.test.js`, 16 tests pass: zh/en key sets match, English has no Chinese, every data-i18n key exists, preset Chinese in the HTML matches the dictionary, no external resource references, JSON-LD parses and has no review fields, meta/OG/Twitter/canonical complete, placeholders only in the expected files (index.html, about.html, robots.txt, sitemap.xml), internal links and anchor targets exist, no fixed CSS width over 375px, every button has a type.
- `node --check js/*.js` passes.
- jsdom smoke test (one-off script, not committed): language switch, dialog open/close, theme switch, form error when the email is not configured.
- Under `python3 -m http.server` every file returns 200.

Not verified:
- Lighthouse: no browser was found for the first version, so there were no scores. Measured on 2026-12-30; see "Lighthouse scores" above.
- Real browser rendering, actual layout at 375px, `<dialog>` compatibility, how the reveal feels.

Fallback: because there was no browser, the first version only had static checks plus a jsdom smoke test. Headless Chromium checks have since been added; real devices are still not verified.
