-- Migration 56 (Neil, 2026-11-30): treasurers are approved automatically too, like students (migration 55), when
-- SAS's switch is on and the COR matches the SAS student list (Student ID, name, current school year and semester, ID not
-- used by another account) — as long as the org/club they asked for is active and has no approved treasurer yet (one
-- treasurer per org/club; the org row is locked so two sign-ups can't both get it). Anything else waits for SAS.
-- SAS is now told about a treasurer sign-up after the COR check (only if it still waits), not when they first ask.

-- Approve one waiting treasurer whose COR matched. Returns true when approved.
create function private.auto_approve_treasurer(p_profile uuid)
 returns boolean language plpgsql security definer set search_path to ''
as $$
declare p public.profiles; c jsonb;
begin
  select * into p from public.profiles where id = p_profile for update;
  if not found or p.status <> 'pending' or p.requested_role <> 'treasurer' or p.requested_entity_id is null then return false; end if;
  c := private.signup_checks(p_profile);
  if not private.cor_ok(c) or not coalesce((c ->> 'sas_auto')::boolean, true) then return false; end if;
  perform 1 from public.entities where id = p.requested_entity_id and is_active for update;   -- one at a time per org/club
  if not found then return false; end if;
  if exists (select 1 from public.profiles where role = 'treasurer' and status = 'approved'
              and entity_id = p.requested_entity_id and id <> p_profile) then
    return false;   -- the org/club already has a treasurer: SAS decides
  end if;
  update public.profiles
     set status = 'approved', role = 'treasurer', entity_id = p.requested_entity_id, student_id = null,
         reviewed_by = null, reviewed_at = now(),
         review_remarks = 'Approved automatically: the COR matches the SAS student list.'
   where id = p_profile;
  return true;
end $$;
revoke all on function private.auto_approve_treasurer(uuid) from public, anon, authenticated;

create or replace function public.cor_result(p_profile uuid, p_read jsonb)
 returns jsonb language plpgsql security definer set search_path to ''
as $$
declare
  p public.profiles;
  c jsonb;
  v_status text;
  who text;
  approved boolean := false;
begin
  select * into p from public.profiles where id = p_profile for update;
  if not found or p.status <> 'pending' or p.requested_role not in ('student', 'treasurer') then
    return jsonb_build_object('ok', false, 'message', 'Nothing to check.');
  end if;
  update public.profiles set cor_read = case when p_read is null then null else jsonb_build_object(
           'is_cor', coalesce((p_read ->> 'is_cor')::boolean, false),
           'full_name', left(p_read ->> 'full_name', 200), 'student_no', left(p_read ->> 'student_no', 40),
           'school_year', left(p_read ->> 'school_year', 20),
           'semester', case when (p_read ->> 'semester') ~ '^[123]$' then (p_read ->> 'semester')::int end) end
   where id = p_profile;
  c := private.signup_checks(p_profile);
  v_status := case when p_read is null or not (c ->> 'is_cor')::boolean then 'unreadable'
                   when p_read is not null and private.cor_ok(c) then 'matched' else 'not_matched' end;
  -- The applicant reads cor_result (own profile): never store another student's list name there.
  update public.profiles set cor_status = v_status, cor_result = c - 'list_name' - 'student_id', cor_checked_at = now() where id = p_profile;

  who := coalesce(p.full_name, p.email, 'Someone');
  if p.requested_role = 'student' then
    if v_status = 'matched' then approved := private.auto_approve_student(p_profile); end if;
    if not approved then
      perform private.notify(private.treasurer_ids(p.requested_club_id), 'account', 'Student sign-up to check',
        who || ' · ' || coalesce(p.requested_student_no, '') || ' picked your club', '/members?tab=signups&user=' || p.id);
      perform private.notify(private.admin_ids(), 'account', 'New account to approve',
        who || ' · student', '/approvals?tab=accounts&user=' || p.id);
    end if;
  else
    if v_status = 'matched' then approved := private.auto_approve_treasurer(p_profile); end if;
    if not approved then
      perform private.notify(private.admin_ids(), 'account', 'New account to approve',
        who || ' · treasurer', '/approvals?tab=accounts&user=' || p.id);
    end if;
  end if;
  return jsonb_build_object('ok', true, 'approved', approved, 'status', v_status, 'checks', c - 'list_name' - 'student_id');
end $$;

-- Treasurer sign-ups with a COR are announced by cor_result; only an old-style request without a COR notifies here.
create or replace function private.notify_account()
 returns trigger language plpgsql security definer set search_path to ''
as $$
begin
  if new.status = 'pending' and new.requested_role = 'treasurer' and new.cor_path is null
     and (tg_op = 'INSERT' or old.requested_role is distinct from 'treasurer') then
    perform private.notify(private.admin_ids(), 'account',
      'New account to approve',
      coalesce(new.full_name, new.email, 'Someone') || ' · ' || new.requested_role::text,
      '/approvals?tab=accounts&user=' || new.id);
  end if;
  return null;
end $$;

-- Turning SAS's switch on approves everyone already waiting with a matching COR (students and treasurers).
create or replace function private.set_signup_auto_approve(p_on boolean)
 returns integer language plpgsql security definer set search_path to ''
as $$
declare n integer := 0; r record;
begin
  if not (select private.is_admin()) then raise exception 'Only SAS can change this.' using errcode = '42501'; end if;
  update public.report_settings set auto_approve_signups = coalesce(p_on, true), updated_by = (select auth.uid()), updated_at = now()
   where true;   -- the one settings row (a bare UPDATE can be refused through the API)
  if coalesce(p_on, true) then
    for r in select id, requested_role from public.profiles
              where status = 'pending' and requested_role in ('student', 'treasurer') and cor_status = 'matched' order by created_at loop
      if (case when r.requested_role = 'student' then private.auto_approve_student(r.id) else private.auto_approve_treasurer(r.id) end) then
        n := n + 1;
      end if;
    end loop;
  end if;
  return n;
end $$;
