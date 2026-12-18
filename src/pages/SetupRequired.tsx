import { useState } from 'react';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Terminal,
  TriangleAlert,
} from 'lucide-react';
import { Brand } from '@/components/layout/Brand';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/useToast';

const ENV_TEMPLATE = `# .env.local in the project root
VITE_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY`;

export default function SetupRequired() {
  const { toast } = useToast();
  const hasUrl = Boolean((import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim());
  const hasKey = Boolean(
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ||
      (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim(),
  );
  const [copied, setCopied] = useState(false);

  const copyTemplate = async () => {
    try {
      await navigator.clipboard.writeText(ENV_TEMPLATE);
      setCopied(true);
      toast({
        variant: 'success',
        title: 'Template copied',
        description: 'Paste it into .env.local and fill in your values.',
      });
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      toast({
        variant: 'warning',
        title: 'Clipboard is not available',
        description: 'Select and copy the template manually.',
      });
    }
  };

  return (
    <div className="relative min-h-dvh w-full">
      <div className="fixed right-4 top-4 z-30">
        <ThemeToggle />
      </div>
      <div className="mx-auto w-full max-w-4xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
        <Brand />

        <div className="mt-8 overflow-hidden rounded-3xl border border-line bg-surface shadow-card">
          <div className="relative border-b border-line px-5 py-6 sm:px-8 sm:py-8">
            <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-accent/[0.13] blur-3xl" />
            <div className="relative flex flex-wrap items-center gap-2">
              <Badge variant="warning">
                <TriangleAlert className="h-3 w-3" /> Local mode
              </Badge>
              <Badge variant="default">Saved on this device</Badge>
            </div>
            <h1 className="relative mt-3 text-[26px] font-semibold leading-tight tracking-[-0.035em] text-ink sm:text-[32px]">
              Connect Study Tracker to Supabase
            </h1>
            <p className="relative mt-2.5 max-w-2xl text-[13px] leading-relaxed text-muted">
              You can already use the{' '}
              <a href="#/" className="text-accent underline">
                local tracker
              </a>
              . Export a backup before switching to cloud mode. Your local profile stays in this browser. Only
              drills and starred formulas can transfer into a different account.
            </p>

            <div className="relative mt-4 grid gap-2 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-2/45 px-3 py-2">
                <span className="truncate font-mono text-[11px] text-muted">VITE_SUPABASE_URL</span>
                <Badge variant={hasUrl ? 'success' : 'danger'}>{hasUrl ? 'Found' : 'Missing'}</Badge>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-2/45 px-3 py-2">
                <span className="truncate font-mono text-[11px] text-muted">VITE_SUPABASE_PUBLISHABLE_KEY</span>
                <Badge variant={hasKey ? 'success' : 'danger'}>{hasKey ? 'Found' : 'Missing'}</Badge>
              </div>
            </div>
            {hasUrl && hasKey ? (
              <p className="relative mt-2 text-[11.5px] leading-relaxed text-warning">
                Both names were found, but the URL is not valid. It must be the full project URL starting with
                https:// (for example https://abcdefghijklmnop.supabase.co).
              </p>
            ) : null}
          </div>

          <div className="space-y-5 px-5 py-6 sm:px-8 sm:py-7">
            {/* Step 1 */}
            <section className="flex gap-3.5">
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-accent/25 bg-accent/10 font-mono text-[11px] font-semibold text-accent">
                1
              </span>
              <div className="min-w-0">
                <h2 className="text-[14px] font-semibold text-ink">Create a free Supabase project</h2>
                <p className="mt-1 text-[12px] leading-relaxed text-muted">
                  Sign in at supabase.com and create a project. The free tier is enough for personal use. No paid
                  service or credit card is needed.
                </p>
                <a
                  href="https://supabase.com/dashboard"
                  target="_blank"
                  rel="noreferrer noopener"
                  className="focus-ring mt-2 inline-flex items-center gap-1 rounded text-[12px] font-medium text-accent hover:underline"
                >
                  Open Supabase dashboard <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </section>

            {/* Step 2 */}
            <section className="flex gap-3.5">
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-accent/25 bg-accent/10 font-mono text-[11px] font-semibold text-accent">
                2
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="flex items-center gap-2 text-[14px] font-semibold text-ink">
                  <Database className="h-4 w-4 text-info" /> Apply the release migrations
                </h2>
                <p className="mt-1 text-[12px] leading-relaxed text-muted">
                  In your project, open <span className="font-medium text-ink">SQL Editor</span> →{' '}
                  <span className="font-medium text-ink">New query</span>. Run the files in{' '}
                  <code>supabase/migrations</code> in order. If your database already has the 2.0 schema, apply
                  0002, 0003 and the study weeks migration. For 3.0, apply just the study weeks migration. Confirm you have a backup before modifying a hosted project.
                </p>
                <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
                  You do not need to seed data by hand. On your first sign-in, the app creates your six subjects,
                  topic lists, weekday timetable and weekend timetable automatically. Keep the baseline for new
                  projects only.
                </p>
              </div>
            </section>

            {/* Step 3 */}
            <section className="flex gap-3.5">
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-accent/25 bg-accent/10 font-mono text-[11px] font-semibold text-accent">
                3
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="flex items-center gap-2 text-[14px] font-semibold text-ink">
                  <KeyRound className="h-4 w-4 text-warning" /> Add your project URL and publishable key
                </h2>
                <p className="mt-1 text-[12px] leading-relaxed text-muted">
                  In Supabase, open <span className="font-medium text-ink">Project Settings → API</span>. Copy the{' '}
                  <span className="font-medium text-ink">Project URL</span> and the{' '}
                  <span className="font-medium text-ink">publishable key</span> (it starts with{' '}
                  <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-ink">
                    sb_publishable_
                  </code>
                  ; a legacy anon key also works). Create a file named{' '}
                  <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-ink">
                    .env.local
                  </code>{' '}
                  in the project root:
                </p>
                <div className="mt-2.5 overflow-hidden rounded-xl border border-line bg-surface-2/50">
                  <div className="flex items-center justify-between gap-2 border-b border-line/70 px-3 py-1.5">
                    <span className="text-[10.5px] font-medium uppercase tracking-[0.1em] text-faint">
                      .env.local
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyTemplate()}
                      className="focus-ring inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-muted transition-colors hover:bg-surface-3 hover:text-ink"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? 'Copied' : 'Copy template'}
                    </button>
                  </div>
                  <pre className="overflow-x-auto px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-ink">
                    {ENV_TEMPLATE}
                  </pre>
                </div>
                <p className="mt-2 text-[12px] leading-relaxed text-muted">
                  Then restart the local server with{' '}
                  <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-ink">
                    npm run dev
                  </code>
                  , or rebuild and redeploy for GitHub Pages. Vite reads these values at build time, so a plain
                  page reload alone cannot pick up a new file.
                </p>
              </div>
            </section>

            {/* Step 4 */}
            <section className="flex gap-3.5">
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-accent/25 bg-accent/10 font-mono text-[11px] font-semibold text-accent">
                4
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="flex items-center gap-2 text-[14px] font-semibold text-ink">
                  <Terminal className="h-4 w-4 text-success" /> GitHub Pages and login redirects
                </h2>
                <ul className="mt-1.5 space-y-1.5 text-[12px] leading-relaxed text-muted">
                  <li className="flex gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                    <span>
                      Add repository secrets{' '}
                      <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-ink">
                        VITE_SUPABASE_URL
                      </code>{' '}
                      and{' '}
                      <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-ink">
                        VITE_SUPABASE_PUBLISHABLE_KEY
                      </code>{' '}
                      in GitHub under Settings → Secrets and variables → Actions. The included workflow deploys the{' '}
                      <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-ink">
                        dist
                      </code>{' '}
                      folder to Pages on every push to main.
                    </span>
                  </li>
                  <li className="flex gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                    <span>
                      In Supabase open{' '}
                      <span className="font-medium text-ink">Authentication → URL Configuration</span>. Set the
                      Site URL to your deployed address, and add it (including{' '}
                      <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[10.5px] text-ink">
                        /#/reset-password
                      </code>{' '}
                      or a wildcard path) to Redirect URLs. This lets confirmation and password reset emails return
                      to the app.
                    </span>
                  </li>
                  <li className="flex gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                    <span>
                      For local development, add{' '}
                      <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-ink">
                        http://localhost:3000
                      </code>{' '}
                      to Redirect URLs too.
                    </span>
                  </li>
                </ul>
              </div>
            </section>

            <div className="flex flex-col gap-3 rounded-2xl border border-warning/25 bg-warning/[0.05] p-4 sm:flex-row sm:items-start">
              <ShieldCheck className="h-5 w-5 shrink-0 text-warning" />
              <div className="min-w-0 text-[11.5px] leading-relaxed text-muted">
                <p className="font-semibold text-ink">Use only the public browser key</p>
                <p className="mt-0.5">
                  Put only the project URL and publishable key (or legacy anon key) in the frontend. Never put a{' '}
                  <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[10.5px] text-ink">
                    service_role
                  </code>{' '}
                  key or database password in{' '}
                  <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[10.5px] text-ink">
                    .env.local
                  </code>
                  , GitHub secrets or any{' '}
                  <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[10.5px] text-ink">VITE_</code>{' '}
                  variable, because those values are included in the public website bundle. Row-level security in
                  the schema protects each account.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-line/70 pt-5">
              <Button onClick={() => window.location.reload()}>
                <RefreshCw className="h-4 w-4" /> Reload after adding .env.local
              </Button>
              <a
                href="https://supabase.com/docs/guides/getting-started/quickstarts/reactjs"
                target="_blank"
                rel="noreferrer noopener"
                className="focus-ring inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink"
              >
                Supabase setup guide <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <span className="ml-auto text-[10.5px] text-faint">
                Project files: supabase/migrations · .env.example · README.md
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
