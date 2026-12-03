# Project memory

## Product intent & audience

- Business application for managing work orders, estimates, invoices, and payment links
- Internal/staff users managing the lifecycle: estimate → work order → invoice → payment
- Domain is boat/yacht marine services; includes owner trips calendar and salvage reporting
- Manages yacht "Owner Trips" (owner's personal use) on a Master Calendar, per yacht per season
- Off-Season Trips feature: staff open unassigned weeks (April–October) per yacht; owners request them into pending state; staff approve — end-to-end implemented
- Manager dashboard includes weather forecast & radar, now grouped with off-season controls

## Brand personality & voice

- Practical, operational tone; direct status updates about data corrections and fixes
- Explanations to users include root cause + what was fixed, in plain terms

## Visual design & UX direction

- Vite + React frontend; views include work order editor, estimate editor, invoice detail, Dashboard, OwnerTripsView, Master Calendar
- PDF generation shared across paths (in-app print, Dashboard, email/payment links, salvage report)
- USD currency formatting
- Bulk operations pattern: progress indicator during run, summary toast at end
- Off-season UX: open weeks show "Request This Week" button; status labels "Open for Requests" (cyan), "Request Pending" (amber), "Approved — Owner Name" (teal); confirmation banner after request
- Dedicated "Off-Season Requests" approval panel: teal button in Admin → Owner Trips with red badge count of pending requests; lists pending requests with Approve/Deny; recent decisions at bottom
- Master Calendar legend: cyan = open, amber = pending, teal = approved; legend printable
- Approved/locked weeks show responsible owner's name beside status label
- Manager dashboard layout: yacht card in left column; right column stacks compact "Off-Season Trips" card (opens yacht-specific controls) with the Weather Forecast & Radar card directly beneath it in the same column
- Week boundary convention: end-exclusive ranges (arrival is handoff to next week's departure); adjacent weeks stay independent

## Decisions, constraints & rationale

- Invoice stores line-item snapshot at conversion incl. notes; re-saving a work order refreshes the invoiced copy
- Surcharge: 15% of subtotal with configurable cap ($7,500), respected on recalculation
- Approve & Convert saves the estimate first; shared in-flight save promise awaited to avoid duplicate line items; save errors block approval
- "Push Calendar Same Dates": copies a yacht's owner trips from most recent season into next season; exact month/day, times, owner names; Feb 29 → Feb 28; duplicates auto-skipped; re-run safely fills rest
- Permission model: push button is master-only; masters/staff see ALL yachts in push dropdown; managers pinned to their own yacht; Off-Season Trips panel visible to managers and staff
- Owner name resolution fallback chain: linked owners → booking's saved owner name → account holder name; trip without resolvable owner name cannot be pushed
- Pushed trips keep source trip's company ID; missing company blocks batch
- Calendar visibility: masters/staff see company-wide; managers only their yacht; boat owners only their own trips; cross-company users see nothing
- Off-season implementation: status marker on trip records; separate timestamped request log table; weeks = Apr 1–Oct 31 with no approved owner/manager trip; timing via `rhythmFor`; anonymous request counts enforced in DB counter; approve/deny via secure server-side DB functions; DB migration applied
- Build verified passing after each change; UI changes kept minimal
- Lucide icon availability varies by version; avoid unconfirmed icons

## Open questions & assumptions

- Must an off-season "week" always run departure day → arrival day even if not exactly 7 days?
- Managers requesting weeks assumed to follow same pending → approve flow
- Manager dashboard off-season card placement (weather beneath it) awaits user confirmation after refresh
- End-exclusive week fix awaits user re-test confirmation
- Surcharge % and cap may be user-configurable in settings; values inferred from fixes
- Payment links generated from invoices, not directly from work orders