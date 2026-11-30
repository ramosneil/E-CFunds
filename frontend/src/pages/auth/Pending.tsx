import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock, FileText, GraduationCap, ShieldX, Upload, Wallet } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { SECTIONS, YEARS } from '../../lib/roster';

/** The course list (BSIT, BEED, BSBA OM, BSBA FM — SAS keeps it). */
function useCourseList() {
  return useQuery({
    queryKey: ['courses'],
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('courses').select('code, name').order('sort');
      if (error) throw error;
      return data;
    },
  });
}
import { useEntities } from '../../lib/data';
import { supabase, errorText } from '../../lib/supabase';
import { Alert, Button, Field, Input, Select } from '../../components/ui';
import { TermsCheckbox } from '../../components/Terms';
import { AuthLayout } from './AuthLayout';
import { uploadCor } from '../../lib/files';
import { CorChecks } from '../../components/signups';

/** Runs the automatic COR check (Edge Function cor-check, migration 52). Returns an error message or null. */
async function runCorCheck(): Promise<string | null> {
  const { data, error } = await supabase.functions.invoke<{ approved?: boolean; error?: string }>('cor-check', { body: {} });
  if (error) {
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) return String(j.error); } catch { /* fall through */ }
    return 'The automatic check didn’t run. Your club treasurer or SAS can still approve you.';
  }
  return data?.error ?? null;
}

export function Pending() {
  const { profile, signOut, refreshProfile, session } = useAuth();
  const entities = useEntities();
  const [editing, setEditing] = useState(false);

  if (!profile) return null;

  if (profile.status === 'rejected' || profile.status === 'disabled') {
    return (
      <AuthLayout title={profile.status === 'rejected' ? 'Account not approved' : 'Account turned off'}>
        <div className="rounded-[20px] bg-bad-soft text-bad p-5 flex gap-3">
          <ShieldX className="size-6 shrink-0" aria-hidden />
          <div className="text-[14px]">
            <p>{profile.status === 'rejected' ? 'This account was not approved.' : 'SAS turned off this account.'}</p>
            {profile.review_remarks && <p className="mt-1">Reason: <b>{profile.review_remarks}</b></p>}
            <p className="mt-1">Visit the Office of Student Affairs if you think this is a mistake.</p>
          </div>
        </div>
        <Button variant="ghost" className="w-full mt-6" onClick={signOut}>Sign out</Button>
      </AuthLayout>
    );
  }

  const asked = profile.requested_role;
  const org = entities.data?.find((e) => e.id === profile.requested_entity_id);
  if (!asked || editing) {
    return <RequestForm initial={profile} onDone={() => { setEditing(false); refreshProfile(); }}
      onCancel={asked ? () => setEditing(false) : undefined} />;
  }

  const club = entities.data?.find((e) => e.id === profile.requested_club_id);
  const student = asked === 'student';
  return (
    <AuthLayout title="Waiting for approval" sub={<>Signed in as <b className="text-white lg:text-ink">{session?.user.email}</b></>}>
      <div className="rounded-[20px] bg-warn-soft text-warn p-5 flex gap-3">
        <Clock className="size-6 shrink-0" aria-hidden />
        <p className="text-[14px]">{student
          ? `When your COR matches the SAS student list and you’re on your club’s member list, your account is approved right away. Otherwise your club treasurer${club ? ` (${club.short_name})` : ''} or the Office of Student Affairs checks it. This page updates once you’re approved.`
          : 'When your COR matches the SAS student list and your org or club has no treasurer yet, your account is approved right away. Otherwise the Office of Student Affairs checks it. This page updates once you’re approved.'}</p>
      </div>
      <CorStatusBox onChecked={refreshProfile} />
      <dl className="mt-5 rounded-[20px] border border-line divide-y divide-line text-[14px]">
        <Row k="Name" v={profile.full_name || '—'} />
        <Row k="You asked to be" v={asked === 'treasurer' ? 'Treasurer' : 'Student'} />
        {asked === 'treasurer' && <Row k="Organization / club" v={org?.name ?? '—'} />}
        {student && <Row k="Club" v={club?.name ?? '—'} />}
        <Row k="Student ID" v={profile.requested_student_no ?? '—'} />
        <Row k="Course, year and section" v={profile.requested_year_level ? `${profile.requested_course ?? '—'} · Year ${profile.requested_year_level} · Section ${profile.requested_section ?? '—'}` : '—'} />
      </dl>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Button variant="ghost" onClick={() => setEditing(true)}>Change details</Button>
        <Button variant="soft" onClick={refreshProfile}>Check again</Button>
      </div>
      <button onClick={signOut} className="block mx-auto mt-6 text-primary font-semibold cursor-pointer">Sign out</button>
    </AuthLayout>
  );
}

