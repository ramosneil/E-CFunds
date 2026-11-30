# E-CFunds — Business Rules (Phase 1)

Status: **CONFIRMED v1, 2026-11-12** (Neil approved in session 3; Phase 1 gate passed).
Source: the old PHP system (`C:\xampp\htdocs\mini system`), read line by line, plus Neil's answers on 2026-11-12.
Self-check: `scripts/phase1-rules-check.sql` (all checks pass; see §9).

---

## 1. The money model in one paragraph
Each org/club has one **capital fund**: the student dues it collects. The fund sits in two pockets.
**Cash on hand** is money the treasurer is holding. **Saved with SAS** is money the treasurer has
remitted, which SAS keeps for the org/club and its future officers. Remittances and releases only
move money between the two pockets, so they never change the org's total. Only collections
(+) and approved expenses (−) change the total. At the end of the school year, all cash must be remitted.
The saved amount then becomes the next officers' **Previous Funds**.

```
             collection (+)                      remittance (cash → saved)
 students ─────────────────►  CASH ON HAND  ─────────────────────────────►  SAVED WITH SAS
                              (treasurer)   ◄─────────────────────────────  (for next officers)
                                   │            release (saved → cash),
                                   │            budget-based, SAS approves
                                   ▼
                     expense (−), treasurer files with receipt, SAS approves
```

## 2. Formulas (the only ones; every screen uses these)
All values come from one append-only ledger (`ledger_entries`). Totals are never stored.

| Ledger kind | Cash on hand | Saved with SAS | Total fund |
|---|---|---|---|
| `opening` (migration only) | — | **+** | + |
| `collection` (student paid dues) | **+** | — | + |
| `remittance` (approved by SAS) | **−** | **+** | 0 |
| `release` (approved by SAS) | **+** | **−** | 0 |
| `expense` (approved by SAS) | **−** | — | − |
| `adjustment` / `reversal` (admin, with reason) | ± (one pocket) | ± (one pocket) | ± |

```
cash_on_hand    = Σcollections − Σremittances + Σreleases − Σexpenses ± cash adjustments
saved_with_sas  = Σopening + Σremittances − Σreleases ± saved adjustments
total_fund      = cash_on_hand + saved_with_sas
                = Σopening + Σcollections − Σexpenses ± adjustments
previous_funds(year Y) = total_fund at the close of year Y−1   (computed, never typed in)
```

Request limits (checked when the request is filed **and** again when SAS approves):
```
available_to_remit   = cash_on_hand − pending remittances − pending expenses
available_to_spend   = cash_on_hand − pending remittances − pending expenses
available_to_release = saved_with_sas − pending releases
```
No pocket may go below ₱0.

**School-wide summary (Admin dashboard and Student view):** the sum of the per-entity values above, plus
counts of orgs and clubs, students, paid and unpaid dues, and pending requests.

## 3. Roles & who does what
| Action | SAS Admin | Treasurer (own org/club only) | Student |
|---|---|---|---|
| Manage orgs/clubs, accredited list, approve accounts | ✅ | — | — |
| Set dues (period + amount) for the org/club | ✅ | ✅ | — |
| Add/edit/remove roster students, mark dues Paid | ✅ | ✅ | — |
| File remittance / expense / release request | — | ✅ | — |
| Approve or reject those requests | ✅ | — | — |
| Release funds directly (no request) | ✅ | — | — |
| Adjustments & reversals (with written reason) | ✅ | — | — |
| Close the school year (turnover) | ✅ | — | — |
| See transaction-level ledger | ✅ all | ✅ own | ❌ |
| See per-org/club report and school summary | ✅ | ✅ | ✅ |
| See own dues status | — | — | ✅ |
| Messaging | ✅ all treasurers / broadcast | ✅ with SAS | — |

## 4. Workflows
### 4.1 Dues & membership
- **Dues are set by each org/club** (Neil: "each org decides"). Each entity has a `dues_period`
  (`school_year` or `semester`) and a `dues_amount`. A membership is one student × entity × period,
  with its own `amount_due`, which is copied from the entity default and can be edited before payment.
