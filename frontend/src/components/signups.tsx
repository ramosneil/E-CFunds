// Student sign-ups with a club + COR (migration 52): the check list shown to the club treasurer, SAS and the student,
// and the club treasurer's "Sign-ups" tab (auto-approve switch + waiting students to approve or reject).
// Migrations 55–58: students are approved automatically when the COR matches the SAS student list AND they're on the
// club's member list (SAS's switch and the club's switch on); treasurers too when their org has no treasurer yet.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { Check, FileText, UserCheck, X } from 'lucide-react';
import { supabase, errorText } from '../lib/supabase';
import { openPrivateFile } from '../lib/files';
import { date } from '../lib/format';
import { promptAsk } from '../lib/confirm';
import { toast } from '../lib/toast';
import type { ClubSignup, CorRead, CorStatus, Row, SignupChecks } from '../lib/database.types';
import { Alert, Button, Card, Chip, Empty, Spinner } from './ui';

const term = (n: number | null | undefined) => (n === 1 ? '1st semester' : n === 2 ? '2nd semester' : n === 3 ? 'Summer' : 'semester');

/** One line per check: ✓ green / ✗ red, always with words (never colour alone). */
export function CorChecks({ checks, read, status, compact, club = true }: { checks: SignupChecks | null; read: CorRead | null; status: CorStatus | null; compact?: boolean; club?: boolean }) {
  if (!status || status === 'checking' || !checks) {
    return <p className="text-[13.5px] text-muted">The COR hasn’t been checked yet.</p>;
  }
  if (status === 'unreadable') {
    return <p className="text-[13.5px] text-warn font-semibold">The COR couldn’t be read automatically. Open it and check it by hand.</p>;
  }
  const rows: [boolean, string, string?][] = [
    [checks.id_matches, 'Student ID on the COR matches', read?.student_no ? `COR: ${read.student_no}` : undefined],
    [checks.on_list && checks.free, checks.on_list ? (checks.free ? 'On the SAS student list' : 'This Student ID already has an account') : 'Not on the SAS student list'],
    [checks.name_matches, 'Name matches the list', read?.full_name ? `COR: ${read.full_name}${checks.list_name ? ` · List: ${checks.list_name}` : ''}` : undefined],
    [checks.current_term, `COR is for ${checks.school_year ?? 'this school year'}, ${term(checks.semester)}`,
      read?.school_year ? `COR: ${read.school_year}, ${term(read.semester)}` : undefined],
  ];
  return (
    <ul className={compact ? 'space-y-1' : 'space-y-1.5'}>
      {rows.map(([ok, label, sub]) => (
        <li key={label} className="flex gap-2 text-[13.5px]">
          {ok ? <Check className="size-4 mt-0.5 shrink-0 text-ok" aria-label="Yes" /> : <X className="size-4 mt-0.5 shrink-0 text-bad" aria-label="No" />}
          <span className="min-w-0">
            <span className={ok ? '' : 'font-semibold'}>{label}</span>
            {sub && <span className="block text-[12.5px] text-muted break-words">{sub}</span>}
          </span>
        </li>
      ))}
      {club && (
        <li className="flex gap-2 text-[13.5px]">
          {checks.in_club ? <Check className="size-4 mt-0.5 shrink-0 text-ok" aria-label="Yes" /> : <X className="size-4 mt-0.5 shrink-0 text-bad" aria-label="No" />}
          <span className="min-w-0"><span className={checks.in_club ? '' : 'font-semibold'}>{checks.in_club ? 'In the club’s member list' : 'Not in the club’s member list yet'}</span>
            {!checks.in_club && <span className="block text-[12.5px] text-muted">Approving the account adds them to the club’s list.</span>}</span>
        </li>
      )}
    </ul>
  );
}

/** SAS's switch (migration 55): approve students automatically when the COR matches the student list. */
export function useSignupAuto() {
  return useQuery({
    queryKey: ['report-settings', 'signup-auto'],
    queryFn: async () => {
      const { data, error } = await supabase.from('report_settings').select('auto_approve_signups').maybeSingle();
      if (error) throw error;
      return data?.auto_approve_signups ?? true;
    },
  });
}

/** An on/off switch (keyboard and screen reader friendly). */
export function Toggle({ on, onChange, labelledBy, disabled }: { on: boolean; onChange: (v: boolean) => void; labelledBy: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-labelledby={labelledBy} disabled={disabled} onClick={() => onChange(!on)}
      className={`relative shrink-0 w-[52px] h-[32px] rounded-full transition cursor-pointer disabled:opacity-60 ${on ? 'bg-primary' : 'bg-muted/50'}`}>
      <span className={`absolute top-[3px] size-[26px] rounded-full bg-white shadow transition-all ${on ? 'left-[23px]' : 'left-[3px]'}`} />
    </button>
  );
}

export function corStatusChip(status: CorStatus | null) {
  if (status === 'matched') return <Chip tone="ok">COR matches</Chip>;
  if (status === 'not_matched') return <Chip tone="warn">Doesn’t match</Chip>;
  if (status === 'unreadable') return <Chip tone="warn">COR not readable</Chip>;
  return <Chip>Not checked yet</Chip>;
}

