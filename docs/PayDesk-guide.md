# PayDesk — what every screen, button and pop-up does

A walkthrough of the live app at `paydesk.myhe.in`, written from the code as it stands today.

---

## 1. The one idea the whole app rests on

There are **two separate layers**, and almost every confusion comes from mixing them up.

| | **Master entry** (the schedule) | **Record** (the actual money) |
|---|---|---|
| What it is | A standing instruction: "LIC premium, ₹10,557, every year on 28 December, from KVB" | "On 19 December I actually paid ₹10,641" |
| Where you make it | **Master** page → *+ Add entry* | Anywhere → *+ Add entry* / *Record* |
| How many | One per recurring obligation | Many — one per payment |
| What it does | **Generates** a due date every month/quarter/year | **Settles** one of those due dates |

A master entry never moves money. It only predicts. A record is the money.

**You do not need a master entry to record a payment.** A record with no master entry attached is a
one-off — it still hits the bank balance, BRS and the dashboard. Master entries exist so that
recurring things appear on the calendar *before* you pay them.

### How a due date gets its status

For each month, the app takes every active master entry, works out the due date, adds up the records
against it, and labels it:

- **Pending** — nothing recorded yet, due date not passed
- **Overdue** — nothing recorded and the due date has passed
- **Part paid** — some money recorded, not all
- **Paid / Received** — recorded in full, or marked *Paid in full*
- **Skipped** — marked *Not payable this month*

### Where the expected amount comes from

1. **Fixed amount** if you set one, else
2. the **average of the last 3 months' actual bills**, else
3. **Your estimate**, else
4. nothing — and the entry shows *As per bill* / *no est.* and is flagged in Insights.

---

## 2. The top bar (outside the app, from the MyHE shell)

Left to right:

- **PD · Payment Desk / Payments** — the brand, clicks back to the app home.
- **← Back to myHE** — leaves PayDesk and returns to the MyHE hub.
- **Sync** (circular arrows) — pulls the latest entries and balances from the server. Use it when
  someone else has been entering alongside you.
- **Forecast** (line chart icon) — the cash forecast page. **This page has no tab in the left nav**;
  this icon and the links inside Insights are the only ways in.
- **Alerts** (bell) — a dropdown of in-app alerts with a *Clear* button. These are generated in
  **your browser** when you load the app. They are not emails and not notifications — if nobody opens
  the app, nobody is alerted. Three things push an alert: personal tasks due or overdue, cheque books
  running low, and OD/CC accounts drawn past the threshold.
- **User menu** — your account, sign out.

---

## 3. The left navigation

| Tab | What it is for |
|---|---|
| **Dashboard** | The month at a glance — what's left to pay, the calendar, insights |
| **Calendar** | The same calendar, full width, with the day panel |
| **BRS** | Bank reconciliation — balances and statements per account |
| **Master** | The list of standing instructions |
| **Cheque register** | Cheque books and the cheques issued from them |
| **Holidays & settings** | Bank holidays and the rules the app calculates with |
| **Admin** | Bank accounts, contact sync, monthly backup — **Admin role only** |

Plus **Forecast**, reachable only from the top-bar chart icon.

---

## 4. Dashboard

### Headline
> **₹4.2 L still to pay in December, ₹1.1 L of it due in the next 7 days.**
> 23 scheduled payments, 4 expected receipts. 2 overdue (₹38,000).

### Buttons
- **This month** — only appears when you are looking at a different month; jumps back to today.
- **+ Add entry** — opens the **Record** dialog (money, not a schedule entry).

### The five tiles
| Tile | Means |
|---|---|
| To be paid | Still outstanding this month |
| Paid | Recorded as paid this month, including one-offs |
| To be received | Receipts still expected |
| Received | Receipts actually recorded |
| Pending tasks as on date | Follow-up entries due on or before today, not yet done |

### Calendar + day panel
Identical to the Calendar page — see section 5.

### Spend by category
Pie of this month's **scheduled** payments. Top 6 categories plus *Other*. Variable bills counted at
their estimate. This is what you *plan* to spend, not what you have spent.

### Insights (bottom left)
A generated list, in priority order: overdue tasks, OD/CC accounts near their limit, overdue
payments, cheques to prepare now, variable bills with no estimate, the largest single outflow, how
much rent receipts cover, prepare-dates that moved because of a holiday, bills that jumped more than
25% last month, annual payments in the next 90 days, and leases/policies ending soon.

### My tasks
Your own to-dos, private to you. **+ Add**, **Snooze 1w** (pushes the date a week), **Done**.
These are personal reminders — they never touch any balance.

### Upcoming holidays
The next five from Holidays & settings.

### What each account must hold
Unpaid this month grouped by bank account, with expected receipts into that account in green.
This is the "how much must be in each account" answer.

### Next 7 days
Up to 14 upcoming dues. Click a row to view the entry; **Record** books the payment.

---

## 5. Calendar

### Header
**‹** · month dropdown · **›** — the dropdown covers 24 months back and forward, grouped by
financial year. Legend shows Payable (red) / Receivable (blue).

