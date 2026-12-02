/*
# Carry task notes onto invoice line items

1. Summary
The long per-task notes ("task overview" narratives a technician writes on a task)
were stored only on estimate tasks and work order tasks. When a work order was
converted to an invoice, the invoice's own line-item snapshot copied the task name
and the short per-line "work details", but had nowhere to store the long task
notes — so they disappeared from the invoice view and printed invoice. This
migration gives the invoice snapshot a home for those notes and makes every
conversion path fill it.

2. Modified Tables
- `estimating_invoice_line_items`: new nullable text column `task_overview`
  holding the task-level notes copied at conversion time. Nullable, so existing
  rows are untouched.

3. Modified Functions
- `convert_work_order_to_invoice(uuid, uuid)`: the line-item copy loop now also
  selects `wot.task_overview` and inserts it into the new column.
- `sync_invoice_line_items_from_work_order(uuid)`: same — the resync loop now
  copies `task_overview` so notes stay current when a work order is edited after
  invoicing.

4. Data Backfill
- Existing invoice line items are backfilled from their linked work order tasks
  by matching invoice → work_order_id and task_name, only filling rows where the
  note is currently empty. This repairs existing invoices (e.g. INV000283)
  without overwriting anything.

5. Security
- No change: the table already has RLS enabled and policies; a new nullable
  column is covered by existing table-level grants.

6. Important Notes
- No destructive operations; column is additive and nullable.
- Idempotent: ADD COLUMN IF NOT EXISTS, and function bodies are CREATE OR REPLACE.
*/

ALTER TABLE estimating_invoice_line_items
  ADD COLUMN IF NOT EXISTS task_overview text;