/** The student's COR check: still checking (run it now), or what didn't match (migration 52). */
function CorStatusBox({ onChecked }: { onChecked: () => void }) {
  const { profile } = useAuth();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!profile) return null;
  async function check() {
    setBusy(true); setErr('');
    const e = await runCorCheck();
    setBusy(false);
    if (e) setErr(e);
    onChecked();
  }
  const st = profile.cor_status;
  const treasurer = profile.requested_role === 'treasurer';
  const who = treasurer ? 'SAS' : 'your club treasurer or SAS';
  if (!profile.cor_path) return null;   // asked before treasurers uploaded a COR (migration 55)
  return (
    <div className="mt-5 rounded-[20px] border border-line p-4">
      <p className="font-semibold text-[15px] flex items-center gap-2"><FileText className="size-5 text-muted" aria-hidden />Your COR</p>
      {st === 'checking' || !st ? <>
        <p className="text-[13.5px] text-muted mt-1">Your COR hasn’t been checked yet.</p>
        <Button variant="soft" className="w-full mt-3" busy={busy} onClick={check}>Check my COR now</Button>
      </> : st === 'matched' ? (
        <p className="text-[13.5px] mt-1 flex gap-2"><CheckCircle2 className="size-5 text-ok shrink-0" aria-hidden />
          {treasurer ? 'Everything matches. Automatic approval is off or your org or club already has a treasurer, so SAS will check your account soon.'
            : 'Your COR matches the SAS student list. You’re not on your club’s member list yet (or automatic approval is off), so your club treasurer or SAS will approve you soon.'}</p>
      ) : <>
        <p className="text-[13.5px] mt-1">{st === 'unreadable'
          ? `We couldn’t read your COR automatically, so ${who} will check it.`
          : `Some details didn’t match, so ${who} will check your COR.`} You can also fix your details or upload a clearer COR.</p>
        {st === 'not_matched' && <div className="mt-3 rounded-[14px] bg-surface2 p-3"><CorChecks checks={profile.cor_result} read={profile.cor_read} status={st} compact club={!treasurer} /></div>}
      </>}
      {err && <div className="mt-3"><Alert tone="warn">{err}</Alert></div>}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-muted">{k}</dt><dd className="font-semibold text-right">{v}</dd></div>;
}

