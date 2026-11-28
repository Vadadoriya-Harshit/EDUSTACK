import { useState } from 'react';
import { LuMail, LuLock, LuUser, LuArrowLeft, LuEye, LuEyeOff } from 'react-icons/lu';
import { Link, useNavigate, useSearchParams } from '../lib/router';
import { api } from '../lib/api';
import { useAuth, useToast } from '../lib/contexts';
import { AiMark, Button, DateInput, Field, Input, cx } from '../components/ui';
import { homeFor, Logo, ThemeMenu, ThemeToggle } from '../components/layout';

function AuthFrame({ title, subtitle, children, footer, wide = false }) {
  return (
    <div className="auth">
      <aside className="auth-art">
        <Logo />
        <div>
          <h1 style={{ color: '#fff', fontSize: '2.4rem' }}>Your AI-powered classroom.</h1>
          <p style={{ opacity: .9, maxWidth: 420, fontSize: '1.05rem' }}>Live classes, a tutor that cites your course material, smart quizzes and certificates anyone can verify.</p>
          <div className="glass" style={{ borderRadius: 18, padding: 16, maxWidth: 380, background: 'rgba(255,255,255,.14)', color: '#fff', borderColor: 'rgba(255,255,255,.25)' }}>
            <div className="row gap-sm"><AiMark /> <b>EduStack AI Tutor</b></div>
            <p className="small" style={{ margin: '6px 0 0', opacity: .92 }}>“Explain recursion like I’m new to programming.” — answered in seconds, with sources from your lesson.</p>
          </div>
        </div>
        <span className="small" style={{ opacity: .8 }}>© {new Date().getFullYear()} EduStack</span>
      </aside>
      <div className="auth-form">
        <div className={cx('auth-box', wide && 'wide')}>
          <div className="auth-mobile-logo"><Logo /></div>
          <div className="row between" style={{ marginBottom: 10 }}><Link to="/" className="row gap-sm small muted"><LuArrowLeft /> Home</Link><div className="row gap-sm"><ThemeMenu /><ThemeToggle /></div></div>
          <h2>{title}</h2><p className="muted">{subtitle}</p>
          {children}
          <div className="small muted" style={{ textAlign: 'center', marginTop: 12 }}>{footer}</div>
        </div>
      </div>
    </div>
  );
}

function PasswordInput({ value, onChange, id, autoComplete, error }) {
  const [show, setShow] = useState(false);
  return (
    <div style={{ position: 'relative' }}>
      <Input id={id} type={show ? 'text' : 'password'} value={value} onChange={onChange} autoComplete={autoComplete} error={error} required style={{ paddingRight: 44 }} />
      <button type="button" className="icon-btn" aria-label={show ? 'Hide password' : 'Show password'} style={{ position: 'absolute', right: 4, top: 4 }} onClick={() => setShow((s) => !s)}>{show ? <LuEyeOff /> : <LuEye />}</button>
    </div>
  );
}

function strength(p) {
  let s = 0;
  if (p.length >= 8) s += 1; if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s += 1; if (/\d/.test(p)) s += 1; if (/[^A-Za-z0-9]/.test(p) || p.length >= 14) s += 1;
  return s;
}
const Meter = ({ value }) => (
  <div className="row gap-sm" aria-label={`Password strength ${value} of 4`}>{[0, 1, 2, 3].map((i) => <i key={i} style={{ flex: 1, height: 5, borderRadius: 4, background: i < value ? ['#ef4444', '#f59e0b', '#10b981', '#06b6d4'][value - 1] : 'var(--surface-2)' }} />)}</div>
);

export function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const next = useSearchParams().get('next');
  const toast = useToast();
  const [f, setF] = useState({ email: '', password: '' });
  const [code, setCode] = useState('');
  const [need2fa, setNeed2fa] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const u = await login(f.email.trim(), f.password, need2fa ? code : undefined);
      if (u.requires2fa) { setNeed2fa(true); toast.info('Enter the code from your authenticator app'); return; }
      toast.success(`Welcome back, ${u.firstName}!`); nav(next && next.startsWith('/') ? next : homeFor(u.role), { replace: true });
    } catch (err) { toast.error(err); if (need2fa) setCode(''); } finally { setBusy(false); }
  };
  return (
    <AuthFrame title="Welcome back" subtitle="Sign in to continue learning." footer={<>New here? <Link to="/register">Create an account</Link></>}>
      <form onSubmit={submit} noValidate>
        {!need2fa ? (<>
          <Field label="Email" htmlFor="email"><Input id="email" type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required placeholder="you@example.com" /></Field>
          <Field label="Password" htmlFor="pw"><PasswordInput id="pw" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
          <div className="row end mb"><Link to="/forgot" className="small">Forgot password?</Link></div>
        </>) : (
          <Field label="Authenticator code" htmlFor="tfa"><Input id="tfa" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="······" style={{ textAlign: 'center', fontSize: '1.6rem', letterSpacing: '.5em', fontWeight: 700 }} /><span className="tiny faint">Open Google Authenticator, Authy or a similar app and enter the 6-digit code for EduStack.</span></Field>
        )}
        <Button block loading={busy} type="submit" size="lg" icon={LuLock} disabled={need2fa && code.length !== 6}>{need2fa ? 'Verify & sign in' : 'Sign in'}</Button>
        {need2fa && <Button block variant="ghost" type="button" className="mt" onClick={() => { setNeed2fa(false); setCode(''); }}>Back</Button>}
      </form>
    </AuthFrame>
  );
}

