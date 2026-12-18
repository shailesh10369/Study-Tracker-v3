import { build, loadEnv } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';

const mode = 'netlify';
const env = loadEnv(mode, process.cwd());
if (env.VITE_SUPABASE_URL !== 'https://oheejryewkobaftgffla.supabase.co' ||
    !env.VITE_SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_publishable_') ||
    (env.VITE_BASE_PATH && env.VITE_BASE_PATH !== '/')) {
  throw new Error('Check .env.netlify.local for the Study Tracker v3 URL, publishable key and root base path.');
}
await mkdir('dist-cloud', { recursive: true });
await writeFile('dist-cloud/netlify.toml', '[build]\n  publish = "public"\n');
await build({ mode, build: { outDir: 'dist-cloud/public' } });
