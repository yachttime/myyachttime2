/*
# Assign approved off-season requests to a selected boat owner

1. Plain-English summary
Managers and staff can now approve a pending off-season request by choosing the active boat owner who should receive that week. This supports requests submitted by a manager on behalf of an owner who is not signed in or cannot access the request screen.

2. Modified functions
- `approve_offseason_request(uuid, uuid)` now accepts the request id and the selected boat owner's user id.
- The approved booking is assigned to the selected owner through `user_id`, `owner_name`, and `owner_contact`.
- A one-argument compatibility function continues to approve owner-submitted requests by assigning them to the requester, while manager-submitted requests require the owner-selection flow.

3. Validation and security
- Only active managers, staff, and masters can approve.
- Managers can only approve requests for their assigned yacht.
- The request and booking must belong to the caller's company.
- The selected user must be an active owner assigned to the requested yacht and company.
- Approval remains atomic and closes other pending requests for the same week.
- Function execution is revoked from public and anonymous roles and granted only to authenticated users.

4. Important notes
- No existing booking or request data is deleted.
- Deny behavior remains unchanged.
- The frontend must pass the selected owner user id when approving a request.
*/

CREATE OR REPLACE FUNCTION approve_offseason_request(p_request_id uuid, p_owner_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_request offseason_trip_requests;
  v_booking yacht_bookings;
  v_caller_role text;
  v_updated integer;
BEGIN
  SELECT role::text INTO v_caller_role
  FROM user_profiles
  WHERE user_id = auth.uid()
    AND is_active = true;

  IF v_caller_role NOT IN ('manager', 'staff', 'master') THEN
    RAISE EXCEPTION 'Only managers, staff, and masters can approve off-season requests';
  END IF;

  SELECT * INTO v_request
  FROM offseason_trip_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request not found';
  END IF;

  IF v_request.status <> 'pending' THEN
    RAISE EXCEPTION 'This request has already been decided';
  END IF;

  SELECT * INTO v_booking
  FROM yacht_bookings
  WHERE id = v_request.booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This off-season week no longer exists';
  END IF;

  IF v_request.company_id IS DISTINCT FROM v_booking.company_id
     OR v_booking.company_id IS DISTINCT FROM get_user_company_id() THEN
    RAISE EXCEPTION 'This request is not in your company';
  END IF;

  IF v_caller_role = 'manager' AND NOT EXISTS (
    SELECT 1
    FROM user_profiles manager_profile
    WHERE manager_profile.user_id = auth.uid()
      AND manager_profile.role = 'manager'
      AND manager_profile.is_active = true
      AND manager_profile.company_id = v_booking.company_id
      AND manager_profile.yacht_id = v_booking.yacht_id
  ) THEN
    RAISE EXCEPTION 'Managers can only approve requests for their assigned yacht';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM user_profiles owner_profile
    WHERE owner_profile.user_id = p_owner_user_id
      AND owner_profile.role = 'owner'
      AND owner_profile.is_active = true
      AND owner_profile.yacht_id = v_booking.yacht_id
      AND owner_profile.company_id = v_booking.company_id
  ) THEN
    RAISE EXCEPTION 'Select an active boat owner assigned to this yacht';
  END IF;

  UPDATE yacht_bookings
  SET offseason_status = 'approved',
      user_id = p_owner_user_id,
      owner_name = (
        SELECT NULLIF(trim(concat_ws(' ', owner_profile.first_name, owner_profile.last_name)), '')
        FROM user_profiles owner_profile
        WHERE owner_profile.user_id = p_owner_user_id
      ),
      owner_contact = (
        SELECT COALESCE(
          NULLIF(trim(owner_profile.phone), ''),
          NULLIF(trim(owner_profile.email), '')
        )
        FROM user_profiles owner_profile
        WHERE owner_profile.user_id = p_owner_user_id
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

CREATE OR REPLACE FUNCTION approve_offseason_request(p_request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_owner_user_id uuid;
  v_owner_role text;
BEGIN
  SELECT requested_by INTO v_owner_user_id
  FROM offseason_trip_requests
  WHERE id = p_request_id;

  IF v_owner_user_id IS NULL THEN
    RAISE EXCEPTION 'Request not found';
  END IF;

  SELECT role::text INTO v_owner_role
  FROM user_profiles
  WHERE user_id = v_owner_user_id
    AND is_active = true;

  IF v_owner_role <> 'owner' THEN
    RAISE EXCEPTION 'Select a boat owner before approving this request';
  END IF;

  PERFORM approve_offseason_request(p_request_id, v_owner_user_id);
END;
$$;

REVOKE EXECUTE ON FUNCTION approve_offseason_request(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION approve_offseason_request(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION approve_offseason_request(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION approve_offseason_request(uuid, uuid) TO authenticated;