### What a day cell can show
- **Day number**, and the holiday name if it is one
- **−₹X** total going out (red if anything is overdue), or "N due" if there are no amounts
- **+₹X** expected in
- **✓ −₹X +₹X** — money actually **recorded** that day
- **Prepare N** — cheques/transfers to start that day
- **☐ N tasks** / **☑ done** — your personal tasks

### The day panel (right side)
Header: the date, how many items, *Today*, and the holiday name.
Two buttons on the header bar: **+ Entry** (record money) and **+ Task** (personal reminder).

Then up to four sections, each only shown when it has something:
- **Due** — what is due that day
- **Prepare** — what to start that day so it lands on time
- **Recorded** — money actually booked that day (each row has **Edit**)
- **My tasks** — with **Done** / **Edit**

---

## 6. BRS (bank reconciliation)

Nothing is stored here. BRS is your register re-sorted by bank and date with a running balance.
Every figure traces back to a record you entered.

### The five tiles
In this range · Out this range · Net movement · **Cash across banks** (savings, current, deposits,
escrow) · **Borrowings drawn** (OD, CC, loans). Cash and borrowings are deliberately never netted
against each other.

### The four sheets
| Sheet | Shows |
|---|---|
| **All** | Every account's balance, opening at FY start, closing today |
| **OD/CA** | Only overdraft and current accounts |
| **Day statement** | One account, day by day, with a running balance |
| **Periodic statement** | All movement over a chosen period |

### Filters
Bank account · account type (Savings, Current, Cash Credit, Escrow, Term Deposit, Loan) ·
period (This week, This month, Last month, This FY, Last FY, Custom) · from/to dates.

### Buttons
- **Export sheet** — CSV of what is on screen
- **Print** — prints just the table, landscape
- **Balance as per statement** — type the closing figure from the bank's own statement; the app shows
  the difference against your register
- **+ Add entry** — record money straight into the selected account

---

## 7. Master

The list of standing instructions. **This is where recurring entries are created and edited.**

Top line tells you: total entries, how many active, how many need review, and how much is currently
due across all of them.

### Filters
- **Type** — Paid / received · Card payment · Advance
- **Category** · **Firm** · **Search** (name, payee, account, reference)
- A fourth filter appears once you pick a category — e.g. "Credit Cards no. / account"

### Columns
Item (with payee and reference beneath) · Category · Firm · Account · mode · Due · Amount ·
**Dues now** (what is outstanding right now, red if overdue) · View / Edit.

---

## 8. Cheque register

- **Low-stock banner** when any book is running out.
- **Cheque books** table: bank account, A/C number, series (first–last number), leaves, used, left,
  a usage bar, and **Edit**. Clicking a bank name opens that account's cheque history.
- **Issued cheques** table: date, cheque number, bank account, party, amount, who entered it, and
  **View**. Every column header sorts. A **Today** button and an account filter sit above it.

Used leaves are not a separate list — they are counted from the records themselves, so the two can
never drift apart.

> **Read section 12 before relying on this page.** What counts as a cheque is not what you'd expect.

---

## 9. Holidays & settings

### Bank holidays
Date + name + **Add**. Each row has **Remove**. Sundays are always holidays and are not listed.

### Rules
| Setting | Effect |
|---|---|
| Treat 2nd and 4th Saturdays as bank holidays | On by default |
| Buffer on variable bills (%) | Padding applied to estimated bills |
| Prepare annual / periodic payments this many days early | Default 7 — sets the prepare date for non-monthly entries |
| Alert when an OD / CC account is drawn beyond (%) | Default 85 |

When a prepare date lands on a holiday, the app walks **backwards** to the previous working day, so
you are never told to write a cheque on a day the bank is shut.

### Data
**Copy backup JSON** — the whole dataset to your clipboard.

---

## 10. Admin (Admin role only)

### Bank accounts
Table of every registered account: bank, masked A/C number, type, firm, OD/CC limit, balance, as-of
date, **Edit**. **+ Bank account** adds one.

The **balance + as-of date** is the anchor for everything on BRS and the Forecast — every balance is
counted forward from that figure. Get it wrong and every downstream number is wrong.

### Sync & backup
- **Contact Master sync** — parties pulled from TenderDocs, FinancialDocs, PayDesk and the Contact
  Master, cached for the party pickers. Refreshes daily; **Sync now** forces it.
- **Monthly backup** — pick a month, **Download month pack**: one printable HTML file with the
  reconciliation sheet, the day-wise entries and the full register for that month.

---

## 11. Forecast (top-bar chart icon)

Starts from today's liquid cash, then walks every scheduled payment and expected receipt forward.
Overdue dues are charged to today.

- **30 / 60 / 90 days** chips
- Tiles: liquid cash today · receipts in · payments out · projected cash · **low point** and its date
- A banner that says one of three things: a real **shortfall** (cash dips below zero by more than
  your OD headroom covers), a **dip covered by OD/CC**, or **cash stays positive**
