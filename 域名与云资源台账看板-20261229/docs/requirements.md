# 需求 / Requirements

纯前端单页,零外部依赖,断网可用,数据存 localStorage,JSON 导入/导出。

A front-end-only single page with no external dependencies that works offline. Data is stored in localStorage, with JSON import and export.

## 功能 / Features
1. 域名台账:域名、注册商、注册日、到期日、自动续费、DNS 托管、用途、年费(可选,汇总用)、备注。
   Domain ledger: domain, registrar, registration date, expiry date, auto-renew, DNS host, purpose, annual fee (optional, for the summary) and note.
2. 云资源台账:平台、类型(VPS/云电脑/免费额度)、规格、到期日、费用、计费周期(月/年)、自动续费、备注。
   Cloud ledger: provider, type (VPS / cloud desktop / free tier), spec, expiry date, cost, billing cycle (monthly / yearly), auto-renew and note.
3. 倒计时与颜色:已过期灰 / ≤3 天红 / ≤7 天黄 / ≤30 天蓝 / 其余绿 / 未设到期日无色。纯日历日差。
   Countdown and colors: grey when expired, red at ≤3 days, yellow at ≤7, blue at ≤30, green otherwise, and no color without an expiry date. Plain calendar-day differences.
4. 按到期日升序排序(未设置排最后),可切换按名称;可搜索。
   Sorted by expiry date ascending (undated last), or by name. Searchable.
5. 汇总页:30 天、90 天到期清单;年度费用估算(按币种分开)。
   Summary tab: lists of items due in 30 and 90 days, and an estimated yearly cost per currency.
6. 导出 JSON;导入 JSON(校验,坏条目跳过并提示,id 冲突分配新 id,不覆盖)。
   JSON export; JSON import (validated, invalid entries skipped with a notice, a new id on id clashes, never overwrites).
7. 演示数据只用 example.com 等假域名与假平台。
   Demo data uses only example.com-style domains and made-up providers.
8. 深浅主题、手机/大屏、空/加载/错误状态、防重复点击、中英双语界面(2026-12 起,原为中文界面)。
   Light and dark themes, phone and large-screen layouts, empty/loading/error states, protection against double clicks, and a Chinese/English UI (since Dec 2026; previously Chinese only).

## 验收 / Acceptance
- 增删改后刷新不丢;倒计时正确(含跨年);导出 JSON 能重新导入。
  Adds, edits and deletes survive a reload; countdowns are correct (including across years); an exported JSON file can be imported again.

## 非目标 / Out of scope
不联网查询 WHOIS/账单,不发提醒通知,不接入任何云 API。

No online WHOIS or billing lookups, no reminder notifications, and no cloud provider APIs.
