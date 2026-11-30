-- Migration 58 (Neil, 2026-11-30): a student's sign-up is approved automatically only when the COR matches the SAS
-- student list AND the student is already on the member list of the club they picked (and both SAS's switch and the
-- club's own switch are on). The COR alone no longer makes them a club member. Anyone else waits for the club treasurer
-- (or SAS); the treasurer approving adds them to the club's member list (club_review_signup, unchanged since 55).
-- Treasurer sign-ups are unchanged (migration 56).

create or replace function private.auto_approve_student(p_profile uuid)
 returns boolean language plpgsql security definer set search_path to ''
as $$
declare p public.profiles; c jsonb;
begin
  select * into p from public.profiles where id = p_profile for update;
  if not found or p.status <> 'pending' or p.requested_role <> 'student' then return false; end if;
  c := private.signup_checks(p_profile);
  if not private.cor_ok(c) then return false; end if;
  -- On the club's own member list, and automatic approval allowed by SAS and by the club.
  if not (coalesce((c ->> 'in_club')::boolean, false) and coalesce((c ->> 'sas_auto')::boolean, true)
          and coalesce((c ->> 'auto_on')::boolean, false)) then
    return false;
  end if;
  update public.profiles
     set status = 'approved', role = 'student', student_id = (c ->> 'student_id')::bigint, entity_id = null,
         reviewed_by = null, reviewed_at = now(),
         review_remarks = 'Approved automatically: the COR matches the SAS student list and the club''s member list.'
   where id = p_profile;
  return true;
end $$;