- A line chart, red below the zero line
- **Week by week** table ending in cash at each week's close
- **OD / CC headroom** — drawn vs limit per facility, bar turns red past your threshold

---

## 12. Every pop-up

All dialogs behave the same way: **only the × and Cancel close them.** Escape and clicking the
backdrop are deliberately blocked, because dragging to select text inside a field used to end on the
backdrop and throw away a half-filled form. Pressing **Enter** in any field runs the primary button.
A dialog always opens scrolled to the top.

### New / Edit schedule entry — *Master → + Add entry*
1. **Category** first. The questions below change to suit it.
2. **The category questions** — between 3 and 8 per category, each with an **ⓘ** explaining it.
3. **Schedule & payment**:
   - **Name** — written for you from the answers above; edit it if your team calls it something else
   - **Type** — Payment (out) / Receipt (in) / Follow-up task (no money). Locked to Payment for Credit Cards
   - **Firm**, **Payee / party** (the label changes by category)
   - **Bank account**, **Mode** — dropdowns of registered accounts and NEFT/RTGS/Online/Autodebit
   - **Frequency** — Monthly / Quarterly / Half-yearly / Yearly
   - **Payment month** — only for non-monthly; `4` = April, `3,6,9,12` for quarterly
   - **Due day** — day of month the money must reach them. A day the month doesn't have becomes the
     month end, so 31 in February is the 28th
   - **Prepare cheque on day** — the day you start it
   - **Fixed amount** or **Your estimate**
   - **Notes**

### Add entry / Record payment — *the + Add entry buttons everywhere*
- **In / Out** — for a one-off, nothing is chosen until you pick; you cannot save without it
- **Bank account** — registered accounts only
- **Date** — *Today* / *Other* toggle
- **Mode** — NEFT, RTGS, Online, Autodebit
- **Cheque no.** — appears for NEFT and RTGS
- **UTR** — appears for Online
- **Value ₹**, **Paid to / Received from**
- **Status** — Paid in full / Part payment / Not payable this month (only against a scheduled due)
- **Narration** (as per Tally), **Remarks**
- **Set a reminder** — a date, with *+1 day / +1 week / +1 month*. Creates a personal to-do.

### View entry / View record
Read-only panels. The eye icon and *View* buttons open these.

### Add / Edit bank account — Admin
Bank (from a list of 33) · branch · account number (6–18 digits) · type · firm · OD/CC limit ·
balance · as-of date.

### Add / Edit cheque book — Admin
Bank account · start cheque number · leaves · remind-when-left · issued-on · note.
One book per account — adding the same account again edits the existing book.

### Balance as per statement
Type the closing balance from the bank's own statement for a date. The app compares it to your
register and shows the gap. A non-Admin's entry waits for Admin approval.

### Import bank statement (CSV)
Reads a downloaded statement, auto-detects the columns (date, debit/withdrawal, credit/deposit or a
signed amount, balance, narration), sets the closing balance, and reconciles each line against your
register — showing **matched**, **in bank but not in your register** (record these) and
**in your register but not in the bank** (uncleared / in transit).

### Task
Title · date · note. Private to you.

### Delete confirmation
Appears for every delete. Says what will go and that it cannot be undone.

---

## 13. Who can do what

Roles come from MyHE, not from PayDesk.

| | Admin | Uploader | Approver | Viewer |
|---|---|---|---|---|
| View everything | ✓ | ✓ | ✓ | ✓ |
| Record payments, edit the schedule | ✓ | ✓ | | |
| Personal tasks | ✓ | ✓ | | |
| Bank accounts, cheque books, backup | ✓ | | | |

Approver currently has no more power than Viewer, because the approval queue is switched off
(see below).

---

## 14. Things in the app that look wrong

Found while reading the code. None of these are new — they are how it behaves today.

1. **The cheque register is driven by NEFT and RTGS, not cheques.** There is no "Cheque" option in
   the Mode list at all. The code treats NEFT and RTGS as the cheque-bearing modes, so the *Cheque
   no.* field appears for them, and every NEFT/RTGS payment whose reference number falls inside a
   book's range is counted as a used leaf. The page even says so: *"Record a payment with mode NEFT
   or RTGS and it shows up here automatically."* If you actually write cheques, the register is
   counting the wrong thing.
2. **UTR is asked for the wrong mode.** The UTR field shows for *Online* only — but a UTR is what
   NEFT and RTGS produce. Those two ask for a "Cheque no." instead.
3. **Almost everything on the record form is mandatory**, including Narration, Remarks and
   *Set a reminder*. Requiring a reminder date on every single payment will push staff into typing
   filler.
4. **The approval workflow is built but switched off.** A non-Admin saving a Master entry is told
   *"Saving sends this for Admin approval"* — it does not. The entry goes live immediately.
5. **Forecast has no nav tab.** It is one of the most useful pages and the only way in is a small
   unlabelled chart icon in the top bar.
6. **Alerts only exist in your own browser.** Nothing is stored server-side, there is no email and no
   push. If the person who needs the warning does not open the app that day, they never get it.
