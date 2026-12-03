/*
# Allow multiple owners to request the same off-season week

1. Plain-English explanation
- An open off-season week becomes `pending` as soon as the first owner requests it.
- The application is designed to allow other owners to submit requests while that week remains pending, so a manager can compare the requests and choose the owner who receives the week.
- This migration makes that rule explicit in the database and keeps requests blocked after the week is approved.

2. Modified tables
- `offseason_trip_requests`
  - The INSERT policy now permits an authorized owner or staff user to request a matching off-season booking whose status is `open` or `pending`.
  - Requests for approved or non-off-season bookings are rejected by the database.

3. Security
- The existing requester authorization remains unchanged: staff may request, and an owner must be assigned to the yacht and be requesting as themselves.
- The request must match the booking's yacht and company.
- The existing four separate RLS policies remain in place; only the INSERT policy is replaced.
- No rows are deleted or modified.

4. Important notes
- Managers can continue to see all pending requests for their assigned yacht.
- Approving one request still atomically locks the week and closes the other pending requests.
- The policy is safe to re-apply because it drops and recreates only the named INSERT policy.
*/

DROP POLICY IF EXISTS "offseason_requests_insert" ON offseason_trip_requests;

CREATE POLICY "offseason_requests_insert"
ON offseason_trip_requests FOR INSERT
TO authenticated
WITH CHECK (
  (is_staff() OR (
    user_owns_yacht(auth.uid(), offseason_trip_requests.yacht_id)
    AND offseason_trip_requests.requested_by = auth.uid()
  ))
  AND EXISTS (
    SELECT 1
    FROM yacht_bookings AS booking
    WHERE booking.id = offseason_trip_requests.booking_id
      AND booking.yacht_id = offseason_trip_requests.yacht_id
      AND booking.is_offseason = true
      AND booking.offseason_status IN ('open', 'pending')
      AND booking.company_id IS NOT DISTINCT FROM offseason_trip_requests.company_id
  )
);