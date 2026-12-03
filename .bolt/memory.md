# Project memory

## Product intent & audience

- Business application for managing work orders, estimates, invoices, and payment links
- Internal/staff users managing the lifecycle: estimate → work order → invoice → payment
- Domain is boat/yacht marine services; includes owner trips calendar and salvage reporting
- Also manages yacht "Owner Trips" (owner's personal use of their yacht) on a Master Calendar, per yacht per season

## Brand personality & voice

- Practical, operational tone; direct status updates about data corrections and fixes
- Explanations to users include root cause + what was fixed, in plain terms

## Visual design & UX direction

- Vite + React frontend; views include work order editor, estimate editor, invoice detail (Invoices.tsx), Dashboard, Owner Trips screen, Master Calendar
- Invoice detail view and printed/PDF invoice render task name as section header with notes beneath
- PDF generation is shared across paths (in-app print, Dashboard, email/payment links, salvage report)
- USD currency formatting (e.g. $17,200.48)
- Owner Trips screen has "Add Owner Trip" button; planned "Push Calendar Same Dates" button sits beside it with a single-yacht picker (one yacht at a time) and a per-trip checkbox preview list before saving
- Confirmation UX pattern: progress during bulk operations, then a summary count (pushed / skipped); calendar and trip list refresh immediately; activity logged like manual edits

## Decisions, constraints & rationale

- Invoice stores a line-item snapshot at conversion; snapshot includes a notes field for task-level notes
- Both conversion paths (WO→invoice convert, and re-sync after WO edits) copy task notes into the invoice snapshot; re-saving a work order refreshes the invoiced copy
- Surcharge: 15% of subtotal with configurable cap ($7,500), applied at creation and respected on editor recalculation
- Work order total = subtotal + capped surcharge (+ tax, shop supplies, park fees)
- Data corrections guard to only change uncapped/incorrect values
- Approve & Convert saves the estimate first; shared in-flight save promise is awaited (not skipped) to avoid duplicate line items; save-path validation errors block approval and surface to user
- Approved feature: "Push Calendar Same Dates" — copies a single yacht's owner trips from the most recent season with trips into the next season, always forward one year, no year picker
- Push copies exact month/day, departure/arrival times, yacht, owner names/contact, "Owner trip" label; new trips start unchecked-in/out; Feb 29 → Feb 28 in non-leap years
- Duplicate prevention: trips already on next season's calendar (same yacht, owners, dates) are auto-skipped; retry after interruption is safe
- Permission: only staff who can already add owner trips can push
- No DB schema changes needed; writes go through existing secure trip paths
- Build verification run after code changes

## Open questions & assumptions

- Surcharge % and cap may be user-configurable in settings; values inferred from fixes
- Payment links are generated from invoices, not directly from work orders
- Work order/invoice identifiers previously repaired: WO000287, WO000297, INV000283 (backfilled notes; safe as no downstream invoice existed at time of earlier fixes)
- Prior stale-data root cause: conversion reading DB directly at approval time before save completed
- "Push Calendar Same Dates" is planned/approved but not yet implemented (build pending user switch to build mode)