export function Register() {
  const { verifyOtp } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [otp, setOtp] = useState('');
  const [f, setF] = useState({ userType: 'student', firstName: '', lastName: '', username: '', email: '', dob: '', password: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { const r = await api.post('/auth/register', { ...f, email: f.email.trim() }); toast.success(r.emailSent === false ? 'Account created. Check the server console for the code (email not configured).' : 'Verification code sent to your email'); setStep(2); }
    catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  const verify = async (e) => {
    e.preventDefault(); setBusy(true);
    try { const u = await verifyOtp(f.email.trim(), otp); toast.success('Account verified. Welcome to EduStack!'); nav(homeFor(u.role), { replace: true }); }
    catch (err) { toast.error(err); } finally { setBusy(false); }
  };

  if (step === 2) {
    return (
      <AuthFrame title="Verify your email" subtitle={`We sent a 6-digit code to ${f.email}.`} footer={<button className="btn btn-ghost btn-sm" onClick={() => api.post('/auth/resend-otp', { email: f.email }).then(() => toast.success('New code sent')).catch(toast.error)}>Resend code</button>}>
        <form onSubmit={verify}>
          <Field label="Verification code" htmlFor="otp"><Input id="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} style={{ textAlign: 'center', fontSize: '1.6rem', letterSpacing: '.5em', fontWeight: 700 }} placeholder="······" required /></Field>
          <Button block size="lg" type="submit" loading={busy} disabled={otp.length !== 6}>Verify & continue</Button>
        </form>
      </AuthFrame>
    );
  }
  return (
    <AuthFrame wide title="Create your account" subtitle="Free to start. No credit card required." footer={<>Already registered? <Link to="/login">Sign in</Link></>}>
      <form onSubmit={submit}>
        <div className="seg" role="group" aria-label="Account type">
          {[['student', 'I want to learn'], ['instructor', 'I want to teach']].map(([v, l]) => <button type="button" key={v} aria-pressed={f.userType === v} onClick={() => setF({ ...f, userType: v })}>{l}</button>)}
        </div>
        <div className="auth-g2">
          <Field label="First name" htmlFor="fn"><Input id="fn" value={f.firstName} onChange={set('firstName')} required autoComplete="given-name" /></Field>
          <Field label="Last name" htmlFor="ln"><Input id="ln" value={f.lastName} onChange={set('lastName')} required autoComplete="family-name" /></Field>
        </div>
        <div className="auth-g2">
          <Field label="Username" htmlFor="un"><Input id="un" value={f.username} onChange={set('username')} required minLength={3} maxLength={30} pattern="[A-Za-z0-9]+" title="Letters and numbers only" autoComplete="username" /></Field>
          <Field label="Date of birth" htmlFor="dob"><DateInput id="dob" value={f.dob} onChange={set('dob')} required max={new Date().toISOString().slice(0, 10)} /></Field>
        </div>
        <Field label="Email" htmlFor="em"><Input id="em" type="email" value={f.email} onChange={set('email')} required autoComplete="email" /></Field>
        <Field label="Password" htmlFor="pw2"><PasswordInput id="pw2" value={f.password} onChange={set('password')} autoComplete="new-password" /><Meter value={strength(f.password)} /><span className="tiny faint">8+ chars with at least one letter and one number.</span></Field>
        <Button block type="submit" loading={busy} icon={LuUser} style={{ marginTop: 4 }}>Create account</Button>
      </form>
    </AuthFrame>
  );
}

export function Forgot() {
  const nav = useNavigate();
  const toast = useToast();
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ email: '', otp: '', password: '' });
  const send = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await api.post('/auth/forgot', { email: f.email.trim() }); toast.info('If that email is registered, a code is on its way.'); setStep(2); }
    catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  const reset = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await api.post('/auth/reset-password', { email: f.email.trim(), otp: f.otp, password: f.password }); toast.success('Password updated. Please sign in.'); nav('/login'); }
    catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  return (
    <AuthFrame title="Reset your password" subtitle={step === 1 ? 'Enter your email and we will send a code.' : `Enter the code sent to ${f.email} and choose a new password.`} footer={<Link to="/login">Back to sign in</Link>}>
      {step === 1 ? (
        <form onSubmit={send}><Field label="Email" htmlFor="fe"><Input id="fe" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></Field><Button block size="lg" loading={busy} type="submit" icon={LuMail}>Send code</Button></form>
      ) : (
        <form onSubmit={reset}>
          <Field label="Code" htmlFor="fo"><Input id="fo" inputMode="numeric" maxLength={6} value={f.otp} onChange={(e) => setF({ ...f, otp: e.target.value.replace(/\D/g, '') })} required style={{ letterSpacing: '.4em', textAlign: 'center', fontWeight: 700 }} /></Field>
          <Field label="New password" htmlFor="fp"><PasswordInput id="fp" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="new-password" /><Meter value={strength(f.password)} /></Field>
          <Button block size="lg" loading={busy} type="submit">Update password</Button>
        </form>
      )}
    </AuthFrame>
  );
}
