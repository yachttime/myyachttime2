/*
# List off-season boat owner options (secure RPC)

1. Purpose
   - The Off-Season Requests panel needs to show the active boat owners of a yacht
     so a manager/staff/master can pick who the approved week is locked to.
   - The panel previously read the profiles table directly, which row-level security
     can filter for some staff accounts (e.g. masters whose company context does not
     match), leaving the picker empty even when the yacht has owners.
   - This migration adds a secure server-side function that returns the owner list
     for one yacht. The function decides who the caller is from the signed-in
     session (never from a client-supplied parameter).

2. New Functions
   - `list_offseason_owner_options(p_yacht_id uuid)`
     - Returns: user_id, first_name, last_name, email, phone, yacht_id for every
       ACTIVE user profile with role = 'owner' on that yacht (sorted by name).
     - Caller must be an active manager, staff, or master.
     - Managers may only list owners for their own yacht.
     - Staff and masters may only list owners for a yacht in their own company.
     - Anyone else gets a generic "Not authorized" error.

3. Security
   - The function is SECURITY DEFINER with a pinned search_path, so it can read the
     profiles needed to render the picker, but it performs its own authorization
     check inside — it never trusts the client.
   - EXECUTE is revoked from PUBLIC and anon, and granted only to authenticated,
     so only signed-in staff-level accounts can call it.

4. Notes
   - No tables, columns, or policies are changed; this is additive.
   - The approve/deny functions keep their own stricter validation, so an invalid
     owner choice is still rejected server-side.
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
  IF NOT FOUND OR v_caller.role NOT IN ('manager', 'staff', 'master') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  SELECT company_id INTO v_company_id FROM yachts WHERE yachts.id = p_yacht_id;
  IF v_company_id IS NULL THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF v_caller.role = 'manager' THEN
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
      AND up.role = 'owner'
      AND up.is_active = true
      AND up.company_id = v_company_id
    ORDER BY up.first_name NULLS LAST, up.last_name NULLS LAST;
END;
$$;

REVOKE EXECUTE ON FUNCTION list_offseason_owner_options(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION list_offseason_owner_options(uuid) TO authenticated;
