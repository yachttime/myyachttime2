# Project memory

## Product intent & audience

- Business application for managing work orders, estimates, invoices, and payment links
- Internal/staff users managing work order lifecycle from estimate → work order → invoice → payment

## Brand personality & voice

- Practical, operational tone; direct status updates about data corrections and fixes

## Visual design & UX direction

- Built with Vite + React frontend
- Includes a work order editor view with surcharge calculation on save
- Estimate editor with task/line-item editing and an "Approve & Convert to Work Order" button
- Numeric displays use USD currency formatting (e.g. $17,200.48)

## Decisions, constraints & rationale

- Surcharge setting: 15% of subtotal with a configurable cap (current cap: $7,500)
- Surcharge cap is applied at work order creation; editor recalculation must also respect the cap
- Work order total = subtotal + capped surcharge (+ tax, shop supplies, park fees)
- Data corrections to existing records are guarded to only change uncapped/incorrect values
- Build verification is run after code changes to confirm compilation
- **Approve & Convert flow now saves the estimate before converting** — prevents stale-data work orders
- A shared in-flight save promise is awaited (not skipped or duplicated) to avoid duplicate line items
- Save-path validation errors (no tasks/line items) now surface to the user and block approval

## Open questions & assumptions

- Surcharge percentage (15%) and cap ($7,500) may be user-configurable in settings; current values are inferred from specific fixes
- Payment links are generated from invoices, not directly from work orders
- Work order identifiers: WO000287 (no invoice/payment link existed — correction was safe), WO000297 (no invoice existed at fix time — correction was safe)
- Conversion flow reads the database directly at approval time; timing between save and approval was the root cause of stale data on WO000297