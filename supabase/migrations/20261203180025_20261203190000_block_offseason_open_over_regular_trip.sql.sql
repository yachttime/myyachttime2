/*
# Block opening an off-season week that overlaps a regular trip

1. Plain-English explanation
- Off-season weeks must only be offered for weeks not already in use by an
  owner or manager trip. Previously the admin screen could insert an
  off-season booking over an existing owner/manager trip on the same yacht.
- This migration adds a database guard: an INSERT on `yacht_bookings` with
  `is_offseason = true` is rejected (and a regular booking may not be placed
  over an off-season week either) when the date ranges overlap on the same
  yacht. Ranges are compared as dates (start/end inclusive overlap).

2. Tables modified
- `yacht_bookings`: gains a trigger `trg_block_offseason_overlap` that runs
  `fn_block_offseason_overlap` BEFORE INSERT. No columns are added or changed.

3. Security
- No RLS or grant changes. The trigger applies to every role, so the rule
  cannot be bypassed by any client.

4. Notes
- The trigger is idempotent (drop-if-exists then create) and safe to re-run.
- Only INSERT is guarded; existing rows are untouched.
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
    AND b.start_date::date <= NEW.end_date::date
    AND b.end_date::date >= NEW.start_date::date;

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

DROP TRIGGER IF EXISTS trg_block_offseason_overlap ON public.yacht_bookings;

CREATE TRIGGER trg_block_offseason_overlap
BEFORE INSERT ON public.yacht_bookings
FOR EACH ROW
EXECUTE FUNCTION public.fn_block_offseason_overlap();
