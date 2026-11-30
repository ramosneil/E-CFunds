-- Migration 55 (Neil, 2026-11-30): automatic approval of sign-ups when the COR matches the SAS student list.
--  • Students: approved automatically when the COR checks pass (COR, Student ID, name, current school year and semester,
--    on the SAS student list, not used by another account) and SAS's switch is on (report_settings.auto_approve_signups,
--    default on). They no longer need to be on the club's member list first: they are added to the club they picked
--    (same rules as the treasurer's Add member: 1 club per semester; an unpaid row in another club is replaced, a paid one
--    keeps them there). The club treasurer and the student are told by the existing membership notification.
--    With SAS's switch off, the old rule stays: approved only if already in the club's list and the club's switch is on.
--  • Treasurers: upload a COR too and get the same checks, but SAS still approves them by hand (they handle money).
--  • Turning SAS's switch on also approves students who are waiting with a matching COR.
--  • Fix: "in the club's member list" now counts yearly clubs (their memberships have no semester).

-- 1. SAS switch ---------------------------------------------------------------------------------------------------
alter table public.report_settings add column auto_approve_signups boolean not null default true;
comment on column public.report_settings.auto_approve_signups is
  'SAS switch: approve student sign-ups automatically when the COR matches the student list (migration 55).';

-- 2. Checks (same keys as before + sas_auto; in_club counts yearly clubs) ------------------------------------------
create or replace function private.signup_checks(p_profile uuid)
 returns jsonb language plpgsql stable security definer set search_path to ''
as $$
declare
  p public.profiles;
  s public.students;
  r jsonb;
  sy text;
  yid bigint;
  v_term smallint;
  sem bigint;
begin
  select * into p from public.profiles where id = p_profile;
  if not found then return null; end if;
  r := p.cor_read;
  select * into s from public.students where student_no = p.requested_student_no;
  select id, label into yid, sy from public.school_years where is_current;
  select s2.id, s2.term into sem, v_term from public.semesters s2 where s2.is_current;
  return jsonb_build_object(
    'is_cor',        coalesce((r ->> 'is_cor')::boolean, false),
    'id_matches',    coalesce(r is not null and private.norm_student_no(r ->> 'student_no') = p.requested_student_no, false),
    'on_list',       s.id is not null,
    'free',          s.id is not null and not exists (select 1 from public.profiles o where o.student_id = s.id and o.id <> p.id),
    'name_matches',  coalesce(r is not null and s.id is not null and private.names_match(r ->> 'full_name', s.full_name), false),
    'current_term',  coalesce(r is not null and sy is not null and (r ->> 'school_year') = sy and (r ->> 'semester')::int = v_term, false),
    'in_club',       coalesce(s.id is not null and yid is not null and p.requested_club_id is not null and exists (
                       select 1 from public.memberships m
                        where m.student_id = s.id and m.entity_id = p.requested_club_id and m.school_year_id = yid
                          and (m.semester_id is null or m.semester_id = sem)), false),
    'auto_on',       coalesce((select auto_approve from public.entities where id = p.requested_club_id), false),
    'sas_auto',      coalesce((select auto_approve_signups from public.report_settings limit 1), true),
    'list_name',     s.full_name,
    'student_id',    s.id,
    'school_year',   sy,
    'semester',      v_term);
end $$;

-- The COR itself matches the student list (everything except club membership).
create function private.cor_ok(c jsonb)
 returns boolean language sql immutable set search_path to ''
as $$
  select coalesce((c ->> 'is_cor')::boolean and (c ->> 'id_matches')::boolean and (c ->> 'on_list')::boolean
     and (c ->> 'free')::boolean and (c ->> 'name_matches')::boolean and (c ->> 'current_term')::boolean, false)
$$;
revoke all on function private.cor_ok(jsonb) from public, anon, authenticated;

