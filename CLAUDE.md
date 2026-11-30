# CLAUDE.md — E-CFunds

Fund monitoring app for the OMSU (Occidental Mindoro State University, formerly OMSC) Mamburao Office of Student Affairs and Services (SAS): student organizations'
and clubs' dues, remittances, releases and expenses. Rebuild of an old PHP/MySQL/XAMPP system
(`C:\xampp\htdocs\mini system`, a plain folder — never commit anything from it) as a web app + Android app.

## Where things are
- Live site: **https://e-cfunds.vercel.app** (Vercel project `e-cfunds`, team ramosneil; production = `main`,
  previews behind Vercel login). Public pages: `/privacy`, `/terms`.
- Repo: `ramosneil/E-CFunds` — **PUBLIC** (Neil's choice): everything committed is world-readable.
  Local copy on Neil's PC: `C:\xampp\htdocs\E-CFunds`. Dev: `cd frontend` → `npm run dev` → http://localhost:3000.
- **Layout (2026-11-20):** `frontend/` = app (`src/`, `public/`, `android/`, scripts; `src/…` below = `frontend/src/…`) ·
  `backend/` = `supabase/` (migrations, functions, tests) + scripts. One root `.env`. (Docker removed 2026-11-26.)
- Supabase: project `e-cfunds` (ref `nvmlawpojydnouzqilaf`, Singapore, Free plan). Edge Functions `chat`, `cor-check`,
  `student-login`, `push`. Keep-alive: `.github/workflows/keep-alive.yml` every 3 days.
- Android app: Capacitor 8 (`frontend/android/`, app id `ph.edu.omsc.ecfunds` — permanent). Built + signed on GitHub
  (`.github/workflows/android.yml`); site serves it: `e-cfunds-app.vercel.app/E-CFunds.apk` (fetch-apk.mjs; GitHub ~20 KB/s in PH).
- Firebase project `E-CFunds` (push only). Docs: `docs/plan.md` (phases) · `docs/business-rules.md` (rules) · `docs/database.md` (tables, functions,
  migrations, notification events) · `docs/design-system.md` · `docs/handoff.md` (things only Neil can do) ·
  `docs/sessions.md` (what each session did) · `docs/working-rules.md` (Neil's rules in full).
- Diagrams + Tech Stack / System Diagram PDFs: `docs/diagrams/`, `docs/*.html` → `docs/*.pdf`.

## Status (updated 2026-11-26)
- **Launched, in real use** (Neil = SAS admin, real treasurers + students; test data wiped before launch).
- Database: **56 migrations** live (last `20261130142703_auto_approve_treasurers`). pg_cron on (2 jobs). Full system check
  2026-11-17: `docs/audit-2026-11-17.md` (all 7 lapses fixed; only SAS edits students; lists page past 1,000 rows).
- **2026-11-25 live + confirmed on Neil's phone:** Insights dashboards (+ Present), Students/Members course → section
  boxes (A–E), Hide + clear on Home/Activity log, landing page first when signed out, OMSU seal on every PDF, APK from
  `e-cfunds-app.vercel.app`. **2026-11-26 (confirmed):** sign-up request = Student ID + Course + Year + Section for
  students AND treasurers (48–50), taken orgs hidden; Approvals compares with the list. Pending: app landing check.
- Android: latest APK **v1.1.2 = build 12** (new coin icon + splash, 2026-11-24); `frontend/ota.json` minNativeBuild = 10.
- **Confirmed on Neil's phone:** push (open/closed/signed out; Chrome on PC), self-update, Back, full screen. `sent: N` but
  nothing shows = device settings (Windows → Notifications → Chrome; Android → E-CFunds → Notifications + Battery).
- **Safe test push** (connector, one SQL): insert a `notifications` row with `read_at = now()`, then
  `net.http_post(private.push_config.url, {id}, x-push-secret)`; read `net._http_response` (`{"sent":N}`), delete the row.
- **Web address stays `e-cfunds.vercel.app`.** Email via Neil's Gmail (custom SMTP); Reset password = 6-digit code
  (`docs/email-templates/reset-password.html`, `{{ .Token }}`); email limit 30/h.
- Claude in Chrome on Neil's PC (signed in as SAS admin): never sign in for him; ask before sending/deleting/changing;
  never decide security prompts (Vercel 2FA; never ask for recovery codes); never disguise filtered text.
- Open (handoff): SSG governor/auditor names on School year; weekly auto-backup (Full backup removed); iPhone untested.

## Memberships & fees (migrations 15–17, 24)
- **Organizations are mandatory by course** (tables `courses`, `course_orgs`; SAS can change them):
  BSIT → SSG, PADC, LSC · BEED → SSG, YMO, LSC · BSBA OM → SSG, LSC, JOES · BSBA FM → SSG, LSC, JFMS ·
  other course / no course → SSG only.
- **SSG = every student on campus**, every semester.
- **Only clubs add students** (migration 25; enforced in `add_member` + RLS). The student is then enrolled in SSG
  + their course orgs automatically. Organization treasurers see their list and record/undo payments only.
  Students who don't join a club aren't tracked (Neil's choice).
- **Fees are per semester** for every org and club; each treasurer sets their own amount.
- **Add member adds only** (migration 24): the student starts "To collect" in every org/club they're in; the
  treasurer decides paid/unpaid (Record ₱X right after adding — "They paid" — or later; undo = reversal).
- **Clubs:** student's choice, max 1 per semester. A new semester re-lists SSG + course orgs and carries last
  semester's paid club members into the same club ("Carried over", to collect); switching club removes that listing.

## Core money rules (full spec: `docs/business-rules.md`)
- Each org/club has one capital fund in 2 pockets: **cash on hand** (treasurer) + **saved with SAS**.
- Remit = cash → saved; **resolution request** = saved → cash (file only; SAS types the amount). Total unchanged.
- Collections add; spending = the resolution's **liquidation** (files + amount spent; unspent back to saved). SAS approves.
- One **append-only ledger**; balances are computed, never stored; corrections are reversals. Ledger and audit
  log refuse UPDATE/DELETE by trigger. "Today" = Manila date. Full payment only.
- Term = 1 school year; cash remitted before turnover; saved money = next officers' previous funds.

## Roles & sign-in
- **SAS Admin**: everything; approves accounts and money requests; orgs, accredited list, school year, announcements.
- **Treasurer**: one per org/club; members, fees, requests, messages with SAS.
- **Student**: own dues + every org's totals + "where the money goes" (charts + SAS-approved expenses: date,
  purpose, category, amount). Never: other students' names, receipts, the "receipt checked by SAS" mark (staff only),
  remit/release lines, the ledger. Rule + categories: `docs/business-rules.md` "Transparency".
- Signed out → landing page first on every device, web AND app (`/`, `pages/auth/Welcome.tsx`; app hides the APK section).
  Sign in ⇄ Create account toggle. Students also pick their club + upload their COR → `cor-check` (Gemini reads it) → auto-approved when COR, SAS list and club list match (club switch `auto_approve`, default on), else the club treasurer (Members → Sign-ups) or SAS approves (migration 52). Self-register → "Tell SAS who you are" (`Pending.tsx`, `set_my_request`): Student ID
  (treasurers: must be on the list), Course, Year, Section — required for both; treasurers can't pick an org that already
  has an approved treasurer (`entities_with_treasurer`). Approvals: "They wrote" vs "List says"; year/section mismatch →
  "Change the list" button; course mismatch → fix on Students page (moves memberships). Email/password, Google, or
  Student ID + password (`student-login`, lockout 5 tries / 15 min). First admin via `private.bootstrap_admins`.
- Passwords: 8+ chars with upper, lower, number, symbol (meter + checklist, eye icon) — also set in Supabase Auth.
  Terms: checkbox on sign-up / Google's first screen → `profiles.terms_accepted_at`.

## Features
- Admin: dashboard (waiting-for-you near top, accounts to approve, per-org list on phones / table on computers),
  approvals (confirm before Approve; Reject asks a reason), orgs & logos (treasurer shown per card), accredited list +
  history, school year/semesters, messages + Announcement.
- Treasurer: home (fund, actions, Requests + Recent activity with Hide / × clear / Clear all — per person, `cleared_items`,
  `src/lib/cleared.ts`, `FoldCard`), members (course cards → section boxes 1A…4E → pop-up list; PDF per course / box;
  ⋮ = undo payment), requests (Remit + Resolution request; Liquidate). SAS Students page: same course → section boxes.
- Student: my dues (labelled by semester), Insights. Everyone: My account (sign out lives here, with a confirm),
  "Ask E-CFunds" assistant (Gemini via `chat`, RLS-scoped) — ✨ in the phone top bar, floating button on computers.
- **Insights** (`/insights?org=<id|school>`, `src/pages/Insights.tsx`, all roles; `/reports` redirects): headline numbers,
  fund balance trend, money in/out, cash vs saved, categories; org: Budget vs actual (`activities`, migration 47) +
  expenses; school: compare orgs. **Present** = full-screen slides (`.force-dark`). Charts in `src/components/finance/`
  (hand-built SVG per the dataviz skill; validated tokens `--chart-in/out/cash/saved`; tooltip + table view) fed by
  `get_entity_finance` / `get_school_finance`. Home/Dashboard/org page show `InsightsCard`. Expenses need a category.
- Exports: org report PDF (OMSU seal `public/brand/omsu-seal.png` on every letterhead) + CSVs, school summary (PDF only),
  members, accredited. Full backup + school-summary CSV removed (Neil, 2026-11-25).
- **Session 7 features** (rules: `docs/business-rules.md` "Functionality batch"; DB: `docs/database.md` 28–33):
  - SAS: Approvals → Accounts disable/enable · org page Corrections (Correct… = `reverse_entry`, adjustment) + Close
    school year checklist (cash ₱0, no pending, budgets liquidated → disables the treasurer) · **Activity log** page
    (`src/lib/activity.ts` sentences) · **Students** page + Excel/CSV import (`src/lib/roster.ts`, `import_students`).
  - **Receipts** `ORG-YEAR-0001` by trigger on payment; void on undo, never reused; `/receipt/:no` page + PDF (any
    role, RLS decides); Members row link, student "View receipt". Label "Payment receipt" (not a BIR OR).
  - **Resolution requests** (migrations 41–42, replace budgets/release/expense): treasurer attaches the file, SAS types
    the amount → Saved → Cash; Liquidate (files + spent) → SAS approves (unspent back to savings). business-rules.
  - **Financial Report (SAS form, Folio PDF)**: `get_financial_report` + `src/lib/export/financialReport.ts` +
    `FinancialReportSheet.tsx` (treasurer Home, SAS org page); expense item lines (`ItemRows.tsx`); signatories +
    `report_settings` (School year page). Rules: business-rules "Financial Report".
  - **Sections A–E** (37, E in 46), year 1–4: grouped by course → 1A…4E (`byCourseBox` in roster.ts); Add member fills from the
    list; clubs **Import** (`ImportSheet mode="club"` → `import_members`). Rules: business-rules "Sections".
  - **App:** "Update ready — pull down" (`src/lib/autoUpdate.ts`), pull-to-refresh, Android Back on Home → "Log out?",
    5 min unused → signed out (Android only; `AutoLogout.tsx`, shared heartbeat). Sign-out keeps push registered.
  - **Reminders:** Members "Remind unpaid" (1/day/org). pg_cron (UTC): `weekly-dues-reminders` Mon 00:00 = 8 AM
    Manila, `daily-budget-reminders` daily 00:00 (`select * from cron.job`).
- iPhone: Home Screen web app (no App Store); printable guide `docs/iphone-install-guide.html`.
- **Live screens:** data-free ticks in `live_changes` → open screens re-fetch within ~0.5 s (`src/lib/live.ts`).
- **Notifications** (migrations 19–20, 22–23, 26, 40; events per role in `docs/database.md`): bell (delete one / all;
  tap opens the exact item: `?request=` / `?id=` + `useFocusFromParam` in `src/lib/focus.ts`) + pop-up + chime
  (mute per device); phone notifications; **push when the app is closed** — Android via FCM, browsers + iPhone Home
  Screen app via Web Push (`src/lib/webpush.ts`, `public/push-sw.js`, VAPID key pair only in `private.push_config`
  — never regenerate; My account card + one-time banner `WebPushBanner.tsx`). Pieces: `notifications` table
  (Realtime) → `src/lib/notifications.ts`; `src/lib/phone.ts` (local notifications); `src/lib/push.ts` (register
  after sign-in, unregister on sign-out); pg_net → Edge Function `push` (secret in `private.push_config`).
- **App updates (automatic):** website service worker + Android `src/lib/ota.ts` (`@capgo/capacitor-updater`, Vercel
  builds `/ota/manifest.json` + zip). Raise `ota.json` minNativeBuild only when a change needs a new APK.
- **Android app:** full screen (status bar hidden, Capacitor SystemBars; hidden again on the next tap after a
  swipe-down, `src/main.tsx`), Back button (`NativeBack.tsx`), exports via share sheet, Google sign-in via
  `ph.edu.omsc.ecfunds://auth/callback` (also read from the launch URL — phones kill the app during Google), email links open the live site. Android screenshots still show the bar.

## UI conventions (from the 2026-11-14 page-by-page review — keep them)
- **Dues counts = current semester.** `useEntityReport` passes `p_semester_id` (filters memberships only; money stays
  year-wide). Exports do the same (`reportRow`). Label it "Dues · this semester".
- **Money forms check while typing:** red note under Amount, submit disabled, never show a negative "If approved".
- **Anything that moves money asks first** (`confirmAsk`); rejections ask for a reason (`promptAsk`).
- Touch targets ≥ 44 px; whole cards/rows are tappable; nothing floats over content on phones (no FAB).
- Phone vs computer: phones get lists/cards, computers get tables; tables must fit at 1440 px.
- Request icons: Landmark = remit, Signature = resolution (HandCoins / Receipt = old release / expense) (`kindIcon`).
- `Button`'s `cx` doesn't merge Tailwind classes — a `text-*` in className can lose to the variant's; use a plain
  `<button>` for one-off colours.
- Shared lookups in `src/lib/data.ts`: `useTreasurers()` (admin), `useSemesters()`, `useEntityReport()`.
- **How to review a page:** UI Design Review plugin (`/ui-design-review:ui-review`). Admin pages: Claude can open the
  live site in the browser pane where Neil is signed in as SAS admin — view only, never approve/send. Treasurer and
  student pages: ask Neil for phone screenshots (light + dark). Changed components: check with a temporary
  `preview.html` + `src/__preview.tsx` (sample data; delete before committing). Sample data skips the loading state:
  every hook goes before any early `return` (React #310 crashed live Approvals, 2026-11-20 — fixed in minutes).

## Stack
- React 19 + TypeScript + Vite 8 + Tailwind 4 + React Router 8 + React Query + supabase-js (PKCE).
- Supabase: Postgres + RLS, Auth, Storage (logos, receipts), Realtime, Edge Functions (Deno), pg_net.
- Vercel (`vercel.json`: SPA fallback, immutable assets, no-cache sw/index/manifest/ota, security headers).
- Capacitor 8: app, browser, filesystem, share, local-notifications, push-notifications, capgo updater.
- Pin package versions at least 2 weeks old. Free tiers only.

## How to change things
- **Database:** new file in `backend/supabase/migrations/` only; never edit an applied migration. Rehearse on live inside
  a transaction that always rolls back (test every case and role), then apply + record, then check RLS/grants.
  - Supabase connector (`execute_sql`, `apply_migration`, advisors) when it works.
  - **Connector down** (it was, 2026-11-13/14): direct DB — `SUPABASE_DB_URL` in `.env` + Supabase CA
    `C:\Users\christian jay\Downloads\prod-ca-2021.crt`, verified TLS only (never disable certificate checks);
    node `pg` scripts in the session scratchpad (`run.mjs`, `rehearse.mjs`, `apply.mjs` → records
    `supabase_migrations.schema_migrations`).
- **Edge Functions:** Supabase connector (`deploy_edge_function`; `verify_jwt: false` for `push` and
  `student-login`). Fallback if the connector is down: Neil makes a new scoped access token → `.env`
  `SUPABASE_ACCESS_TOKEN`, then `npx supabase@2.122.0 functions deploy <name> --workdir backend --project-ref nvmlawpojydnouzqilaf
  --use-api` (+ `--no-verify-jwt` for those two); revoke the token afterwards. CORS allows exact origins only: localhost:3000,
  127.0.0.1:3000, `https://localhost` (Android), `https://e-cfunds.vercel.app`.
- **Never use window.confirm/prompt/alert** (silently fail in the Android app) → `confirmAsk/promptAsk/alertAsk`
  from `src/lib/confirm.ts`.
- **App self-update rules** (`src/lib/ota.ts`): a downloaded bundle is `pending` until first used, then `success` —
  accept both. If a bug ever breaks self-update on phones, they can't fix themselves: release a fixed APK first,
  then raise `frontend/ota.json` minNativeBuild to its build number → old apps show "A new version of the app is ready".
- **Types:** `src/lib/database.types.ts` is hand-trimmed — add new tables/columns/RPCs there.
- **Web deploy:** merge/push to `main` → Vercel builds production (and the OTA package) automatically.
- **Android release:** push tag `vX.Y.Z` → signed APK + GitHub Release (tags with `-` = pre-release), then secret
  VERCEL_DEPLOY_HOOK redeploys the site so `fetch-apk.mjs` serves the new APK (service worker never catches .apk). Needs GitHub
  secrets: 4 × ANDROID_* (signing; key only in `Documents\E-CFunds-signing` on Neil's PC — lose it = no updates)
  and GOOGLE_SERVICES_JSON (Firebase; release builds fail without it). Push code requires build ≥ 9
  (`PUSH_MIN_BUILD` in `src/lib/push.ts`).
- **Icons/splash:** in `frontend/`: `node scripts/make-app-assets.mjs` → `npx capacitor-assets generate --android`.
- **API calls run with pg_safeupdate:** DELETE/UPDATE without WHERE fails live but not in the direct rehearsal.
  Direct `pg` hangs? Rehearse via the connector: `begin; … ; do $$ raise exception 'RESULTS…' $$` (all rolled back).
- Testing two roles at once: localhost:3000 vs 127.0.0.1:3000. On e-cfunds.vercel.app the browser pane DOES run the
  service worker: after a deploy it shows the old build until "Update" (a crashed page shows no banner — open another).
  Desktop app: `/mcp` sign-in dialogs don't open — use connectors (claude.ai/settings/connectors) or tokens.
- After a push, wait for `https://e-cfunds.vercel.app/ota/manifest.json` `version` = the new commit before checking.

## Security (non-negotiable)
- No secrets in git. Supabase secrets: GEMINI_API_KEY, FCM_SERVICE_ACCOUNT. Vercel env: public URL + publishable key.
  GitHub: ANDROID_* signing, GOOGLE_SERVICES_JSON, variable SUPABASE_PUBLISHABLE_KEY. Local `.env` (gitignored):
  SUPABASE_SECRET_KEY, SUPABASE_DB_URL. Never paste keys in chat; never type Neil's passwords.
- If a key shows up in chat or a screenshot, ask Neil to rotate it (the secret key was rotated 2026-11-13).
- Every table has RLS; test each role. Students get aggregates only. Push jobs need service role + secret.
- Leaked-password protection needs the Pro plan → off on Free (advisor WARN expected). Expected INFO: RLS with no
  policies on private tables (owner-only on purpose).

## Working rules (from Neil — full list in `docs/working-rules.md`)
- **ASK FIRST** when a decision is unclear; use plan mode and ask until ~95% sure. Never assume.
- Never hallucinate; verify facts and numbers against the database.
- Every to-do list has a self-check step; don't move on until the current step is verified.
- Premium UI, always light AND dark; screenshot every page built (light + dark, phone + desktop).
- Things only Neil can do (logins, keys, approvals, installs) → `docs/handoff.md`, with simple step-by-step.
- "ULTRA…" = maximum-quality output. Update this file at session end; keep it 150–200 lines; link out to docs/.
