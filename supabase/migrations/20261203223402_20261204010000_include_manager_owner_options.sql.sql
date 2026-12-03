/*
# Include manager-owners in off-season owner selection

1. Plain-English summary
   - The ELATION owner picker already showed all 11 active profiles with role `owner`.
   - Two additional people, Chip Cook and Roland Rick, are active ELATION managers who
     are recorded as owners on existing ELATION trips. They were missing because the
     picker only accepted the profile role `owner`.
   - This update treats an active manager assigned to the yacht as a selectable
     manager-owner for off-season approval, matching the existing owner-trip records.

2. Modified Functions
   - `list_offseason_owner_options(p_yacht_id uuid)` now returns active profiles with
     role `owner` OR `manager`, limited to the requested yacht and company.
   - `approve_offseason_request(uuid, uuid)` now accepts an active owner or manager
     assigned to the requested yacht and company.
   - The one-argument approval function remains unchanged: manager-submitted requests
     still require the approver to explicitly choose the person who receives the week.

3. Security
   - The caller checks are unchanged. Managers can only access their assigned yacht;
     staff and masters can only access yachts in their company.
   - The approval function still validates the selected profile server-side, so the
     client cannot assign a person from another yacht or company.
   - Existing authenticated-only execution permissions remain in effect.

4. Data safety
   - No rows, tables, columns, or existing bookings are changed.
   - This only expands the validated selection list to match existing trip assignments.
*/

CREATE OR REPLACE FUNCTION list_offseason_owner_options(p_yacht_id uuid)
RETURNS TABLE (
  user_id uuid,
  first_name text,
  last_name text,
  email text,
  phone text,
  yacht_id uuid
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller user_profiles;
  v_company_id uuid;
BEGIN
  SELECT * INTO v_caller FROM user_profiles WHERE user_profiles.user_id = auth.uid();
  IF NOT FOUND OR v_caller.role::text NOT IN ('manager', 'staff', 'master') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  SELECT company_id INTO v_company_id FROM yachts WHERE yachts.id = p_yacht_id;
  IF v_company_id IS NULL THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF v_caller.role::text = 'manager' THEN
    IF v_caller.yacht_id IS DISTINCT FROM p_yacht_id THEN
      RAISE EXCEPTION 'Not authorized';
    END IF;
  ELSE
    IF v_caller.company_id IS DISTINCT FROM v_company_id THEN
      RAISE EXCEPTION 'Not authorized';
    END IF;
  END IF;

  RETURN QUERY
    SELECT up.user_id, up.first_name, up.last_name, up.email, up.phone, up.yacht_id
    FROM user_profiles up
    WHERE up.yacht_id = list_offseason_owner_options.p_yacht_id
      AND up.role::text IN ('owner', 'manager')
      AND up.is_active = true
      AND up.company_id = v_company_id
    ORDER BY up.first_name NULLS LAST, up.last_name NULLS LAST;
END;
$$;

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
      AND manager_profile.role::text = 'manager'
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
      AND owner_profile.role::text IN ('owner', 'manager')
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

REVOKE EXECUTE ON FUNCTION list_offseason_owner_options(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION list_offseason_owner_options(uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION approve_offseason_request(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION approve_offseason_request(uuid, uuid) TO authenticated;
