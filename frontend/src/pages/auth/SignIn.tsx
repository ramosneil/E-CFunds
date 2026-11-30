import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { MailCheck } from 'lucide-react';
import { supabase, errorText, resetEmailClient } from '../../lib/supabase';
import { Alert, Button, Field, Input } from '../../components/ui';
import { AuthLayout, Divider, GoogleButton } from './AuthLayout';
import { isNative, webOrigin } from '../../lib/native';
import { NATIVE_AUTH_ERROR, nativeGoogleSignIn } from '../../lib/nativeAuth';
import { AndroidAppLink } from '../../components/AndroidAppLink';
import { IphoneAppHint } from '../../components/IphoneInstall';
import { PasswordInput, PasswordStrength } from '../../components/PasswordInput';
import { TermsCheckbox, TermsNote } from '../../components/Terms';
import { meetsRules } from '../../lib/password';
import { toast } from '../../lib/toast';

const redirect = () => webOrigin() + '/';
const googleError = (m: string) => /provider is not enabled/i.test(m)
  ? 'Google sign-in is not switched on yet. Use email and password for now.' : m;

/** Browser: normal Google redirect. Android app: Google opens in the phone's browser and returns via an app link. */
export async function googleSignIn(setErr: (s: string) => void) {
  if (isNative) { const m = await nativeGoogleSignIn(); if (m) setErr(googleError(m)); return; }
  const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirect() } });
  if (error) setErr(googleError(errorText(error)));
}

/** Shows errors that come back from the Android Google sign-in round-trip. */
function useNativeAuthErrors(setErr: (s: string) => void) {
  useEffect(() => {
    if (!isNative) return;
    const on = (e: Event) => setErr(googleError(String((e as CustomEvent).detail)));
    window.addEventListener(NATIVE_AUTH_ERROR, on);
    return () => window.removeEventListener(NATIVE_AUTH_ERROR, on);
  }, [setErr]);
}

export function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useNativeAuthErrors(setErr);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr('');
    const id = email.trim();
    if (!id.includes('@')) {
      // Student ID: the server function finds the student's email privately and returns a session.
      const { data, error } = await supabase.functions.invoke<{ access_token: string; refresh_token: string }>('student-login', {
        body: { student_no: id, password },
      });
      if (error || !data) {
        let msg = 'Sign-in is unavailable right now. Try again soon.';
        const ctx = (error as { context?: Response } | null)?.context;
        if (ctx && typeof ctx.json === 'function') { try { msg = (await ctx.json()).error ?? msg; } catch { /* keep default */ } }
        setBusy(false); setErr(msg); return;
      }
      const s = await supabase.auth.setSession(data);
      setBusy(false);
      if (s.error) setErr(errorText(s.error));
      return;
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email: id, password });
    setBusy(false);
    if (!error && (data as { weakPassword?: unknown } | null)?.weakPassword) {
      toast({ title: 'Please update your password', body: 'It is weaker than the new rule. Change it in My account.', tone: 'warn', href: '/account', sticky: true, silent: true });
    }
    if (error) setErr(/email not confirmed/i.test(error.message)
      ? 'Please confirm your email first. Check your inbox for the link we sent.'
      : /invalid login/i.test(error.message) ? 'Wrong email or password.' : errorText(error));
  }

  return (
    <AuthLayout tab="login" title="Welcome back" sub="Use your email, or your Student ID once SAS has approved you.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email or Student ID">
          <Input autoComplete="username" autoCapitalize="none" spellCheck={false} required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password"><PasswordInput autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {err && <Alert>{err}</Alert>}
        <Button type="submit" busy={busy} className="w-full h-[54px]">Sign in</Button>
        <TermsNote action="signing in" />
      </form>
      <div className="mt-5 flex justify-between text-[14px]">
        <Link to="/forgot" className="text-primary font-semibold">Forgot password?</Link>
        <Link to="/register" className="text-primary font-semibold">Create an account</Link>
      </div>
      <Divider label="or" />
      <GoogleButton label="Sign in with Google" onClick={() => googleSignIn(setErr)} />
      <p className="text-[12.5px] text-muted text-center mt-2">Optional, if you signed up with your Google account.</p>
      <AndroidAppLink />
      <IphoneAppHint />
    </AuthLayout>
  );
}

