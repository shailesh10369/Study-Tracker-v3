// Never accept a deletion target from the client. Authenticate the bearer and
// verify the current password against the email returned by Supabase Auth.
type Identity = { id: string; email?: string; is_anonymous?: boolean };
type Dependencies = {
  currentUser: (token: string) => Promise<Identity | null>;
  verifyPassword: (email: string, password: string) => Promise<Identity | null>;
  remove: (id: string) => Promise<boolean>;
};

export async function handleDelete(request: Request, auth: Dependencies): Promise<Response> {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-application-name',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store',
  };
  const reply = (status: number, code: string) => Response.json({ code }, { status, headers });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply(405, 'method');
  const bearer = request.headers.get('Authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!bearer) return reply(401, 'sign_in');
  if (!request.headers.get('content-type')?.startsWith('application/json')) return reply(415, 'invalid');
  try {
    const user = await auth.currentUser(bearer);
    if (!user?.email || user.is_anonymous) return reply(401, 'sign_in');
    const input = await request.json().catch(() => null);
    if (input?.confirmation !== 'DELETE' || input.email !== user.email ||
        typeof input.password !== 'string' || !input.password || input.password.length > 1024 ||
        Object.keys(input).some(k => !['confirmation', 'email', 'password'].includes(k))) {
      return reply(400, 'confirmation_required');
    }
    const verified = await auth.verifyPassword(user.email, input.password);
    if (!verified || verified.id !== user.id) return reply(403, 'password');
    // The hard delete cascades to profiles, study_records and their dependents.
    if (!await auth.remove(user.id)) return reply(500, 'delete_failed');
    return reply(200, 'deleted');
  } catch {
    return reply(503, 'unavailable');
  }
}
