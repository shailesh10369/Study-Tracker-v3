import { localDatabase } from './localDatabase';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const rawKey =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ||
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  '';

function looksLikeUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

export const supabaseConfig = {
  url: rawUrl,
  configured: Boolean(rawUrl && rawKey && looksLikeUrl(rawUrl)),
};

/**
 * The browser bundle must contain only the public project URL and publishable
 * (or legacy anon) key. Service-role keys and database passwords are never used.
 */
export const supabase: SupabaseClient | null = supabaseConfig.configured
  ? createClient(rawUrl, rawKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        // EmailLink explicitly handles this path before rendering the router.
        detectSessionInUrl: typeof window === 'undefined' || !/^\/api\/confirm\/?$/.test(window.location.pathname),
        flowType: 'pkce',
      },
      global: {
        headers: { 'x-application-name': 'BankPrep-3' },
      },
    })
  : null;

export function requireSupabase(): SupabaseClient {
  const client = supabase ?? localDatabase;
  if (!client) throw new Error('Study Tracker requires a configured database.');
  return client;
}
