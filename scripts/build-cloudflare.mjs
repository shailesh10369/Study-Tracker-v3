import { copyFile, mkdir } from 'node:fs/promises';
import { build, loadEnv } from 'vite';

const mode = 'cloudflare';
const env = loadEnv(mode, process.cwd());
if (
  !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(env.VITE_SUPABASE_URL ?? '') ||
  !env.VITE_SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_publishable_') ||
  (env.VITE_BASE_PATH && env.VITE_BASE_PATH !== '/')
) {
  throw new Error('Check .env.cloudflare.local for a Supabase URL, publishable key and root base path.');
}

// This build requires Supabase (validated above). Omit the local-only Postgres
// worker before Vite emits its WASM/data into the PWA's offline precache.
await build({
  mode,
  plugins: [
    {
      name: 'study-tracker-cloud-only',
      enforce: 'pre',
      load(id) {
        if (id.endsWith('/src/lib/localDatabase.ts')) return 'export const localDatabase = null;';
      },
    },
  ],
  build: { outDir: 'dist-cloudflare' },
});
// Serve the current app outside the PWA navigation fallback for email links.
await mkdir('dist-cloudflare/api/confirm', { recursive: true });
await copyFile('dist-cloudflare/index.html', 'dist-cloudflare/api/confirm/index.html');
