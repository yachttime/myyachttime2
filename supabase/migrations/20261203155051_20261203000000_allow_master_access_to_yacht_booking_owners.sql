/*
# Allow master users to manage owner names on yacht trips

1. Purpose
- Master users can use the calendar push feature across all yachts.
- The push preview needs to read the owner names stored in `yacht_booking_owners`.
- The push operation also needs to create matching owner rows for the next season.

2. Modified table
- `yacht_booking_owners`
- No columns or existing records are changed.

3. Security changes
- Extend the existing staff booking-owner policies to include active users whose role is `master`.
- Keep access limited to authenticated staff-level roles.
- Preserve the existing separate SELECT, INSERT, UPDATE, and DELETE policies.
- Ensure the authenticated role has the table privileges required by those policies.

4. Important notes
- This fixes hidden owner names for masters without exposing the table to unauthenticated users.
- Staff, mechanics, and managers retain their existing access.
*/

GRANT SELECT, INSERT, UPDATE, DELETE ON yacht_booking_owners TO authenticated;

DROP POLICY IF EXISTS "Staff can view all booking owners" ON yacht_booking_owners;
CREATE POLICY "Staff can view all booking owners"
  ON yacht_booking_owners FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_profiles
      WHERE user_profiles.user_id = auth.uid()
      AND user_profiles.role IN ('staff', 'mechanic', 'manager', 'master')
      AND user_profiles.is_active = true
    )
  );

DROP POLICY IF EXISTS "Staff can insert booking owners" ON yacht_booking_owners;
CREATE POLICY "Staff can insert booking owners"
  ON yacht_booking_owners FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM user_profiles
      WHERE user_profiles.user_id = auth.uid()
      AND user_profiles.role IN ('staff', 'mechanic', 'manager', 'master')
      AND user_profiles.is_active = true
    )
  );

DROP POLICY IF EXISTS "Staff can update booking owners" ON yacht_booking_owners;
CREATE POLICY "Staff can update booking owners"
  ON yacht_booking_owners FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_profiles
      WHERE user_profiles.user_id = auth.uid()
      AND user_profiles.role IN ('staff', 'mechanic', 'manager', 'master')
      AND user_profiles.is_active = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM user_profiles
      WHERE user_profiles.user_id = auth.uid()
      AND user_profiles.role IN ('staff', 'mechanic', 'manager', 'master')
      AND user_profiles.is_active = true
    )
  );

DROP POLICY IF EXISTS "Staff can delete booking owners" ON yacht_booking_owners;
CREATE POLICY "Staff can delete booking owners"
  ON yacht_booking_owners FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_profiles
      WHERE user_profiles.user_id = auth.uid()
      AND user_profiles.role IN ('staff', 'mechanic', 'manager', 'master')
      AND user_profiles.is_active = true
    )
  );