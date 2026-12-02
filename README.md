# ABA hospitality sign-up

Volunteer sign-up sheet for [Ada Business Association](https://github.com/VanderWinn/aba-hospitality-signup) hospitality jobs: ribbon cuttings, happy hours, and lunch and learns. It replaces the SignUpGenius page "Hospitality Jobs for ABA Board and Ambassadors."

Anyone with the link can sign up. There is no account and no Google sign-in. The page shows names. Email addresses stay in a private Google Sheet.

**Site:** https://aba.vanderwinn.com/hospitality/

GitHub Pages at https://vanderwinn.github.io/aba-hospitality-signup/ redirects there. The redirect keeps query parameters such as `?manage=` and `?cancel=` and any hash fragment. A meta refresh and a visible link cover browsers without JavaScript.

The page loads the live sheet from the Apps Script web app. Past dates are marked closed. `data/seed.json` remains the Nov 17, 2026 copy (11 events, 59 tasks, 300 spots, 24 sign-ups) and is what the page shows if that web app cannot be reached.

Version 2 adds confirmation and reminder email, calendar files, and a private change/cancel link. The event header can add the whole event to Apple Calendar on an iPhone, the confirmation email attaches invite.ics, and a volunteer can click their name to cancel with the email they used. The spreadsheet stores sign-up rows only. Event capacities stay in `apps-script/Seed.gs`. See **Upgrading to v2** in `SETUP.md`. Until that script version is deployed, this page still reads and accepts sign-ups from the current web app.

## What is in this repo

- `index.html` — the GitHub Pages redirect to https://aba.vanderwinn.com/hospitality/
- `css/styles.css`, `js/app.js`, `js/catalog.js`, `js/config.js` — the sign-up sheet source. The live page is the site above
- `home/` — forwards the old portal addresses to https://aba.vanderwinn.com/ and https://aba.vanderwinn.com/dashboard/
- `aba-site/` — the board portal, ready to publish as its own repository at those addresses. `aba-site/index.html` is the login. `aba-site/dashboard/index.html` is the membership and events dashboard
- `data/seed.json` — the preview data
- `source/signupgenius-2026-11-17.json` — the SignUpGenius export the seed was built from
- `apps-script/Code.gs` and `apps-script/Seed.gs` — the web app bound to the existing spreadsheet
- `SETUP.md` — how to paste the script, run `setup`, deploy it as **Anyone**, and paste the `/exec` URL into `js/config.js`

The spreadsheet already exists (`1wVRyW_PRfB-rgPB716lWkqQraBBnw1lXuPH5o2-4u74`). The script does not create a new one.

## Membership and events dashboard

`aba-site/dashboard/index.html` is a separate page from the portal login. It is the Concept 2b board view: member total, new members, net gain, gains versus losses, events held, attendance, and attendance by member or guest. Its address is https://aba.vanderwinn.com/dashboard/ and the login is https://aba.vanderwinn.com/.

The portal login links to it only after a board member enters the portal password. Opening the dashboard with no portal session returns to the login (`../index.html?next=dashboard`). After a correct password, that login continues to `dashboard/`. The public sign-up page does not link here. The old addresses `home/` and `home/dashboard.html` on this site forward to https://aba.vanderwinn.com/ and https://aba.vanderwinn.com/dashboard/.

The page checks the same session the portal stores and the same SHA-256 hash in `aba-site/portal.json` (`PORTAL_PASSWORD_SHA256` on the script). It does not read a plaintext password from the repo.

While the figures are the example set, an **Example data** badge stays visible.

### Data adapter

Every number on the page comes from `aba-site/js/dashboard-data.js`. The page calls `loadExecutiveSource()`. If `aba-site/js/config.js` has no web app URL, or the script does not answer, that returns the placeholder records in the same file and the Example data badge stays on. A configured script returns the sheet totals and the badge goes away. `fromSheetTabs()` and `normalize()` are the seam for those totals. `aba-site/js/dashboard-model.js` only reads that model. Sheet rows are not copied into this repo.

Normalized model:

| Field | Meaning |
| --- | --- |
| `example` | `true` shows the Example data badge. A live sheet sets this to `false`. |
| `asOf` | `YYYY-MM-DD` anchor for the fiscal year, Quarter, Month, and Last 12 months. The placeholder is `2026-11-24`, the date of the approved sketch, which falls in FY2027. A live source should use today's date in America/Detroit. |
| `events` | `{ id, date, type }`. `type` must be `Lunch & Learn`, `Ribbon Cutting`, or `Happy Hour`. Any other type is dropped. |
| `attendance` | `{ eventId, audience, count }`. `audience` is `Member` or `Guest`. `count` is how many people with `status` `attended`, not a list of people. |
| `openings` | `{ date, audience, eventType, count }`. Member or guest total at that date, before later changes. |
| `changes` | `{ date, audience, eventType, joins, losses }`. People who joined or left that day. |

The normalizer keeps only Lunch & Learn, Ribbon Cutting, and Happy Hour. New Member Orientation, BOSS, Collaboration, and anything else are left out of every card, chart, pie, and drill-down. An event with no date, such as the October 2020 RSVP list, is left out too. Donny confirmed the inferred dates BOSS on 2026-10-01 and the Business Roundtable (stored as Collaboration) on 2025-03-25; those rows are still excluded because their type is not one of the three.

Every filter applies to every card, chart, and list. Membership rows are filtered by the `event_type` stored on them. The sheet currently tags every membership row `Lunch & Learn`, so Ribbon Cutting and Happy Hour show 0 business members, 0 new members, and 0 net gain. All events shows every member. Those tags are not invented. A bar click limits the line charts to that period as well. The gray prior-year bars use the same filters.

Attendance counts rows whose `status` is `attended`. `no_show`, `cancelled`, `no_mark`, and a `registered` or `registration_status` value stay on the drill-down records for a later no-show view. There is no switch for that yet. The headline POST does not include those rows.

`fromSheetTabs()` drops email, phone, and name from the headline tabs. It keeps them on `attendanceRecords`, and only for the three event types. Names on the existing hospitality dashboard still come only from the password-checked `dashboard` POST.

With no pie slice selected, the business-member cards use the member roster. Attendee count and events use everyone. Clicking **Attendees** or **Guests** on Attendee Distribution limits the whole page, including the business-member cards, to that audience. Click the slice again to clear it. **Reset filters** also clears it, and returns the current fiscal year to date, Year grouping, and all event types.

Dates drive every total. The year is ABA's fiscal year, July 1 through June 30, named for the year it ends. FY2026 is July 1, 2025 through June 30, 2026. With `asOf` of November 24, 2026, the current year is FY2027, July 1, 2026 through June 30, 2027, and the default Dates range is that year to date: July 1, 2026 through November 24, 2026. A past fiscal year uses the full July 1 through June 30. The leftmost control is always the fiscal year. **Quarter** keeps the dates and the big numbers on the current fiscal quarter inside that year. With `asOf` of November 24, 2026, FY2027’s quarter is Q2, October 1 through November 24. A past fiscal year uses its last quarter, April 1 through June 30. The charts, though, show every quarter of that fiscal year that has started: Q1 and Q2 for the current year, or Q1 through Q4 for a past year. Each bar or point is that quarter alone, beside the same quarter last fiscal year. Later quarters are left off. **Month** keeps the dates and the big numbers on the current month, November 1 through November 24 for FY2027, or June for a past fiscal year. The charts show every month from July through the current month, or all twelve months of a past year, each beside the same month last fiscal year. Later months are left off. Clicking a gains bar limits the totals to that month or quarter. **Year** stays one point for the fiscal year on every chart, with last year as the comparison. **Last 12 months** stays the trailing 12 months ending on `asOf`, from the first day of the month 11 months earlier, and ignores the fiscal-year stepper. There is no From or To control. Reset returns to the current fiscal year to date.

**Member Gains and Losses** pairs each bar with the same dates one fiscal year earlier. A partial period is clipped to the same day last year.

- **Year** is one pair of bars for the fiscal year on Member Gains and Losses, Events Held, and Attendee Count. Last year is the muted bar.
- **Quarter** shows each quarter of the fiscal year that has started. The big numbers stay on the current quarter, or the last quarter of a past year.
- **Month** shows July through the current month, or all twelve months of a past year. The big numbers stay on the current month, or June of a past year.
- **Last 12 months** groups the trailing range by month.

Each chart period is that period alone. **Member Gains and Losses**, **Events Held**, and **Attendee Count** use the same buckets, and each one is paired with the same dates one fiscal year earlier. On Events Held and Attendee Count, last month and last quarter are the same number of days, ending one month or one quarter earlier, and last year is the same dates in the prior fiscal year. Attendee Distribution totals that same window.

The business-member cards use fiscal boundaries of the selected dates. **Business Members** compares the count with the count at the start of the month, the start of the fiscal quarter, and the start of the fiscal year that contain the end date (July 1 for the year). The change from FY start is the net gain since July 1. **New Members** and **Net Gain** compare with the previous calendar month through the same day, the previous fiscal quarter through the same number of days, and the same dates in the prior fiscal year.

**Open** on a card, or the big number, lists the records behind that total. The list uses the same Year, Period, event types, companies, attendees, and Members or Guests choice. Back returns to the dashboard with those filters still set. Reset clears every filter, and an open list refreshes to the unfiltered records.

On the left, under Event type, **Company** then **Attendee** are separate multi-select lists. Each has Select all, Clear all, checkboxes, and a type-to-filter box. Enter in that box checks the first match. Select all, while a filter is typed, adds only the visible matches. Choices inside one list combine with OR. Event type, company, and attendee combine with AND. The attendee list shows only people at the selected companies, and each person is listed once. The same name with different spacing or capitalization is one person, and rows that share an email address are one person even when the spelling differs. Choosing that person includes every matching attendance row. Companies are consolidated the same way. Removing a company removes its attendees from the attendee selection. Guests can belong to a company that is not a member company; those companies are not in the Company list. The closed attendee list reads All attendees, and an empty typed list reads No attendees.

The top bar is one row on a desktop: Fiscal year and Period sit together on the left with a 32px gap, and Reset stays at the right edge. There is no From or To control. The window comes only from the fiscal year and the period.

Placeholder mode uses about ten obviously fake companies and fake people. Attendance emails end in `@example.com` and phone numbers start with `555`. Those contact fields are not on the summary cards. They appear only in the attendance drill-down, which also shows any extra field on the record, such as `notes`.

The attendance drill-down shows contact information to anyone who has the portal password. Real names, emails, phone numbers, and the Company and Attendee lists come only from the password-checked `executiveDrilldown` POST. They are not in the aggregate response, this repo, static JavaScript, or `localStorage`. While the script is not configured, the page does not call that endpoint and uses the example directory instead.

`fromSheetTabs()` still drops email, phone, and name from the headline tabs. It keeps them on `attendanceRecords` only, and only for Lunch & Learn, Ribbon Cutting, and Happy Hour.

**Members** (member companies for the Company list; not guest companies)

| Column | Required | Notes |
| --- | --- | --- |
| `company_name` | yes | One member company per row, shown in the Company list |

**AttendanceRecords** (one person per visit; used when a drill-down opens)

| Column | Required | Notes |
| --- | --- | --- |
| `name` | yes | The attendee, not a company total |
| `member_or_guest` | yes | `Member` or `Guest` |
| `event` | yes | Event name |
| `date` | yes | `YYYY-MM-DD` |
| `email` | no | Shown only in this drill-down |
| `phone` | no | Shown only in this drill-down |
| `company` | no | Matched by the Company filter. A guest company that is not on Members stays off the Company list |
| any other column | no | Shown automatically as its own column |

### Apps Script

Not deployed. Until it is, the page keeps the example data and the badge.

The code is in `apps-script/PortalDashboard.gs` and is routed from `apps-script/Code.gs`. It reads a different spreadsheet from the hospitality sign-up file: **ABA Dashboard Data**, id `1ASUO0a6y8WISgvmSbrxcmogNXGIWLGdJX5Pgn1ufAC0`. `executiveDashboard` returns totals only. `executiveDrilldown` returns names, emails, phones, the active company list, the attendee list, and attendance records. Both check `PORTAL_PASSWORD_SHA256`. A wrong password returns status 401 and no rows.

When Donny wants this live:

1. In the Apps Script editor, open **Project Settings → Script properties** and add `DASHBOARD_SHEET_ID` with value `1ASUO0a6y8WISgvmSbrxcmogNXGIWLGdJX5Pgn1ufAC0`. Share that spreadsheet with the account that owns the script.
2. Paste the updated `Code.gs` and `PortalDashboard.gs` if the editor does not already have them.
3. **Deploy → Manage deployments → pencil icon → Version: New version → Deploy**. The `/exec` URL stays the same, so `js/config.js` does not change.
4. Reload the dashboard. The Example data badge should disappear. If the property is missing, or the request fails, the badge stays and the example numbers stay.

Do not deploy this as part of the current pull request.

### Sheet tabs to add later

Use the spreadsheet this site already uses. Add tabs, do not put emails, phones, or people's names on them.

**Events**

| Column | Required | Notes |
| --- | --- | --- |
| `date` | yes | `YYYY-MM-DD` |
| `event_id` | yes | Stable id, used by Attendance |
| `event_type` | yes | `Lunch & Learn`, `Ribbon Cutting`, or `Happy Hour` |
| `event_name` | no | Title of the event only. The dashboard does not read this column today |

**Attendance**

| Column | Required | Notes |
| --- | --- | --- |
| `event_id` | yes | Matches Events |
| `audience` | yes | `Member` or `Guest` |
| `count` | yes | How many people in that audience at that event |

**Membership**

| Column | Required | Notes |
| --- | --- | --- |
| `date` | yes | `YYYY-MM-DD` |
| `audience` | yes | `Member` or `Guest` |
| `event_type` | no | The member ledger is not tied to an event. A placeholder type is ignored. The membership cards do not follow the Event type toggles |
| `joins` | yes | People who joined that day |
| `losses` | yes | People who left that day. Losses from the Deactivated Accounts tab are all dated `2026-06-30`, the last day of FY2026 |

**MembershipOpening**

| Column | Required | Notes |
| --- | --- | --- |
| `as_of` | yes | Date this balance is true |
| `audience` | yes | `Member` or `Guest` |
| `event_type` | yes | Same three event types |
| `count` | yes | Total at `as_of`, before Membership rows after that date |

Guest rows are what the Guests slice uses for the membership cards. The sheet Donny receives still needs a real rule for who counts as a guest member. Until then the placeholder carries an example guest ledger.

## Checks

```bash
node --test test/signup.test.js
node --test test/executive-dashboard.test.js
```

`node test/mock-server.js` serves the preview. `node test/mock-server.js --live` serves it against a local stand-in for the Apps Script web app.
