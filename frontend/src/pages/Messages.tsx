import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Megaphone, MessagesSquare, MoreVertical, Search, SendHorizontal, SmilePlus, Trash2 } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useEntities, useTreasurers } from '../lib/data';
import { supabase, errorText } from '../lib/supabase';
import { REACTIONS, useBroadcastReads, useMessages, useReactions, useSenderNames, useUnread, type Message, type Reaction } from '../lib/messages';
import { Alert, EntityLogo, Spinner } from '../components/ui';
import { AnnounceSheet } from '../components/AnnounceSheet';
import { confirmAsk } from '../lib/confirm';

/** A phone or tablet (touch screen, no fine pointer) — its keyboard's Enter key should add a new line, not send. */
const touchKeyboard = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(pointer: fine)').matches;
const time = new Intl.DateTimeFormat('en-PH', { hour: 'numeric', minute: '2-digit' });
const day = new Intl.DateTimeFormat('en-PH', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
const short = new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric' });
function when(iso: string) {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? time.format(d) : short.format(d);
}

// Full-height chat area inside the app shell (phone: top bar 64 + bottom bar 76 + the notch/home-bar areas; desktop: top strip 56).
const FRAME = 'h-[calc(100dvh-176px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] lg:h-[calc(100dvh-104px)]';

/** Admin: conversation list + open conversation. Treasurer: their one conversation with SAS (+ broadcasts). */
export function Messages() {
  const { profile } = useAuth();
  // Lets update notices move to the top while a chat is open, so they never cover Send (src/index.css).
  useEffect(() => {
    document.body.classList.add('chat-open');
    return () => document.body.classList.remove('chat-open');
  }, []);
  if (profile?.role === 'treasurer') return <TreasurerMessages />;
  return <AdminMessages />;
}

function AdminMessages() {
  const { key } = useParams();
  const entities = useEntities();
  const msgs = useMessages();
  const unread = useUnread();
  const open = key === 'all' ? 'all' : key ? Number(key) : null;
  const [announcing, setAnnouncing] = useState(false);
  const [q, setQ] = useState('');
  const treasurers = useTreasurers();

  const rows = useMemo(() => {
    const last = new Map<number | 'all', Message>();
    for (const m of msgs.data ?? []) last.set(m.entity_id ?? 'all', m);
    const s = q.trim().toLowerCase();
    return (entities.data ?? []).filter((e) => e.is_active)
      .filter((e) => !s || e.short_name.toLowerCase().includes(s) || e.name.toLowerCase().includes(s))
      .map((e) => ({ e, last: last.get(e.id) }))
      .sort((a, b) => (b.last?.created_at ?? '').localeCompare(a.last?.created_at ?? '') || a.e.id - b.e.id)
      .map((r) => ({ ...r, unread: unread.byEntity.get(r.e.id) ?? 0 }));
  }, [entities.data, msgs.data, unread.byEntity, q]);
  const lastBroadcast = [...(msgs.data ?? [])].reverse().find((m) => m.entity_id === null);

  const list = (
    <nav aria-label="Conversations" className="flex flex-col min-h-0 h-full">
      <div className="px-4 pt-4 pb-1 flex items-center justify-between gap-2">
        <h1 className="font-display text-[24px] font-extrabold">Messages</h1>
        <button type="button" onClick={() => setAnnouncing(true)} className="h-11 px-3 rounded-[12px] bg-primary-soft text-primary font-semibold text-[14px] inline-flex items-center gap-1.5 cursor-pointer hover:brightness-95">
          <Megaphone className="size-4" aria-hidden />Announcement
        </button>
      </div>
      <p className="px-4 pb-2 text-[13px] text-muted"><b className="text-ink font-semibold">Announcement</b> → everyone's bell. <b className="text-ink font-semibold">All treasurers</b> → a chat they can reply to.</p>
      <div className="px-4 pb-2 relative">
        <Search className="size-4 absolute left-7 top-1/2 -translate-y-[calc(50%+4px)] text-muted" aria-hidden />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search orgs & clubs" aria-label="Search orgs and clubs"
          className="w-full h-11 pl-10 pr-3 rounded-[12px] bg-surface2 border border-transparent focus:border-primary outline-none text-[14px]" />
      </div>
      <div className="overflow-y-auto min-h-0 flex-1 px-2 pb-2">
        <Link to="/messages/all" className={`flex items-center gap-3 p-3 rounded-[16px] ${open === 'all' ? 'bg-primary-soft' : 'hover:bg-surface2'}`}>
          <span className="size-11 rounded-full bg-gold-soft text-gold-text grid place-items-center shrink-0"><Megaphone className="size-5" /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold truncate">All treasurers</span>
            <span className="block text-[13px] text-muted truncate">{lastBroadcast ? lastBroadcast.body : 'Send one message to every treasurer'}</span>
          </span>
          {lastBroadcast && <span className="text-[12px] text-muted shrink-0">{when(lastBroadcast.created_at)}</span>}
        </Link>
        <p className="micro text-muted px-3 pt-4 pb-2">Orgs & clubs</p>
        {rows.map(({ e, last, unread: n }) => (
          <Link key={e.id} to={`/messages/${e.id}`} className={`flex items-center gap-3 p-3 rounded-[16px] ${open === e.id ? 'bg-primary-soft' : 'hover:bg-surface2'}`}>
            <EntityLogo path={e.logo_path} name={e.name} size={44} />
            <span className="min-w-0 flex-1">
              <span className={`block truncate ${n ? 'font-bold' : 'font-semibold'}`}>{e.short_name}</span>
              <span className={`block text-[13px] truncate ${n ? 'text-ink' : 'text-muted'}`}>
                {last ? last.body : treasurers.data && !treasurers.data.get(e.id)
                  ? <span className="text-warn">No treasurer yet — nobody reads this</span> : 'No messages yet'}
              </span>
            </span>
            <span className="flex flex-col items-end gap-1 shrink-0">
              {last && <span className="text-[12px] text-muted">{when(last.created_at)}</span>}
              {n > 0 && <span className="min-w-5 h-5 px-1.5 rounded-full bg-primary text-on-primary text-[11px] font-bold grid place-items-center" aria-label={`${n} unread`}>{n}</span>}
            </span>
          </Link>
        ))}
        {q && !rows.length && <p className="px-3 py-4 text-[14px] text-muted">No org or club matches “{q}”.</p>}
      </div>
    </nav>
  );

  const openEntity = typeof open === 'number' ? entities.data?.find((e) => e.id === open) : undefined;
  return (
    <div className={`${FRAME} bg-surface border border-line rounded-[20px] overflow-hidden lg:grid lg:grid-cols-[320px_1fr]`}>
      <div className={`${open === null ? 'flex' : 'hidden'} lg:flex flex-col min-h-0 h-full lg:border-r border-line`}>{list}</div>
      <section className={`${open === null ? 'hidden lg:flex' : 'flex'} flex-col min-h-0 h-full`}>
        {open === null ? (
          <div className="m-auto text-center text-muted px-6"><MessagesSquare className="size-10 mx-auto mb-2" />Pick a conversation.</div>
        ) : msgs.isLoading || entities.isLoading ? <Spinner /> : (
          <Thread key={String(open)} scope={open} title={open === 'all' ? 'All treasurers' : openEntity?.short_name ?? ''}
            subtitle={open === 'all' ? 'Every treasurer sees this and can reply'
              : treasurers.data?.get(open as number) ? `Treasurer: ${treasurers.data.get(open as number)}` : 'No treasurer yet — they’ll see this once approved'}
            logo={openEntity ? <EntityLogo path={openEntity.logo_path} name={openEntity.name} size={40} /> : undefined} back />
        )}
      </section>
      {announcing && <AnnounceSheet onClose={() => setAnnouncing(false)} />}
    </div>
  );
}

function TreasurerMessages() {
  const { profile } = useAuth();
  const entities = useEntities();
  const org = entities.data?.find((e) => e.id === profile?.entity_id);
  if (!profile?.entity_id) return null;
  return (
    <div className={`${FRAME} bg-surface border border-line rounded-[20px] overflow-hidden flex flex-col`}>
      <Thread scope={profile.entity_id} title="SAS — Office of Student Affairs" subtitle={org ? `Conversation for ${org.short_name}` : undefined}
        logo={<span className="size-10 rounded-full bg-primary text-on-primary grid place-items-center font-display font-extrabold">₱</span>} includeBroadcasts />
    </div>
  );
}

function Thread({ scope, title, subtitle, logo, back, includeBroadcasts }: {
  scope: number | 'all'; title: string; subtitle?: string; logo?: React.ReactNode; back?: boolean; includeBroadcasts?: boolean;
}) {
  const { profile } = useAuth();
  const me = profile?.id;
  const admin = profile?.role === 'admin';
  const qc = useQueryClient();
  const nav = useNavigate();
  const msgs = useMessages();
  const names = useSenderNames(admin);
  const reads = useBroadcastReads(true);
  const reactions = useReactions();
  const [picking, setPicking] = useState<number | null>(null);   // message whose reaction picker is open
  const byMessage = useMemo(() => {
    const m = new Map<number, Reaction[]>();
    for (const r of reactions.data ?? []) m.set(r.message_id, [...(m.get(r.message_id) ?? []), r]);
    return m;
  }, [reactions.data]);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const end = useRef<HTMLDivElement>(null);

  const list = useMemo(() => (msgs.data ?? []).filter((m) =>
    scope === 'all' ? m.entity_id === null : m.entity_id === scope || (includeBroadcasts && m.entity_id === null)), [msgs.data, scope, includeBroadcasts]);

  // Mark as read when opened and whenever something new arrives from the other side.
  const unreadHere = list.some((m) => m.sender_id !== me && (m.entity_id === null
    ? includeBroadcasts && !(reads.data ?? []).some((r) => r.message_id === m.id)
    : !m.read_at));
  useEffect(() => {
    if (!unreadHere) return;
    (async () => {
      if (scope !== 'all') await supabase.rpc('mark_thread_read', { p_entity_id: scope });
      if (includeBroadcasts) await supabase.rpc('mark_broadcasts_read', {});
      void qc.invalidateQueries({ queryKey: ['messages'] });
      void qc.invalidateQueries({ queryKey: ['broadcast-reads'] });
    })();
  }, [unreadHere, scope, includeBroadcasts, qc]);

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [list.length]);

  async function send() {
    const text = body.trim();
    if (!text || !me) return;
    setBusy(true); setErr('');
    const { error } = await supabase.from('messages').insert({ body: text, sender_id: me, entity_id: scope === 'all' ? null : scope });
    setBusy(false);
    if (error) { setErr(errorText(error)); return; }
    setBody('');
    void qc.invalidateQueries({ queryKey: ['messages'] });
  }
  // Computers: Enter sends, Shift+Enter = new line. Phones/tablets (touch keyboards have no Shift+Enter): Enter = new
  // line, only the Send button sends — so a half-written message never goes out by accident.
  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !touchKeyboard) { e.preventDefault(); void send(); }
  }
  async function remove(m: Message) {
    const sure = await confirmAsk(m.entity_id === null && admin
      ? { title: 'Delete this broadcast?', body: 'It disappears for every treasurer.', confirm: 'Delete', tone: 'bad' }
      : { title: 'Delete this message?', body: 'It disappears for both sides.', confirm: 'Delete', tone: 'bad' });
    if (!sure) return;
    const { error } = await supabase.from('messages').delete().eq('id', m.id);
    if (error) setErr(errorText(error));
    void qc.invalidateQueries({ queryKey: ['messages'] });
  }
  /** Migration 57: one reaction each; the same one again removes it. */
  async function react(m: Message, emoji: string) {
    setPicking(null);
    const { error } = await supabase.rpc('react_message', { p_message_id: m.id, p_emoji: emoji });
    if (error) setErr(errorText(error));
    void qc.invalidateQueries({ queryKey: ['message-reactions'] });
  }
  // Treasurers can't read other people's names: in their own chat the other side is SAS; on a broadcast it may be anyone.
  const personName = (id: string, m: Message) => (id === me ? 'You' : admin ? names.data?.names.get(id) ?? 'Treasurer'
    : m.entity_id === null ? 'another treasurer or SAS' : 'SAS');
  async function removeThread() {
    if (scope === 'all') return;
    const sure = await confirmAsk({ title: `Delete the ${title} conversation?`, body: 'Every message disappears for both sides. This cannot be undone.', confirm: 'Delete conversation', tone: 'bad' });
    if (!sure) return;
    const { error } = await supabase.from('messages').delete().eq('entity_id', scope);
    if (error) setErr(errorText(error));
    void qc.invalidateQueries({ queryKey: ['messages'] });
  }

  let lastDay = '';
  return (
    <>
      <header className="flex items-center gap-3 px-4 py-3 border-b border-line">
        {back && <button onClick={() => nav('/messages')} aria-label="Back to conversations" className="lg:hidden size-11 -ml-2 grid place-items-center rounded-full hover:bg-surface2 cursor-pointer"><ArrowLeft className="size-5" /></button>}
        {logo ?? <span className="size-10 rounded-full bg-gold-soft text-gold-text grid place-items-center"><Megaphone className="size-5" /></span>}
        <div className="min-w-0 flex-1">
          <p className="font-semibold truncate">{title}</p>
          {subtitle && <p className="text-[13px] text-muted truncate">{subtitle}</p>}
        </div>
        {admin && scope !== 'all' && list.length > 0 && (
          <button onClick={removeThread} aria-label="Delete conversation" title="Delete conversation"
            className="shrink-0 inline-flex items-center gap-1.5 text-[13px] font-semibold text-bad px-2.5 h-9 rounded-full hover:bg-bad-soft cursor-pointer">
            <Trash2 className="size-[18px]" aria-hidden /><span className="hidden sm:inline">Delete conversation</span>
          </button>
        )}
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-2" aria-live="polite">
        {!list.length && <p className="text-center text-muted text-[14px] mt-10">No messages yet. Say hello.</p>}
        {list.map((m, idx) => {
          const mine = m.sender_id === me;
          const d = day.format(new Date(m.created_at));
          const sep = d !== lastDay ? (lastDay = d) : null;
          const readBy = admin && m.entity_id === null ? (reads.data ?? []).filter((r) => r.message_id === m.id).length : null;
          const who = mine ? 'You' : admin ? names.data?.names.get(m.sender_id) ?? 'Treasurer' : 'SAS';
          const broadcastHere = m.entity_id === null && scope !== 'all';   // a broadcast shown inside a private chat
          return (
            <div key={m.id}>
              {sep && <p className="text-center text-[12px] text-muted my-3">{sep}</p>}
              <div className={`group relative flex items-center gap-1 ${mine ? 'justify-end' : 'justify-start'}`}>
                {/* Delete: a finger-sized button beside your own message (and beside broadcasts, for SAS); it asks first. */}
                {(mine || (admin && m.entity_id === null)) && (
                  <button onClick={() => remove(m)} aria-label={m.entity_id === null ? 'Delete this broadcast' : 'Delete this message'} title="Delete"
                    className="order-first size-11 shrink-0 grid place-items-center rounded-full text-muted hover:text-bad hover:bg-bad-soft cursor-pointer">
                    <MoreVertical className="size-5" aria-hidden />
                  </button>
                )}
                {/* React: a finger-sized smiley beside every message; opens the 6 reactions. */}
                <div className={`shrink-0 ${mine ? 'order-first' : 'order-last'}`}>
                  <button onClick={() => setPicking(picking === m.id ? null : m.id)} aria-label="React to this message" title="React"
                    aria-expanded={picking === m.id} aria-haspopup="true"
                    className="size-11 grid place-items-center rounded-full text-muted hover:text-ink hover:bg-surface2 cursor-pointer">
                    <SmilePlus className="size-5" aria-hidden />
                  </button>
                  {picking === m.id && <ReactionPicker mine={byMessage.get(m.id)?.find((r) => r.profile_id === me)?.emoji}
                    side={mine ? 'right' : 'left'} below={idx === 0} onPick={(e) => void react(m, e)} onClose={() => setPicking(null)} />}
                </div>
                <div className={`max-w-[80%] sm:max-w-[70%] flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                <div className={`max-w-full rounded-[18px] px-4 py-2.5 ${
                  broadcastHere
                    ? `border-l-4 border-gold ${mine ? 'bg-gold-soft text-ink rounded-br-[6px]' : 'bg-gold-soft rounded-bl-[6px]'}`
                    : mine ? 'bg-primary text-on-primary rounded-br-[6px]' : 'bg-surface2 rounded-bl-[6px]'}`}>
                  {/* Broadcasts inside a private chat look different (gold edge + 📢 label), so they can't be mistaken for it. */}
                  {broadcastHere && <p className="micro mb-1 text-gold-text flex items-center gap-1"><Megaphone className="size-3.5" aria-hidden />To all treasurers</p>}
                  {!mine && <p className="text-[12px] font-semibold opacity-80 mb-0.5">{who}</p>}
                  <p className="whitespace-pre-wrap break-words text-[15px]">{m.body}</p>
                  <p className={`text-[11px] mt-1 flex items-center gap-2 ${mine && !broadcastHere ? 'opacity-75 justify-end' : 'text-muted'}`}>
                    {time.format(new Date(m.created_at))}
                    {mine && m.entity_id !== null && <span>· {m.read_at ? 'Seen' : 'Sent'}</span>}
                    {readBy !== null && <span>· Read by {readBy} of {names.data?.treasurers ?? '…'}</span>}
                  </p>
                </div>
                <ReactionChips list={byMessage.get(m.id) ?? []} me={me} name={(id) => personName(id, m)} onToggle={(e) => void react(m, e)} />
                </div>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>

      {err && <div className="px-4 pb-2"><Alert>{err}</Alert></div>}
      <div className="border-t border-line p-3 flex items-end gap-2">
        <label className="sr-only" htmlFor="composer">Message</label>
        <textarea id="composer" rows={1} value={body} maxLength={4000} onChange={(e) => setBody(e.target.value)} onKeyDown={onKey}
          enterKeyHint={touchKeyboard ? 'enter' : 'send'}
          placeholder={scope === 'all' ? 'Message every treasurer…' : 'Write a message…'}
          className="flex-1 resize-none max-h-40 min-h-12 px-4 py-3 rounded-[16px] bg-surface2 border border-transparent focus:border-primary outline-none field-sizing-content" />
        <button onClick={() => void send()} disabled={busy || !body.trim()} aria-label="Send"
          className="size-12 shrink-0 rounded-full bg-primary text-on-primary grid place-items-center disabled:opacity-40 cursor-pointer hover:brightness-110">
          <SendHorizontal className="size-5" />
        </button>
      </div>
    </>
  );
}

/** The 6 reactions in a small bar next to the smiley button. Esc or a tap outside closes it. */
function ReactionPicker({ mine, side, below, onPick, onClose }: { mine?: string; side: 'left' | 'right'; below?: boolean; onPick: (e: string) => void; onClose: () => void }) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    first.current?.focus();
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <>
      <button aria-label="Close reactions" tabIndex={-1} onClick={onClose} className="fixed inset-0 z-30 cursor-default" />
      <div role="menu" aria-label="Reactions"
        className={`absolute ${below ? 'top-full mt-1' : 'bottom-full mb-1'} z-40 flex gap-0.5 rounded-full bg-surface border border-line shadow-xl p-1 ${side === 'right' ? 'right-0' : 'left-0'}`}>
        {REACTIONS.map(([e, label], i) => (
          <button key={e} ref={i === 0 ? first : undefined} role="menuitem" onClick={() => onPick(e)}
            aria-label={mine === e ? `Remove your ${label} reaction` : `React ${label}`} title={label}
            className={`size-11 grid place-items-center rounded-full text-[22px] leading-none cursor-pointer transition hover:bg-surface2 hover:scale-110 ${mine === e ? 'bg-primary-soft ring-2 ring-primary' : ''}`}>
            <span aria-hidden>{e}</span>
          </button>
        ))}
      </div>
    </>
  );
}

/** Reactions under a message: one chip per emoji with its count; yours is outlined and tapping it removes it. */
function ReactionChips({ list, me, name, onToggle }: { list: Reaction[]; me?: string; name: (id: string) => string; onToggle: (e: string) => void }) {
  if (!list.length) return null;
  const groups = REACTIONS.map(([e, label]) => ({ e, label, who: list.filter((r) => r.emoji === e) })).filter((g) => g.who.length);
  return (
    <div className="-mt-1.5 flex flex-wrap gap-1 relative z-10">
      {groups.map((g) => {
        const minePick = g.who.some((r) => r.profile_id === me);
        const people = g.who.map((r) => name(r.profile_id)).join(', ');
        return (
          <button key={g.e} onClick={() => onToggle(g.e)} title={`${g.label}: ${people}`}
            aria-label={`${g.label} by ${people}.${minePick ? ' Tap to remove yours.' : ' Tap to react the same.'}`}
            className={`inline-flex items-center gap-1 min-h-8 px-2 rounded-full border text-[13px] font-semibold bg-surface shadow-sm cursor-pointer hover:bg-surface2 ${minePick ? 'border-primary text-primary' : 'border-line text-muted'}`}>
            <span aria-hidden className="text-[15px] leading-none">{g.e}</span>{g.who.length > 1 && <span>{g.who.length}</span>}
          </button>
        );
      })}
    </div>
  );
}
