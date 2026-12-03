/*
# Fix off-season overlap detection at handoff dates

1. Plain-English explanation
- A yacht trip ending on a date and another trip beginning on that same date are consecutive handoffs, not overlapping bookings.
- The previous database guard used inclusive date comparisons. That incorrectly rejected the August 25–September 1, 2027 off-season week for ELATION because the prior owner trip ended on August 25.
- This update uses end-exclusive date ranges, matching the calendar display logic and the marina's handoff convention.

2. Tables modified
- `yacht_bookings`: no columns are added, removed, renamed, or changed.
- The existing `fn_block_offseason_overlap` trigger function is updated only in its date comparison logic.

3. Security
- The existing database trigger remains active for every role.
- No RLS policies, grants, or permissions are changed.
- Existing booking records are not modified or deleted.

4. Important notes
- A booking overlaps another booking only when its start date is before the other booking's end date and its end date is after the other booking's start date.
- Back-to-back weeks such as August 18–25 followed by August 25–September 1 are now allowed.
- A true overlap, such as August 24–31 against August 25–September 1, remains blocked.
*/

CREATE OR REPLACE FUNCTION public.fn_block_offseason_overlap()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  conflict_count integer;
BEGIN
  SELECT count(*) INTO conflict_count
  FROM public.yacht_bookings b
  WHERE b.yacht_id = NEW.yacht_id
    AND b.id IS DISTINCT FROM NEW.id
    AND b.is_offseason <> NEW.is_offseason
    AND b.start_date::date < NEW.end_date::date
    AND b.end_date::date > NEW.start_date::date;

  IF conflict_count > 0 THEN
    IF NEW.is_offseason THEN
      RAISE EXCEPTION 'This week is already in use by an owner or manager trip';
    ELSE
      RAISE EXCEPTION 'A regular trip already has an off-season week open for these dates';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;