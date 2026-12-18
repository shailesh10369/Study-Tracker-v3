import { describe, it, expect, vi } from 'vitest';
import { handleDelete } from '../../../supabase/functions/delete-account/handler';

const user = { id: 'fixture-user', email: 'test@example.invalid' };
const input = { confirmation: 'DELETE', password: 'fake-test-value', email: user.email };
function setup() {
  const auth = {
    currentUser: vi.fn(async (token: string) => token === 'session' ? user : null),
    verifyPassword: vi.fn(async (_email: string, password: string) => password === input.password ? user : null),
    remove: vi.fn(async () => true),
  };
  const send = (body: object, token = 'session') => handleDelete(new Request('https://example.invalid/', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }), auth);
  return { auth, send };
}
describe('delete-account', () => {
  it('rejects missing confirmation, another account, bad session and bad password', async () => {
    const { auth, send } = setup();
    expect((await send(input, 'expired')).status).toBe(401);
    expect((await send({...input, confirmation: ''})).status).toBe(400);
    expect((await send({...input, userId: 'other'})).status).toBe(400);
    expect((await send({...input, email: 'someone@example.invalid'})).status).toBe(400);
    expect((await send({...input, password: 'wrong'})).status).toBe(403);
    auth.verifyPassword.mockResolvedValueOnce({...user, id:'other'});
    expect((await send(input)).status).toBe(403);
    expect(auth.remove).not.toHaveBeenCalled();
  });
  it('only deletes the authenticated owner, and propagates failure', async () => {
    const { auth, send } = setup();
    auth.remove.mockResolvedValueOnce(false);
    expect((await send(input)).status).toBe(500);
    expect(await (await send(input)).json()).toEqual({code:'deleted'});
    expect(auth.remove).toHaveBeenCalledWith(user.id);
  });
});
