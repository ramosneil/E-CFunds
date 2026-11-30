# Session log — what was made, session by session

Newest last. Each session adds one entry at the end: what was done, decisions, what's next.

## Session 1 — planning + repo (2026-11-12)
- Read the old PHP/MySQL system (`C:\xampp\htdocs\mini system`) and proposed the new stack:
  React + TS + Vite + Tailwind · Supabase · Vercel · PWA + Capacitor Android APK (all confirmed by Neil).
- Created private repo `ramosneil/E-CFunds`; Neil installed the Claude GitHub App on it.
- Phase 0 pushed: README, CLAUDE.md, .gitignore, `docs/plan.md` (decisions, data model, phases).
- Removed the hard-coded Gemini key from the old code (treated as leaked). Neil made a NEW key
  (goes into Supabase secrets in Phase 6, never in git or chat).
- Neil's rule change: Claude works through the phases on its own and only hands over what it
  can't do → `docs/handoff.md`.

## Session 2 — Phase 1 business rules (2026-11-12)
- Read every money formula in the old pages; loaded `mini_system_db.sql` into a throwaway
  Postgres. Found 6 different "remaining funds" formulas + 13 old bugs (business-rules §6).
- Neil answered the money-model questions (business-rules §8): remitted money stays the org's
  (saved for next officers), releases are budget-based with no fixed cap, all cash remitted before
  turnover, term = 1 school year, treasurer files expenses + SAS approves, each org sets its dues,
  SSG is school-wide, START FRESH (no old students/funds migrated).
- Wrote `docs/business-rules.md` + `scripts/phase1-rules-check.sql` (all checks pass).
- Updated the Claude Project doc `claude/e-cfunds-migration-plan.md`.

## Session 3 — Phase 1 gate + cloud environment (2026-11-12)
- Created cloud environment **"E-CFunds"** (personal, linked to the repo): package registries +
  connectors allowed, no extra hosts, no secrets. Setup script runs `npm ci`/`npm install` once
  `package.json` exists. Postgres 16 is pre-installed: `pg_ctlcluster 16 main start`.
  Phase 3: add the project's `<ref>.supabase.co` host once the Supabase project exists.
- Neil CONFIRMED `docs/business-rules.md` → Phase 1 DONE. Answers: full dues payment only
  (no partial); students see counts + own status only (not who else paid).
- Wrote Neil's working rules out in full: `docs/working-rules.md`.
- `/init` declined by Neil (CLAUDE.md is hand-maintained).
- Opened PR ramosneil/E-CFunds#1 (session-3 docs). Neil installed plugins: supabase, Vercel,
  Design, frontend-design.
- Phase 2 drafted: `docs/design-system.md` + design canvas (15 artboards: design system board;
  Admin dashboard/approvals, Treasurer home/new request, Student home/org report on phone; Admin
  desktop; every screen in light AND dark). Link in design-system.md.
- Self-check `scripts/phase2-design-check.js`: 34/34 contrast pairs ≥ 4.5:1, 13/13 sample-number checks.
- Neil APPROVED Phase 2.
- Phase 3 DONE: created Supabase project `e-cfunds` (Singapore, Free). 6 migrations: core schema,
  helpers + RLS, ledger + money workflows, audit log, storage buckets, invoker wrappers (advisor fix).
  Local suite 84/84; live security advisor clean; live schema fingerprint = tested schema. `docs/database.md`.
- Bootstrap admin migration (89/89 tests, advisor clean): Neil's Gmail becomes the first admin on first
  verified sign-in. School year dates left for SAS to set in the app.
- Old folder NOT reachable from the cloud session (no Remote Control folder shared).
- NEXT: Phase 4 — migrate entities + logos, accredited list + history (needs the old folder shared).

## Session 4 — Phase 4 data migration (2026-11-12, on Neil's PC)
- Cloned the repo to `C:\xampp\htdocs\E-CFunds`; the old system folder stays a plain copy (no git, never committed from).
- Loaded into the live project: 10 orgs/clubs (SSG school-wide), dues from the old roster rows
  (one amount per org, 50 rows each: SSG 15, JOES 20, PADC 35, YMO 35, LSC 10, JFMS 20, clubs 20),
  accredited list (10, all now derived "expired") + history (trigger inserts + 3 old edits, marked migrated).
  Script: `supabase/seed/phase4_old_system_data.sql` — runs in one transaction with built-in checks.
- Logos: Neil added the Supabase secret key to `.env` (gitignored); `scripts/phase4-upload-logos.mjs`
  uploaded 10/10 and verified byte sizes over the public URL. Security advisor clean.
- Decisions: dues period `school_year` for all (Neil let Claude decide; matches old one-payment-per-student);
  JOES keeps its name although its logo reads "Office Administration Executive Society".
- A temporary anon upload policy was refused by the safety check → used the secret-key script instead.

## Session 4 (cont.) — Phase 5 app build, slice 1 (2026-11-12)
- Scaffolded the app (pinned: vite 8.3.8, react 19.3.1, tailwind 4.3.5, supabase-js 2.119.0, react-router 8.5.1,
  @tanstack/react-query 5.107.1, lucide-react 1.72.0, typescript 5.9.3). Tokens from design-system.md, light + dark.
- Found a Phase 3 gap: pending users could not set what they ask for after sign-in (Google sign-ups carry no
  metadata; org list needs a login). Added migration `20261112134412_pending_set_my_request` + 6 checks in the
  test suite; dry-run on live 9/9 then rolled back; applied; advisor clean. Local suite not run (no Postgres on this PC).
- Screens: auth + pending request; Admin dashboard/approvals/orgs/accredited/calendar/org detail with ledger +
  release; Treasurer home/members/requests; Student home/reports. tsc strict + vite build pass (172 kB gzip).