- **Organizations are mandatory by course** (Neil, 2026-11-13; migration 15 `course_memberships`):
  | Course | Organizations (automatic) |
  |---|---|
  | BSIT (BS Information Technology) | SSG, PADC, LSC |
  | BEED (Bachelor of Elementary Education) | SSG, YMO, LSC |
  | BSBA OM (Operations Management) | SSG, LSC, JOES |
  | BSBA FM (Financial Management) | SSG, LSC, JFMS |
  | any other course / no course | SSG only (+ max 1 organization added by hand) |
  Whoever adds the student (any org or club treasurer), they are enrolled in SSG + their course organizations
  for the current school year, Unpaid, at each org's own dues; each org collects its own dues. A course student
  cannot join an organization outside their course. Course change: new course orgs added, unpaid old ones
  removed, paid ones kept. New school year/semester made current → everyone enrolled again.
  Rules live in `public.courses` + `public.course_orgs` (SAS can change them).
- **SSG is school-wide:** every student on the roster is automatically an SSG member every semester.
- **Fees are per SEMESTER** for every organization and club (Neil, 2026-11-13; migration 16); each treasurer sets
  their own amount. SSG + course organizations are enrolled again when SAS makes a semester current.
- **Clubs are the student's choice each semester** (max **1 club per semester**): when a semester starts, a student
  who paid a club last semester is listed in the same club again, "To collect", tagged "Carried over" (migration
  17). Staying = the club records the fee; switching = the new club adds them and the old carried listing is
  removed automatically. A club already paid this semester blocks a switch.
- **Only clubs add students** (Neil, 2026-11-14; migration 25): organizations get members automatically from each
  student's course when a club adds the student; organization treasurers record/undo payments only. Students who
  don't join a club aren't tracked.
- **Adding a member doesn't record a payment** (Neil, 2026-11-14; migration 24, replaces "pay when added"):
  the student starts "To collect"; the treasurer records the payment when it's paid (or undoes it with a reversal).
- **Marking Paid:** the treasurer marks a membership Paid, which writes one `collection` entry
  (amount = `amount_due`, date, recorded_by). Only full payment is supported, the same as the old system.
- **Undoing Paid** (a mistake): this writes a `reversal` that cancels the collection. Nothing is deleted.
  (Old bug: switching back to Unpaid left the income row in place.)

### 4.2 Remittance (treasurer → saved with SAS)
1. The treasurer files a request: amount ≤ `available_to_remit`, plus a description. Status is `pending`.
2. SAS approves, which writes a `remittance` entry (status `approved`), or rejects with remarks (status `rejected`).
3. **When and how much to remit is each org/club's own policy.** The system enforces no schedule,
   except the turnover rule in §4.5.

### 4.3 Release (saved with SAS → treasurer), budget-based
1. The treasurer files a release request that names an **approved activity budget** (§4.9). SAS can also release
   directly without a request (optionally naming a budget).
2. **There is no fixed cap.** It must be ≤ `available_to_release` and ≤ what is left of the budget. No release at all
   (request or SAS direct) while the org/club has an **overdue liquidation**.
3. SAS approves, which writes a `release` entry. Or SAS rejects with remarks.
   (Old system: a fixed lifetime cap of ₱5,000 that was checked against the wrong balance. Both are removed.)

### 4.4 Expense (treasurer spends from cash on hand)
1. The treasurer files an expense: date, description, amount ≤ `available_to_spend`, and a **receipt photo or PDF**.
2. SAS approves, which writes an `expense` entry. Or SAS rejects with remarks. Pending expenses
   reduce what can still be remitted or spent, so the cash pocket can't be overdrawn.

### 4.5 Turnover / school-year close (officer term = 1 school year)
1. Before closing, the outgoing treasurer must **remit all collected funds**: `cash_on_hand = ₱0`,
   there are no pending requests, and **every budget is liquidated** (or rejected/cancelled) for that org/club.
2. SAS closes the year for the org/club. The next year's `previous_funds` is computed automatically
   (= `saved_with_sas`). No balance is typed in by hand.
3. Closing **disables the outgoing treasurer's account automatically** (they get a note first; their devices stop
   getting push). A new treasurer account is approved for the new officers.
4. Semesters still exist, for semester dues and for per-semester reports.

