# Weekly Department Dashboard — notes for Claude

Live: https://hmreport.com (also www.hmreport.com and https://wtracker.shandriff.workers.dev). Owner uploads weekly files per department tab.
Work in the **"weekly report"** cloud environment (it has `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and access to api.cloudflare.com).

## How the app is built
- Plain JS in `js/*.js` (one `*-model.js` reader + one `*-ui.js` screen per tab), `index.html` lists the scripts. `node tools/build.js` inlines everything into `dist/site/index.html`.
- Cloudflare Worker `cloud/worker.js` + D1 database `aff37eef-f4c9-4b89-b028-1cb66ac4f622`, table `records`
  (id, store, key, dept, type, week, start, end, file_name, uploaded_at, size, data, updated_at, updated_by). id = `${store}-${key}`;
  store = `datasets` | `history` (replaced versions) | `templates` (key = dept). `data` = `'z'` + base64(gzip(JSON)) — `LM.codec.encode/decode`.
- Weeks are Sunday–Saturday, named by the Saturday. `LM.db` only sees the selected week; `LM.dbRaw` sees every loaded week.
- The browser loads a week as `/api/index` + `/api/recs` batches (keeps each Worker request under the free plan's 10 ms CPU).
- Every upload shows a review (errors / to check / notes) and saves nothing until approved. Readers find data **by label, not by cell position**, and cross-check the file's own totals.
- One report of a kind per week: a new upload replaces it and the old one goes to `history`.

## Tabs and their readers (recent formats)
- Training: Training Department Report .xlsx (`training-report.js`), Weekly Summary Report deck (`training-summary.js`), older decks (`training-model.js`).
- Wastage: branded Weekly Wastage Report .xlsx (`wastage-branded.js`) or the standard Waste Report (`wastage-model.js`).
- Quality: COO update, store visits, trend, audit, beverage tasting, water & coffee TDS with ½M standards (`quality-model.js`).
- Quality → Weekly report: QA "Weekly Report" workbook (`quality-weekly.js` reader, `quality-weekly-ui.js` screens): store grades, area managers, Log (complaints, findings, CCTV, Google reviews), HM London. Its heat maps are pictures, so ours are counted from the Log.
- International: decks, London/Iraq workbooks (weekly or month-vs-month), event report PDF, daily NSO PDF (`international-*.js`).
- NEP: plan .xlsx (`nep-model.js`) + NE Maintenance Report .pptx (`nep-maint.js`). Bakery factory: report, machines, risks, food safety, new-factory equipment plan (`bakery-model.js`).
- Mugs live **only in Warehouse → Mugs**: warehouse SOH from the warehouse report + the "mugs sold by store" upload (`mugstab.js`, `mugsbystore.js`, `mugdaily.js`). No store stock anywhere.
- Manual punch: HTML dashboard or the Executive Summary deck (`manualpunch-model.js`). The deck's flagged-stores table can run over several slides; the speaker notes give each store's ROM and the full reasons.
- Procurement: the "HM Procurement" workbook (Admin export: PRs, POs, by buyer, activity log in one file) or the two single files (`procurement-model.js`). One workbook saves a `po` and a `pr` record; Overview compares with the last earlier report of any week.
- Procurement → Critical & overstock uses the warehouse inventory count, or the item classification (ABC) sheet when the count is absent, plus roasting cover.

## Working routine (what the owner expects)
1. Read the files (python `openpyxl` / `tools/`-style dumps; `soffice --headless --convert-to pdf` to see slides), compare with last week's format.
2. Change the reader/screen, then **test in a real browser**: `python3 -m http.server 8765`, Playwright (`require('playwright')`), seed IndexedDB with the live records of the week (fetch from D1, decode, `LM.dbRaw.put`), upload the file through the UI, screenshot every sub-tab, check page errors. Also re-check an older week still renders.
3. Report: what is shown, figures read, and real inconsistencies in the file. Commit + push (do not deploy yet).
4. Deploy and upload **only after the owner says "deploy" / "yes deploy it and upload"**.

## Deploy and upload safely
- Before deploying: check nothing newer is live — `GET /client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/workers/scripts` (`wtracker.modified_on`) and the newest remote branches. Never deploy older code over newer.
- Deploy: `node tools/build.js && bash tools/deploy-cloudflare.sh` (secrets stay untouched without `users.private`), then poll the live page for a string from the change.
- Upload = record & replay: in the seeded local copy, wrap `LM.dbRaw.put/del` to record the operations the real upload makes (encoded with `LM.codec.encode`), check the live rows of that week/dept are unchanged (`updated_at`), then write them with `node tools/replay-ops.js ops.json <dept> <week>` and read back.
- D1 queries: `POST https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/d1/database/aff37eef-f4c9-4b89-b028-1cb66ac4f622/query` with `{"sql","params"}`.
- Back up records before deleting any (save the rows to a local JSON first) and only delete when the owner asks.
