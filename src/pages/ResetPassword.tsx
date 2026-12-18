import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, LockKeyhole } from 'lucide-react';
import { AuthPageShell } from '@/components/auth/AuthVisual';
import { buttonVariants } from '@/components/ui/buttonVariants';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/useToast';
import { useAuth } from '@/features/auth/useAuth';
import { toAppError } from '@/lib/errors';
import { cn } from '@/lib/utils';

export default function ResetPassword() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, loading, updatePassword } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Use at least 8 characters for your new password.');
      return;
    }
    if (password.length > 72) {
      setError('Use 72 characters or fewer.');
      return;
    }
    if (confirm !== password) {
      setError('The two passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await updatePassword(password);
      toast({
        variant: 'success',
        title: 'Password updated',
        description: 'You are signed in with your new password.',
      });
      navigate('/', { replace: true });
    } catch (err) {
      setError(toAppError(err).userMessage);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthPageShell>
      <div className="mb-5">
        <h2 className="text-[21px] font-semibold tracking-[-0.03em] text-ink">Set a new password</h2>
        <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
          Choose a password you have not used for this account before.
        </p>
      </div>

      {loading ? (
        <div className="space-y-3" aria-label="Checking your reset link">
          <Skeleton className="h-16 rounded-xl" />
          <Skeleton className="h-10 rounded-lg" />
          <Skeleton className="h-10 rounded-lg" />
          <Skeleton className="h-11 rounded-xl" />
        </div>
      ) : !user ? (
        <div className="space-y-4">
          <div className="flex flex-col items-center rounded-2xl border border-warning/25 bg-warning/[0.06] px-4 py-6 text-center">
            <span className="grid h-11 w-11 place-items-center rounded-2xl border border-warning/25 bg-warning/10 text-warning">
              <KeyRound className="h-5 w-5" />
            </span>
            <p className="mt-3 text-[13.5px] font-semibold text-ink">This reset link cannot be used</p>
            <p className="mt-1.5 max-w-xs text-[12px] leading-relaxed text-muted">
              The link may have expired, or it was already used. Open the newest reset email, or request a fresh
              link from the sign-in page.
            </p>
          </div>
          <Link to="/login" className={cn(buttonVariants({ variant: 'secondary' }), 'w-full')}>
            <ArrowLeft className="h-4 w-4" /> Back to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3.5" noValidate>
          <div className="flex items-start gap-2.5 rounded-xl border border-line bg-surface-2/40 px-3 py-2.5 text-[12px] leading-relaxed text-muted">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
            <span>
              Reset link accepted for <span className="font-medium text-ink">{user.email}</span>. Set your new
              password below.
            </span>
          </div>

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/[0.07] px-3 py-2.5 text-[12px] leading-relaxed text-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <label className="block" htmlFor="new-password">
            <span className="label">New password</span>
            <span className="relative block">
              <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
              <input
                id="new-password"
                type={visible ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 8 characters"
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                className="field pl-9 pr-10"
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
          </label>

          <label className="block" htmlFor="confirm-new-password">
            <span className="label">Confirm new password</span>
            <span className="relative block">
              <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
              <input
                id="confirm-new-password"
                type={visible ? 'text' : 'password'}
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                placeholder="Type your new password again"
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                className="field pl-9"
              />
            </span>
          </label>

          <Button type="submit" className="mt-1 w-full" size="lg" loading={busy}>
            {!busy ? <CheckCircle2 className="h-4 w-4" /> : null} Update password and continue
          </Button>
          <p className="text-[11px] leading-relaxed text-faint">
            After the update you will be taken to your dashboard on this device. Other devices stay signed in until
            they sign out.
          </p>
        </form>
      )}
    </AuthPageShell>
  );
}
