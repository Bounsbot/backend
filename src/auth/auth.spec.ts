import { AuthMiddleware } from './auth.middlewars';
import { AuthService } from './services/auth.service';
import { adminGuilds } from './utils/guilds';
import { logOut } from './utils/session';

const store = new Map();
const cache: any = { get: async (key) => store.get(key), set: async (key, value) => store.set(key, value) };
const jwt: any = { verify: (token) => ({ access_token: token, token_type: 'Bearer', userId: '1' }) };
const enter = (token: string, caching = cache) => new AuthMiddleware(jwt, caching).use({ headers: { authorization: `Bearer ${token}` } } as any, null, () => { });
const discord = (status: number, body = {}) => (global.fetch = jest.fn(async () => ({ ok: status < 400, status, json: async () => body })) as any);

beforeEach(() => store.clear());

test('session refusée après déconnexion, les autres restent valables', async () => {
  await enter('a');
  await logOut('a', cache);
  await expect(enter('a')).rejects.toMatchObject({ status: 401 });
  await enter('b');
});

test('cache en panne ou muet : la session reste valable', async () => {
  await enter('a', { get: async () => { throw new Error('redis'); } } as any);
  const alive = setInterval(() => { }, 100);
  await enter('a', { get: () => new Promise(() => { }) } as any);
  clearInterval(alive);
});

test('seul un 401 de Discord fait refaire la session', async () => {
  const service = new AuthService(null);
  for (const [status, expected] of [[401, 401], [429, 503], [500, 503]]) {
    discord(status);
    await expect(service.getUser('Bearer x')).rejects.toMatchObject({ status: expected });
    await expect(adminGuilds('Bearer x', '1', cache)).rejects.toMatchObject({ status: expected });
  }
});

test('code de connexion invalide : un seul appel à Discord', async () => {
  const fetch = discord(400);
  await expect(new AuthService(null).getTokens('x')).rejects.toBeDefined();
  expect(fetch).toHaveBeenCalledTimes(1);
});
