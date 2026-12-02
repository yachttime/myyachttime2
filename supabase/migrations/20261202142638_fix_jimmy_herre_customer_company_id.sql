/*
  # Fix Jimmy Herre customer visibility in Customer Database

  1. Problem
  - The customer record for Jimmy Herre had company_id = NULL.
  - The Customer Database only shows customers whose company_id matches the
    signed-in user's company (AZ Marine), so Jimmy Herre never appeared,
    even though AZ Marine staff created his estimates and work orders.
  - Work order WO000045 (deck boat) was also still unlinked (customer_id NULL),
    so it would not roll up under his customer record.

  2. Changes (data only, no schema)
  - `customers`: set company_id to AZ Marine for the JIMMY HERRE record,
    only where it is NULL (guarded, never overwrites an existing company).
  - `estimates`, `work_orders`, `repair_requests`: backfill customer_id for
    any remaining records with customer_name 'JIMMY HERRE' and NULL customer_id.
  - `customer_vessels`: set company_id to AZ Marine for vessels owned by this
    customer where company_id is NULL, so vessel details load for AZ Marine staff.

  3. Security
  - No RLS or policy changes; existing company-isolation policies now match
    this customer because his company_id is set.
*/

UPDATE customers
SET company_id = (SELECT id FROM companies WHERE company_name = 'AZ Marine')
WHERE UPPER(first_name) = 'JIMMY'
  AND UPPER(last_name) = 'HERRE'
  AND company_id IS NULL;

UPDATE estimates
SET customer_id = (SELECT id FROM customers WHERE UPPER(first_name) = 'JIMMY' AND UPPER(last_name) = 'HERRE')
WHERE UPPER(customer_name) = 'JIMMY HERRE'
  AND customer_id IS NULL;

UPDATE work_orders
SET customer_id = (SELECT id FROM customers WHERE UPPER(first_name) = 'JIMMY' AND UPPER(last_name) = 'HERRE')
WHERE UPPER(customer_name) = 'JIMMY HERRE'
  AND customer_id IS NULL;

UPDATE repair_requests
SET customer_id = (SELECT id FROM customers WHERE UPPER(first_name) = 'JIMMY' AND UPPER(last_name) = 'HERRE')
WHERE UPPER(customer_name) = 'JIMMY HERRE'
  AND customer_id IS NULL;

UPDATE customer_vessels
SET company_id = (SELECT id FROM companies WHERE company_name = 'AZ Marine')
WHERE customer_id = (SELECT id FROM customers WHERE UPPER(first_name) = 'JIMMY' AND UPPER(last_name) = 'HERRE')
  AND company_id IS NULL;