-- 3. Put a newly approved student in the club they picked (rules of the treasurer's Add member) ---------------------
create function private.join_club(p_student bigint, p_club bigint)
 returns text language plpgsql security definer set search_path to ''
as $$
declare ent public.entities; v_year bigint; v_sem bigint; v_semcol bigint;
begin
  select * into ent from public.entities where id = p_club and category = 'club' and is_active;
  if not found then return 'no_club'; end if;
  select id into v_year from public.school_years where is_current;
  if v_year is null then return 'no_year'; end if;
  select id into v_sem from public.semesters where is_current and school_year_id = v_year;
  v_semcol := case when ent.dues_period = 'semester' then v_sem end;
  if ent.dues_period = 'semester' and v_sem is null then return 'no_semester'; end if;
  if exists (select 1 from public.memberships where student_id = p_student and entity_id = p_club and school_year_id = v_year
              and coalesce(semester_id, 0) = coalesce(v_semcol, 0)) then
    return 'already';
  end if;
  -- 1 club per semester: a PAID row in another club keeps them there; an unpaid one is replaced (they switched).
  if exists (select 1 from public.memberships m join public.entities x on x.id = m.entity_id
              where m.student_id = p_student and m.school_year_id = v_year and coalesce(m.semester_id, 0) = coalesce(v_semcol, 0)
                and x.category = 'club' and m.entity_id <> p_club and m.is_paid) then
    return 'other_paid';
  end if;
  delete from public.memberships m using public.entities x
   where x.id = m.entity_id and x.category = 'club' and m.entity_id <> p_club and m.student_id = p_student
     and m.school_year_id = v_year and coalesce(m.semester_id, 0) = coalesce(v_semcol, 0) and not m.is_paid;
  insert into public.memberships (student_id, entity_id, school_year_id, semester_id, amount_due)
  values (p_student, p_club, v_year, v_semcol, ent.dues_amount);   -- notify_new_membership tells the treasurer + student
  return 'added';
end $$;
revoke all on function private.join_club(bigint, bigint) from public, anon, authenticated;

-- Approve one waiting student whose COR matched; puts them in their club. Returns true when approved.
create function private.auto_approve_student(p_profile uuid)
 returns boolean language plpgsql security definer set search_path to ''
as $$
declare p public.profiles; c jsonb;
begin
  select * into p from public.profiles where id = p_profile for update;
  if not found or p.status <> 'pending' or p.requested_role <> 'student' then return false; end if;
  c := private.signup_checks(p_profile);
  if not private.cor_ok(c) then return false; end if;
  if not ((c ->> 'sas_auto')::boolean or ((c ->> 'in_club')::boolean and (c ->> 'auto_on')::boolean)) then return false; end if;
  update public.profiles
     set status = 'approved', role = 'student', student_id = (c ->> 'student_id')::bigint, entity_id = null,
         reviewed_by = null, reviewed_at = now(),
         review_remarks = 'Approved automatically: the COR matches the SAS student list.'
   where id = p_profile;
  -- A club problem never undoes the approval: the club treasurer can still add them by hand.
  begin
    if p.requested_club_id is not null then perform private.join_club((c ->> 'student_id')::bigint, p.requested_club_id); end if;
  exception when others then
    raise warning 'join_club for % failed: %', p_profile, sqlerrm;
  end;
  return true;
end $$;
revoke all on function private.auto_approve_student(uuid) from public, anon, authenticated;

-- 4. Sign-up request: treasurers upload a COR too -----------------------------------------------------------------
create or replace function private.set_my_request(p_role app_role, p_entity_id bigint default null, p_student_no text default null,
  p_full_name text default null, p_year_level smallint default null, p_section text default null, p_course text default null,
  p_club_id bigint default null, p_cor_path text default null)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $$
declare
  me uuid := (select auth.uid());
  st public.account_status;
  old_path text;
  v_no text := private.norm_student_no(p_student_no);
  v_sec text := nullif(upper(btrim(coalesce(p_section, ''))), '');
  v_course text := nullif(upper(regexp_replace(btrim(coalesce(p_course, '')), '\s+', ' ', 'g')), '');
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select status, cor_path into st, old_path from public.profiles where id = me for update;
  if st is null then raise exception 'Account not found.'; end if;
  if st <> 'pending' then raise exception 'Your account has already been reviewed.'; end if;
  if p_role is null or p_role = 'admin' then raise exception 'Choose Student or Treasurer.'; end if;
  if length(coalesce(v_no, '')) not between 3 and 30 then
    raise exception 'Enter your student ID (3 to 30 characters).';
  end if;
  if v_course is null or not exists (select 1 from public.courses where code = v_course) then
    raise exception 'Choose your course.';
  end if;
  if p_year_level is null or p_year_level not between 1 and 4 then raise exception 'Choose your year level (1 to 4).'; end if;
  if v_sec is null or v_sec !~ '^[A-E]$' then raise exception 'Choose your section (A to E).'; end if;
  if p_role = 'treasurer' then
    if not exists (select 1 from public.entities where id = p_entity_id and is_active) then
      raise exception 'Choose your organization or club.';
    end if;
    if exists (select 1 from public.profiles where role = 'treasurer' and status = 'approved' and entity_id = p_entity_id and id <> me) then
      raise exception 'This organization or club already has a treasurer. If that has changed, ask SAS.';
    end if;
    if not exists (select 1 from public.students where student_no = v_no) then
      raise exception 'Student ID % is not on the student list. Check it, or ask SAS to add you.', v_no;
    end if;
  else
    if not exists (select 1 from public.entities where id = p_club_id and is_active and category = 'club') then
      raise exception 'Choose your club.';
    end if;
  end if;
  if p_cor_path is null or split_part(p_cor_path, '/', 1) <> me::text
     or not exists (select 1 from storage.objects o where o.bucket_id = 'cor' and o.name = p_cor_path) then
    raise exception 'Upload your COR (Certificate of Registration).';
  end if;

  update public.profiles
     set requested_role       = p_role,
         requested_entity_id  = case when p_role = 'treasurer' then p_entity_id end,
         requested_student_no = v_no,
         requested_course     = v_course,
         requested_year_level = p_year_level,
         requested_section    = v_sec,
         requested_club_id    = case when p_role = 'student' then p_club_id end,
         cor_path             = p_cor_path,
         cor_status           = 'checking',
         cor_read             = case when p_cor_path is not distinct from old_path then cor_read end,
         cor_result           = null,
         cor_attempts         = case when p_cor_path is not distinct from old_path then cor_attempts else 0 end,
         full_name            = coalesce(nullif(left(trim(p_full_name), 200), ''), full_name)
   where id = me;
end $$;

-- 5. COR check (Edge Function cor-check, service_role): students and treasurers -----------------------------------
create or replace function public.cor_begin(p_profile uuid)
 returns jsonb language plpgsql security definer set search_path to ''
as $$
declare p public.profiles;
begin
  select * into p from public.profiles where id = p_profile for update;
  if not found or p.status <> 'pending' or p.requested_role not in ('student', 'treasurer') or p.cor_path is null then
    return jsonb_build_object('ok', false, 'message', 'Nothing to check.');
  end if;
  if p.cor_attempts >= 3 then
    return jsonb_build_object('ok', false, 'message', 'This COR was already checked 3 times. Upload a clearer photo, or wait for SAS.');
  end if;
  update public.profiles set cor_attempts = cor_attempts + 1 where id = p_profile;
  return jsonb_build_object('ok', true, 'path', p.cor_path);
end $$;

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
  -- "matched" = the COR matches the SAS student list (club membership is not part of it any more).
  v_status := case when p_read is null or not (c ->> 'is_cor')::boolean then 'unreadable'
                   when p_read is not null and private.cor_ok(c) then 'matched' else 'not_matched' end;
  -- The applicant reads cor_result (own profile): never store another student's list name there.
  update public.profiles set cor_status = v_status, cor_result = c - 'list_name' - 'student_id', cor_checked_at = now() where id = p_profile;

  if p.requested_role = 'student' then
    if v_status = 'matched' then approved := private.auto_approve_student(p_profile); end if;
    if not approved then
      who := coalesce(p.full_name, p.email, 'A student');
      perform private.notify(private.treasurer_ids(p.requested_club_id), 'account', 'Student sign-up to check',
        who || ' · ' || coalesce(p.requested_student_no, '') || ' picked your club', '/members?tab=signups&user=' || p.id);
      perform private.notify(private.admin_ids(), 'account', 'New account to approve',
        who || ' · student', '/approvals?tab=accounts&user=' || p.id);
    end if;
  end if;
  -- Treasurers: SAS was told when they asked (notify_account) and always approves them by hand.
  return jsonb_build_object('ok', true, 'approved', approved, 'status', v_status, 'checks', c - 'list_name' - 'student_id');
end $$;

-- 6. Club treasurer approving by hand also puts the student in the club -------------------------------------------
create or replace function private.club_review_signup(p_profile uuid, p_approve boolean, p_remarks text default null)
 returns void language plpgsql security definer set search_path to ''
as $$
declare club bigint := (select private.my_entity_id()); p public.profiles; c jsonb;
begin
  if club is null or not (select private.is_club_treasurer()) then raise exception 'Only a club treasurer can do this.'; end if;
  select * into p from public.profiles where id = p_profile for update;
  if not found or p.status <> 'pending' or p.requested_role <> 'student' or p.requested_club_id is distinct from club then
    raise exception 'This sign-up is not waiting for your club.';
  end if;
  if not p_approve then
    if length(btrim(coalesce(p_remarks, ''))) < 3 then raise exception 'Write a short reason before rejecting.'; end if;
    update public.profiles set status = 'rejected', reviewed_by = (select auth.uid()), reviewed_at = now(),
           review_remarks = left(btrim(p_remarks), 300) where id = p_profile;
    return;
  end if;
  c := private.signup_checks(p_profile);
  if not (c ->> 'on_list')::boolean then
    raise exception 'Student ID % is not on the SAS student list, so only SAS can approve this account.', p.requested_student_no;
  end if;
  if not (c ->> 'free')::boolean then raise exception 'This Student ID already has an account. Ask SAS.'; end if;
  update public.profiles
     set status = 'approved', role = 'student', student_id = (c ->> 'student_id')::bigint, entity_id = null,
         reviewed_by = (select auth.uid()), reviewed_at = now(), review_remarks = nullif(left(btrim(coalesce(p_remarks, '')), 300), '')
   where id = p_profile;
  perform private.join_club((c ->> 'student_id')::bigint, club);
end $$;

-- 7. SAS switch; turning it on approves the students already waiting with a matching COR -------------------------
create function private.set_signup_auto_approve(p_on boolean)
 returns integer language plpgsql security definer set search_path to ''
as $$
declare n integer := 0; pid uuid;
begin
  if not (select private.is_admin()) then raise exception 'Only SAS can change this.' using errcode = '42501'; end if;
  update public.report_settings set auto_approve_signups = coalesce(p_on, true), updated_by = (select auth.uid()), updated_at = now()
   where true;   -- the one settings row (a bare UPDATE can be refused through the API)
  if coalesce(p_on, true) then
    for pid in select id from public.profiles where status = 'pending' and requested_role = 'student' and cor_status = 'matched' order by created_at loop
      if private.auto_approve_student(pid) then n := n + 1; end if;
    end loop;
  end if;
  return n;
end $$;
create function public.set_signup_auto_approve(p_on boolean)
 returns integer language sql set search_path to '' as $$ select private.set_signup_auto_approve(p_on) $$;
revoke all on function private.set_signup_auto_approve(boolean) from public, anon;
revoke all on function public.set_signup_auto_approve(boolean) from public, anon;
grant execute on function private.set_signup_auto_approve(boolean) to authenticated;
grant execute on function public.set_signup_auto_approve(boolean) to authenticated;
