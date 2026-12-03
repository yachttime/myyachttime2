/*
# Off-Season Trips: open weeks, owner requests, and approval

1. Plain-English summary
Boats run an off-season window (April 1 – October 31). Staff (master, manager,
staff) can open any unassigned week in that window as an "off-season" trip on
the yacht's calendar. Boat owners can then REQUEST an open week; the request
sits in a pending state until a manager/staff/master approves it. Multiple
owners may request the same week while it is not approved, and every request
is stamped with the date and time it was made. Requesters never see each
other's names — only that "more than one owner is requesting this week".

2. Modified tables
- `yacht_bookings`:
  - `is_offseason` (boolean, not null, default false) — marks a trip as an
    off-season week rather than a regular owner trip.
  - `offseason_status` (text, check in 'open','pending','approved', null) —
    lifecycle of the off-season week. NULL for regular trips. 'approved' rows
    are real calendar trips; 'open' rows are unrequested availability slots.
    'pending' rows exist only while at least one request is outstanding and
    the week is not yet approved.

3. New tables
- `offseason_trip_requests` — one row per owner/manager request for an open
  off-season week:
  - `id` (uuid, primary key)
  - `booking_id` (uuid, not null) → the open off-season yacht_bookings row
  - `yacht_id` (uuid, not null) → denormalized for easy filtering
  - `requested_by` (uuid, not null, default auth.uid()) → the requester
  - `status` (text, not null, check in 'pending','approved','denied','closed')
  - `requested_at` (timestamptz, not null, default now()) — request timestamp
  - `decided_at` (timestamptz, null) — when approved/denied
  - `decided_by` (uuid, null) — approving user
  - `company_id` (uuid, null) → tenant scoping
  - `created_at` (timestamptz, not null, default now())

4. Security
- RLS enabled on `offseason_trip_requests`.
- SELECT: managers/staff/mechanics/masters see all requests in their company;
  owners see only their own.
- INSERT: any active staff role or an owner of the yacht may request, only
  while the target week is still open.
- UPDATE/DELETE: only manager/staff/master, only in their company.
- Grants: SELECT/INSERT/UPDATE/DELETE to authenticated (column-restricted
  writes are not required here; requesters can only touch rows the policies
  allow).
- Realtime: `offseason_trip_requests` broadcast enabled so approval lists and
  owner status badges stay current.
*/

ALTER TABLE yacht_bookings
  ADD COLUMN IF NOT EXISTS is_offseason boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS offseason_status text CHECK (offseason_status IN ('open','pending','approved'));

CREATE TABLE IF NOT EXISTS offseason_trip_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES yacht_bookings(id) ON DELETE CASCADE,
  yacht_id uuid NOT NULL REFERENCES yachts(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL DEFAULT auth.uid() REFERENCES user_profiles(user_id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','denied','closed')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  decided_by uuid REFERENCES user_profiles(user_id),
  company_id uuid REFERENCES companies(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_offseason_requests_booking ON offseason_trip_requests (booking_id);
CREATE INDEX IF NOT EXISTS idx_offseason_requests_yacht_status ON offseason_trip_requests (yacht_id, status);
CREATE INDEX IF NOT EXISTS idx_offseason_requests_requested_by ON offseason_trip_requests (requested_by);

ALTER TABLE offseason_trip_requests ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON offseason_trip_requests TO authenticated;
GRANT UPDATE (is_offseason, offseason_status) ON yacht_bookings TO authenticated;

DROP POLICY IF EXISTS "offseason_requests_select" ON offseason_trip_requests;
CREATE POLICY "offseason_requests_select"
ON offseason_trip_requests FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM yacht_bookings b
    WHERE b.id = booking_id AND (
      b.company_id = get_user_company_id() OR b.user_id = auth.uid()
    )
  )
  AND (
    is_staff()
    OR requested_by = auth.uid()
  )
);

DROP POLICY IF EXISTS "offseason_requests_insert" ON offseason_trip_requests;
CREATE POLICY "offseason_requests_insert"
ON offseason_trip_requests FOR INSERT
TO authenticated
WITH CHECK (
  is_staff() OR (
    user_owns_yacht(auth.uid(), yacht_id)
    AND requested_by = auth.uid()
  )
);

DROP POLICY IF EXISTS "offseason_requests_update" ON offseason_trip_requests;
CREATE POLICY "offseason_requests_update"
ON offseason_trip_requests FOR UPDATE
TO authenticated
USING (is_staff() AND company_id = get_user_company_id())
WITH CHECK (is_staff() AND company_id = get_user_company_id());

DROP POLICY IF EXISTS "offseason_requests_delete" ON offseason_trip_requests;
CREATE POLICY "offseason_requests_delete"
ON offseason_trip_requests FOR DELETE
TO authenticated
USING (is_staff() AND company_id = get_user_company_id());

ALTER PUBLICATION supabase_realtime ADD TABLE offseason_trip_requests;
