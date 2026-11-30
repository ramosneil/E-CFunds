-- Migration 54 (Neil, 2026-11-30): SAS can also remove decided requests from Approvals → Recent transactions (one or
-- all) and put them back. Its own mark, so SAS removing something never changes the treasurer's list (and the other
-- way round). View only: the ledger, reports and Insights are unchanged. Shared by every SAS account.

alter table public.fund_requests add column admin_hidden_at timestamptz;
comment on column public.fund_requests.admin_hidden_at is
  'When SAS removed this decided request from Approvals → Recent transactions (null = shown). View only.';

create or replace function private.hide_requests(p_ids bigint[], p_hide boolean)
 returns integer language plpgsql security definer set search_path to ''
as $$
declare n integer;
begin
  if (select private.is_admin()) then
    update public.fund_requests f
       set admin_hidden_at = case when p_hide then now() end
     where f.id = any(coalesce(p_ids, '{}'))
       and f.status <> 'pending'
       and (f.admin_hidden_at is null) = coalesce(p_hide, true);
  elsif (select private.my_role()) = 'treasurer' and (select private.my_entity_id()) is not null then
    update public.fund_requests f
       set treasurer_hidden_at = case when p_hide then now() end
     where f.id = any(coalesce(p_ids, '{}'))
       and f.entity_id = (select private.my_entity_id())
       and f.status <> 'pending'
       and not (f.kind = 'resolution' and f.status = 'approved' and coalesce(f.liquidation_status, '') <> 'approved')
       and (f.treasurer_hidden_at is null) = coalesce(p_hide, true);
  else
    raise exception 'Only SAS or the treasurer can change this list.' using errcode = '42501';
  end if;
  get diagnostics n = row_count;
  return n;
end $$;