export function Register() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sent, setSent] = useState(false);
  const [agree, setAgree] = useState(false);
  useNativeAuthErrors(setErr);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!meetsRules(password)) { setErr('Choose a stronger password: it needs every item in the checklist.'); return; }
    if (!agree) { setErr('Please agree to the Terms and Privacy Notice to create an account.'); return; }
    setBusy(true); setErr('');
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(), password,
      options: { data: { full_name: name.trim(), terms_accepted: true }, emailRedirectTo: redirect() },
    });
    setBusy(false);
    if (error) { setErr(errorText(error)); return; }
    if (!data.session) setSent(true); // email confirmation is on: wait for the link
  }

  if (sent) return (
    <AuthLayout title="Check your email" sub={<>We sent a confirmation link to <b className="text-ink">{email}</b>.</>}>
      <div className="rounded-[20px] bg-primary-soft text-primary p-5 flex gap-3">
        <MailCheck className="size-6 shrink-0" aria-hidden />
        <p className="text-[14px]">Open the link on this device. You'll come back here signed in, then tell SAS which org or club you belong to.</p>
      </div>
      <Link to="/login" className="block text-center mt-6 text-primary font-semibold">Back to sign in</Link>
    </AuthLayout>
  );

  return (
    <AuthLayout tab="register" title="Create your account" sub="For students and treasurers. Your COR is checked against the SAS student list.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Full name"><Input autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Email"><Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <div>
          <Field label="Password"><PasswordInput autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <PasswordStrength value={password} />
        </div>
        <TermsCheckbox checked={agree} onChange={setAgree} />
        {err && <Alert>{err}</Alert>}
        <Button type="submit" busy={busy} disabled={!agree || !meetsRules(password)} className="w-full h-[54px]">Create account</Button>
      </form>
      <Divider label="or" />
      <GoogleButton label="Sign up with Google" onClick={() => googleSignIn(setErr)} />
      <p className="text-[12.5px] text-muted text-center mt-2">Optional. With Google you'll agree to the Terms on the next screen.</p>
      <p className="mt-5 text-center text-[14px] text-muted">Already have one? <Link to="/login" className="text-primary font-semibold">Sign in</Link></p>
    </AuthLayout>
  );
}

export function Forgot() {
  // Password reset by code (Neil, 2026-11-15): the email holds a 6-digit code (template docs/email-templates/
  // reset-password.html, {{ .Token }}). The code is typed here — no link to open, works in the app and on the web.
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [wait, setWait] = useState(0);                     // seconds before "Send a new code" works again
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function send() {
    setBusy(true); setErr('');
    const { error } = await resetEmailClient().auth.resetPasswordForEmail(email.trim(), { redirectTo: webOrigin() + '/reset' });
    setBusy(false);
    if (error) {
      setErr(/rate limit|too many|seconds/i.test(error.message) ? 'Too many codes asked for. Wait a few minutes, then try again.' : errorText(error));
      return false;
    }
    setStep('code'); setCode(''); setWait(60);
    return true;
  }
  async function submitEmail(e: FormEvent) { e.preventDefault(); await send(); }
  async function submitCode(e: FormEvent) {
    e.preventDefault();
    const token = code.replace(/\D/g, '');
    if (token.length < 6) { setErr('Type the code from the email (6 digits).'); return; }
    setBusy(true); setErr('');
    // After the code checks out you are signed in; App.tsx then opens "Set a new password" (/reset).
    try { sessionStorage.setItem('ecfunds:recovery', '1'); } catch { /* fine */ }
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: 'recovery' });
    setBusy(false);
    if (error) {
      try { sessionStorage.removeItem('ecfunds:recovery'); } catch { /* fine */ }
      setErr(/expired|invalid/i.test(error.message) ? 'That code is wrong or has expired. Check the newest email, or send a new code.' : errorText(error));
    }
  }

  return (
    <AuthLayout title="Reset your password" sub={step === 'email' ? 'We’ll email you a 6-digit code.' : <>We sent a code to <b className="text-ink">{email.trim()}</b>.</>}>
      {step === 'email' ? (
        <form onSubmit={submitEmail} className="space-y-4">
          <Field label="Email"><Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          {err && <Alert>{err}</Alert>}
          <Button type="submit" busy={busy} className="w-full h-[54px]">Send code</Button>
        </form>
      ) : (
        <form onSubmit={submitCode} className="space-y-4">
          <Field label="Code from the email" hint="Check spam/promotions too. The newest email’s code is the one that works.">
            <Input autoComplete="one-time-code" inputMode="numeric" maxLength={10} required value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))} placeholder="123456"
              className="money text-[26px] tracking-[0.3em] h-14 font-semibold text-center" />
          </Field>
          {err && <Alert>{err}</Alert>}
          <Button type="submit" busy={busy} className="w-full h-[54px]">Continue</Button>
          <div className="flex justify-between text-[14px]">
            <button type="button" onClick={() => { setStep('email'); setErr(''); }} className="min-h-11 text-primary font-semibold cursor-pointer">Change email</button>
            <button type="button" disabled={wait > 0 || busy} onClick={() => void send()}
              className="min-h-11 text-primary font-semibold cursor-pointer disabled:text-muted disabled:cursor-default">
              {wait > 0 ? `Send a new code (${wait}s)` : 'Send a new code'}
            </button>
          </div>
        </form>
      )}
      <Link to="/login" className="block text-center mt-6 text-primary font-semibold">Back to sign in</Link>
    </AuthLayout>
  );
}