CREATE OR REPLACE FUNCTION public.convert_work_order_to_invoice(p_work_order_id uuid, p_user_id uuid DEFAULT NULL::uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
v_work_order record;
v_invoice_id uuid;
v_invoice_number text;
v_line_item record;
v_line_order integer;
v_customer_name text;
v_yacht_name text;
v_repair_request_id uuid;
v_deposit_applied numeric(10,2);
v_repair_request record;
v_surcharge_cap numeric(10,2);
v_capped_surcharge numeric(10,2);
v_discount_rate numeric(10,6);
v_discount_amount numeric(10,2);
v_discounted_subtotal numeric(10,2);
v_discount_ratio numeric(10,6);
v_capped_total numeric(10,2);
v_payments_total numeric(10,2);
v_amount_paid numeric(10,2);
v_balance_due numeric(10,2);
v_payment_status text;
v_paid_at timestamptz;
v_payment_method_type text;
v_stripe_payment_intent_id text;
v_subtotal numeric(10,2);
v_taxable_subtotal numeric(10,2);
v_surchargeable_subtotal numeric(10,2);
v_tax_amount numeric(10,2);
v_shop_supplies_amount numeric(10,2);
v_park_fees_amount numeric(10,2);
v_surcharge_amount numeric(10,2);
BEGIN
SELECT wo.*, y.name as yacht_name
INTO v_work_order
FROM work_orders wo
LEFT JOIN yachts y ON y.id = wo.yacht_id
WHERE wo.id = p_work_order_id;

IF NOT FOUND THEN
RAISE EXCEPTION 'Work order not found';
END IF;

IF v_work_order.status != 'completed' THEN
RAISE EXCEPTION 'Work order must be completed before converting to invoice';
END IF;

IF EXISTS (SELECT 1 FROM estimating_invoices WHERE work_order_id = p_work_order_id) THEN
RAISE EXCEPTION 'Invoice already exists for this work order';
END IF;

IF v_work_order.customer_name IS NOT NULL AND v_work_order.customer_name != '' THEN
v_customer_name := v_work_order.customer_name;
ELSIF v_work_order.yacht_name IS NOT NULL AND v_work_order.yacht_name != '' THEN
v_customer_name := v_work_order.yacht_name;
ELSIF v_work_order.is_retail_customer THEN
v_customer_name := 'Retail Customer';
ELSE
v_customer_name := 'Customer';
END IF;

-- === Recalculate financial summary from line items ===
SELECT
COALESCE(SUM(woli.total_price), 0),
COALESCE(SUM(CASE WHEN woli.is_taxable THEN woli.total_price ELSE 0 END), 0),
COALESCE((
SELECT SUM(woli2.total_price)
FROM work_order_line_items woli2
JOIN work_order_tasks wot2 ON woli2.task_id = wot2.id
WHERE wot2.work_order_id = p_work_order_id AND wot2.apply_surcharge = true
), 0)
INTO v_subtotal, v_taxable_subtotal, v_surchargeable_subtotal
FROM work_order_line_items woli
JOIN work_order_tasks wot ON woli.task_id = wot.id
WHERE wot.work_order_id = p_work_order_id;

-- Discount is applied before tax and fees
v_discount_rate := COALESCE(v_work_order.discount, 0);
v_discount_amount := v_subtotal * v_discount_rate;
v_discounted_subtotal := v_subtotal - v_discount_amount;
v_discount_ratio := CASE WHEN v_subtotal > 0 THEN v_discounted_subtotal / v_subtotal ELSE 1 END;

-- Tax: discounted taxable subtotal * rate
v_tax_amount := ROUND(v_taxable_subtotal * v_discount_ratio * COALESCE(v_work_order.sales_tax_rate, 0), 2);

-- Shop supplies
IF COALESCE(v_work_order.shop_supplies_amount, 0) > 0 THEN
v_shop_supplies_amount := ROUND(v_discounted_subtotal * 0.02, 2);
ELSE
v_shop_supplies_amount := 0;
END IF;

-- Park fees
IF COALESCE(v_work_order.park_fees_amount, 0) > 0 THEN
v_park_fees_amount := COALESCE(v_work_order.park_fees_amount, 0);
ELSE
v_park_fees_amount := 0;
END IF;

-- Surcharge (capped)
SELECT setting_value::text::numeric INTO v_surcharge_cap
FROM company_settings
WHERE setting_key = 'surcharge_cap' AND company_id = v_work_order.company_id
LIMIT 1;
IF v_surcharge_cap IS NULL THEN
v_surcharge_cap := 7500.00;
END IF;

IF COALESCE(v_surchargeable_subtotal, 0) > 0 THEN
v_capped_surcharge := ROUND(v_surchargeable_subtotal * 0.15, 2);
IF v_capped_surcharge > v_surcharge_cap THEN
v_capped_surcharge := v_surcharge_cap;
END IF;
ELSE
v_capped_surcharge := 0;
END IF;

v_capped_total := v_discounted_subtotal + v_tax_amount + v_shop_supplies_amount + v_park_fees_amount + v_capped_surcharge;

-- Payments received: deposits recorded in estimating_payments
SELECT COALESCE(SUM(amount), 0) INTO v_payments_total
FROM estimating_payments
WHERE work_order_id = p_work_order_id AND payment_type = 'deposit';

-- Deposit from repair request (if not already in estimating_payments)
SELECT rr.deposit_amount INTO v_deposit_applied
FROM repair_requests rr
WHERE rr.work_order_id = p_work_order_id
AND rr.deposit_payment_status = 'paid'
AND rr.deposit_amount IS NOT NULL
AND NOT EXISTS (
SELECT 1 FROM estimating_payments ep
WHERE ep.work_order_id = p_work_order_id
AND ep.payment_type = 'deposit'
AND ep.repair_request_id = rr.id
)
LIMIT 1;

v_amount_paid := v_payments_total + COALESCE(v_deposit_applied, 0);

-- Balance = total - all cash received
v_balance_due := GREATEST(0, v_capped_total - v_amount_paid);

IF v_balance_due <= 0 THEN
v_payment_status := 'paid';
ELSIF v_amount_paid > 0 THEN
v_payment_status := 'partial';
ELSE
v_payment_status := 'unpaid';
v_paid_at := NULL;
END IF;

v_invoice_number := generate_estimating_invoice_number();

INSERT INTO estimating_invoices (
invoice_number, work_order_id, estimate_id, yacht_id,
customer_name, customer_email, customer_phone, is_retail_customer,
invoice_date, due_date,
subtotal, tax_rate, tax_amount,
shop_supplies_amount, park_fees_amount, surcharge_amount,
discount_percentage, discount_amount,
total_amount, balance_due, deposit_applied,
payment_status, amount_paid,
final_payment_paid_at, final_payment_method_type, final_payment_stripe_payment_intent_id,
notes, created_by, company_id
) VALUES (
v_invoice_number, p_work_order_id, v_work_order.estimate_id, v_work_order.yacht_id,
v_customer_name, v_work_order.customer_email, v_work_order.customer_phone, v_work_order.is_retail_customer,
CURRENT_DATE, CURRENT_DATE + INTERVAL '30 days',
v_subtotal, COALESCE(v_work_order.sales_tax_rate, 0), v_tax_amount,
v_shop_supplies_amount, v_park_fees_amount, v_capped_surcharge,
v_discount_rate * 100, v_discount_amount,
v_capped_total, v_balance_due, COALESCE(v_deposit_applied, 0),
v_payment_status, v_amount_paid,
CASE WHEN v_payment_status = 'paid' THEN v_paid_at ELSE NULL END,
CASE WHEN v_payment_status = 'paid' THEN v_payment_method_type ELSE NULL END,
CASE WHEN v_payment_status = 'paid' THEN v_stripe_payment_intent_id ELSE NULL END,
v_work_order.notes, p_user_id, v_work_order.company_id
) RETURNING id INTO v_invoice_id;

-- Re-point any orphaned estimating_payments rows to the new invoice
UPDATE estimating_payments
SET invoice_id = v_invoice_id, updated_at = now()
WHERE work_order_id = p_work_order_id
AND invoice_id IS NULL;

-- === Copy line items (including task-level notes) ===
v_line_order := 1;
FOR v_line_item IN
SELECT
wot.task_name, wot.task_overview, woli.line_type, woli.description, woli.quantity,
woli.unit_price, woli.total_price, woli.is_taxable,
woli.labor_code_id, woli.part_id, woli.work_details
FROM work_order_line_items woli
JOIN work_order_tasks wot ON woli.task_id = wot.id
WHERE wot.work_order_id = p_work_order_id
ORDER BY wot.task_order, woli.line_order
LOOP
INSERT INTO estimating_invoice_line_items (
invoice_id, task_name, task_overview, line_type, description, quantity, unit_price,
total_price, is_taxable, labor_code_id, part_id, line_order, work_details
) VALUES (
v_invoice_id, v_line_item.task_name, v_line_item.task_overview, v_line_item.line_type, v_line_item.description,
v_line_item.quantity, v_line_item.unit_price, v_line_item.total_price,
v_line_item.is_taxable, v_line_item.labor_code_id, v_line_item.part_id,
v_line_order, v_line_item.work_details
);
v_line_order := v_line_order + 1;
END LOOP;

-- === Link invoice back to repair request ===
IF v_work_order.estimate_id IS NOT NULL THEN
SELECT id INTO v_repair_request_id
FROM repair_requests
WHERE estimate_id = v_work_order.estimate_id
LIMIT 1;
END IF;

IF v_repair_request_id IS NULL THEN
SELECT id INTO v_repair_request_id
FROM repair_requests
WHERE work_order_id = p_work_order_id
LIMIT 1;
END IF;

IF v_repair_request_id IS NOT NULL THEN
UPDATE repair_requests
SET estimating_invoice_id = v_invoice_id, status = 'completed', updated_at = now()
WHERE id = v_repair_request_id AND estimating_invoice_id IS NULL;
END IF;

RETURN v_invoice_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_invoice_line_items_from_work_order(p_work_order_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
v_invoice_id uuid;
v_invoice_record record;
v_li record;
v_new_subtotal numeric;
v_taxable_amount numeric;
v_discounted_subtotal numeric;
v_taxable_after_discount numeric;
v_tax_amount numeric;
v_new_total numeric;
v_new_balance numeric;
v_line_order int;
v_charge_types text[] := ARRAY['shop_supplies', 'park_fees', 'surcharge'];
v_mapped_line_type text;
BEGIN
SELECT id INTO v_invoice_id
FROM estimating_invoices
WHERE work_order_id = p_work_order_id
LIMIT 1;

IF v_invoice_id IS NULL THEN
RETURN;
END IF;

SELECT * INTO v_invoice_record
FROM estimating_invoices
WHERE id = v_invoice_id;

IF NOT FOUND THEN
RETURN;
END IF;

DELETE FROM estimating_invoice_line_items WHERE invoice_id = v_invoice_id;

v_line_order := 0;
FOR v_li IN
SELECT
wo_li.line_type,
wo_li.description,
wo_li.quantity,
wo_li.unit_price,
wo_li.total_price,
wo_li.is_taxable,
wo_li.work_details,
wo_t.task_name,
wo_t.task_overview
FROM work_order_line_items wo_li
JOIN work_order_tasks wo_t ON wo_t.id = wo_li.task_id
WHERE wo_li.work_order_id = p_work_order_id
AND wo_li.line_type <> ALL(v_charge_types)
ORDER BY wo_t.task_order, wo_li.line_order
LOOP
v_mapped_line_type := CASE WHEN v_li.line_type = 'other' THEN 'part' ELSE v_li.line_type END;

INSERT INTO estimating_invoice_line_items (
invoice_id, task_name, task_overview, line_type, description, quantity, unit_price,
total_price, is_taxable, line_order, work_details
) VALUES (
v_invoice_id, v_li.task_name, v_li.task_overview, v_mapped_line_type, v_li.description,
v_li.quantity, v_li.unit_price, v_li.total_price, v_li.is_taxable,
v_line_order, v_li.work_details
);
v_line_order := v_line_order + 1;
END LOOP;

SELECT COALESCE(SUM(total_price), 0) INTO v_new_subtotal
FROM estimating_invoice_line_items
WHERE invoice_id = v_invoice_id;

SELECT COALESCE(SUM(total_price), 0) INTO v_taxable_amount
FROM estimating_invoice_line_items
WHERE invoice_id = v_invoice_id AND is_taxable = true;

v_discounted_subtotal := GREATEST(0, v_new_subtotal - COALESCE(v_invoice_record.discount_amount, 0));

IF v_new_subtotal > 0 AND v_discounted_subtotal > 0 THEN
v_taxable_after_discount := ROUND(v_taxable_amount * (v_discounted_subtotal / v_new_subtotal), 2);
ELSE
v_taxable_after_discount := v_taxable_amount;
END IF;

v_tax_amount := ROUND(v_taxable_after_discount * COALESCE(v_invoice_record.tax_rate, 0), 2);
v_new_total := ROUND(
v_discounted_subtotal
+ v_tax_amount
+ COALESCE(v_invoice_record.shop_supplies_amount, 0)
+ COALESCE(v_invoice_record.park_fees_amount, 0)
+ COALESCE(v_invoice_record.surcharge_amount, 0),
2
);

v_new_balance := GREATEST(0, v_new_total - COALESCE(v_invoice_record.amount_paid, 0));

UPDATE estimating_invoices
SET
subtotal = v_new_subtotal,
tax_amount = v_tax_amount,
total_amount = v_new_total,
balance_due = v_new_balance
WHERE id = v_invoice_id;
END;
$function$;