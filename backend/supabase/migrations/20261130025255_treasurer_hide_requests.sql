-- Migration 53 (Neil, 2026-11-30): a treasurer can remove FINISHED requests from their own Requests list, one by one or
-- all at once, and bring them back ("Show removed"). Nothing is deleted: the request, its ledger entries, SAS's
-- Approvals, the Financial Report and Insights stay exactly the same (the ledger is append-only).
-- Finished = not pending, and a resolution that was approved is only finished once its liquidation is approved.

alter table public.fund_requests add column treasurer_hidden_at timestamptz;
comment on column public.fund_requests.treasurer_hidden_at is
  'When the org/club treasurer removed this finished request from their own Requests list (null = shown). View only.';

create function private.hide_requests(p_ids bigint[], p_hide boolean)
 returns integer language plpgsql security definer set search_path to ''
as $$
declare n integer;
begin
  if (select private.my_role()) is distinct from 'treasurer' or (select private.my_entity_id()) is null then
    raise exception 'Only the treasurer can change their Requests list.' using errcode = '42501';
  end if;
  update public.fund_requests f
     set treasurer_hidden_at = case when p_hide then now() end
   where f.id = any(coalesce(p_ids, '{}'))
     and f.entity_id = (select private.my_entity_id())
     and f.status <> 'pending'
     and not (f.kind = 'resolution' and f.status = 'approved' and coalesce(f.liquidation_status, '') <> 'approved')
     and (f.treasurer_hidden_at is null) = coalesce(p_hide, true);
  get diagnostics n = row_count;
  return n;
end $$;
create function public.hide_requests(p_ids bigint[], p_hide boolean)
 returns integer language sql set search_path to '' as $$ select private.hide_requests(p_ids, p_hide) $$;

revoke all on function private.hide_requests(bigint[], boolean) from public, anon;
revoke all on function public.hide_requests(bigint[], boolean) from public, anon;
grant execute on function private.hide_requests(bigint[], boolean) to authenticated;
grant execute on function public.hide_requests(bigint[], boolean) to authenticated;