### 4.6 Accounts
- **Self-registration → approval.** Treasurers are approved by SAS. Students must match a roster
  student ID. (Old system: anyone could register as any org's treasurer and was logged in immediately.)
- Login: students use Google or their Student ID + password. Staff use email + password or Google.
  There are no shared default passwords. (Old system: every treasurer had the same seeded password.)

### 4.7 Accredited list (kept, improved)
- Fields: name, type (Organization/Club), adviser, academic year, accredited date, expiry, status, remarks.
- Every change and delete goes into history with the **full before-and-after record**. (Old system: an
  update logged only the id and name.)
- **Change:** status `Expired` is derived when `expiry_date` < today, so it isn't typed by hand.
  (Old data shows "Accredited" rows whose expiry dates are already past.)

### 4.8 Messaging & chatbot (kept)
- Treasurer ↔ SAS threads per org/club, broadcast to all treasurers, unread counts.
  Users can delete their own messages, and SAS can delete a whole thread.
- The AI chatbot answers from the **same views** as §2 (old chatbot computed its own totals),
  limited to what the asking role is allowed to see.

## 5. Audit & corrections
- Ledger rows are **never edited or deleted**. Corrections are `reversal`/`adjustment` rows that
  carry a reason and an actor.
- Every insert, update and delete on every table is written to `audit_log` (who, when, before, after).
- Request status changes keep `reviewed_by`, `reviewed_at` and `remarks`.

## 6. What the old system did (for the record) and why it changes
| # | Old behavior (file) | Problem | New rule |
|---|---|---|---|
| 1 | Six different "remaining funds" formulas: organization.php detail vs list, clubs.php card vs total, treasurer.php, financial.php | Screens disagree as soon as a remit, release or expense exists | One formula set (§2), used by every screen |
| 2 | Remitted money subtracted from the org's funds (organization.php, financial.php) | Contradicts the real rule: remitted money is still the org's money, saved for the next officers | Remittance = transfer to saved (§4.2) |
| 3 | Release deducts `previous_funds` **and** is added as income (organization.php); financial.php then forgets to add it back | Financial page under-reports by the amount released | Release = transfer saved → cash (§4.3) |
| 4 | ₱5,000 lifetime release cap per org/club, checked against the total balance | No cap exists in practice ("depends on budget") | Budget-based, ≤ saved (§4.3) |
| 5 | Clubs page ignores releases and remittances; org list "Rem" ignores expenses | Wrong numbers on those screens | §2 |
| 6 | Treasurer counts approved `remit_requests`; Admin counts `financial_records` Remit rows; financial.php can delete those rows | Totals drift apart after a delete | One ledger, no deletes (§5) |
| 7 | `transactions` + `financial_records` + stored `entity_funds` totals, patched by `fix_release.php`, `patch_deduct_releases.sql`, `reset_funds.php` and `set_previous_funds.php` (which hard-codes ₱10,000) | Double deductions, manual resets | Computed views only |
| 8 | Remit approval logs an **Income** transaction for the org | Wrong direction in the activity feed | Typed ledger kinds |
| 9 | Admin "Total Expenses" card = sum of fund releases | Mislabelled | Cards: Total Fund, Cash on hand, Saved with SAS, Expenses |
| 10 | Treasurers had no screen for recording expenses | Expenses only came from admin or seed data | §4.4 |
| 11 | Paid → Unpaid leaves the collection in place | Inflated income log | Reversal (§4.1) |
| 12 | Organizations are hard-deleted, clubs are soft-deleted | Inconsistent; hard delete loses history | Archive (`is_active=false`) only |
| 13 | Open self-registration as treasurer; shared seeded password; Gemini key in code | Security | §4.6, secrets in Supabase |

## 7. Data facts from the dump (`mini_system_db.sql`, generated 2026-05-10)
- 10 entities: 6 organizations (SSG, JOES, PADC, YMO, LSC, JFMS) and 4 clubs (Sports, English, Sci-Math, SamFilko).
- 11 users (1 admin, 10 treasurers), 2 messages, 10 accredited entries, 3 history rows.
- 500 student rows but only **50 distinct names**: test data made by `insert_students.php`
  (50 per entity, 27 Paid and 23 Unpaid each). Dues: SSG ₱15, JOES ₱20, PADC ₱35, YMO ₱35, LSC ₱10, the rest ₱20.
- `previous_funds` = ₱10,000 for every entity (placeholder from `set_previous_funds.php`).
- `transactions`, `financial_records`, `remit_requests` and `fund_releases` are **empty**.
- Old dashboard on this data: Total Collections **₱5,805**, Total Expenses ₱0, Financial "Total Fund" **₱105,805**.
- **Neil's decision: start fresh.** Phase 4 migrates only entities (with logos), the accredited list
  and its history, and the admin account. Test students, placeholder funds and seeded treasurer
  accounts are **not** migrated. Real rosters will be imported later (CSV/Excel import screen).

## 8. Decisions log (Neil, 2026-11-12)
| Question | Answer |
|---|---|
| Whose money is a remittance? | Still the org/club's money; saved for the next set of officers |
| Release cap | No fixed cap; depends on the budget requirement |
| Can SAS release saved money mid-term? | Yes (budget-based) |
| Turnover | Saved amount becomes the new officers' starting fund (Previous Funds) |
| Unremitted cash at turnover | Must be remitted before turnover |
| Officer term | 1 school year |
| When to remit | Each org/club's own policy |
| Who records expenses | Treasurer, SAS approves |
| Dues period | Each org decides (per year or per semester) |
| SSG | School-wide; doesn't count toward the 1-org limit |
| Data migration | Start fresh; real data later |
| Partial dues payments? (session 3) | **No.** Full amount only; a membership is Paid or Unpaid |
| Can students see who else paid? (session 3) | **No.** Students see paid/unpaid counts and their own status only |

## 9. Self-check (Phase 1 gate)
`scripts/phase1-rules-check.sql` builds a prototype ledger and the §2 views on synthetic data, then asserts:
- saved = opening + remitted − released ✔
- cash = collections − remitted + released − expenses ± adjustments ✔
- total = opening + collections − expenses (remit and release are transfers) ✔
- total = cash + saved, always ✔
- previous funds for a year = closing total of all earlier years ✔
- after the turnover remittance, cash = 0 and everything is saved ✔
- **parity:** on the dump's shape (no remits, releases or expenses), new total = old "Remaining Funds"
  (e.g. SSG ₱10,000 + ₱405 = ₱10,405). Checked for all 10 entities against the old formulas on the real dump ✔
- negative test: a planted wrong value makes the script fail ✔

Where the new numbers differ from the old ones, the old formula was a bug or contradicted §8 (see §6).

## 10. Open questions
None. Both §10 questions were answered in session 3 and moved to §8.

## Transparency — where the money goes (Neil, 2026-11-14; migration 27)
- Every approved user (students included) can open every org/club's report: money in vs out by month, spending by
  category, and the list of **SAS-approved expenses** (date, purpose, category, amount). This replaces "students
  see aggregates only" for expenses. Still never shown to students: student names, receipts/attachments, the
  "receipt checked by SAS" mark (SAS + that org's treasurer only), remittance/release lines.
- Expense categories (treasurer picks one; SAS can change it when approving): Events & activities, Supplies &
  materials, Food & refreshments, Transportation, Printing & tarpaulins, Outreach & donations, Other. Expenses
  approved before 2026-11-14 count as Other. Treasurers see a note that the purpose text becomes public.

## Functionality batch (Neil, 2026-11-15; migrations 28–33)
- **Accounts:** SAS disables (reason) and enables accounts in Approvals → Accounts; one active treasurer per org.
- **Corrections:** SAS reverses opening/expense/adjustment entries (reason) or adds an adjustment (pocket, ±, reason)
  on the org page. Nothing is deleted. **Activity log** page = the audit log in plain sentences (SAS only).
- **Receipts:** recording a payment issues a receipt `ORG-YEAR-0001` (per org/club + school year, e.g. SSG-2026-0001).
  Undoing the payment **voids** it; the number is never reused; paying again gets a new number. Students see and
  download their own (PDF); treasurers their org's; SAS all. Called "Payment receipt" (not a BIR Official Receipt).
- **Student roster:** SAS Students page — search/filter/edit, mark inactive; **import** the registrar's Excel/CSV
  (Student ID, Full name, Course, Year level). Matched by Student ID: new = added, existing = updated + active again.
  All or nothing: any bad row → nothing imported, every bad line listed. Nobody is deleted by an import.
- **§4.9 Budgets & liquidation:** treasurer files an activity budget (date + items) → SAS approves/rejects. Releases
  name an approved budget and stay within it. Expenses may be tagged to a budget. **Liquidation due = activity date
  + 15 days**; reminders on day 7 and on the due date; after that it is **overdue** → no releases for that org/club
  until liquidated (treasurer + SAS notified). Treasurer submits the liquidation (activity report; spent = tagged
  approved expenses); SAS approves (closed) or returns it (fix + resend, same due date). Unspent released cash stays
  in cash on hand. Budgets can't be edited — cancel (if no money moved) and file again.
- **Unpaid-dues reminders:** treasurer (own org) or SAS presses "Remind unpaid" — max once per Manila day per org;
  plus an automatic one every **Monday 8:00 AM** (pg_cron). Only students with an account get it (their own amount).
- **Backup:** the Dashboard's Full backup (and the school-summary CSV) were removed (Neil, 2026-11-25); the Export menu keeps the School summary PDF. There is no in-app data download now; whatever backups the Supabase plan includes are the only copy (see handoff).

## Financial Report — the SAS form, automated (Neil, 2026-11-15; migrations 34–36)
- Every org/club's **Financial Report** (Neil's sample `FR as of 9.15.25.xlsx`) is generated from what was recorded:
  previous fund, collected membership fees (paid × rate, remaining unpaid), expenses **one table per activity**
  (Particular · Unit · Quantity · Unit price · Total) with subtotals, grand total, remaining fund, cash on hand /
  saved with SAS, cash breakdown, signatories. PDF on **Folio (8.5 × 13 in)** like the paper form.
- Period: one semester or the whole school year, **as of** a date. Previous fund = everything before the period.
- Activity = the expense's budget title; an expense with no budget is its own table titled with its description.
- **Expenses list their receipt items** (particular, unit, qty, unit price); the amount is the items' total.
  Older expenses without items print as one line.
- **No IGP line** (Neil): collection = membership fees only. SAS corrections show as one "Adjustments" line so the
  totals always add up.
- **Cash breakdown:** the treasurer types the count (₱1000…₱20 bills + coins) at download; the app says if it differs
  from the cash on hand on record. Not stored. Can be left blank to fill in by hand.
- **Signatories:** org head (Mayor/President/Governor), auditor, adviser — saved once per school year by the treasurer
  (or SAS). SSG's own entries supply the SSG Auditor and Governor on every other org's report. Treasurer = the account
  name. SAS Coordinator + header lines: SAS, on the School year page.
- Who: the org's treasurer and SAS. Not students (they keep Reports/charts).

## Sections, club import, app behaviour (Neil, 2026-11-15; migration 37)
- Students have a **year level 1–4** and a **section A–D**; members show and group as **1A, 1B … 4D** (then "Year 3 ·
  no section", then "No year / section"). Treasurers set year/section in Add member; a given year/section updates the
  student (newest information wins). SAS sets them on the Students page / import.
- **Clubs can import** a class list (Members → Import): every row checked first; already members are counted;
  a student who already paid another club this semester is skipped with the reason (1 club per semester).
- **Updates:** checked every 5 min / on return. A ready version shows **"Update ready — pull down"** (phones) or an
  **Update** button; pulling down installs it at once. If nobody does, it installs when the screen is left (Home
  button / other tab). Without an update, pulling down refreshes the numbers.
- **Android Back on Home** asks "Log out of E-CFunds?" (Log out / Stay). **5 minutes unused** (no E-CFunds screen
  active in that browser/app) → signed out on return, everyone.
- **Notifications continue after signing out** (Neil): the phone/browser stays registered; the next person to sign
  in on it takes it over. SAS disabling an account removes its devices.

## After the full system check (2026-11-17, migration 38)
- **Only SAS edits student records** (name, Student ID, course, year, section, active). Treasurers set year/section
  only through Add member / import; they can't edit fees or remove members directly (fees: org dues setting).
- **Reopen school year** (SAS, org page): undoes a close with a reason (kept, audited); the treasurer whom the close
  turned off gets their account back (if nobody else holds the seat).

## Budgets do the math by themselves (2026-11-17, migration 39)
- Each budget shows **Budget · Released · Spent · Remaining** (Remaining = budget − approved expenses), live.
- A new **expense** goes to the newest open (approved) budget by default; the treasurer can pick another or "Not for a budget".
- **Liquidation** can carry up to **10 files** (photos/PDFs, 10 MB each): receipts, attendance, photos, signed report.
- When SAS **approves a liquidation**, released-but-unspent cash goes **back to SAS savings automatically** (a remittance
  tagged to the budget, at most the org's cash on hand). The card says "Unspent ₱X went back to SAS savings".
- Budgets tab shows **Saved with SAS** and **Cash on hand**; collections, releases, expenses and returns update them.
- **Fund card** (treasurer Home, SAS dashboard, SAS org page, student Home): shows **Cash on hand** and **Saved with SAS** only — no total (Neil, 2026-11-17).
- **No "Total fund" anywhere** (Neil, 2026-11-17): fund cards, student Reports, request "If approved" preview, SAS org list, closed-year note and PDF/CSV exports show Cash on hand + Saved with SAS only. The official Financial Report form keeps its own lines (Total Remain Fund etc.).
- **Auto logout (5 min away) is Android-app only** since 2026-11-17 (Neil): the website on a computer stays signed in until Sign out.

## Resolution requests, notifications, signatories, member lists (Neil, 2026-11-19; migrations 40–42)
- **Requests** (treasurer, every org/club): only **Remit to SAS** and **Resolution request**. Budgets tab, New budget,
  Release and Expense are gone (old budgets and their ledger entries stay in the history).
- **Resolution request**: the treasurer attaches the resolution file only (PDF/photo); the amount is written in the file.
  SAS opens the file and either **approves by typing the amount** (≤ Saved with SAS; moves Saved with SAS → Cash on
  hand right away, ledger `release`) or **rejects with a reason**. The treasurer can file it again.
- **Liquidate**: every approved resolution gets Liquidate → up to 10 files (receipts, report, photos) + the **amount
  spent** (≤ released). SAS approves → the spent amount leaves Cash on hand (ledger `expense`) and the unspent part goes
  back to Saved with SAS (`remittance`, at most cash on hand); or **returns** it with what to fix, and the treasurer
  sends it again.
- **Notifications**: everyone can delete one (trash on the row) or **Delete all** (asks first). Tapping one opens the
  exact item: SAS → that request / liquidation / account on Approvals (scrolled to and highlighted); treasurer → that
  request on Requests; student payment → that receipt (`/receipt/m/<membership>`).
- **Financial Report signatories** (no Mayor/President/Governor picker):
  - Club: club treasurer, club auditor, SSG auditor, SSG governor, club adviser, SAS coordinator.
  - Org: org treasurer, Mayor of the org, org auditor, SSG auditor, SSG governor, org adviser, SAS coordinator.
  - SSG itself: treasurer, governor, auditor, adviser, SAS coordinator. SSG names come from the SSG's report settings.
- **Members** (clubs and orgs): one card per year level with section tiles (count, paid, progress); tapping a tile
  opens that section's list. Searching shows the plain grouped list. **PDF (print-ready, A4)**: all members (Export
  menu), one year level (PDF on the year card) or one section (PDF in the pop-up): letterhead, one table per section
  (No., Student ID, Name, Course, Yr-Sec, Status, Receipt no.), totals, signature lines, page numbers.

## Activity log, SSG signers, messages, fund card (Neil, 2026-11-20; migration 43)
- **Activity log**: opening an entry shows "What changed" in plain words (e.g. Status: pending → approved · Reviewed
  by: Neil Christian Ramos), not raw Before/After data. The full rows stay in the database (`audit_log`) for auditing.
- **SSG governor + SSG auditor** are typed once by SAS (School year page → Financial report — header & signers) and
  sign every club, org and SSG Financial Report. Clubs/orgs type only their own auditor, adviser (and Mayor for orgs);
  the SSG sheet types only its adviser.
- **Message notifications** open the conversation for treasurers too (`/messages/<org>`; the route was missing).
- **Fund cards** no longer show the "Live" mark; the numbers still update by themselves.

## Liquidation items → Financial Report in the SAS spreadsheet format (Neil, 2026-11-20; migration 44)
- **Liquidate** asks for the **activity name** (e.g. SimuLIT, Tarpaulin), the receipt files, and each **item**:
  Particular · Unit · Quantity · Unit price. The **amount spent is the items' total** (worked out by the system,
  never typed) and must not be more than what was released. A returned liquidation opens with the items sent before.
- SAS sees the activity name and the item list on the liquidation card before approving.
- On approval the expense is recorded under the activity name, so the **Financial Report** prints one salmon heading
  per activity with its numbered items and a Sub Total — the same rows and colours as the SAS spreadsheet form (blue
  Previous Fund / Total Collection / Sub Total bars, salmon Grand Total, grey Total Remain Fund, orange Cash Breakdown).
  Empty filler rows of the paper form are left out. Receipt files stay in the system (not printed in the PDF).

## Welcome page and sign-in screens (Neil, 2026-11-24; design only, no rule changes)
- A **new device** opens the **welcome page** (`/`): on computers a landing page (hero with Sign in / Create an
  account, an example fund card clearly marked "Example", How it works in 3 steps, what Students / Treasurers / SAS
  get, the Android app and iPhone Home Screen steps, footer); on phones and in the Android app one screen with two big
  buttons at the bottom. A device that has **signed in before** still opens straight to Sign in. `/welcome` always
  shows the welcome page (the E-CFunds logo on the sign-in screens links there).
- Sign in and Create account have a one-tap switch at the top. Sign-in, Google, Student ID, reset and approval work
  exactly as before. Footer on every signed-out screen: Privacy · Terms · Office of Student Affairs and Services.

## Sections by course + clearing lists (Neil, 2026-11-25; migration 46)
- **Sections A–E** (was A–D): imports, Add student, Edit and the database accept 1A … 4E.
- **Students (SAS) and Members (treasurer)** show one card per course (courses-table order: BSIT, BEED, BSBA OM,
  BSBA FM; then "No course"), with a box per section that has students (1A … 4E, then "3 · no section", "No year").
  Tapping a box opens its list. Typing a search shows the plain list. Members keeps the PDF per course and per box.
- **Hide** on treasurer Home (Requests, Recent activity) and the SAS Activity log folds the box; remembered per device.
- **Clear (×) / Clear all** hides items from *that person's own* list only (`cleared_items`). Nothing is deleted or
  changed: Requests, the ledger, reports, the Financial Report and the audit log stay complete. "Clear all" covers
  everything up to that moment; newer items still appear. "Show cleared items" brings them back.

## Insights — finance dashboards (Neil, 2026-11-25; migration 47)
- One **Insights** page (`/insights`) for SAS, treasurers and students: "Whole school" plus any org/club (`?org=<id>`),
  same layout. Treasurers open on their own org; SAS and students on the whole school. Old `/reports` links redirect.
- Each dashboard: headline numbers (fund balance, collected, spent, dues collected %, each with this month vs last),
  fund balance over time, money in vs out by month, where the money is (cash vs saved), what it was spent on.
  Org/club: **Budget vs actual** (approved resolution requests + activity budgets: approved, spent, returned, state)
  and approved expenses. Whole school: **Compare orgs and clubs** (fund, collected, spent, dues %).
- **Present** shows it as full-screen slides (same numbers). Students see everything except receipts/receipt marks.
- Home (treasurer, student) and the SAS Dashboard / org page show a short Insights card linking to the full page.

## Landing page first (Neil, 2026-11-25)
- Signed out → the landing page (`/`) on every device, website and Android app (before: only devices that had never
  signed in; returning devices opened Sign in). Signed-in users still open their Home. A link that needs sign-in
  (e.g. a tapped notification) still goes to Sign in on a known device and lands there after signing in.
- The app shows the full landing page too, without the "Get the Android app" section.

## Account requests (Neil, 2026-11-26; migration 48)
- Asking to be a **treasurer**: orgs/clubs that already have an approved (active) treasurer aren't listed, and the
  server refuses them too. If two people ask for the same free org, SAS approves one (a second can't be approved).
- **Treasurers give their Student ID** (treasurers are students); it must be on SAS's student list at request time.
  Students' IDs are still checked when SAS approves (SAS can add a late enrollee from the card).
- **Approvals** shows, for both, the Student ID, the name on the list and **course · year · section**.
- **Year and Section** (migration 49): students and treasurers must choose their year level (1–4) and section (A–E)
  when they ask for an account. Approvals shows "They wrote" next to "List says"; if they differ it's flagged and SAS
  can tap "Change the list to 3B" (asks first). A request never changes the student list by itself.
- **Course** (migration 50): the sign-up form also asks for the course (from the courses list: BSIT, BEED, BSBA OM,
  BSBA FM). Approvals shows it in "They wrote"; a different course on the student list is flagged, and SAS changes it
  on the Students page (not from Approvals, because changing course also moves the student's org memberships).

## Student sign-up with club + COR (Neil, 2026-11-29; migration 52)
- Every student picks **one club** (required) and uploads their **COR** (photo or PDF) when signing up. Treasurer
  sign-up: see migration 55 below (COR too, SAS approves).
- Google Gemini only **reads** the COR (name, Student ID, school year, semester); E-CFunds decides.
- **Approved automatically** when: the COR's Student ID = the typed one and is on SAS's student list (and has no other
  account), the COR name matches the list's name, the COR is for the current school year and semester, the student is
  on the club's member list this semester, and the club's **"Approve matching students automatically"** switch is on
  (default on; each club treasurer can turn it off under Members → Sign-ups).
- Anything else → pending. The **club treasurer** (only for their own club; only IDs on the student list) or **SAS**
  (anyone, as before) approves or rejects; rejecting needs a reason.
- Who sees a COR: the student, SAS, and the treasurer of the club the student picked. A student never sees another
  student's name from the list.

## Automatic approval by SAS (Neil, 2026-11-30; migration 55) — replaces the approval rule above
- **Students**: approved automatically as soon as the COR matches SAS's student list (Student ID, name, current school
  year and semester, ID not used by another account). They no longer need to be on the club's member list first: E-CFunds
  adds them to the club they picked (1 club per semester; an unpaid row in another club is replaced, a paid one keeps
  them there), and the club treasurer gets "New member to collect".
- **SAS switch** (Approvals → Accounts, "Approve matching students automatically", default on). Turning it on also
  approves students already waiting with a matching COR. Off → the old rule: approved only if already in the club's list
  and that club's switch is on; otherwise the club treasurer or SAS approves by hand (the club treasurer's approval also
  adds the student to the club).
- **Treasurers** upload their COR too and get the same checks. Since migration 56 (Neil, same day) they are also
  **approved automatically** when the COR matches and the org/club they asked for has **no treasurer yet** (one
  treasurer per org/club); otherwise SAS decides. With the switch off, SAS approves every treasurer. Only SAS sees a
  treasurer's COR. SAS is told about a treasurer sign-up only if it still waits after the COR check.

## Treasurer Requests page: boxes, remove, hide (Neil, 2026-11-30; migration 53)
- Two boxes: **Remittances** and **Resolution requests**, each with To liquidate / Waiting for SAS / Done.
- **Remove** (one) and **Remove all** (the box's Done list) take finished requests off the treasurer's own list only;
  nothing is deleted (SAS, Financial Report, Insights and the ledger keep them). **Show removed** → **Put back**.
- **Hide / Show** folds a box (remembered on that device).
- SAS Approvals → **Recent transactions** uses the same two boxes (Remittances | Resolution requests): Remove one /
  Remove all / Show removed → Put back / Hide; 10 per box with "Show more". SAS's removals don't touch the treasurer's
  list (migration 54). On computers the two boxes sit side by side (Remittances left, Resolution requests right);
  on phones they stack.

## Club member list required (Neil, 2026-11-30; migration 58) — replaces the student rule of migration 55
- A student's account is approved automatically only when the COR matches SAS's student list **and** the student is
  already on the **member list of the club they picked** (the club treasurer's Add member / Import), with SAS's switch and
  the club's own switch on. The COR alone no longer makes anyone a club member.
- Everyone else waits in the club treasurer's Members → Sign-ups (and SAS Approvals). The treasurer approving **adds**
  the student to the club's member list. Treasurer sign-ups are unchanged (migration 56).

## Message reactions (Neil, 2026-11-30; migration 57)
- SAS and treasurers can react to any message in their conversations (including broadcasts) with 👍 ❤️ 😂 😮 😢 🙏:
  the smiley button beside a message opens the six. One reaction per person per message: another replaces it, the same
  again removes it; tapping a reaction chip under a message reacts the same (or removes yours).
- No notification is sent. Treasurers see "You", "SAS", or on broadcasts "another treasurer or SAS"; SAS sees names.