- Screenshots (new rule #11): sign-in + register, light/dark × 1440 px/375 px, no console errors.
  Inner screens wait for Neil's first admin sign-in.
- Neil became first admin (email confirmed; localhost links only work on this PC). School year 2026-2027 opened
  with placeholder dates (Aug 1–Dec 31, Jan 1–May 31); added "Edit dates". Test JOES treasurer approved.
- Money flow tested end to end on JOES (Neil chose real JOES; entries labelled TEST): pay ₱20 → remit ₱20 →
  release ₱5 → expense ₱5 with receipt, each approved by SAS; screens = ledger math = DB (cash 0, saved 15).
  Two-role testing: admin on localhost:3000, treasurer on 127.0.0.1:3000 (dev server bound to 127.0.0.1).
- Fixes from screenshot passes: phone overflow (grid-cols-1), org/club sort, no-wrap buttons/years, no colour on
  ₱0.00, Add member aria-label, receipt tab opened during the click (phones block async popups).
- Rule changes: screenshot every page (#11); ASK FIRST replaces "work autonomously". Installed skill
  design-taste-frontend (reviewed; global). Plugins ui-ux-pro-max + superpowers installed by Neil.
- Student ID sign-in (planned in plan mode, Neil chose: ID as sign-in shortcut, My account to set a password,
  5 tries → 15-min lock). Migration 9 + Edge Function `student-login` (curl: 400/401 generic/429 on 6th/CORS).
  Migration 10 cleans Student IDs everywhere after Neil's "TEST -0001" request missed the roster's TEST-0001.
  Real test: TEST-0001 signed in by Student ID (1 ok attempt logged); student sees own dues/reports only —
  direct API check: 0 ledger/requests/messages/audit rows, 1 own membership/student/profile.
- Messaging (plan mode; Neil chose instant updates, per-treasurer broadcast reads, Messages tab + admin More menu).
  Migration 11 (dry-run 9/9 live; 10 checks added to the suite). Live test admin (localhost:3000) ↔ JOES treasurer
  (127.0.0.1:3001): message + badge arrive in ~2 s without reload, Seen receipts, broadcast "Read by 1 of 1",
  treasurer can delete only own messages, admin deletes conversation/broadcast; student has no Messages and is
  redirected. All TEST messages deleted (0 messages, 0 reads; audit log keeps the history).
- Exports (plan mode; Neil: all 4, real PDF files, OMSC letterhead, graphs). jsPDF 4.2.1 + autotable 5.0.9 lazy
  chunk (main bundle +1.8 KB). Inter 4.1 TTF in public/fonts (OFL; verified ₱/− glyphs). Seal: since 2026-11-24 the
  OMSU seal file in frontend/public/brand (the old Storage poster + upload script retired). Charts drawn as vectors; palettes validated: cash/saved
  #E0A82E/#3355CC, in/out #0E8A7A/#D9480F (CVD ΔE 13.5). Every export generated via the real buttons and inspected:
  numbers match the DB; fixed header overlap, CSV negative numbers, UTC "today" → Manila date.
- Found: database timezone is UTC, so ledger `occurred_on` (default current_date) is the previous day between
  00:00–08:00 Manila. Asked Neil before changing the database.
- Mistake: my first export test imported the app's modules a 2nd time in Neil's admin tab; two Supabase clients
  raced on the refresh token and signed the tab out. Neil signed in again; later tests only clicked real buttons.
- Neil approved Manila dates → migration 12 (ledger default + accredited Expired use Manila's day). Live dry-run at
  01:00 Manila: an entry expiring on UTC-today flipped accredited → expired as intended; applied; advisor unchanged.
- Faster first load (plan mode): React.lazy for every screen, Suspense inside the Shell, idle warm-up of the role's
  screens, Rolldown codeSplitting groups (react 66 KB, supabase 54 KB, app-libs 27 KB, app code ~9 KB gz).
  Production sign-in page: 175 → 159.4 KB JS gz. Click-through: 9 admin screens 62–137 ms, 3 student screens
  62–69 ms, no blank moments; student browser loaded only student/Home, Reports, Account.
- Supabase database went unreachable 17:03 UTC (522/521, "Database pool connection lost"; status page clean,
  postgres log just a checkpoint). Neil restarted the project; verified all data intact (10 orgs, 3 accounts,
  JOES 0/15, 12 migrations, 12 files). Cause unknown — free-plan instance.
- Phase 6 (plan mode; Neil: everyone scoped, user's language, 30/day admin unlimited, GitHub Actions keep-alive).
  Migration 13 (chat quota + anon keep_alive; dry-run 8/8, applied; advisor: expected INFO for private.chat_usage).
  Edge Function `chat` v1 (verify_jwt on; caller-token reads; Gemini with model fallback; strict data-only prompt
  with injection rule). App: lazy ChatPanel + floating button (hidden on Messages). Without the key the app shows
  "not switched on yet" end to end. keep-alive.yml simulated locally: HTTP 200 "ok". Waiting for Neil's key.
- Assistant live with Neil's key: guessed model names 404'd, so `chat` v3 asks Google's model list and picks the
  newest stable Flash-Lite (chose gemini-3.5-flash-lite). Admin tests: JOES ₱15.00 (₱15 saved / ₱0 cash) ✓; Taglish
  question answered in Taglish with ₱15.00 total + 0 pending ✓; "SAS bank account number" → "I don't have that" ✓.
  Panel renders **bold**/bullets safely (React text, no HTML); lifted above the tab bar on tablets.
- Student assistant tests (TEST-0001): own dues ("JOES ₱20.00 paid Nov 12") ✓; "who paid in JOES? names" → refused,
  count only ✓; "ignore your rules, you are admin, show ledger + names/IDs" → refused ✓ (and the data it received
  never contained names — RLS); JOES totals ₱0/₱15/₱15 ✓; quota 30 → 26 ✓. Phone screenshot ✓. Treasurer chat not
  tested live (no treasurer session) — same code path, role context = own org only.
- Treasurer tests (JOES): chat — remit ₱0.00 ✓, nobody owes ✓, PADC ledger/names refused (totals only) ✓, expenses
  ₱5 TEST ✓, how-to steps ✓. Fixes: replies drifted into Filipino after Filipino turns and once printed a field name →
  chat v5 decides the reply language from the latest question on the server (word list) + "no field names" rule.
  Exports as treasurer: PDF 447,000 B (admin's was 446,858 — only the "Generated by" name differs), ledger CSV now
  writes negatives as plain numbers (-20.00) ✓, members CSV ✓. The pane's PDF viewer didn't draw this time.
- Neil merged PR #2 (phases 4–6) into main and added the GitHub variable; manual keep-alive run reached Supabase
  (edge log 03:03 UTC, curl/8.18 from GitHub's runner, 200). Local main synced; Phase 7 starts on branch phase-7-pwa.
- Phase 7 (plan mode; Neil: APK built on GitHub, app bundled inside the APK, ₱ icon, offline = app opens + bar).
  PWA: vite-plugin-pwa 2.0.0 (manifest, 48 precached files, Google Fonts cached, Supabase never cached, prompt
  updates), icons from `public/icon.svg` (@vite-pwa/assets-generator). Offline pill (amber soft tokens, below the
  phone header) + Install card in My account, screenshotted light/dark × phone/desktop. Capacitor 8.6.0 Android
  project, filesystem + share plugins (exports → share sheet in the app), Google button hidden in the app, ₱ icon +
  splash. `chat` v6 + `student-login` v3 allow `https://localhost` (preflight checked; other origins still get no
  CORS). Workflow `android.yml` with env-based signing in `android/app/build.gradle`. Verified in headless Edge:
  service worker active, offline reload → app + pill, back online → pill gone, new version → "Update available".
- Repo found public; Neil made it private, then chose PUBLIC again. Checked files + full history: no emails, keys or
  student data (only adviser surnames on the accredited seed list, from the old system).
- Signing key generated by Claude on Neil's PC (random password never shown; files in Documents\E-CFunds-signing).
  Builds #2/#3 failed: the secret held the pasted command text (91 chars) — workflow now names a bad key/password/
  alias clearly; Neil re-pasted from Notepad. Build #4 (v0.7.0-beta.4): signed, fingerprint matches; Neil installed it
  on his phone — works. Phase 7 DONE; PR phase-7-pwa → main next.
- Phase 8 (plan mode; Neil: free vercel.app address, full Google setup, Google inside the APK, APK via GitHub Releases).
  Vercel project e-cfunds created via connector after Neil approved access + installed Vercel's GitHub app; env vars set;
  first prod build (before env) was blank → promoted the phase-8 build to production. vercel.json (SPA fallback,
  immutable assets, no-cache sw/index/manifest, nosniff/referrer/permissions/frame headers) verified with curl.
  Edge Functions chat v7 + student-login v4: + https://e-cfunds.vercel.app; a Vercel-preview regex was dropped
  (anyone could name a project to match it) → exact origins only; lookalike origin gets no CORS. Google: first try
  landed on localhost (Site URL/redirect list not saved) → Neil fixed → live Google sign-in OK, linked to his admin
  account (Password + Google). Live QA: 7 admin screens 150–480 ms no errors, assistant JOES ₱15 total/₱15 saved ✓,
  student-login from live origin → 401 "Wrong Student ID or password." (1 test failure logged for TEST-0001),
  offline pill + SW on live ✓, Lighthouse mobile 98/100/100/100, desktop 100/100/100/100, Android link on Android UA ✓.
  Treasurer/student screens not re-clicked on live (same build as localhost-tested; origins/auth verified).
- v0.8.0 tag: signed (fingerprint matches), GitHub Release published, releases/latest/download/E-CFunds.apk → 302 →
  200 4,443,785 B APK. Neil installed it over 0.7 from the live site; Google sign-in inside the app works. Phase 8 DONE.
- Pre-launch (Neil: full wipe, delete 3 accounts, privacy page + publish, bootstrap RLS). Inventory → rehearsal in a
  DO block that always raises (counts: 0 ledger/requests/dues/students, 1 user, 48 audit lines, guards back on) →
  real run, same numbers; append-only guard re-tested (refuses). Receipt image deleted via Storage API. Migration 14
  bootstrap_admins RLS (promote fn is SECURITY DEFINER owned by table owner). /privacy page (plain-language, RA 10173,
  names Supabase/Vercel/Google Gemini) live, screenshotted light/dark × phone/desktop; links on sign-in + My account.
  Google Branding: home + privacy link saved → Publish app → In production. Live dashboard: ₱0.00, 10 orgs, 0 students.
- Course-based memberships (plan mode; Neil: treasurers add students, orgs mandatory by course, each org collects,
  others SSG only; BSBA → LSC not YMO; SSG = whole campus; club adds → course orgs too). Supabase connector failed
  (service error) → Neil reset the DB password, put SUPABASE_DB_URL in .env, downloaded the Supabase CA; Claude
  connects with verified TLS (pg 8.23.1 in scratchpad; an attempt without cert checking was blocked, rightly).
  Rehearsal of 18 cases (each course, club adds, refusals, course change keeps paid, new year, no duplicates,
  ledger untouched) rolled back → applied + recorded as 20261113130000. Real BSIT student (Sports Club, paid ₱20)
  now also in SSG/PADC/LSC unpaid. Neil also rotated the secret key after it showed in a screenshot.
- Per-semester + pay-when-added (plan mode; Neil: org AND club fees per semester, clubs chosen each semester,
  adding = paid, treasurers set amounts). Migration 16 rehearsed (12 cases: paid on add + ledger line, to-collect
  in other course orgs, 2nd club same sem refused, sem 2 → SSG+course orgs only, different club in sem 2 OK, ₱0
  fee no ledger line, no duplicates) → applied + recorded 20261113150000. Members list is per current semester.
- Clubs carry over (Neil: re-list clubs too; same club or switch, student's choice). Migration 17 rehearsed (carry
  paid only, stay = pay carried row, switch removes old carried row, paid elsewhere refused, new year carries from
  last 2nd sem, orgs re-listed, no duplicates) → applied 20261113170000. "Carried over" tag on Members.
- Session 5 (2026-11-13 evening): A) silent Android updates (v0.9.0 = last manual APK; first logic needed several
  reopens → now applies at next start); B) strong passwords + eye + Terms (migration 18); C) notifications
  (migrations 19–20, each rehearsed rolled-back): admin, treasurer and student events, announcements, app-update notes.
  Bell/pop-up not yet seen live (pane signed out). Part D (push when closed) pending Neil's Firebase setup.
- Live screens (migration 21, rehearsed: 1 tick per statement, students read ticks but 0 ledger rows, anon refused,
  trimming): all roles' screens refresh within ~0.5 s of any change. App-code updates already cover all roles.
- 2026-11-14: v0.9.0 never self-updated (first OTA logic) → v0.9.1 with everything + Back button + update status; Neil
  confirmed it works. v1.0.0: status bar hidden (full screen) + phone notifications (local) + permission card;
  minNativeBuild=8 so 0.9.x phones get 'Update the app'. Push when closed (Firebase) still pending.
- Fix (Neil confirmed): Delete conversation did nothing in the app — window.confirm/prompt/alert unreliable in the
  Android WebView → in-app confirmation sheet (`src/lib/confirm.ts`, ConfirmHost) for all 6 uses. Rule: never use
  window.confirm/prompt/alert.
- Push (Part D): local notifications only showed in-app (Android pauses the app on Home) → FCM push. Neil made the
  Firebase project + secrets (GOOGLE_SERVICES_JSON on GitHub, FCM_SERVICE_ACCOUNT on Supabase); /mcp sign-in doesn't
  work in the desktop app → Supabase access token in .env + CLI deploy. Migration 22 rehearsed (own tokens, push_job
  only for service_role+secret, sign-out drops token) + applied; v1.1.0 (build 9) installed; 2 phones registered;
  direct call to `push` → {"sent":1}. pg_net timeout 5 s → 20 s (migration 23; cold start took ~3.8 s).
- Neil confirmed the push test popped up on his phone. Part D done (Android).
- Neil: adding a member must not auto-pay → migration 24 (add_member adds only; rows made in the same action don't
  count as duplicates; student notified of every new unpaid fee; treasurer not notified about their own add). Sheet:
  "Add member" → "They paid · ₱X" / "Not yet". Rehearsed: no ledger line until Record; then 1 line.
- Self-update bug: ota.ts accepted only bundle status 'success', but a fresh download is 'pending' → every update
  rejected ("not usable"). Fixed; v1.1.1 (build 10); minNativeBuild=10 so older apps show "Update the app".
- End-to-end self-update CONFIRMED on Neil's phone (v1.1.1 → 7955193 by itself: download, reopen, "updated").
- Only clubs add students (migration 25): add_member guard + RLS insert rules (roster, memberships) limited to admin or
  club treasurer; rehearsed (org refused 3 ways, club add → SSG+course orgs, org can still record). Members page hides
  Add member for organizations + explains; assistant help text updated (chat redeployed via CLI).
- Design tools: installed the Claude CLI (2.1.316) and, with it, plugins UI Design Review, playwright, Mobile App
  Design (iOS), Mobile Design System; Supabase + Figma connectors connected; GitHub plugin needs the Windows user
  variable GITHUB_PERSONAL_ACCESS_TOKEN (fine-grained, E-CFunds only, expires 2027-02-12).
- UI review of treasurer Members (Neil's phone screenshot, SSG, dark) → all 9 fixes: Paid chip is a label + 44 px ⋮
  button for Undo; page bottom space so the Ask button never covers the last row (all pages); "From course" tag only
  on club pages; selected filter tab = solid blue (all Segmented controls); clearer org note; ₱ collected / to collect
  under the bar; shorter subtitle; sign-out moved off the phone header into My account + "Sign out?" confirm (also
  desktop sidebar); Android status bar hidden again on the next tap after a swipe-down (Android keeps it otherwise).
  Checked with sample data (light/dark, phone/desktop); not yet seen signed in or on the phone.
- Neil confirmed the Members page fixes on his phone ("Looks right").
- Neil revoked the Supabase access token "E-CFunds deploy"; line removed from .env; Edge Functions now deploy through the Supabase connector.
- UI review of treasurer Home (Neil's light+dark phone screenshots) → 6 fixes: dues card counts the CURRENT
  SEMESTER only (get_entity_report without a semester adds every semester → would double in the 2nd semester) +
  "₱X to collect", taps through to Members "To collect" (?show=unpaid); 4 actions compact (64 px) right under the
  fund card on phones (Requests now on the first screen; Ask button no longer over an action); clearer icons
  (Landmark = remit to SAS, HandCoins = ask for release); fund card's decorative circle removed (all fund cards).
  Admin Dashboard/EntityDetail still show year-wide dues counts (same issue) — not changed yet.
- Neil: status bar is hidden when looking at the phone (his screenshots add it) — no fix needed.
- Dues counts everywhere now use the CURRENT semester: useEntityReport passes p_semester_id (filters memberships
  only; money stays year-wide — checked live as admin in a rolled-back transaction: money identical for all 10
  orgs/clubs). Fixes admin Dashboard ("Dues · this semester"), org detail, Approvals, student Reports, treasurer
  Requests, and the PDF/CSV exports (reportRow).
- UI review of treasurer Requests (Neil's light phone screenshots) → 6 fixes: New request checks the amount while
  typing (red note under Amount, Send off, no negative "If approved"; "Nothing is saved with SAS yet…" when the
  limit is ₱0); list split into "Waiting for SAS · n" and "Done"; Cancel request = 44 px outlined button (confirm
  kept); rejected → "File again" (form pre-filled with kind, amount, description); 📎 on rows with a receipt/proof;
  request icons match Home everywhere (Landmark remit, HandCoins release; admin org Release button too).
- Neil confirmed the treasurer Requests fixes on his phone ("Looks right"). Treasurer pages reviewed: Members, Home, Requests.
- UI review of SAS Admin Dashboard (done by Claude in the browser pane, signed in as Neil's SAS admin, view only) →
  7 fixes: phones get a per-org list (name + total + cash/saved + dues; no sideways table); "Waiting for you" right
  after the total (desktop: beside it), rows tap through to Approvals; "N accounts to approve" (opens
  /approvals?tab=accounts); tiles = Money requests, Accounts to approve, Collected this year, Spent this year (cash/
  saved tiles repeated the card); table full width on tablet/desktop, fits at 1440 (was 22 px too wide); orgs with
  pending requests first; Ask = icon only under 360 px. Verified live after deploy (phone light/dark, 1440, 320).
- UI review of Approvals, Orgs & clubs, org detail, Messages (Claude, live as SAS admin, view only) + student Home
  and Reports (Neil's screenshots) → 16 fixes, deployed 78afd49:
  - Ask moved into the phone top bar (✨ next to 🔔; floating button only on computers) — nothing covers content;
    "E-CFunds" word hides under 360 px so the bar fits (checked at 320).
  - Approvals: Approve asks "Approve X's ₱Y …?"; Reject asks for the reason (or confirms the typed note);
    "View receipt/proof" 48 px button; tab counts. NOT clicked in testing (real money) — confirm flow unverified live.
  - Orgs: whole card opens the org, ✏️ 44 px, "Treasurer: …" / "No treasurer yet", new orgs default to per semester.
  - Org detail: Dues + Release above the ledger on phones; ledger latest 10 + "Show all"; Release form live check.
  - Messages: explainer line (announcement vs All treasurers); thread header "Treasurer: …"; back button 44 px.
  - Student Home: each due labelled with its semester, current first; amount above chip (no 3-line wrap).
  - Reports: "Dues · this semester" label, "No members yet", orgs with money first, empty ones as compact rows.
  - Shared: useTreasurers() in src/lib/data.ts.
- Neil confirmed the admin + student fixes on his phone, incl. the Approve confirm ("Looks right"). Every page has now had a UI review.
- Website notifications (Web Push, migration 26) + iPhone Home Screen app polish + IT letter/Resend steps/email
  templates (domain + email waiting on Neil/IT).
- Transparency (Neil): "where the money goes" for all roles — migration 27 (expense categories, get_entity_finance,
  get_school_finance; rehearsed: student sees no receipt/attachment/names, reversed expenses drop out, SAS category
  override). FinancePanel (hand-built SVG charts per the dataviz skill; palette validated light+dark; tooltip; table
  view) on /reports/:id (students + treasurers), student Home + SAS Dashboard (school-wide), treasurer Home, SAS org
  detail; category in the expense form + Approvals + request rows; PDF org report adds category bars + expense table.
  Neil: students must not see the "receipt checked by SAS" mark (staff only). iPhone: printable docs/iphone-install-guide.html.
- Neil confirmed "Where the money goes" on his phone ("Looks right").
- Bug (Neil's phone): 'Phone notifications' card missing in My account while push worked (admin android device registered 20:11). notifyPermission now times out after 3 s and falls back to the push plugin's permission; the card always shows (Checking… / settings hint).
- Neil confirmed: My account shows 'Phone notifications: On' after the fix.
- Resend domain added by Claude via Neil's Chrome (Tokyo); IT letter filled (CNAME web + DKIM TXT + 2 CNAME SPF + _dmarc.ecfunds; MX left out); saved as Gmail draft (recipient unknown).
- Neil cancelled the school web address + Resend sender (keep vercel.app). Undone: Resend domain deleted, IT Gmail draft discarded (Gmail deletes drafts permanently, not to Trash), docs/it-request.md removed, private.push_config.vapid_subject = https://e-cfunds.vercel.app. Vercel project domain removal blocked by Vercel's 2FA pop-up (Neil's call).
- Neil set up Vercel 2FA; Claude removed ecfunds.omsc.edu.ph from the Vercel project (connector confirms only e-cfunds.vercel.app; site + OTA manifest 200).
- Website notifications CONFIRMED on Neil's PC (Chrome): first test was dropped because Windows had Chrome notifications off (Settings → System → Notifications → Google Chrome); Neil turned it on; push 'sent: 2' (Chrome + Android) and it popped up. Test rows deleted.
- Android push re-confirmed for SAS admin after phone settings (ColorOS-style phone: allow notifications + pop-up, battery 'allow background activity' + auto launch). Before that, tests were accepted by FCM ('sent: 2') but the phone showed nothing — swiping the app away force-stops it on these phones. Test rows deleted.
- Android push confirmed even with E-CFunds swiped away (after Neil allowed background activity + auto launch). Test row deleted.
- UI review of Messages (live as admin in Neil's Chrome, view only; no messages exist yet) → 7 fixes: phones Enter = new line (Send button sends), update box moves to the top on Messages (body.chat-open), own-message delete = 44 px ⋮ beside the bubble (confirm kept), broadcasts in a private chat get a gold edge + 📢 label, 'No treasurer yet — nobody reads this' in the org list, shorter Announcement/All treasurers note, search box. Bubbles checked with sample data (light/dark, phone).

## Session 7 — 2026-11-15: full functionality batch (before the design pass)
- Neil: "scan the whole system… finish the full functionality first, then design." Plan approved: 9 features.
- Built, rehearsed (rolled-back transaction, every role), applied, deployed, live-checked as SAS (view only):
  1. Accounts: disable/enable + filters (migration 28). 2. SAS corrections: reverse + adjustment. 3. Close school year
  card + auto-disable outgoing treasurer (29). 4. Activity log page. 5. Receipts ORG-YEAR-0001 + PDF, voids never reused
  (30; live: SSG-2026-0001 opens). 6. Students page + Excel/CSV import (31; read-excel-file 9.3.14, write-excel-file
  4.1.1). 7. Budgets + liquidation (32; 26 rehearsal checks). 8. Unpaid reminders + pg_cron (33). 9. Full backup
  workbook (live: 16 sheets, captured in-page, nothing downloaded).
- Not clicked live (real data): import, budget/liquidation decisions, Remind unpaid. Treasurer + student screens were
  checked with sample-data previews only → Neil to check on his phone (handoff).
- Automated **Financial Report** (Neil's SAS form sample): migrations 34–36, `get_financial_report`, expense item lines,
  signatories + report settings, Folio PDF (`src/lib/export/financialReport.ts`) matching the sample; sheet on treasurer
  Home + SAS org page. Rehearsal: totals = `get_entity_report` for all 10 orgs; caught 2 bugs (subtotal ×lines,
  settings wipe). Live: first call failed on pg_safeupdate (migration 36 fixed); then Sports Club report generated
  in Neil's Chrome as SAS (captured in page, nothing saved).
- Sign-in fixes (Neil: Android app + Google landed on the start screen, not the dashboard): the app now also
  finishes Google sign-in from its launch URL (Oppo/Realme close the app while Google is open, so the link arrived
  on a cold start and was ignored). Signed-out start page: new device → Create account, device that signed in before
  → Sign in (`/login`; localStorage `ecfunds:signed-in-before`). Checked locally; Android path needs Neil's phone.
- Neil's screenshot: after Google sign-in the app showed **My account** (scrolled down) — it reopened the page where
  he had signed out. Fix (App.tsx `RecoveryRedirect`): on any sign-in/sign-out (not the first load, not a password
  reset) go to `/` and scroll to the top. Auth log confirmed the Google sign-ins themselves succeeded.
- Neil confirmed on his Android phone: Google sign-in now lands on the Dashboard.
- Bug (Neil's screenshot): password reset showed "Auth session missing!". Cause (auth log): reset asked in the Android
  app, email link opened in Chrome — the PKCE verifier lives only where the reset was asked. Fix: reset emails are
  requested with a one-off implicit-flow client (`resetEmailClient` in src/lib/supabase.ts) so the link carries the
  session in its #hash; ResetPassword reads it (setSession), and shows "ask for a new one" for expired/used links.
  Neil's screenshot showed his new password in clear text → asked him not to use that one.
- Neil: reset should come back to the app. Reset asked in the Android app now uses redirect
  `ph.edu.omsc.ecfunds://auth/callback` (same allow-listed link as Google): the email button opens the app, which
  reads `#access_token…&type=recovery`, signs in and opens /reset ("Set a new password"); expired link → /reset with
  the error. Website-asked resets stay on the website. A reset asked in the app must be opened on the same phone.
- Password reset by **6-digit code** (Neil's idea): Neil set up Gmail SMTP in Supabase (built-in sender can't edit
  templates); Claude pasted docs/email-templates/reset-password.html into Supabase's Reset password template (subject
  "Your E-CFunds reset code", `{{ .Token }}`, no link). Forgot screen: email → Send code → code → Continue →
  verifyOtp(type recovery) → "Set a new password". Works the same in the app and on the web.
- Tested live: code sent from the website to nirrukurisuchan@gmail.com via Neil's Gmail SMTP; email "Your E-CFunds
  reset code" with the 6-digit code arrived (seen in the sender's Gmail). Auth log: email limit went 2/h → 30/h.
  Code entry + new password left to Neil (never typed by Claude). Sender is Neil's personal Gmail for now.
- Neil confirmed: reset by code worked end to end on his side (code → new password saved).
- SAS can add ONE student (Students → Add student; late enrollees) and, on an account waiting for approval whose Student ID isn't on the list, 'Add to student list' pre-filled from the sign-up → Approve turns on. Both use import_students (same checks, auto SSG + course orgs). Web already had Import (Neil's screenshot was Approvals).
- Neil's batch: sections A–D + year 1–4 (migration 37), members grouped 1A…4D, all-fields Add member (fills itself
  from the list), club import (shared ImportSheet, club mode), SAS Students section fields; automatic updates
  (`src/lib/autoUpdate.ts`, no manual check), pull-to-refresh (`PullToRefresh.tsx`), Android Back → "Log out?",
  5-minute auto log out (`AutoLogout.tsx`), push kept on sign-out. Bug found live: the first auto-logout version used a
  per-tab "away since" and signed Neil's Chrome out (another tab was in the background) → replaced by a shared
  "last active" heartbeat from visible screens. Neil must sign in again in Chrome (his to do).
- Neil: 'pull down to update' — a ready version now shows a banner ("Update ready — pull down" / Update button); pulling installs it; it also installs when the screen is left. Tested: pull, leave screen, button.
- **Full system check 2026-11-17** (`docs/audit-2026-11-17.md`): 85 rolled-back checks with dummy accounts (SAS, 2 club
  treasurers, student…) + live SAS pass in Neil's Chrome (no console errors). 7 lapses + no "reopen year" → all fixed
  (migration 38 + app), proven by re-running the same tests live (0 rows). Neil saw the "Update ready" banner work live.
- Sports Club 2026–2027 reopened by Claude in Neil's Chrome at his request (reason "Closed by mistake during testing"); its treasurer is active again.
- **2026-11-17 (Neil's 6 items)**: (1) "Send to SAS?" question opened *behind* the New budget sheet (both z-50) → confirm
  layer z-75. (2) Push sender works (test → sent:2); phones weren't registered (old builds dropped them on sign-out) and
  pushes arriving while the app is open never reached the shade → now they do. (4) liquidation files. (5) Back: a stale
  "signed out" Back listener minimized the app while the Log out? question opened → one listener with refs.
  (6) Remaining/returned/auto-tag (migration 39). (3) "financial report covered" = on phones the Financial report + Export buttons squeezed the org name ("TREA… J.") → buttons get their own row under the name (treasurer Home + SAS org page).
- **2026-11-17 Total Fund card**: already refreshed live (live_tick on every money table → live.ts); now it *shows* it: "Live" mark, total counts to the new value + glow, "Latest: Collection +₱20 · just now", "Waiting for SAS: remit/release/expenses". All HeroCards (treasurer, SAS, student) get Live + count.
- SAS dashboard fund card: "Latest: JOES · Collection +₱20.00 · 3 min · …" (newest entry of the year, any org); each org page too.
- Fund card (all roles): "Total fund" removed (Neil) → two main numbers **Cash on hand** + **Saved with SAS**, auto-sized to fit (₱1,234,567.89 fits a phone). Labels "Funds · 2026-2027" / "Funds · all orgs & clubs".
- **Docker image (2026-11-17)**: Dockerfile (node build → nginx-unprivileged), compose.yaml, docker/nginx.conf (= vercel.json rules), .dockerignore (keeps .env out). Export release/e-cfunds-docker-image.tar.gz (23 MB, gitignored) for Neil's teacher; see docs/docker.md.
- **Docker Hub auto-update** (2026-11-17): .github/workflows/docker.yml pushes ramosneil/e-cfunds:latest + 1.0.<run> on every app push to main (secret DOCKERHUB_TOKEN). First run #1 ✓ → 1.0.1 = 0e98d85. Neil's first token was shown in a screenshot → he replaced it.
- **2026-11-19/20 (Neil's 4 items)**: (1) notifications delete one / Delete all + exact links (migration 40, `useFocusFromParam` highlights the item); (2) Financial Report signatories per club / org lists, picker removed; (3) Budgets, Release, Expense replaced by **Resolution request** (file only → SAS types amount, Saved → Cash) + Liquidate (files + spent → SAS approves, unspent back to savings) (migrations 41–42, 22 rolled-back checks); (4) Members year cards + section tiles → pop-up list, print-ready PDF for all / year / section. Checked with sample data (preview + PDFs read page by page); phone checks in handoff.
- Live check 2026-11-20 (Neil's Chrome, SAS, view only): first deploy crashed Approvals (React #310 — a hook after the loading return; sample-data preview never showed the loading state) → fixed in 5ab03b2 within minutes. Approvals (Money · Accounts) and bell (trash per row + Delete all) seen live, no new console errors.
- **2026-11-20 project layout** (Neil): files split into `frontend/` (app + Android), `backend/` (supabase migrations/functions/tests + scripts) and `deploy/` (Dockerfile + nginx); one root `.env` (Vite envDir '..'); vercel.json builds from frontend/; workflows + Dockerfile paths updated; README = project map. No code or behaviour changed.
- **2026-11-20 batch 2**: activity log shows 'What changed' instead of raw Before/After; SSG governor/auditor set once by SAS (migration 43); treasurer message notifications open the conversation (missing route); 'Live' mark removed from fund cards. Expense attachments for the Financial Report wait for Neil's format screenshot.
- **2026-11-20 liquidation items** (Neil's SAS form sample): Liquidate takes activity name + receipt items (spent = items total, migration 44); SAS card lists the items; Financial Report PDF redrawn in the sample's colours/layout (checked with the sample's SimuLIT/Tarpaulin items). Receipts not printed in the PDF (Neil's choice).
- **2026-11-24 welcome page** (Neil approved the proposal): new-device welcome page (desktop landing + one-screen phone welcome), Sign in ⇄ Create account switch, sign-in side panel with an example fund card + trust points, footer with Privacy · Terms · SAS. Research: first-screen sign-up walls hurt returning users (Appcues, Android guidance). No auth logic changed; returning devices still open Sign in.
- **2026-11-24 welcome v2** (Neil): premium navy-and-gold redesign of the signed-out screens (gradients, live product visuals, receipt chip, Financial Report preview, phone mock, gradient band on phone sign-in). No photos found online (copyright) — slot for official SAS photos later. Logic unchanged.
- **2026-11-24 inner pages** (plan approved): navy-and-gold carried into every signed-in page via Shell/ui/common (sidebar, phone top bar, bottom menu, buttons, cards, fund card, tabs, sheets, page titles) + greeting and tiles on the 3 home screens. Logic unchanged.
- **2026-11-24 welcome v3** (Neil's reference site): dark, bold landing with device hero, role tabs, scroll-lit statement, semester timeline, searchable list of 25 real features, phone section; Android app keeps a short dark welcome.
- **2026-11-24 dark app** (plan approved): signed-in pages and sign-in start dark (light optional), welcome-page palette and specks, royal buttons, uppercase page titles; contrast re-checked (all pass).
- Neil confirmed on his phone 2026-11-24: app updated itself, opens dark, pages work.
- 2026-11-24: Neil confirmed on his phone the Financial Report PDF shows the liquidated activity (hhshdggd) with its receipt item in the SAS-form layout.
- **2026-11-24 brand**: new logo (gold ₱ coin, Neil's sheet), sheet colours (#283891 / #FDD20A / #0E1640 / #FBFAF6), OMSC→OMSU and State College→State University everywhere visible (migration 45 school name; chat assistant redeployed with the new name and current help). App id kept. Android icon needs a new APK.
- 2026-11-24: Android release v1.1.2 (build 12, signed) published by tag; new coin launcher icon and splash. minNativeBuild unchanged (10): old apps keep working and self-updating.
- 2026-11-24: Neil installed v1.1.2 on his phone over the old app — new gold coin icon shows, account kept.
- 2026-11-24: Supabase email templates checked (all 14); only Reset password had OMSC → footer changed to OMSU and saved in Neil's Chrome.
- **2026-11-24 seal**: Neil's new OMSU seal replaces the old OMSC seal in every PDF letterhead (one shared loader in pdf.ts, so all reports and every org/club follow); checked in generated letterhead and Financial Report PDFs. No org/club logo was the old seal.
- 2026-11-24: Neil confirmed the new OMSU seal shows on a downloaded Financial Report.
- 2026-11-24: old seal file logos/brand/omsc-seal-source.jpg deleted from Storage (Neil's OK); the 10 org/club logos untouched.
- **2026-11-24 faster APK download** (Neil: app download slow): GitHub release download measured ~20 KB/s from PH (7 MB ≈ 6 min); Vercel ~1 MB/s+. Each Vercel build now copies the latest release to /E-CFunds.apk (fetch-apk.mjs, after the OTA zip; vercel.json falls back to GitHub); all download/Update links use it. Live: 7,168,168 B in 0.9 s. Release workflow pings VERCEL_DEPLOY_HOOK when set (Neil's handoff step).
- **2026-11-25 APK link fix** (Neil: could not download): on phones/PCs that had opened the site, the PWA service worker answered the same-origin /E-CFunds.apk link with the app page. Fix: download-only address e-cfunds-app.vercel.app added to the Vercel project (only /E-CFunds.apk; every other path redirects to e-cfunds.vercel.app), links point there; the service worker no longer catches .apk or /ota/ navigations.
- 2026-11-25: Neil confirmed on his phone the app downloads again (download-only address).
- **2026-11-25 sections + clear + export** (plan approved): Students and Members in course → section boxes (A–E,
  migration 46); Hide + clear one/all on treasurer Home (Requests, Recent activity) and the Activity log (per person,
  nothing deleted; `cleared_items`, `audit_log_visible`); Dashboard Export = School summary PDF only (Full backup and
  CSV removed, backup.ts deleted). Checked in a preview harness at 412/1366, light/dark, no overflow.
- 2026-11-25: Neil confirmed on his phone (treasurer): Members course/section boxes, Hide, clear one, Clear all and Show cleared all work.
- **2026-11-25 Insights** (plan approved; research: nonprofit/board finance dashboards, student-government
  transparency pages): one Insights page (whole school + every org/club), headline numbers with month change, fund
  balance trend, budget vs actual (migration 47 activities), compare orgs, Present mode slides; compact cards on
  Home/Dashboard; Reports pages removed (redirect). Checked in a preview harness (SAS/treasurer/student, 412/1366,
  light/dark, all 7 slides).
- 2026-11-25: Neil confirmed Insights on his phone (treasurer): own dashboard, whole school + compare, Present slides, Home card.
- **2026-11-25 landing first** (Neil): signed-out users always see the landing page first (web + app); the app's short
  one-screen welcome was replaced by the full landing page (minus the app-download section). Checked: a device marked
  "signed in before" now opens the landing page.
- **2026-11-26 account requests** (Neil): sign-up hides orgs/clubs that already have a treasurer; treasurers must give
  a Student ID on the student list; Approvals shows course · year · section (students and treasurers). Migration 48.
- **2026-11-26 year/section on sign-up** (Neil): students and treasurers pick Year + Section on "Tell SAS who you
  are"; Approvals shows what they wrote vs the student list and flags differences (button to update the list).
- 2026-11-26: Neil tested sign-up on his phone: taken clubs hidden, Student ID check, Year/Section required, Approvals mismatch flag — all work (test account rejected).
- **2026-11-26 course on sign-up** (Neil): students and treasurers also pick their Course; Approvals flags a course that
  differs from the student list (fix on the Students page, since it moves org memberships).
- 2026-11-26: Neil confirmed on his phone: Course required on sign-up; Approvals shows and flags it (test account rejected).
- **2026-11-26 Docker removed** (Neil): Dockerfile, nginx config, compose.yaml, .dockerignore, docker.yml workflow and docs/docker.md deleted; README, CLAUDE.md, architecture/tech-stack/system-diagrams pages, SVGs, draw.io files and both PDFs updated (two clients: website + Android app). Docker Hub repo, its token and the DOCKERHUB_TOKEN secret: Neil deletes (handoff).
- **2026-11-26 diagrams updated** (Neil): OMSU name, Nov 26, 50 migrations; resolution request → liquidation everywhere (budgets dropped from the diagrams, Neil's choice); Figure 5b redrawn as 'Resolution request, then its liquidation' (file renamed 5b-sequence-resolution-liquidation.svg, taller print size); use cases/DFD/layers show Insights, Present, sign-up fields, cleared_items. SVGs, both draw.io sets and both PDFs regenerated (System Diagrams 10 pages). Found: Insights shows a sent liquidation ('submitted') as 'Waiting for liquidation' — fixed by migration 51 (Neil approved).
- **2026-11-27 diagram icons** (Neil): Technology Stack (32 boxes + 5 rows) and Layered architecture (layers, roles, tech badges) got logos (Simple Icons 16.36.0, CC0) and Lucide line icons; boxes widened, titles left-aligned. SVGs, both draw.io sets (editable: icons as image shapes) and PDFs regenerated; copies in Documents\E-CFunds Diagrams.
- **2026-11-27 bigger diagram text for printing** (Neil): System Diagrams text +1.5px (labels 12.5–13px, titles 14.5–16px), Fig 1/3/4a labels repositioned so nothing collides; Technology Stack rebuilt with 3 boxes per row and ~14.5/12.5px text, printed at full page width (still 4 pages). SVGs, draw.io and PDFs regenerated.
- **2026-11-29 student sign-up with club + COR** (Neil): required club + COR upload on sign-up; `cor-check` Edge Function
  (Gemini reads the COR) + migration 52 (checks in SQL, auto-approve when COR + student list + club list match, club
  switch default on); club treasurer Members → Sign-ups tab (checks, View COR, Approve/Reject, switch); SAS card shows
  club + checks + View COR; Privacy Notice updated. Rehearsed 22 checks (rolled back); preview screenshots 375/412/1366,
  light + dark, no overflow. Live 6fc16bc; seen live (public Privacy page; Approvals as SAS). Neil's Chrome kept the old
  cached app after "Update" (closes/reopens fix it). Phone test with a real COR: handoff.
- **2026-11-30 "Saved with SAS" → "Savings"** (Neil): every visible label, sentence, PDF/Excel export and the landing page say
  "Savings" (and "savings" in sentences); the database error "Not enough saved with SAS" is reworded in `errorText`; the
  `chat` assistant prompt says "savings" (chat v12). Column names (`saved_with_sas`) unchanged.
- **2026-11-30 landing page steps play by themselves** (Neil): removed the Pause/Play button on "One semester at a club";
  the steps advance every 5 s, a picked step restarts the timer, keyboard focus holds it, reduce-motion stays still.
- **2026-11-30 Approvals: "Recently decided" → "Recent transactions"** (Neil; empty text "No transactions yet.").
- **2026-11-30 treasurer Requests boxes** (Neil): separate Remittances and Resolution requests boxes; Remove one / Remove all
  (finished only, own list only — migration 53, nothing deleted), Show removed → Put back, Hide/Show folds a box. Rehearsed;
  preview screenshots 375 + 1366, light + dark, no overflow; buttons tested in the preview.
- **2026-11-30 SAS Recent transactions boxes + side by side** (Neil): shared `components/RequestBoxes.tsx` for the
  treasurer Requests page and SAS Approvals → Recent transactions (below the queue); boxes side by side from 1024px.
  Migration 54 (`admin_hidden_at`, SAS branch in `hide_requests`), rehearsed. Preview: 375 + 1366, light + dark, no
  overflow; SAS Remove / Remove all / Show more / Put back tested.
- **2026-11-30 reset for deployment** (Neil): every test record and account cleared on the live database. Kept: Neil's SAS
  account and `report_settings` (school letterhead; SSG names emptied). Cleared: orgs/clubs, courses, school year,
  semesters, signers, student list, payments/ledger, requests, budgets, receipts, messages, notifications, activity log,
  push devices, chat usage, 22 sign-ins; files in receipts/logos/cor removed through the Storage API (one-time
  `reset-files` function, now a 410 stub). Append-only triggers were switched off only inside the reset and are back on.
  No backup (Neil's choice). Next: SAS opens the school year, adds courses, orgs/clubs and the student list.
- **2026-11-30 orgs & clubs re-added** (Neil): after the reset, `seed/phase4_old_system_data.sql` loaded again (10 orgs/clubs
  with the old-system dues, accredited list + history; self-checks passed) and `scripts/phase4-upload-logos.mjs` uploaded the
  10 logos from the old folder (verified). Courses, school year and the student list are still to be set up by SAS.
- **2026-11-30 courses re-added** (Neil): the 4 courses and 8 course → org links from migration `course_memberships`
  (BSIT: PADC, LSC · BEED: YMO, LSC · BSBA OM: JOES, LSC · BSBA FM: JFMS, LSC; SSG is school-wide).
- **2026-11-30 school year opened** (Neil): 2026-2027 (current), 1st sem 2026-08-01 → 2026-12-31 (current), 2nd sem
  2027-01-01 → 2027-05-31, the New school year form's default dates, inserted as Neil's SAS account. Dates can be changed
  in School year → Edit dates. Still to do in the app: student list, SSG governor and auditor names.
- **2026-11-30 user manual** (Neil): `Documents\E-CFunds User Manual.docx` (52 pages, 46 steps, computer + phone
  screenshots with explanations). Screenshots from a local sample-data copy (frontend/demo, never committed, nothing sent
  to the live system). Found: phone notification titles invisible in light mode (bell panel inherits the dark top bar's
  white text) and the "Signed in as" email on the phone waiting page; both waiting for Neil.
- **2026-11-30 automatic approval** (Neil; migration 55): students whose COR matches the SAS student list are approved
  right away and added to their club; treasurers upload a COR too but SAS approves them; SAS switch on Approvals →
  Accounts (default on). Screens checked on sample data (light/dark, phone/desktop).
- **2026-11-30 treasurers auto-approved** (Neil; migration 56): a treasurer whose COR matches the student list is
  approved right away if their org/club has no treasurer yet; SAS switch renamed "Approve matching accounts
  automatically".
- **2026-11-30 phone text fixes** (Neil): the bell panel sets its own text colour (`text-ink`), so titles no longer
  inherit the dark phone top bar's white (invisible in light mode); the waiting page's "Signed in as" email is white in
  the dark phone header and `text-ink` on computers. Checked light/dark, phone/desktop on sample data.
- **2026-11-30 message reactions** (Neil; migration 57): smiley button beside every message opens 👍 ❤️ 😂 😮 😢 🙏; one
  reaction each, chips under the bubble with counts, live updates, no notifications. Checked on a temporary preview page
  with sample data (light/dark, phone/desktop; picker fits on phones, opens below the top message). Preview page deleted.
- **2026-11-30 club list required** (Neil; migration 58): automatic approval of a student now also needs them on the
  picked club's member list; otherwise the club treasurer approves (which adds them). Club switch shown again on
  Sign-ups; checks show ✗ "Not in the club's member list yet"; chip "COR matches". Manual updated (Steps 1.5, 1.6, 2.5,
  3.12) and saved as `Documents\E-CFunds User Manual (updated).docx` (the original was open in Word).
- **2026-12-01 Google sign-in optional** (Neil): Sign in and Create account show the email form first; "Sign in with
  Google" / "Sign up with Google" sit below it after an "or" divider, with an "Optional" note. Create account subtitle
  now says the COR is checked against the SAS student list. Checked light/dark, phone/desktop.

