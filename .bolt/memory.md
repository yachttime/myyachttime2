# Project memory

## Product intent & audience

- Business application for managing work orders, estimates, invoices, and payment links
- Internal/staff users managing the lifecycle: estimate → work order → invoice → payment
- Domain is boat/yacht marine services; includes owner trips calendar and salvage reporting
- Manages yacht "Owner Trips" (owner's personal use of their yacht) on a Master Calendar, per yacht per season

## Brand personality & voice

- Practical, operational tone; direct status updates about data corrections and fixes
- Explanations to users include root cause + what was fixed, in plain terms

## Visual design & UX direction

- Vite + React frontend; views include work order editor, estimate editor, invoice detail (Invoices.tsx), Dashboard, OwnerTripsView, Master Calendar
- Invoice detail and printed/PDF invoice render task name as section header with notes beneath
- PDF generation shared across paths (in-app print, Dashboard, email/payment links, salvage report)
- USD currency formatting (e.g. $17,200.48)
- Owner Trips header holds "+ Add Owner Trip" and a blue "Push Calendar Same Dates" button
- Push flow UX: yacht dropdown → per-trip checkbox preview list (exact next-season landing dates; duplicates grayed out, marked "Already on next season's calendar") → summary count (pushed / skipped); calendar and trip list refresh immediately; activity logged like manual edits
- Bulk operations pattern: progress indicator during run, summary toast at end

## Decisions, constraints & rationale

- Invoice stores a line-item snapshot at conversion; snapshot includes a notes field for task-level notes
- Both conversion paths (WO→invoice convert, re-sync after WO edits) copy task notes into the snapshot; re-saving a work order refreshes the invoiced copy
- Surcharge: 15% of subtotal with configurable cap ($7,500), applied at creation and respected on recalculation
- Work order total = subtotal + capped surcharge (+ tax, shop supplies, park fees)
- Approve & Convert saves the estimate first; shared in-flight save promise is awaited to avoid duplicate line items; save-path validation errors block approval and surface to user
- "Push Calendar Same Dates": copies a single yacht's owner trips from its most recent season with trips into next season (always forward one year, no year picker)
- Push copies exact month/day, departure/arrival times, yacht, owner names/contact, "Owner trip" label; new trips start unchecked-in/out; Feb 29 → Feb 28 in non-leap years
- Duplicate prevention: trips already on next season's calendar (same yacht, owners, dates) auto-skipped; re-running safely fills the rest
- Permission model: only staff who can add owner trips can push; masters and staff see ALL active yachts in the push dropdown; only managers are pinned to their own yacht
- Owner name resolution: the 2026 trips screen uses a fallback chain (linked owners → booking's saved owner name → account holder's name); push preview uses this same chain so names match across screens
- Push preview guard: a trip with no resolvable owner name cannot be selected or pushed; labeled "No owner name — will be skipped" (never "Unknown")
- Owner names live in a separate owner table; read/insert policies were fixed to grant active masters read/create access (no data changed)
- Company scoping (explicit user rule): all pushed trips (and their owner entries) keep the source trip's original company ID; a source trip missing its company blocks the batch with a clear message and pushes nothing
- Only owner trips are pushed — other calendar items untouched
- Calendar visibility rules (confirmed working, no changes needed): masters and staff/mechanics see all pushed dates company-wide across yachts; managers see only their assigned yacht's dates; boat owners see only their own trips on their yacht; cross-company users see nothing. Pushed trips retain original owner/company, so the original owner sees the new season's trip on their calendar
- No DB schema changes needed; writes go through existing secure trip paths; push feature is a self-contained panel with a small refresh hook in Dashboard
- Build verified passing after each change
- Lucide icon availability varies by version; avoid icons not confirmed in the installed version

## Open questions & assumptions

- Surcharge % and cap may be user-configurable in settings; values inferred from fixes
- Payment links are generated from invoices, not directly from work orders
- Prior stale-data root cause: conversion reading DB directly at approval time before save completed
- Calendar visibility rules were derived from code/DB policy inspection — user has not yet independently verified owner-side visibility of pushed dates
- Awaiting user validation: push preview owner-name matching (after hard refresh), company-ID scoping fix, masters-see-all-yachts fix, master-role owner-table access fix — user confirmed push "worked great"