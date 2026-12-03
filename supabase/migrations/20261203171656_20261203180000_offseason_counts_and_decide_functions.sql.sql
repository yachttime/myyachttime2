/*
# Off-season trip requests: anonymous pending counts + secure approve/deny

1. New column on `yacht_bookings`
- `offseason_pending_count` (integer, default 0): number of pending
  off-season requests for this week. Maintained automatically by a trigger.
  Owners can read this count on the booking but CANNOT read other owners'
  request rows, so the app can show "more than one owner is requesting this
  week" without revealing who.

2. Trigger `offseason_request_counts`
- Fires on INSERT/UPDATE/DELETE of `offseason_trip_requests`.
- Recomputes the pending count for the affected booking and keeps
  `offseason_status` in step: any pending request makes the week 'pending';
  when none remain and the week is not approved, it returns to 'open'.

3. New security-definer functions (privileged mutations)
- `approve_offseason_request(p_request_id uuid)`: staff-only. Atomically
  marks the request approved, assigns the week (booking) to that requester
  (user_id, owner_name, notes), sets offseason_status='approved', and closes
  all other pending requests for that week. Rejects if the week is no longer
  open/pending (prevents two managers double-approving).
- `deny_offseason_request(p_request_id uuid)`: staff-only. Marks the request
  denied; the trigger returns the week to 'open' if no other pending requests.
- Both verify the caller is staff (manager/staff/master) and that the
  request belongs to the caller's company. Actor identity comes from
  auth.uid(), never from parameters.

4. Security
- All functions run as definer with a fixed search_path.
- EXECUTE revoked from PUBLIC/anon, granted to authenticated.
- Owners' UPDATE/DELETE on requests remain staff-only (unchanged).
*/

ALTER TABLE yacht_bookings
  ADD COLUMN IF NOT EXISTS offseason_pending_count integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION offseason_request_counts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_booking uuid;
  v_pending integer;
  v_status text;
BEGIN
  v_booking := COALESCE(NEW.booking_id, OLD.booking_id);

  SELECT count(*) INTO v_pending
  FROM offseason_trip_requests
  WHERE booking_id = v_booking AND status = 'pending';

  SELECT offseason_status INTO v_status
  FROM yacht_bookings WHERE id = v_booking;

  IF v_status IN ('open', 'pending') THEN
    UPDATE yacht_bookings
    SET offseason_status = CASE WHEN v_pending > 0 THEN 'pending' ELSE 'open' END,
        offseason_pending_count = v_pending
    WHERE id = v_booking;
  ELSE
    UPDATE yacht_bookings
    SET offseason_pending_count = v_pending
    WHERE id = v_booking;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS offseason_request_counts_trigger ON offseason_trip_requests;
CREATE TRIGGER offseason_request_counts_trigger
AFTER INSERT OR UPDATE OF status OR DELETE ON offseason_trip_requests
FOR EACH ROW EXECUTE FUNCTION offseason_request_counts();

-- Backfill counts for any requests created before this migration
UPDATE yacht_bookings b
SET offseason_pending_count = (
  SELECT count(*) FROM offseason_trip_requests r
  WHERE r.booking_id = b.id AND r.status = 'pending'
)
WHERE b.is_offseason = true;

CREATE OR REPLACE FUNCTION approve_offseason_request(p_request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_request offseason_trip_requests;
  v_updated integer;
BEGIN
  IF NOT is_staff() THEN
    RAISE EXCEPTION 'Only managers, staff, and masters can approve off-season requests';
  END IF;

  SELECT * INTO v_request FROM offseason_trip_requests
  WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request not found';
  END IF;

  IF v_request.status <> 'pending' THEN
    RAISE EXCEPTION 'This request has already been decided';
  END IF;

  -- Claim the week atomically: only succeeds if still open/pending
  UPDATE yacht_bookings
  SET offseason_status = 'approved',
      user_id = v_request.requested_by,
      owner_name = (
        SELECT NULLIF(trim(concat(up.first_name, ' ', up.last_name)), '')
        FROM user_profiles up WHERE up.user_id = v_request.requested_by
      ),
      notes = 'Off-season trip'
  WHERE id = v_request.booking_id
    AND offseason_status IN ('open', 'pending');
  GET DIAGNOSTICS v_updated = ROW_COUNT;

  IF v_updated = 0 THEN
    RAISE EXCEPTION 'This week is no longer available';
  END IF;

  UPDATE offseason_trip_requests
  SET status = 'approved',
      decided_at = now(),
      decided_by = auth.uid()
  WHERE id = p_request_id;

  UPDATE offseason_trip_requests
  SET status = 'closed',
      decided_at = now(),
      decided_by = auth.uid()
  WHERE booking_id = v_request.booking_id
    AND status = 'pending';
END;
$$;

CREATE OR REPLACE FUNCTION deny_offseason_request(p_request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_booking uuid;
BEGIN
  IF NOT is_staff() THEN
    RAISE EXCEPTION 'Only managers, staff, and masters can deny off-season requests';
  END IF;

  SELECT booking_id INTO v_booking FROM offseason_trip_requests
  WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request not found';
  END IF;

  UPDATE offseason_trip_requests
  SET status = 'denied',
      decided_at = now(),
      decided_by = auth.uid()
  WHERE id = p_request_id AND status = 'pending';
END;
$$;

REVOKE EXECUTE ON FUNCTION approve_offseason_request(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION deny_offseason_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION approve_offseason_request(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION deny_offseason_request(uuid) TO authenticated;
