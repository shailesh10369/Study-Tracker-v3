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

await build({ mode, build: { outDir: 'dist-cloudflare' } });
// Serve the current app outside the PWA navigation fallback for email links.
await mkdir('dist-cloudflare/api/confirm', { recursive: true });
await copyFile('dist-cloudflare/index.html', 'dist-cloudflare/api/confirm/index.html');
