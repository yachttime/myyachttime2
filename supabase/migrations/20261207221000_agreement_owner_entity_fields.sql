/*
  # Vessel management agreements: owner entity fields, send/approve guard, signing RPC

  1. Columns (already applied by hand on 2026-12-07; IF NOT EXISTS keeps this re-runnable)
     - owner_entity_name, owner_entity_type, signer_title, notice_address
  2. Trigger trg_guard_vma_owner_block (2027+ agreements only)
     - Blocks creating a signing token or approving when the manager email is an
       AZ Marine address, or the owner entity name / notice address is blank.
  3. get_agreement_by_signing_token now also returns the 4 new columns, so the
     public signing page can show the owner entity and notice address.
*/
alter table public.vessel_management_agreements
  add column if not exists owner_entity_name text,
  add column if not exists owner_entity_type text,
  add column if not exists signer_title text,
  add column if not exists notice_address text;

create or replace function public.guard_vma_owner_block()
returns trigger language plpgsql as $$
begin
  if coalesce(new.season_year, 0) < 2027 then
    return new;
  end if;
  if (new.signing_token is not null and new.signing_token is distinct from old.signing_token)
     or (new.status = 'approved' and old.status is distinct from 'approved') then
    if new.manager_email ilike '%@azmarine.net' then
      raise exception 'Agreement % (%): Owner/Manager email is an AZ Marine address. Enter the vessel manager''s details before sending or approving.', new.vessel_name, new.season_year;
    end if;
    if nullif(btrim(coalesce(new.owner_entity_name, '')), '') is null
       or nullif(btrim(coalesce(new.notice_address, '')), '') is null then
      raise exception 'Agreement % (%): owner entity name and notice address are required before sending or approving.', new.vessel_name, new.season_year;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_vma_owner_block on public.vessel_management_agreements;
create trigger trg_guard_vma_owner_block
  before update on public.vessel_management_agreements
  for each row execute function public.guard_vma_owner_block();

DROP FUNCTION IF EXISTS get_agreement_by_signing_token(uuid);

CREATE FUNCTION get_agreement_by_signing_token(p_token uuid)
RETURNS TABLE(id uuid, yacht_id uuid, season_name text, season_year integer, status text, vessel_name text, vessel_make_model text, vessel_year integer, vessel_length text, vessel_hull_number text, manager_name text, manager_email text, manager_phone text, manager_address text, manager_billing_approval_name text, manager_billing_approval_email text, manager_billing_approval_phone text, manager_repair_approval_name text, manager_repair_approval_email text, manager_repair_approval_phone text, annual_fee numeric, per_trip_fee numeric, total_trip_cost numeric, grand_total numeric, season_trips integer, off_season_trips integer, management_scope text, maintenance_plan text, usage_restrictions text, financial_terms text, special_provisions text, additional_services text, consent_office_scheduling boolean, consent_payment_terms boolean, start_date date, end_date date, agreed_arrival_time time without time zone, agreed_departure_time time without time zone, contract_date date, owner_signature_name text, owner_signature_date timestamp with time zone, staff_signature_name text, staff_signature_date timestamp with time zone, signing_token uuid, signing_token_created_at timestamp with time zone, signing_email_sent_at timestamp with time zone, signing_email_delivered_at timestamp with time zone, signing_email_opened_at timestamp with time zone, signing_email_clicked_at timestamp with time zone, signing_email_bounced_at timestamp with time zone, created_at timestamp with time zone, owner_entity_name text, owner_entity_type text, signer_title text, notice_address text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
RETURN QUERY
SELECT
a.id, a.yacht_id, a.season_name, a.season_year, a.status, a.vessel_name, a.vessel_make_model, a.vessel_year, a.vessel_length, a.vessel_hull_number,
a.manager_name, a.manager_email, a.manager_phone, a.manager_address,
a.manager_billing_approval_name, a.manager_billing_approval_email, a.manager_billing_approval_phone,
a.manager_repair_approval_name, a.manager_repair_approval_email, a.manager_repair_approval_phone,
a.annual_fee, a.per_trip_fee, a.total_trip_cost, a.grand_total, a.season_trips, a.off_season_trips,
a.management_scope, a.maintenance_plan, a.usage_restrictions, a.financial_terms, a.special_provisions, a.additional_services,
a.consent_office_scheduling, a.consent_payment_terms, a.start_date, a.end_date, a.agreed_arrival_time, a.agreed_departure_time, a.contract_date,
a.owner_signature_name, a.owner_signature_date, a.staff_signature_name, a.staff_signature_date,
a.signing_token, a.signing_token_created_at, a.signing_email_sent_at, a.signing_email_delivered_at, a.signing_email_opened_at, a.signing_email_clicked_at, a.signing_email_bounced_at,
a.created_at,
a.owner_entity_name, a.owner_entity_type, a.signer_title, a.notice_address
FROM vessel_management_agreements a
WHERE a.signing_token = p_token
LIMIT 1;
END;
$function$;

GRANT EXECUTE ON FUNCTION get_agreement_by_signing_token(uuid) TO anon;
