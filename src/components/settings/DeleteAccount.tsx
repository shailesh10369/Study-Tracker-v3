import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ShieldAlert, Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/useToast';
import { requireSupabase } from '@/lib/supabase';
import { purgeOfflineAccount } from '@/lib/offline';
import { purgeAccountEntries } from '@/features/records/store';

function clearPreferences(id: string) {
  for (const key of Object.keys(localStorage)) {
    if ((key.startsWith('bp.') || key.startsWith('bankprep.')) && key.split('.').includes(id)) {
      localStorage.removeItem(key);
    }
  }
  sessionStorage.removeItem('bankprep.timerTask.' + id);
}

export function DeleteAccount({ email, userId, queued }: { email: string; userId: string; queued: number }) {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const ready = confirmation === 'DELETE' && password.length > 0;

  function changeOpen(next: boolean) {
    if (running.current) return;
    setOpen(next);
    setError('');
    setConfirmation('');
    setPassword('');
  }

  async function remove() {
    if (!ready || running.current) return;
    if (!navigator.onLine) return setError('Connect to the internet to delete your account.');
    running.current = true;
    setBusy(true);
    setError('');
    const client = requireSupabase();
    try {
      const { data: { session } } = await client.auth.getSession();
      if (!session || session.user.id !== userId || session.user.email !== email) {
        setError('Your session has changed. Sign in again before deleting your account.');
        return;
      }
      const result = await client.functions.invoke('delete-account', {
        headers: { Authorization: 'Bearer ' + session.access_token },
        body: { confirmation, email, password },
      });
      if (result.error || result.data?.code !== 'deleted') {
        const status = result.error?.context?.status;
        setError(status === 403 ? 'Incorrect password. Check it and try again.'
          : status === 401 ? 'Your session has expired. Sign in again.'
          : 'Deletion could not be confirmed. Check your connection and sign in again before retrying.');
        return;
      }

      // Never clear local data when confirmation or server deletion fails.
      await queryClient.cancelQueries();
      const cleanup = await Promise.allSettled([
        client.auth.signOut({ scope: 'local' }).then(({ error }) => { if (error) throw error; }),
        purgeOfflineAccount(userId),
        purgeAccountEntries(userId),
      ]);
      let incomplete = cleanup.some(r => r.status === 'rejected');
      try { clearPreferences(userId); } catch { incomplete = true; }
      queryClient.clear();
      setOpen(false);
      toast({
        variant: incomplete ? 'warning' : 'success',
        title: 'Account deleted',
        description: incomplete ? 'Clear site data in this browser to remove any remaining offline copies.' : 'Your login and saved study data were removed.',
      });
    } catch {
      setError('Deletion could not be confirmed. Check your connection before trying again.');
    } finally {
      setPassword('');
      running.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-danger/25 bg-danger/[0.045] p-4">
      <div className="min-w-0 flex-1 basis-64">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
          <ShieldAlert className="h-4 w-4 text-danger" /> Delete account
        </h3>
        <p className="mt-1.5 text-xs leading-relaxed text-muted">
          Permanently remove your login and study data. To keep a copy, export it first from Backup &amp; data.
        </p>
      </div>
      <Button variant="danger" onClick={() => changeOpen(true)}>
        <Trash2 className="h-4 w-4" /> Delete account
      </Button>
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogContent hideClose={busy} className="!max-w-md">
          <DialogHeader>
            <DialogTitle>Delete your account permanently?</DialogTitle>
            <DialogDescription>
              This removes <strong className="break-all text-ink">{email}</strong> and its timetables, tasks,
              notes, tests, game history and progress. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <p className="rounded-xl border border-danger/20 bg-danger/5 p-3 text-xs leading-relaxed text-muted">
            {queued > 0 && <strong className="block text-danger">{queued} unsynced changes will be lost.</strong>}
            Offline data for this account will be cleared in this browser. Backups you downloaded and offline copies on other devices may remain.
          </p>
          <label className="grid gap-1.5 text-sm font-medium">
            Current password
            <input className="field" type="password" autoComplete="current-password" value={password}
              onChange={e => setPassword(e.target.value)} disabled={busy} />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Type DELETE to confirm
            <input className="field" autoComplete="off" spellCheck={false} value={confirmation}
              onChange={e => setConfirmation(e.target.value)} disabled={busy} />
          </label>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" disabled={busy} onClick={() => changeOpen(false)}>Cancel</Button>
            <Button variant="danger" disabled={!ready} loading={busy} onClick={remove}>
              Delete permanently
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
