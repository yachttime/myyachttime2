# Project memory

## Product intent & audience

- Business application for managing work orders, estimates, invoices, and payment links
- Internal/staff users managing the lifecycle: estimate → work order → invoice → payment
- Domain is boat/yacht marine services; includes owner trips calendar and salvage reporting
- Manages yacht "Owner Trips" (owner's personal use) on a Master Calendar, per yacht per season
- Off-Season Trips feature: staff open unassigned weeks (April–October) per yacht; requests enter pending state; staff approve/deny — end-to-end implemented
- Multiple owners may request the same off-season week; manager approves one and the rest auto-close
- Manager dashboard includes weather forecast & radar, grouped with off-season controls
- Tasks feature on the staff page; role-based capabilities (see constraints)

## Brand personality & voice

- Practical, operational tone; direct status updates about data corrections and fixes
- Explanations to users include root cause + what was fixed, in plain terms

## Visual design & UX direction

- Vite + React frontend; views include work order editor, estimate editor, invoice detail, Dashboard, OwnerTripsView, Master Calendar, staff Tasks screen
- PDF generation shared across paths (in-app print, Dashboard, email/payment links, salvage report)
- USD currency formatting
- Bulk operations pattern: progress indicator during run, summary toast at end
- Calendar color protocol (staff-facing): red = arrival/coming, green = departure/going — takes priority over trip-type colors for approved trips
- Approved off-season trips use red/green protocol (not teal) and display an "Off-Season Trip" note; teal override removed in month/week and day views
- Open/pending off-season weeks keep status colors: "Open for Requests" (cyan), "Request Pending" (amber); approved/locked weeks show responsible owner's name beside status label
- Off-season UX: "Request This Week" button stays visible to other owners even after pending; confirmation banner after request
- "Off-Season Requests" approval panel: teal button in Admin → Owner Trips with red badge count; lists pending requests with Approve/Deny; recent decisions at bottom
- Master Calendar legend: cyan = open, amber = pending, teal = approved; legend printable — may need updating since approved trips follow red/green protocol
- Manager dashboard layout: yacht card left column; right column stacks compact "Off-Season Trips" card with Weather Forecast & Radar card beneath
- Week boundary convention: end-exclusive ranges (arrival is handoff to next week's departure)
- Pending-request cards on manager view embed owner picker and "Approve & Lock Week" action; view refreshes on role change
- Calendar rendering has multiple code paths (live/printable, month/week/day views) — changes must be applied consistently across all
- Tasks UI pattern: mechanics see assigned tasks with add-note, record-time, complete, add-parts actions; New Task button now visible to mechanics/staff — assignment field replaced by fixed note that the task is logged under their own name

## Decisions, constraints & rationale

- Task permissions: mechanics can view/annotate/complete their assigned tasks and add parts; they can now create tasks assigned to themselves only (no assignment rights over other employees). UI hides the Assign To field; DB rule enforces self-assignment, company match, and staff/mechanic account type. Managers/masters unchanged (assign to others, filter, print, delete)
- Multi-request model: DB supports multiple pending requests per week; server accepts requests while a week is open OR pending, rejects after approval — manager should see all interested owners and choose
- On approval, week locks to selected owner; other pending requests auto-close
- Approved off-season bookings follow red/green arrival/departure protocol; identification via "Off-Season Trip" note instead of distinct color
- Invoice stores line-item snapshot at conversion incl. notes; re-saving a work order refreshes the invoiced copy
- Surcharge: 15% of subtotal with configurable cap ($7,500), respected on recalculation
- Approve & Convert saves the estimate first; shared in-flight save promise awaited; save errors block approval
- Off-season approval with owner selection: approver picks the boat owner who locks the week; owner-submitted requests auto-select that owner; manager-submitted requests require choosing an active owner assigned to that yacht
- Owner picker eligibility widened: manager-classified users appearing as boat owners on existing trips are accepted — eligibility based on trip ownership, not just `role=owner`
- DB enforces approval: validates selected owner, manager's yacht, and company before locking the week
- Existing owner-assignment table reused for owner selection — no second owner system
- "Push Calendar Same Dates": copies a yacht's owner trips into next season; exact dates/times/owner names; Feb 29 → Feb 28; duplicates skipped; keeps source company ID; missing company blocks batch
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
- Widened owner picker awaits re-test: pick a previously missing name on ELATION's pending week; confirm calendar shows "Booked" with that name
- Manager dashboard off-season card placement awaits user confirmation
- Red/green protocol for approved off-season trips awaits confirmation that it reads correctly against open/pending cyan/amber
- Master Calendar legend may still list teal = approved; whether to update legend wording is unresolved
- Multi-owner request flow awaits re-test: two owners request the same week, manager approves one, others auto-close
- Mechanic self-created tasks implemented but unverified in-app: confirm New Task button appears for mechanics, task lands assigned to them, and other employees' tasks remain invisible