export function useClubSignups(enabled: boolean) {
  return useQuery({
    queryKey: ['club-signups'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('club_signups');
      if (error) throw error;
      return (data ?? []) as ClubSignup[];
    },
  });
}

/** Club treasurer: the auto-approve switch and the students waiting for this club. */
export function ClubSignups({ entity }: { entity: Row<'entities'> }) {
  const qc = useQueryClient();
  const list = useClubSignups(true);
  const [params] = useSearchParams();
  const focus = params.get('user');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  async function setAuto(on: boolean) {
    setSaving(true); setErr('');
    const { error } = await supabase.rpc('set_auto_approve', { p_entity_id: entity.id, p_on: on });
    setSaving(false);
    if (error) setErr(errorText(error));
    else { void qc.invalidateQueries({ queryKey: ['entities'] }); toast({ title: on ? 'Automatic approval is on' : 'Automatic approval is off', body: on ? 'Matching students are approved right away.' : 'You’ll check every student yourself.', tone: 'ok', silent: true }); }
  }

  const sasAuto = useSignupAuto();
  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <h2 id="auto-label" className="font-semibold text-[16px]">Approve matching students automatically</h2>
            <p className="text-[13.5px] text-muted mt-1">
              When a student’s COR matches the SAS student list <b className="text-ink font-semibold">and</b> they’re already in your member list,
              their account is approved right away. Everyone else waits here: approving them adds them to your member list.
              Turn this off to check every student yourself.
            </p>
            {sasAuto.data === false && <p className="text-[13px] text-warn font-semibold mt-1">SAS turned automatic approval off, so every student waits for you or SAS.</p>}
          </div>
          <Toggle on={entity.auto_approve} onChange={setAuto} labelledBy="auto-label" disabled={saving} />
        </div>
        <p className="text-[13px] font-semibold mt-2">{entity.auto_approve ? 'On' : 'Off — you check every student'}</p>
        {err && <div className="mt-3"><Alert>{err}</Alert></div>}
      </Card>
      {list.isLoading ? <Spinner /> : list.error ? <Alert>{errorText(list.error)}</Alert> : !list.data?.length ? (
        <Card><Empty icon={<UserCheck className="size-6" />} title="No students waiting">
          Students who pick {entity.short_name} when they sign up and aren’t approved automatically (for example, not in your member list yet) appear here.
        </Empty></Card>
      ) : (
        list.data.map((s) => <div key={s.id} data-focus={`user-${s.id}`} className={focus === s.id ? 'rounded-[22px] ring-2 ring-primary' : ''}><SignupCard s={s} /></div>)
      )}
    </div>
  );
}

function SignupCard({ s }: { s: ClubSignup }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<'yes' | 'no' | null>(null);
  const [err, setErr] = useState('');
  const onList = !!s.checks?.on_list && !!s.checks?.free;

  async function decide(approve: boolean) {
    let remarks: string | null = null;
    if (!approve) {
      remarks = await promptAsk({
        title: `Reject ${s.full_name || 'this student'}?`, confirm: 'Reject', tone: 'bad',
        body: 'Their account won’t be approved. They’ll see your reason.',
        input: { label: 'Reason', placeholder: 'e.g. Not a member of our club', minLength: 3 },
      });
      if (!remarks) return;
    }
    setBusy(approve ? 'yes' : 'no'); setErr('');
    const { error } = await supabase.rpc('club_review_signup', { p_profile: s.id, p_approve: approve, p_remarks: remarks?.trim() || undefined });
    setBusy(null);
    if (error) { setErr(errorText(error)); return; }
    toast({ title: approve ? 'Account approved' : 'Sign-up rejected', body: s.full_name ?? undefined, tone: 'ok', silent: true });
    void qc.invalidateQueries({ queryKey: ['club-signups'] });
  }

  async function openCor() {
    if (!s.cor_path) return;
    const e = await openPrivateFile(s.cor_path, 'cor');
    if (e) setErr(e);
  }

  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold text-[16px] truncate">{s.full_name || 'No name given'}</p>
          <p className="text-[13.5px] text-muted money">Student ID {s.student_no ?? '—'}</p>
          <p className="text-[13px] text-muted">{s.course ?? '—'} · Year {s.year_level ?? '—'} · Section {s.section ?? '—'} · Signed up {date(s.created_at)}</p>
        </div>
        {corStatusChip(s.cor_status)}
      </div>
      <div className="mt-3 rounded-[14px] bg-surface2 p-3"><CorChecks checks={s.checks} read={s.cor_read} status={s.cor_status} /></div>
      {!onList && <p className="mt-3 text-[13px] text-muted">Only SAS can approve a Student ID that isn’t on the student list (or already has an account). You can still reject.</p>}
      {err && <div className="mt-3"><Alert>{err}</Alert></div>}
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Button variant="ghost" onClick={openCor} disabled={!s.cor_path}><FileText className="size-5" aria-hidden />View COR</Button>
        <Button variant="danger" busy={busy === 'no'} disabled={!!busy} onClick={() => decide(false)}>Reject</Button>
        <Button busy={busy === 'yes'} disabled={!!busy || !onList} onClick={() => decide(true)}>Approve</Button>
      </div>
    </Card>
  );
}
