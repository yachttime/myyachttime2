# Project memory

## Product intent & audience

- Business application for managing work orders, estimates, invoices, and payment links
- Internal/staff users managing the lifecycle: estimate → work order → invoice → payment
- Domain is boat/yacht marine services; includes owner trips calendar and salvage reporting
- Manages yacht "Owner Trips" (owner's personal use) on a Master Calendar, per yacht per season
- Off-Season Trips feature: staff open unassigned weeks (April–October) per yacht; requests enter pending state; staff approve/deny — end-to-end implemented
- Manager dashboard includes weather forecast & radar, grouped with off-season controls

## Brand personality & voice

- Practical, operational tone; direct status updates about data corrections and fixes
- Explanations to users include root cause + what was fixed, in plain terms

## Visual design & UX direction

- Vite + React frontend; views include work order editor, estimate editor, invoice detail, Dashboard, OwnerTripsView, Master Calendar
- PDF generation shared across paths (in-app print, Dashboard, email/payment links, salvage report)
- USD currency formatting
- Bulk operations pattern: progress indicator during run, summary toast at end
- Off-season UX: open weeks show "Request This Week" button; status labels "Open for Requests" (cyan), "Request Pending" (amber), "Approved — Owner Name" (teal); confirmation banner after request
- "Off-Season Requests" approval panel: teal button in Admin → Owner Trips with red badge count; lists pending requests with Approve/Deny; recent decisions at bottom
- Master Calendar legend: cyan = open, amber = pending, teal = approved; legend printable
- Approved/locked weeks show responsible owner's name beside status label
- Manager dashboard layout: yacht card left column; right column stacks compact "Off-Season Trips" card with Weather Forecast & Radar card directly beneath
- Week boundary convention: end-exclusive ranges (arrival is handoff to next week's departure)
- Pending-request cards on manager view embed the owner picker and "Approve & Lock Week" action directly; view refreshes on role change

## Decisions, constraints & rationale

- Invoice stores line-item snapshot at conversion incl. notes; re-saving a work order refreshes the invoiced copy
- Surcharge: 15% of subtotal with configurable cap ($7,500), respected on recalculation
- Approve & Convert saves the estimate first; shared in-flight save promise awaited; save errors block approval
- Off-season approval with owner selection: approver picks the boat owner who receives/locks the week; owner-submitted requests auto-select that owner; manager-submitted requests require choosing an active owner assigned to that yacht
- Owner picker eligibility widened: users classified as managers but who appear as boat owners on existing trips (e.g., ELATION's Chip Cook, Roland Rick) are now accepted in both the picker and the server-side approval validation — eligibility is based on trip ownership, not just `role=owner`
- DB enforces approval: validates selected owner, manager's yacht, and company before locking the week; secure server-side list updated to match widened picker
- Existing owner-assignment table reused for owner selection — no second owner system
- "Push Calendar Same Dates": copies a yacht's owner trips into next season; exact month/day/times/owner names; Feb 29 → Feb 28; duplicates skipped; re-run safely fills rest; pushed trips keep source company ID; missing company blocks batch
- Permission model: push button is master-only; masters/staff see ALL yachts; managers pinned to their own yacht; Off-Season panel visible to managers and staff
- Owner name resolution fallback: linked owners → booking's saved owner name → account holder name; unresolvable owner blocks push
- Calendar visibility: masters/staff company-wide; managers own yacht only; boat owners own trips only; cross-company users see nothing
- Off-season implementation: status marker on trip records; timestamped request log table; weeks = Apr 1–Oct 31 with no approved owner/manager trip; anonymous request counts in DB counter; approve/deny via secure server-side DB functions
- Build verified passing after each change; UI changes kept minimal
- Lucide icon availability varies by version; avoid unconfirmed icons

## Open questions & assumptions

- Must an off-season "week" always run departure day → arrival day even if not exactly 7 days?
- End-exclusive week fix awaits user re-test confirmation
- Surcharge % and cap may be user-configurable in settings; values inferred from fixes
- Payment links generated from invoices, not directly from work orders
- Widened owner picker (now includes manager-owners like Chip Cook and Roland Rick) awaits user re-test: pick a previously missing name on ELATION's pending week and confirm calendar shows "Booked" with that name
- Manager dashboard off-season card placement awaits user confirmation