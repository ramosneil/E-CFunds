-- Migration 57 (Neil, 2026-11-30): reactions on messages. SAS and treasurers can react to any message they can read
-- (their own conversation and broadcasts) with one of 6 reactions; one reaction per person per message (picking another
-- replaces it, picking the same one again removes it). No notifications. Students have no messages, so no reactions.

create table public.message_reactions (
  message_id bigint not null references public.messages (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null check (emoji in ('👍', '❤️', '😂', '😮', '😢', '🙏')),
  created_at timestamptz not null default now(),
  primary key (message_id, profile_id)
);
create index message_reactions_profile_idx on public.message_reactions (profile_id);
comment on table public.message_reactions is 'One reaction per person per message (migration 57). Changed only through react_message.';

alter table public.message_reactions enable row level security;
-- Visible with the message: the subquery runs under the reader's own RLS on messages.
create policy "read reactions on readable messages" on public.message_reactions for select to authenticated
  using (exists (select 1 from public.messages m where m.id = message_id));
revoke all on table public.message_reactions from anon, authenticated;
grant select on table public.message_reactions to authenticated;

-- React / change / remove. p_emoji null (or the same one again) removes yours. Returns the reaction now set (or null).
create function private.react_message(p_message_id bigint, p_emoji text)
 returns text language plpgsql security definer set search_path to ''
as $$
declare me uuid := (select auth.uid()); admin boolean := (select private.is_admin()); ent bigint := (select private.my_entity_id());
  cur text;
begin
  if me is null or not (admin or ent is not null) then
    raise exception 'Only SAS and treasurers can react to messages.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.messages m where m.id = p_message_id
                  and (admin or m.entity_id is null or m.entity_id = ent)) then
    raise exception 'That message is not in your conversations.';
  end if;
  select emoji into cur from public.message_reactions where message_id = p_message_id and profile_id = me;
  if p_emoji is null or p_emoji = cur then
    delete from public.message_reactions where message_id = p_message_id and profile_id = me;
    return null;
  end if;
  if p_emoji not in ('👍', '❤️', '😂', '😮', '😢', '🙏') then raise exception 'Pick one of the reactions shown.'; end if;
  insert into public.message_reactions (message_id, profile_id, emoji) values (p_message_id, me, p_emoji)
  on conflict (message_id, profile_id) do update set emoji = excluded.emoji, created_at = now();
  return p_emoji;
end $$;
create function public.react_message(p_message_id bigint, p_emoji text default null)
 returns text language sql set search_path to '' as $$ select private.react_message(p_message_id, p_emoji) $$;
revoke all on function private.react_message(bigint, text) from public, anon;
revoke all on function public.react_message(bigint, text) from public, anon;
grant execute on function private.react_message(bigint, text) to authenticated;
grant execute on function public.react_message(bigint, text) to authenticated;

-- Live: open chats refresh when someone reacts.
alter publication supabase_realtime add table public.message_reactions;