function RequestForm({ initial, onDone, onCancel }: {
  initial: { requested_role: string | null; requested_entity_id: number | null; requested_student_no: string | null; full_name: string | null;
    requested_year_level?: number | null; requested_section?: string | null; requested_course?: string | null;
    requested_club_id?: number | null; cor_path?: string | null };
  onDone: () => void; onCancel?: () => void;
}) {
  const entities = useEntities();
  const [role, setRole] = useState<'student' | 'treasurer'>(initial.requested_role === 'treasurer' ? 'treasurer' : 'student');
  const [entityId, setEntityId] = useState(initial.requested_entity_id ? String(initial.requested_entity_id) : '');
  const [studentNo, setStudentNo] = useState(initial.requested_student_no ?? '');
  const [name, setName] = useState(initial.full_name ?? '');
  const [year, setYear] = useState(initial.requested_year_level ? String(initial.requested_year_level) : '');
  const [section, setSection] = useState(initial.requested_section ?? '');
  const [course, setCourse] = useState(initial.requested_course ?? '');
  const courses = useCourseList();
  const [clubId, setClubId] = useState(initial.requested_club_id ? String(initial.requested_club_id) : '');
  const [cor, setCor] = useState<File | null>(null);   // a new COR; otherwise the one already uploaded is kept
  const [busy, setBusy] = useState<'' | 'upload' | 'check' | 'send'>('');
  const [err, setErr] = useState('');
  const { signOut, profile } = useAuth();
  const needsTerms = !profile?.terms_accepted_at;   // Google sign-ups accept here; email sign-ups already did
  const [agree, setAgree] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (needsTerms && !agree) { setErr('Please agree to the Terms and Privacy Notice.'); return; }
    if (!course || !year || !section) { setErr('Choose your course, year level and section.'); return; }
    const student = role === 'student';
    if (student && !clubId) { setErr('Choose your club.'); return; }
    if (!cor && !initial.cor_path) { setErr('Upload your COR (Certificate of Registration).'); return; }   // treasurers too (migration 55)
    if (cor && cor.size > 5 * 1024 * 1024) { setErr('Your COR file is bigger than 5 MB. Take a smaller photo or use a PDF.'); return; }
    setErr('');
    if (needsTerms) {
      setBusy('send');
      const t = await supabase.rpc('accept_terms');
      if (t.error) { setBusy(''); setErr(errorText(t.error)); return; }
    }
    let corPath = initial.cor_path ?? undefined;
    if (cor && profile) {
      setBusy('upload');
      try { corPath = await uploadCor(profile.id, cor); } catch (e) { setBusy(''); setErr(errorText(e)); return; }
    }
    setBusy('send');
    const { error } = await supabase.rpc('set_my_request', {
      p_role: role,
      p_entity_id: role === 'treasurer' ? Number(entityId) || undefined : undefined,
      p_student_no: studentNo.trim(),   // treasurers are students too (Neil, 2026-11-26)
      p_full_name: name.trim() || undefined,
      p_course: course, p_year_level: Number(year), p_section: section,   // required for both (Neil, 2026-11-26)
      p_club_id: student ? Number(clubId) : undefined, p_cor_path: corPath,   // migrations 52/55
    });
    if (error) { setBusy(''); setErr(errorText(error)); return; }
    setBusy('check'); await runCorCheck();   // the waiting page shows the result (or "Check my COR now")
    setBusy('');
    onDone();
  }

  // Orgs/clubs that already have an approved treasurer aren't offered (the server refuses them too, migration 48).
  const taken = useQuery({
    queryKey: ['entities-with-treasurer'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('entities_with_treasurer');
      if (error) throw error;
      return new Set((data ?? []).map(Number));
    },
  });
  const active = (entities.data ?? []).filter((e) => e.is_active && !taken.data?.has(e.id));
  const orgs = active.filter((e) => e.category === 'organization'), clubs = active.filter((e) => e.category === 'club');
  const allClubs = (entities.data ?? []).filter((e) => e.is_active && e.category === 'club');
  return (
    <AuthLayout title="Tell us who you are"
      sub="Your COR is checked against the SAS student list (and, for students, your club’s member list).">
      <form onSubmit={submit} className="space-y-5">
        <fieldset>
          <legend className="text-[13px] font-semibold text-muted mb-2">I am a…</legend>
          <div className="grid grid-cols-2 gap-3">
            {([['student', 'Student', GraduationCap, 'See my dues and club reports'], ['treasurer', 'Treasurer', Wallet, "Manage my org's funds"]] as const).map(([v, label, Icon, sub]) => (
              <label key={v} className={`rounded-[16px] border p-4 cursor-pointer transition ${role === v ? 'border-primary bg-primary-soft' : 'border-line bg-surface hover:bg-surface2'}`}>
                <input type="radio" name="role" value={v} checked={role === v} onChange={() => setRole(v)} className="sr-only" />
                <Icon className={`size-6 ${role === v ? 'text-primary' : 'text-muted'}`} aria-hidden />
                <span className="block font-semibold mt-2">{label}</span>
                <span className="block text-[13px] text-muted mt-0.5">{sub}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Full name"><Input required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>
        {role === 'treasurer' && (
          <Field label="Organization or club" hint="Orgs and clubs that already have a treasurer aren't listed. If yours changed treasurer, ask SAS.">
            <Select required value={entityId} onChange={(e) => setEntityId(e.target.value)} disabled={taken.isLoading}>
              <option value="">{taken.isLoading ? 'Loading…' : orgs.length + clubs.length ? 'Choose one' : 'Every org and club already has a treasurer'}</option>
              {orgs.length > 0 && <optgroup label="Organizations">{orgs.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</optgroup>}
              {clubs.length > 0 && <optgroup label="Clubs">{clubs.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</optgroup>}
            </Select>
          </Field>
        )}
        <Field label="Student ID" hint={role === 'treasurer' ? 'Treasurers are students too. It must be on the student list SAS keeps.' : 'Exactly as it is written on your COR.'}>
          <Input required value={studentNo} onChange={(e) => setStudentNo(e.target.value)} placeholder="e.g. 24-1-03178" className="money" autoCapitalize="characters" />
        </Field>
        <Field label="Course">
          <Select required value={course} onChange={(e) => setCourse(e.target.value)}>
            <option value="">Choose your course</option>
            {courses.data?.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Year level">
            <Select required value={year} onChange={(e) => setYear(e.target.value)}>
              <option value="">Choose</option>
              {YEARS.map((y) => <option key={y} value={y}>{y === '1' ? '1st' : y === '2' ? '2nd' : y === '3' ? '3rd' : '4th'} year</option>)}
            </Select>
          </Field>
          <Field label="Section">
            <Select required value={section} onChange={(e) => setSection(e.target.value)}>
              <option value="">Choose</option>
              {SECTIONS.map((x) => <option key={x} value={x}>Section {x}</option>)}
            </Select>
          </Field>
        </div>
        {role === 'student' && <>
          <Field label="Your club" hint="Every student joins one club. If you’re already on its member list, you’re approved right away; otherwise its treasurer checks you.">
            <Select required value={clubId} onChange={(e) => setClubId(e.target.value)} disabled={entities.isLoading}>
              <option value="">{entities.isLoading ? 'Loading…' : 'Choose your club'}</option>
              {allClubs.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </Select>
          </Field>
        </>}
        <>
          <Field label="COR (Certificate of Registration)" hint={`A clear photo or PDF of this semester’s COR, up to 5 MB. Only SAS${role === 'student' ? ' and your club treasurer' : ''} can see it.`}>
            <label className="flex items-center gap-3 rounded-[14px] border border-dashed border-line bg-surface2 px-4 min-h-[56px] py-3 cursor-pointer hover:border-primary focus-within:border-primary">
              <Upload className="size-5 text-muted shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 text-[14px] truncate">
                {cor ? cor.name : initial.cor_path ? 'COR uploaded · tap to replace' : 'Choose a photo or PDF'}
              </span>
              <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,application/pdf" className="sr-only"
                onChange={(e) => setCor(e.target.files?.[0] ?? null)} />
            </label>
          </Field>
          <p className="text-[12.5px] text-muted -mt-2">Your COR is read automatically by Google Gemini to check your name, Student ID and semester. See the Privacy Notice.</p>
        </>
        {needsTerms && <TermsCheckbox checked={agree} onChange={setAgree} />}
        {err && <Alert>{err}</Alert>}
        <Button type="submit" busy={!!busy} disabled={needsTerms && !agree} className="w-full h-[54px]">
          {busy === 'upload' ? 'Uploading your COR…' : busy === 'check' ? 'Checking your COR…' : 'Send'}
        </Button>
        {onCancel ? <Button type="button" variant="ghost" className="w-full" onClick={onCancel}>Cancel</Button>
          : <button type="button" onClick={signOut} className="block mx-auto text-primary font-semibold cursor-pointer">Sign out</button>}
      </form>
    </AuthLayout>
  );
}
