<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep import-wagon list selection in the browser-safe `import-wagon-list` helper; paginate only closed wagons; the period filter and summary share `wagonPeriodDate` (arrival or earlier first haul) so list and totals match.
- Payroll from employee_work_logs counts as its own cost; expenses linked via employee_work_logs.expense_id are excluded from manual costs (helper src/lib/payroll-dedup.ts) in both Płatności and the PDF report, so calendar payouts never count twice.
- Import period summary (pellet, cło, VAT importowy) lives in browser-safe `src/lib/import-period-summary.ts`, shared by the screen and the Google Drive upload so both show the same numbers.
- Google Drive uploads of import documents go through the server-only `import-drive.server.ts` (admin-checked) and record each sent file in `import_drive_uploads` so repeat sends never duplicate files.
- Affiliate partners (role `partner`) get no RLS access to business tables; the partner panel reads only through `partner-portal.server.ts`, which derives the partner from the signed-in user and returns hand-picked fields, so prices and other partners' data can never leak.
- Farm grouping (NIP, company, address) lives in `src/lib/farm-grouping.ts`, shared by Kurniki and the partner panel so both resolve the same farms; the "partner sees only own orders" rule is the tested `selectPartnerLeadIds` in `src/lib/partner-portal.ts`.
- Partner logins are created only via `setAffiliatePartnerAccess` (admin-checked), which strips the default signup role and leaves just `partner`; partner accounts are hidden from the CRM users list.
- New stock lots settle earlier uncovered issues in the database (`settle_stock_lot_backorders`, fired after lot insert) so lot remainders never exceed the physical balance; the presold/pending figures shown on screens come from `src/lib/stock-backorder.ts`.
