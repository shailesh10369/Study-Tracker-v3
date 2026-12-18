import { createClient } from 'npm:@supabase/supabase-js@2.120.1';
import { handleDelete } from './handler.ts';

Deno.serve((request: Request) => {
  const url = Deno.env.get('SUPABASE_URL')!;
  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
  const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, options);
  return handleDelete(request, {
    async currentUser(token) {
      const { data, error } = await client.auth.getUser(token);
      return error ? null : data.user;
    },
    async verifyPassword(email, password) {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error && error.status !== 400 && error.status !== 422) throw error;
      return error ? null : data.user;
    },
    async remove(id) {
      // Separate client prevents the password check from overriding admin credentials.
      const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, options);
      const { error } = await admin.auth.admin.deleteUser(id, false);
      return !error;
    },
  });
});
