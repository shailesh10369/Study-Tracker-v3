import { useEffect, useRef, useState, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Brand } from '@/components/layout/Brand';

// The one-time value travels only in the fragment. Remove it before routing,
// rendering or exchanging it. The callback path bypasses older offline shells.
function takeLink() {
  if (!/^\/api\/confirm\/?$/.test(window.location.pathname)) return null;
  const params = new URLSearchParams(window.location.hash.slice(1));
  const access_token = params.get('access_token');
  const refresh_token = params.get('refresh_token');
  const match = /^#(signup|recovery)\/([a-zA-Z0-9_-]{32,256})$/.exec(window.location.hash);
  window.history.replaceState(null, '', '/');
  // The built-in sender uses an implicit session for server-requested resets.
  if (params.get('type') === 'recovery' && access_token && refresh_token && !params.has('error')) {
    return { type: 'recovery', session: { access_token, refresh_token } } as const;
  }
  if (!match) return { type: 'invalid' } as const;
  return { type: match[1] === 'recovery' ? 'recovery' : 'signup', hash: match[2] } as const;
}

let link = takeLink();
type Step = 'checking' | 'switch' | 'failed' | 'offline' | 'ready';

export function EmailLink({ children }: { children: ReactNode }) {
  const [step, setStep] = useState<Step>(link ? 'checking' : 'ready');
  const started = useRef(false);

  async function verify(allowSwitch: boolean) {
    if (!link || link.type === 'invalid' || !supabase) return setStep('failed');
    setStep('checking');
    try {
      const current = await supabase.auth.getSession();
      if (current.data.session && !allowSwitch) return setStep('switch');
      const { data, error } = link.session
        ? await supabase.auth.setSession(link.session)
        : await supabase.auth.verifyOtp({ type: link.type, token_hash: link.hash });
      if (error || !data.session) {
        setStep(!navigator.onLine || error?.name === 'AuthRetryableFetchError' ? 'offline' : 'failed');
        return;
      }
      window.history.replaceState(null, '', link.type === 'recovery' ? '/#/reset-password' : '/#/');
      link = null;
      setStep('ready');
    } catch {
      setStep('offline');
    }
  }

  useEffect(() => {
    // Strict Mode replays effects. A one-time link must be redeemed only once.
    if (started.current || !link) return;
    started.current = true;
    void verify(false);
  }, []);

  if (step === 'ready') return children;
  return (
    <main className="grid min-h-dvh place-items-center p-5">
      <section className="w-full max-w-sm space-y-4 rounded-2xl border border-line bg-surface p-6 text-ink shadow-card" role="status">
        <Brand />
        {step === 'checking' && <p>Checking your email link…</p>}
        {step === 'switch' && <>
          <p>You're already signed in. Continue only if you requested this email. This will open the account linked to it.</p>
          <Button onClick={() => void verify(true)}>Continue with email link</Button>
        </>}
        {step === 'offline' && <>
          <p>We couldn't reach Study Tracker. Check your connection and try again.</p>
          <Button onClick={() => void verify(false)}>Try again</Button>
        </>}
        {step === 'failed' && <p>This link is invalid, expired or already used. Open the newest email or request another link from the sign-in page.</p>}
        {step !== 'checking' && <a href="/" className="block text-sm font-semibold text-accent hover:underline">Back to Study Tracker</a>}
      </section>
    </main>
  );
}
