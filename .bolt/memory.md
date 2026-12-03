# Project memory

## Product intent & audience

- Business application for managing work orders, estimates, invoices, and payment links
- Internal/staff users managing the lifecycle: estimate → work order → invoice → payment
- Domain is boat/yacht marine services; includes owner trips calendar and salvage reporting
- Manages yacht "Owner Trips" (owner's personal use) on a Master Calendar, per yacht per season
- Off-Season Trips feature: staff open unassigned weeks (April–October) per yacht; owners request them into pending state; staff approve — end-to-end implemented, owner names visible on approved/locked weeks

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
- Off-season UX (implemented): open weeks show a "Request This Week" button instead of opening Edit Trip for owners; status labels "Open for Requests", "Request Pending" (amber), "Approved — Owner Name" (teal), open = cyan; confirmation banner after request ("Request submitted for the week of [date] — it stays pending until a manager approves it")
- Dedicated "Off-Season Requests" approval panel: teal button in Admin → Owner Trips (visible to managers, staff, masters) with red badge count of pending requests; lists pending requests (owner name, yacht, request date/time) with Approve/Deny; recent decisions listed at bottom
- Owner side: self-contained "Off-Season Weeks" card on owner calendar tab in Dashboard (after yacht/trip card, before weather card), same request button; anonymous "More than one owner is requesting this week" notice
- Master Calendar: distinct off-season legend colors — cyan = open, amber = pending, teal = approved; legend printable
- Owner name display: approved off-season weeks and locked calendar weeks show responsible owner's name beside status label; fallback chain: approved request's account name → booking owner name

## Decisions, constraints & rationale

- Invoice stores line-item snapshot at conversion incl. notes; re-saving a work order refreshes the invoiced copy
- Surcharge: 15% of subtotal with configurable cap ($7,500), applied at creation and respected on recalculation
- Approve & Convert saves the estimate first; shared in-flight save promise awaited to avoid duplicate line items; save errors block approval and surface to user
- "Push Calendar Same Dates": copies a yacht's owner trips from most recent season with trips into next season (always forward one year); exact month/day, times, owner names/contact; Feb 29 → Feb 28; duplicates auto-skipped; re-running safely fills rest
- Permission model: only staff who can add owner trips can push; masters/staff see ALL yachts in push dropdown; managers pinned to their own yacht; push and "open/close week" controls are master-only
- Off-season requests approval: approve/deny functions already accept managers, staff, and masters — interface was the only gap; now implemented
- Owner name resolution: fallback chain (linked owners → booking's saved owner name → account holder name); trip without resolvable owner name cannot be pushed
- Pushed trips keep source trip's company ID; missing company blocks batch with clear message; only owner trips pushed
- Calendar visibility rules: masters/staff see all company-wide dates; managers only their yacht; boat owners only their own trips; cross-company users see nothing
- Off-season implementation details:
  - Off-season marker + status ("open"/"pending"/"approved") on trip records; separate request log table (multiple requests per week, timestamped)
  - Weeks = April 1–Oct 31 with no approved owner/manager trip; timing learned from yacht's existing trips via `rhythmFor` (e.g., Mon 11:00 → Sun 11:00); rhythm is state-backed, not scoped inside `loadWeeks`
  - Approve saves owner name on booking; deny returns week to "open" if no other requests remain
  - Company ID taken from the yacht (same pattern as push)
  - Anonymous request counts enforced in DB (counter) so identities can't leak through the app
  - Approve/deny runs through secure server-side DB functions (booking owner columns not app-writable); DB migration for request table + secure functions applied; TypeScript types updated
- Open off-season weeks on Master Calendar (day view included) no longer open Edit Trip for owners — request button instead
- Build verified passing after each change
- Lucide icon availability varies by version; avoid icons not confirmed in the installed version
- UI changes kept minimal — smallest possible edits to existing rendering

## Open questions & assumptions

- Resolved: managers/staff can now approve owner requests via the "Off-Season Requests" panel; open/close weeks remain master-only
- Unresolved: must an off-season "week" always run the yacht's departure day → arrival day even if not exactly 7 days?
- Managers requesting weeks assumed to follow the same pending → approve flow
- Owner-side visibility of pushed dates and the new request-button UX has not been independently verified by the user yet
- Surcharge % and cap may be user-configurable in settings; values inferred from fixes
- Payment links generated from invoices, not directly from work orders