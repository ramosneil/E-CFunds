-- Student sign-up with club + COR (Neil, 2026-11-29).
-- A student picks their club (required) and uploads their COR. The Edge Function `cor-check` has Gemini READ the COR
-- (name, Student ID, school year, semester) and hands what it read to public.cor_result (service_role only), which
-- does every comparison here in SQL. All of these must hold for an automatic approval:
--   COR Student ID = typed Student ID, on SAS's student list, not linked to another account;
--   COR name = the list's name (word order / commas / case / middle initials ignored);
--   COR school year + semester = the current ones;
--   the student is on the club's member list this semester;  the club has auto_approve on (default on).
-- Otherwise the student stays pending and both SAS and the club's treasurer are told. The treasurer of the chosen
-- club can approve/reject (club_review_signup); SAS can still approve/reject anyone (review_account, unchanged).
-- COR files: private bucket `cor`, path <user id>/<file>; readable by the student, SAS and the chosen club's treasurer.

-- 1. Columns -----------------------------------------------------------------------------------------------------
alter table public.entities add column auto_approve boolean not null default true;

alter table public.profiles
  add column requested_club_id bigint references public.entities (id),
  add column cor_path text check (cor_path is null or length(cor_path) between 3 and 300),
  add column cor_status text check (cor_status in ('checking', 'matched', 'not_matched', 'unreadable')),
  add column cor_read jsonb,
  add column cor_result jsonb,
  add column cor_checked_at timestamptz,
  add column cor_attempts smallint not null default 0;
create index profiles_requested_club_idx on public.profiles (requested_club_id) where status = 'pending';

-- 2. Storage -----------------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cor', 'cor', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;

create function private.can_read_cor(p_name text)
 returns boolean language sql stable security definer set search_path to ''
as $$
  select (select private.is_admin())
      or split_part(p_name, '/', 1) = (select auth.uid())::text
      or exists (select 1 from public.profiles p
                  where p.id::text = split_part(p_name, '/', 1)
                    and p.requested_club_id is not null
                    and p.requested_club_id = (select private.my_entity_id()))
$$;
revoke all on function private.can_read_cor(text) from public, anon;
grant execute on function private.can_read_cor(text) to authenticated;

