import { useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  MailCheck,
  UserRound,
} from 'lucide-react';
import { AuthPageShell } from '@/components/auth/AuthVisual';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/useAuth';
import { toAppError } from '@/lib/errors';
import { cn } from '@/lib/utils';

type AuthMode = 'signin' | 'signup' | 'forgot';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function PasswordInput({
  id,
  label,
  value,
  onChange,
  placeholder,
  autoComplete,
  error,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoComplete: string;
  error?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="block" htmlFor={id}>
      <span className="label">{label}</span>
      <span className="relative block">
        <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          minLength={8}
          className={cn('field pl-9 pr-10', error && 'border-danger/50')}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          title={visible ? 'Hide password' : 'Show password'}
          className="focus-ring absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-faint transition-colors hover:bg-surface-3 hover:text-ink"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </span>
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-[11px] text-danger">
          {error}
        </p>
      ) : null}
    </label>
  );
}

export default function Login() {
  const location = useLocation();
  const initialNotice = (location.state as { notice?: string } | null)?.notice ?? null;
  const { signIn, signUp, resendConfirmation, requestPasswordReset } = useAuth();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(initialNotice);
  const [busy, setBusy] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const [pending, setPending] = useState(false);
  const [cooldown, setCooldown] = useState(false);
  const resend = async () => {
    const issue = validateEmail();
    if (issue) return setFieldErrors({ email: issue });
    setNotice(null);
    setError(null);
    setFieldErrors({});
    setBusy(true);
    try {
      await resendConfirmation(email);
      setNotice('If confirmation is pending, check your inbox for a new link. Already confirmed? Sign in or choose Forgot password.');
      setCooldown(true);
      window.setTimeout(() => setCooldown(false), 60000);
    } catch (err) {
      setError(toAppError(err).userMessage);
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (next: AuthMode) => {
    setPending(false);
    setMode(next);
    setNotice(null);
    setError(null);
    setFieldErrors({});
    setPassword('');
    setConfirmPassword('');
    setResetSent(false);
  };

  const validateEmail = (): string | null => {
    if (!email.trim()) return 'Enter your email address.';
    if (!EMAIL_RE.test(email.trim())) return 'Enter a valid email address, for example name@example.com.';
    return null;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const errors: Record<string, string> = {};
    const emailError = validateEmail();
    if (emailError) errors.email = emailError;

    if (mode === 'signin') {
      if (!password) errors.password = 'Enter your password.';
    } else if (mode === 'signup') {
      if (displayName.trim().length > 60) errors.displayName = 'Keep your name under 60 characters.';
      if (password.length < 8) errors.password = 'Use at least 8 characters for your password.';
      if (password.length > 72) errors.password = 'Use 72 characters or fewer.';
      if (!confirmPassword) errors.confirmPassword = 'Enter your password again.';
      else if (confirmPassword !== password) errors.confirmPassword = 'The two passwords do not match.';
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setBusy(true);
    try {
      if (mode === 'forgot') {
        await requestPasswordReset(email);
        setResetSent(true);
      } else if (mode === 'signin') {
        await signIn(email, password);
        // AuthProvider updates the session. The route guard then opens the app.
      } else {
        const result = await signUp(email, password, displayName);
        if (result.needsEmailConfirmation) {
          setPending(true);
          setMode('signin');
          setPassword('');
          setConfirmPassword('');
          setNotice(
            `For a new account, check ${email.trim().toLowerCase()} for a confirmation link. Already registered? Sign in or choose Forgot password to reset it.`,
          );
        }
      }
    } catch (err) {
      const problem = toAppError(err);
      if (problem.code === 'email_not_confirmed') setPending(true);
      if (problem.code === 'user_already_exists' || problem.code === 'email_exists') {
        switchMode('signin');
        setError('This email is already registered. Sign in or choose Forgot password to reset it.');
      } else setError(problem.userMessage);
    } finally {
      setBusy(false);
    }
  };

  const title =
    mode === 'signin' ? 'Welcome back' : mode === 'signup' ? 'Create your account' : 'Reset your password';
  const subtitle =
    mode === 'signin'
      ? "Sign in to open today's plan and keep your preparation moving."
      : mode === 'signup'
        ? 'Your timetable, subjects and topic lists are created for you after sign-up.'
        : 'Enter your account email and we will send a secure password reset link.';

  return (
    <AuthPageShell>
      <div className="mb-5">
        <h2 className="text-[21px] font-semibold tracking-[-0.03em] text-ink">{title}</h2>
        <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{subtitle}</p>
      </div>

      {notice ? (
        <div
          role="status"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-success/25 bg-success/[0.07] px-3 py-2.5 text-[12px] leading-relaxed text-muted"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
          <span>{notice}</span>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/[0.07] px-3 py-2.5 text-[12px] leading-relaxed text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {mode === 'forgot' && resetSent ? (
        <div className="space-y-4">
          <div className="flex flex-col items-center rounded-2xl border border-line bg-surface-2/35 px-4 py-6 text-center">
            <span className="grid h-11 w-11 place-items-center rounded-2xl border border-accent/25 bg-accent/10 text-accent">
              <MailCheck className="h-5 w-5" />
            </span>
            <p className="mt-3 text-[13.5px] font-semibold text-ink">Check your email</p>
            <p className="mt-1.5 max-w-xs text-[12px] leading-relaxed text-muted">
              If an account exists for <span className="font-medium text-ink">{email.trim().toLowerCase()}</span>,
              a password reset link is on its way. The link expires after a short time.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Button variant="secondary" onClick={() => setResetSent(false)}>
              Use a different email
            </Button>
            <Button variant="ghost" onClick={() => switchMode('signin')}>
              <ArrowLeft className="h-4 w-4" /> Back to sign in
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3.5" noValidate>
          {mode === 'signup' ? (
            <label className="block" htmlFor="display-name">
              <span className="label">Your name (optional)</span>
              <span className="relative block">
                <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
                <input
                  id="display-name"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  placeholder="e.g. Aarav"
                  autoComplete="name"
                  maxLength={60}
                  className={cn('field pl-9', fieldErrors.displayName && 'border-danger/50')}
                />
              </span>
              {fieldErrors.displayName ? (
                <p className="mt-1 text-[11px] text-danger">{fieldErrors.displayName}</p>
              ) : null}
            </label>
          ) : null}

          <label className="block" htmlFor="email">
            <span className="label">Email address</span>
            <span className="relative block">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
              <input
                id="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@example.com"
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                className={cn('field pl-9', fieldErrors.email && 'border-danger/50')}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? 'email-error' : undefined}
              />
            </span>
            {fieldErrors.email ? (
              <p id="email-error" className="mt-1 text-[11px] text-danger">
                {fieldErrors.email}
              </p>
            ) : null}
          </label>

          {mode !== 'forgot' ? (
            <>
              <PasswordInput
                id="password"
                label="Password"
                value={password}
                onChange={setPassword}
                placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                error={fieldErrors.password}
              />
              {mode === 'signin' ? (
                <div className="-mt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="focus-ring rounded text-[11.5px] font-medium text-accent hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
              ) : null}
              {mode === 'signup' ? (
                <PasswordInput
                  id="confirm-password"
                  label="Confirm password"
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  placeholder="Type your password again"
                  autoComplete="new-password"
                  error={fieldErrors.confirmPassword}
                />
              ) : null}
            </>
          ) : null}

          <Button type="submit" className="mt-1 w-full" size="lg" loading={busy}>
            {!busy ? (
              mode === 'signin' ? (
                <ArrowRight className="h-4 w-4" />
              ) : mode === 'signup' ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <Mail className="h-4 w-4" />
              )
            ) : null}
            {mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
          </Button>

          {mode === 'signup' ? (
            <p className="text-[11px] leading-relaxed text-faint">
              Use an email you can access so you can recover your account if you forget your password.
            </p>
          ) : null}

          <div className="pt-1 text-center text-[12px] text-muted">
            {mode === 'signin' ? (
              <>
                New to Study Tracker?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="focus-ring rounded font-semibold text-accent hover:underline"
                >
                  Create an account
                </button>
              </>
            ) : mode === 'signup' ? (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="focus-ring rounded font-semibold text-accent hover:underline"
                >
                  Sign in
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="focus-ring inline-flex items-center gap-1.5 rounded font-semibold text-accent hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
              </button>
            )}
          </div>
        </form>
      )}

      <div className="mt-5 border-t border-line/70 pt-4 text-[10.5px] leading-relaxed text-faint">
        {mode === 'forgot' ? 'Open the newest link in this browser. Check spam if it hasn’t arrived.' : !pending ? 'Already registered? Sign in with your original email or use Forgot password.' : (
          <>Missing the email?{' '}
            <button type="button" disabled={busy || cooldown} onClick={resend}
              className="focus-ring font-semibold text-accent hover:underline disabled:opacity-60">
              {cooldown ? 'Wait a minute before resending' : 'Resend confirmation'}
            </button>
          </>
        )}
      </div>
    </AuthPageShell>
  );
}
