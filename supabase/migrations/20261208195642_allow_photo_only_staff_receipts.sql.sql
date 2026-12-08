/*
# Allow photo-only staff receipt submissions

1. Purpose
   Staff and mechanics use the staff page to submit a receipt photo quickly.
   They do not enter the purchase amount, category, description, or purchase
   date there. Managers can continue completing and reviewing those details in
   the main Receipts screen.

2. Modified table
   - `receipts.amount`: now nullable so a photo can be submitted before the
     purchase amount is reviewed or entered.
   - `receipts.tag_type`: now nullable so a photo can be submitted without an
     assumed category. The existing allowed-category check remains in place for
     values that are provided.
   - `receipts.receipt_date`: unchanged and continues to default to the upload
     date for photo-only submissions.

3. Security
   - No RLS policies, storage policies, grants, ownership rules, or existing
     receipt data are changed.
   - Existing authenticated employee permissions continue to control who may
     upload and view receipt records.

4. Important notes
   - This migration only removes the two required-field constraints; it does
     not delete, rewrite, or backfill any existing receipt data.
   - The staff upload screen accepts image files only and keeps the existing
     10MB limit.
*/

ALTER TABLE receipts
  ALTER COLUMN amount DROP NOT NULL,
  ALTER COLUMN tag_type DROP NOT NULL;
