# Project memory

## Product intent & audience

- Business application for managing work orders, estimates, invoices, and payment links
- Internal/staff users managing the lifecycle: estimate → work order → invoice → payment
- Domain is boat/yacht marine services; includes owner trips calendar and salvage reporting
- Manages yacht "Owner Trips" (owner's personal use) on a Master Calendar, per yacht per season
- Off-Season Trips feature: staff open unassigned weeks (April–October) per yacht; owners request them into pending state; manager/staff/master approve — implemented end-to-end, owner names now visible on approved/locked weeks

## Brand personality & voice

- Practical, operational tone; direct status updates about data corrections and fixes
- Explanations to users include root cause + what was fixed, in plain terms

## Visual design & UX direction

- Vite + React frontend; views include work order editor, estimate editor, invoice detail (Invoices.tsx), Dashboard, OwnerTripsView, Master Calendar
- Invoice detail and printed/PDF invoice render task name as section header with notes beneath
- PDF generation shared across paths (in-app print, Dashboard, email/payment links, salvage report)
- USD currency formatting (e.g. $17,200.48)
- Owner Trips header holds "+ Add Owner Trip" and blue "Push Calendar Same Dates" button; Off-Season Trips panel sits alongside this area
- Push flow UX: yacht dropdown → per-trip checkbox preview (exact next-season landing dates; duplicates grayed out, "Already on next season's calendar") → summary count (pushed / skipped); immediate refresh; activity logged like manual edits
- Bulk operations pattern: progress indicator during run, summary toast at end
- Off-season UX: manager panel (OffSeasonTrips.tsx, patterned after PushCalendarSameDates) opens from "Off-Season Trips" button on Owner Trips screen — yacht + season year picker, week grid, Open/Close Week, request list with Approve/Deny
- Owner side: self-contained "Off-Season Weeks" card on owner calendar tab in Dashboard (after yacht/trip card, before weather card) with "Request This Week", "Pending Approval" + own timestamp, anonymous "More than one owner is requesting this week" notice
- Master Calendar: distinct off-season legend colors — cyan = open, amber = pending, teal = approved; off-season bookings labeled; legend printable
- Owner name display (implemented): approved off-season weeks and locked calendar weeks show the responsible owner's name beside the status label; fallback chain: approved request's account name → booking owner name

## Decisions, constraints & rationale

- Invoice stores line-item snapshot at conversion incl. notes; re-saving a work order refreshes the invoiced copy
- Surcharge: 15% of subtotal with configurable cap ($7,500), applied at creation and respected on recalculation
- Approve & Convert saves the estimate first; shared in-flight save promise awaited to avoid duplicate line items; save errors block approval and surface to user
- "Push Calendar Same Dates": copies a yacht's owner trips from most recent season with trips into next season (always forward one year); exact month/day, times, owner names/contact; Feb 29 → Feb 28; duplicates auto-skipped; re-running safely fills rest
- Permission model: only staff who can add owner trips can push; masters/staff see ALL yachts in push dropdown; managers pinned to their own yacht
- Owner name resolution: fallback chain (linked owners → booking's saved owner name → account holder name); trip without resolvable owner name cannot be pushed
- Pushed trips keep source trip's company ID; missing company blocks batch with clear message; only owner trips pushed
- Calendar visibility rules: masters/staff see all company-wide dates; managers only their yacht; boat owners only their own trips; cross-company users see nothing
- Off-season implementation details:
  - Off-season marker + status ("open"/"pending"/"approved") on trip records; separate request log table (multiple requests per week, timestamped)
  - Weeks = April 1–Oct 31 with no approved owner/manager trip; timing learned from yacht's existing trips via `rhythmFor` (e.g., Mon 11:00 → Sun 11:00)
  - Approve saves owner name on booking; denying returns week to "open" if no other requests remain; approvals work when week status is "pending"
  - Company ID taken from the yacht (same pattern as push); rhythm is state-backed, not scoped inside `loadWeeks`
  - Anonymous request counts enforced in DB (counter) so identities can't leak through the app
  - Approve/deny runs through secure server-side DB functions because direct booking updates hit column write restrictions (booking owner columns not app-writable)
  - DB migration applied for request table + secure functions; TypeScript types updated
- Build verified passing after each change
- Lucide icon availability varies by version; avoid icons not confirmed in the installed version
- UI changes kept minimal — e.g., owner-name display added via smallest possible edit to existing week list rendering

## Open questions & assumptions

- Surcharge % and cap may be user-configurable in settings; values inferred from fixes
- Payment links generated from invoices, not directly from work orders
- Unresolved: must an off-season "week" always run the yacht's departure day → arrival day even if not exactly 7 days? Should owners see "denied" status, or see requests disappear?
- Denied requests currently show no feedback to owner (deny returns week to open); owner-side denial UX unconfirmed
- Calendar visibility rules derived from code/DB policy inspection — user has not independently verified owner-side visibility of pushed dates
- Managers requesting weeks assumed to follow the same pending → approve flow
- Awaiting user validation of owner-name display on approved/locked weeks