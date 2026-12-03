# Project memory

## Product intent & audience

- Business application for managing work orders, estimates, invoices, and payment links
- Internal/staff users managing the lifecycle: estimate → work order → invoice → payment
- Domain is boat/yacht marine services; includes owner trips calendar and salvage reporting
- Manages yacht "Owner Trips" (owner's personal use of their yacht) on a Master Calendar, per yacht per season
- New feature in progress: Open Off-Season Trips — staff open unassigned weeks (April–October) per yacht; owners request them into pending state; manager/staff/master approve

## Brand personality & voice

- Practical, operational tone; direct status updates about data corrections and fixes
- Explanations to users include root cause + what was fixed, in plain terms

## Visual design & UX direction

- Vite + React frontend; views include work order editor, estimate editor, invoice detail (Invoices.tsx), Dashboard, OwnerTripsView, Master Calendar
- Invoice detail and printed/PDF invoice render task name as section header with notes beneath
- PDF generation shared across paths (in-app print, Dashboard, email/payment links, salvage report)
- USD currency formatting (e.g. $17,200.48)
- Owner Trips header holds "+ Add Owner Trip" and a blue "Push Calendar Same Dates" button; an "Off-Season" tool will sit alongside this area (per yacht, per season)
- Push flow UX: yacht dropdown → per-trip checkbox preview list (exact next-season landing dates; duplicates grayed out, marked "Already on next season's calendar") → summary count (pushed / skipped); calendar and trip list refresh immediately; activity logged like manual edits
- Bulk operations pattern: progress indicator during run, summary toast at end
- Off-season UX (planned/agreed): open weeks show a "Request This Week" button on owner calendar; requester sees own request as "Pending Approval" with submitted date/time; competing requests shown only as "More than one owner is requesting this week" with timestamps, no names; approval list for manager/staff/master with Approve/Deny; Master Calendar legend gets distinct colors for open / pending / approved off-season weeks, printable

## Decisions, constraints & rationale

- Invoice stores a line-item snapshot at conversion; snapshot includes a notes field for task-level notes
- Both conversion paths (WO→invoice convert, re-sync after WO edits) copy task notes into the snapshot; re-saving a work order refreshes the invoiced copy
- Surcharge: 15% of subtotal with configurable cap ($7,500), applied at creation and respected on recalculation
- Work order total = subtotal + capped surcharge (+ tax, shop supplies, park fees)
- Approve & Convert saves the estimate first; shared in-flight save promise is awaited to avoid duplicate line items; save-path validation errors block approval and surface to user
- "Push Calendar Same Dates": copies a single yacht's owner trips from its most recent season with trips into next season (always forward one year, no year picker)
- Push copies exact month/day, departure/arrival times, yacht, owner names/contact, "Owner trip" label; new trips start unchecked-in/out; Feb 29 → Feb 28 in non-leap years
- Duplicate prevention: trips already on next season's calendar auto-skipped; re-running safely fills the rest
- Permission model: only staff who can add owner trips can push; masters and staff see ALL active yachts in the push dropdown; managers pinned to their own yacht
- Owner name resolution: 2026 trips screen uses fallback chain (linked owners → booking's saved owner name → account holder's name); push preview uses same chain
- Push preview guard: trip with no resolvable owner name cannot be selected or pushed; labeled "No owner name — will be skipped"
- Owner names live in a separate owner table; read/insert policies grant active masters read/create access
- Company scoping (explicit user rule): pushed trips keep source trip's original company ID; missing company blocks the batch with a clear message
- Only owner trips are pushed — other calendar items untouched
- Calendar visibility rules (confirmed working): masters/staff see all company-wide dates; managers only their yacht; boat owners only their own trips; cross-company users see nothing
- No DB schema changes needed for push; writes go through existing secure trip paths; push is a self-contained panel with a small refresh hook in Dashboard
- Off-season feature (planned decisions): off-season marker + status ("open"/"pending"/"approved") on trip records; separate request log table so multiple owners/managers can request the same open week, each timestamped; DB rules let owners create/see only their own requests, approve restricted to manager/staff/master
- Off-season weeks defined as April 1–October 31 weeks with no approved owner/manager trip; opening copies the yacht's typical departure/arrival day+time from its existing calendar (e.g., Mon 11:00 → Sun 11:00)
- Multiple requests allowed while week is not approved; approving converts request to a confirmed off-season trip on the calendar; losing requests stay marked but not approvable
- Off-season trips carry company ID from the yacht (same pattern as push)
- Build verified passing after each change
- Lucide icon availability varies by version; avoid icons not confirmed in the installed version

## Open questions & assumptions

- Surcharge % and cap may be user-configurable in settings; values inferred from fixes
- Payment links generated from invoices, not directly from work orders
- Off-season open questions (asked to user, unresolved): must an off-season "week" always run the yacht's departure day → arrival day even if not exactly 7 days? Should owners see "denied" status on denied requests, or just see them disappear?
- Calendar visibility rules were derived from code/DB policy inspection — user has not independently verified owner-side visibility of pushed dates
- Push feature confirmed working by user ("worked great"); owner-name matching, company-ID scoping, masters-see-all-yachts, and master owner-table access fixes all validated
- Off-season approval of a request by a manager vs. owner ambiguity: managers can also request weeks — presumed they follow the same pending → approve flow