export function ResetPassword() {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  // 'checking' → 'ready' (signed in by the email link, or already signed in) | 'bad' (expired/used/opened elsewhere).
  const [link, setLink] = useState<'checking' | 'ready' | 'bad'>('checking');
  const [linkErr, setLinkErr] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      const h = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const q = new URLSearchParams(window.location.search);
      const clean = () => window.history.replaceState(null, '', window.location.pathname);
      const fail = h.get('error_description') ?? q.get('error_description');
      if (fail) { clean(); if (alive) { setLinkErr(fail.replace(/\+/g, ' ')); setLink('bad'); } return; }
      const access = h.get('access_token'), refresh = h.get('refresh_token');
      if (access && refresh) {
        const { error } = await supabase.auth.setSession({ access_token: access, refresh_token: refresh });
        clean();
        if (!alive) return;
        if (error) { setLinkErr(errorText(error)); setLink('bad'); } else setLink('ready');
        return;
      }
      // Older emails (PKCE ?code=…) work only where the reset was asked; the client handles those itself.
      for (let i = 0; i < 10; i++) {
        const { data } = await supabase.auth.getSession();
        if (data.session) { if (alive) setLink('ready'); return; }
        await new Promise((r) => setTimeout(r, 300));
      }
      if (alive) setLink('bad');
    })();
    return () => { alive = false; };
  }, []);

  if (link !== 'ready' && !done) {
    return (
      <AuthLayout title="Set a new password">
        {link === 'checking' ? <p className="text-muted">Checking your reset link…</p> : <>
          <Alert>{linkErr && !/missing/i.test(linkErr) ? `${linkErr}. ` : ''}This reset link has expired, was already used, or was opened somewhere it can’t be used. Ask for a new one — the new link works in any browser.</Alert>
          <Link to="/forgot" className="block text-center mt-6 text-primary font-semibold">Send a new reset link</Link>
        </>}
      </AuthLayout>
    );
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!meetsRules(password)) { setErr('Choose a stronger password: it needs every item in the checklist.'); return; }
    setBusy(true); setErr('');
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setErr(errorText(error)); else setDone(true);
  }
  return (
    <AuthLayout title="Set a new password">
      {done ? <><Alert tone="ok">Password changed.</Alert><Link to="/" className="block text-center mt-6 text-primary font-semibold">Continue</Link></> : (
        <form onSubmit={submit} className="space-y-4">
          <div>
            <Field label="New password"><PasswordInput autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
            <PasswordStrength value={password} />
          </div>
          {err && <Alert>{err}</Alert>}
          <Button type="submit" busy={busy} disabled={!meetsRules(password)} className="w-full h-[54px]">Save password</Button>
        </form>
      )}
    </AuthLayout>
  );
}