create policy "upload own cor" on storage.objects for insert to authenticated
  with check (bucket_id = 'cor' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "read cor" on storage.objects for select to authenticated
  using (bucket_id = 'cor' and (select private.can_read_cor(name)));

-- 3. Helpers -----------------------------------------------------------------------------------------------------
-- Name words for comparing: upper case, accents/Ñ flattened, punctuation dropped, single letters (initials) dropped.
create function private.name_words(p text)
 returns text[] language sql immutable set search_path to ''
as $$
  select coalesce(array_agg(distinct w), '{}')
    from unnest(regexp_split_to_array(
           regexp_replace(translate(upper(coalesce(p, '')), 'ÑÁÉÍÓÚÀÈÌÒÙÄËÏÖÜ', 'NAEIOUAEIOUAEIOU'), '[^A-Z]+', ' ', 'g'), ' ')) w
   where length(w) >= 2
$$;

-- Same person if one name's words are all in the other's and at least two words are shared.
create function private.names_match(a text, b text)
 returns boolean language sql immutable set search_path to ''
as $$
  with x as (select private.name_words(a) wa, private.name_words(b) wb)
  select cardinality(array(select unnest(wa) intersect select unnest(wb))) >= 2 and (wa <@ wb or wb <@ wa) from x
$$;

-- The checks for one pending student, from what was read off the COR (null = nothing read yet).
create function private.signup_checks(p_profile uuid)
 returns jsonb language plpgsql stable security definer set search_path to ''
as $$
declare
  p public.profiles;
  s public.students;
  r jsonb;
  sy text;
  v_term smallint;
  sem bigint;
  v jsonb;
begin
  select * into p from public.profiles where id = p_profile;
  if not found then return null; end if;
  r := p.cor_read;
  select * into s from public.students where student_no = p.requested_student_no;
  select label into sy from public.school_years where is_current;
  select s2.id, s2.term into sem, v_term from public.semesters s2 where s2.is_current;
  v := jsonb_build_object(
    'is_cor',        coalesce((r ->> 'is_cor')::boolean, false),
    'id_matches',    coalesce(r is not null and private.norm_student_no(r ->> 'student_no') = p.requested_student_no, false),
    'on_list',       s.id is not null,
    'free',          s.id is not null and not exists (select 1 from public.profiles o where o.student_id = s.id and o.id <> p.id),
    'name_matches',  coalesce(r is not null and s.id is not null and private.names_match(r ->> 'full_name', s.full_name), false),
    'current_term',  coalesce(r is not null and sy is not null and (r ->> 'school_year') = sy and (r ->> 'semester')::int = v_term, false),
    'in_club',       coalesce(s.id is not null and sem is not null and exists (select 1 from public.memberships m
                       where m.student_id = s.id and m.entity_id = p.requested_club_id and m.semester_id = sem), false),
    'auto_on',       coalesce((select auto_approve from public.entities where id = p.requested_club_id), false),
    'list_name',     s.full_name,
    'student_id',    s.id,
    'school_year',   sy,
    'semester',      v_term);
  return v;
end $$;
revoke all on function private.signup_checks(uuid) from public, anon, authenticated;

-- 4. Sign-up request (adds club + COR for students) ---------------------------------------------------------------
drop function public.set_my_request(app_role, bigint, text, text, smallint, text, text);
drop function private.set_my_request(app_role, bigint, text, text, smallint, text, text);
create function private.set_my_request(p_role app_role, p_entity_id bigint default null, p_student_no text default null,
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
    if p_cor_path is null or split_part(p_cor_path, '/', 1) <> me::text
       or not exists (select 1 from storage.objects o where o.bucket_id = 'cor' and o.name = p_cor_path) then
      raise exception 'Upload your COR (Certificate of Registration).';
    end if;
  end if;

  update public.profiles
     set requested_role       = p_role,
         requested_entity_id  = case when p_role = 'treasurer' then p_entity_id end,
         requested_student_no = v_no,
         requested_course     = v_course,
         requested_year_level = p_year_level,
         requested_section    = v_sec,
         requested_club_id    = case when p_role = 'student' then p_club_id end,
         cor_path             = case when p_role = 'student' then p_cor_path end,
         cor_status           = case when p_role = 'student' then 'checking' end,
         cor_read             = case when p_role = 'student' and p_cor_path is not distinct from old_path then cor_read end,
         cor_result           = null,
         cor_attempts         = case when p_role = 'student' and p_cor_path is not distinct from old_path then cor_attempts else 0 end,
         full_name            = coalesce(nullif(left(trim(p_full_name), 200), ''), full_name)
   where id = me;
end $$;
create function public.set_my_request(p_role app_role, p_entity_id bigint default null, p_student_no text default null,
  p_full_name text default null, p_year_level smallint default null, p_section text default null, p_course text default null,
  p_club_id bigint default null, p_cor_path text default null)
 returns void language sql set search_path to ''
as $$ select private.set_my_request(p_role, p_entity_id, p_student_no, p_full_name, p_year_level, p_section, p_course, p_club_id, p_cor_path) $$;
revoke all on function private.set_my_request(app_role, bigint, text, text, smallint, text, text, bigint, text) from public, anon;
grant execute on function private.set_my_request(app_role, bigint, text, text, smallint, text, text, bigint, text) to authenticated;
revoke all on function public.set_my_request(app_role, bigint, text, text, smallint, text, text, bigint, text) from public, anon;
grant execute on function public.set_my_request(app_role, bigint, text, text, smallint, text, text, bigint, text) to authenticated, service_role;

-- 5. COR read result (called only by the cor-check Edge Function, service_role) -----------------------------------
-- p_read: {is_cor, full_name, student_no, school_year 'YYYY-YYYY', semester 1|2|3} or null when the COR couldn't be read.
create function public.cor_begin(p_profile uuid)
 returns jsonb language plpgsql security definer set search_path to ''
as $$
declare p public.profiles;
begin
  select * into p from public.profiles where id = p_profile for update;
  if not found or p.status <> 'pending' or p.requested_role <> 'student' or p.cor_path is null then
    return jsonb_build_object('ok', false, 'message', 'Nothing to check.');
  end if;
  if p.cor_attempts >= 3 then
    return jsonb_build_object('ok', false, 'message', 'This COR was already checked 3 times. Upload a clearer photo, or wait for your club treasurer or SAS.');
  end if;
  update public.profiles set cor_attempts = cor_attempts + 1 where id = p_profile;
  return jsonb_build_object('ok', true, 'path', p.cor_path);
end $$;

create function public.cor_result(p_profile uuid, p_read jsonb)
 returns jsonb language plpgsql security definer set search_path to ''
as $$
declare
  p public.profiles;
  c jsonb;
  ok boolean;
  v_status text;
  who text;
begin
  select * into p from public.profiles where id = p_profile for update;
  if not found or p.status <> 'pending' or p.requested_role <> 'student' then
    return jsonb_build_object('ok', false, 'message', 'Nothing to check.');
  end if;
  update public.profiles set cor_read = case when p_read is null then null else jsonb_build_object(
           'is_cor', coalesce((p_read ->> 'is_cor')::boolean, false),
           'full_name', left(p_read ->> 'full_name', 200), 'student_no', left(p_read ->> 'student_no', 40),
           'school_year', left(p_read ->> 'school_year', 20),
           'semester', case when (p_read ->> 'semester') ~ '^[123]$' then (p_read ->> 'semester')::int end) end
   where id = p_profile;
  c := private.signup_checks(p_profile);
  ok := p_read is not null and (c ->> 'is_cor')::boolean and (c ->> 'id_matches')::boolean and (c ->> 'on_list')::boolean
        and (c ->> 'free')::boolean and (c ->> 'name_matches')::boolean and (c ->> 'current_term')::boolean
        and (c ->> 'in_club')::boolean;
  v_status := case when p_read is null or not (c ->> 'is_cor')::boolean then 'unreadable' when ok then 'matched' else 'not_matched' end;
  -- The student reads cor_result (own profile): never store another student's list name there.
  update public.profiles set cor_status = v_status, cor_result = c - 'list_name' - 'student_id', cor_checked_at = now() where id = p_profile;

  if ok and (c ->> 'auto_on')::boolean then
    update public.profiles
       set status = 'approved', role = 'student', student_id = (c ->> 'student_id')::bigint, entity_id = null,
           reviewed_by = null, reviewed_at = now(),
           review_remarks = 'Approved automatically: COR, student list and club list match.'
     where id = p_profile;
    return jsonb_build_object('ok', true, 'approved', true, 'status', v_status, 'checks', c - 'list_name' - 'student_id');
  end if;

  who := coalesce(p.full_name, p.email, 'A student');
  perform private.notify(private.treasurer_ids(p.requested_club_id), 'account', 'Student sign-up to check',
    who || ' · ' || coalesce(p.requested_student_no, '') || ' picked your club', '/members?tab=signups&user=' || p.id);
  perform private.notify(private.admin_ids(), 'account', 'New account to approve',
    who || ' · student', '/approvals?tab=accounts&user=' || p.id);
  return jsonb_build_object('ok', true, 'approved', false, 'status', v_status, 'checks', c - 'list_name' - 'student_id');
end $$;
revoke all on function public.cor_begin(uuid) from public, anon, authenticated;
revoke all on function public.cor_result(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.cor_begin(uuid) to service_role;
grant execute on function public.cor_result(uuid, jsonb) to service_role;

-- SAS is told about students by cor_result (after the check), not when the request is first sent.
create or replace function private.notify_account()
 returns trigger language plpgsql security definer set search_path to ''
as $$
begin
  if new.status = 'pending' and new.requested_role = 'treasurer'
     and (tg_op = 'INSERT' or old.requested_role is distinct from 'treasurer') then
    perform private.notify(private.admin_ids(), 'account',
      'New account to approve',
      coalesce(new.full_name, new.email, 'Someone') || ' · ' || new.requested_role::text,
      '/approvals?tab=accounts&user=' || new.id);
  end if;
  return null;
end $$;

-- Who decided: nobody (automatic), the club treasurer, or SAS.
create or replace function private.notify_account_decision()
 returns trigger language plpgsql security definer set search_path to ''
as $$
declare org text; by_treasurer boolean;
begin
  if old.status <> 'pending' or new.status not in ('approved', 'rejected') then return null; end if;
  by_treasurer := exists (select 1 from public.profiles t where t.id = new.reviewed_by and t.role = 'treasurer');
  if new.status = 'approved' then
    select short_name into org from public.entities where id = new.entity_id;
    perform private.notify(array[new.id], 'account_decision',
      case when new.reviewed_by is null then 'Your account is approved'
           when by_treasurer then 'Your club treasurer approved your account' else 'SAS approved your account' end,
      case new.role when 'treasurer' then 'Treasurer · ' || coalesce(org, '') when 'admin' then 'SAS admin' else 'Student' end
      || ' — welcome to E-CFunds!', '/');
  else
    perform private.notify(array[new.id], 'account_decision',
      case when by_treasurer then 'Your club treasurer did not approve your account' else 'SAS did not approve your account' end,
      coalesce(new.review_remarks, 'Visit the Office of Student Affairs for details.'), '/');
  end if;
  return null;
end $$;

-- 6. Club treasurer: list, approve/reject, auto switch --------------------------------------------------------------
create function private.club_signups()
 returns table (id uuid, full_name text, email text, student_no text, course text, year_level smallint, section text,
                created_at timestamptz, cor_path text, cor_status text, cor_read jsonb, checks jsonb)
 language plpgsql stable security definer set search_path to ''
as $$
declare club bigint := (select private.my_entity_id());
begin
  if club is null or not (select private.is_club_treasurer()) then raise exception 'Only a club treasurer can see sign-ups.'; end if;
  return query
    select p.id, p.full_name, p.email, p.requested_student_no, p.requested_course, p.requested_year_level, p.requested_section,
           p.created_at, p.cor_path, p.cor_status, p.cor_read, private.signup_checks(p.id)
      from public.profiles p
     where p.status = 'pending' and p.requested_role = 'student' and p.requested_club_id = club
     order by p.created_at;
end $$;
create function public.club_signups()
 returns table (id uuid, full_name text, email text, student_no text, course text, year_level smallint, section text,
                created_at timestamptz, cor_path text, cor_status text, cor_read jsonb, checks jsonb)
 language sql set search_path to '' as $$ select * from private.club_signups() $$;

create function private.club_review_signup(p_profile uuid, p_approve boolean, p_remarks text default null)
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
end $$;
create function public.club_review_signup(p_profile uuid, p_approve boolean, p_remarks text default null)
 returns void language sql set search_path to '' as $$ select private.club_review_signup(p_profile, p_approve, p_remarks) $$;

create function private.set_auto_approve(p_entity_id bigint, p_on boolean)
 returns void language plpgsql security definer set search_path to ''
as $$
begin
  if not ((select private.is_admin()) or (p_entity_id = (select private.my_entity_id()) and (select private.is_club_treasurer()))) then
    raise exception 'Only this club''s treasurer or SAS can change this.';
  end if;
  update public.entities set auto_approve = coalesce(p_on, true) where id = p_entity_id and category = 'club';
  if not found then raise exception 'Club not found.'; end if;
end $$;
create function public.set_auto_approve(p_entity_id bigint, p_on boolean)
 returns void language sql set search_path to '' as $$ select private.set_auto_approve(p_entity_id, p_on) $$;

-- SAS view of the same checks for its Approvals card.
create function private.signup_checks_for(p_profile uuid)
 returns jsonb language plpgsql stable security definer set search_path to ''
as $$
begin
  perform private.require_admin();
  return private.signup_checks(p_profile);
end $$;
create function public.signup_checks_for(p_profile uuid)
 returns jsonb language sql set search_path to '' as $$ select private.signup_checks_for(p_profile) $$;

do $$
declare f text;
begin
  foreach f in array array['private.club_signups()', 'public.club_signups()',
    'private.club_review_signup(uuid, boolean, text)', 'public.club_review_signup(uuid, boolean, text)',
    'private.set_auto_approve(bigint, boolean)', 'public.set_auto_approve(bigint, boolean)',
    'private.signup_checks_for(uuid)', 'public.signup_checks_for(uuid)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke all on function private.name_words(text) from public, anon;
revoke all on function private.names_match(text, text) from public, anon;
