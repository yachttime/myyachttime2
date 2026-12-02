# Project memory

## Product intent & audience

- Business application for managing work orders, estimates, invoices, and payment links
- Internal/staff users managing the lifecycle: estimate → work order → invoice → payment
- Domain includes boat/marine repair work (e.g. transom repair, mussel wash)

## Brand personality & voice

- Practical, operational tone; direct status updates about data corrections and fixes
- Explanations to users include root cause + what was fixed, in plain terms

## Visual design & UX direction

- Vite + React frontend; views include work order editor, estimate editor, invoice detail (Invoices.tsx), Dashboard
- Invoice detail view and printed/PDF invoice render task name as section header with notes beneath
- PDF generation is shared across paths (in-app print, Dashboard, email/payment links, salvage report)
- USD currency formatting (e.g. $17,200.48)

## Decisions, constraints & rationale

- Invoice stores a line-item snapshot at conversion; snapshot now includes a notes field for task-level notes
- Both conversion paths (WO→invoice convert, and re-sync after WO edits) copy task notes into the invoice snapshot; re-saving a work order refreshes the invoiced copy
- Surcharge: 15% of subtotal with configurable cap ($7,500), applied at creation and respected on editor recalculation
- Work order total = subtotal + capped surcharge (+ tax, shop supplies, park fees)
- Data corrections guard to only change uncapped/incorrect values
- Approve & Convert saves the estimate first; shared in-flight save promise is awaited (not skipped) to avoid duplicate line items; save-path validation errors block approval and surface to user
- Build verification run after code changes

## Open questions & assumptions

- Surcharge % and cap may be user-configurable in settings; values inferred from fixes
- Payment links are generated from invoices, not directly from work orders
- Work order/invoice identifiers previously repaired: WO000287, WO000297, INV000283 (backfilled notes; safe as no downstream invoice existed at time of earlier fixes)
- Prior stale-data root cause: conversion reading DB directly at approval time before save completed