import { createHash } from 'crypto';
import { GuildConfigurationSchema } from '../guild/schemas/guildConfiguration.schema';
import { badLists, describeSettings, guide } from './guide';
import { McpController } from './mcp.controller';
import { McpService, limiter } from './mcp.service';
import { TOOLS } from './tools';

const [OWNER, OPEN, OTHER] = ['1', '2', '3'].map(n => n.repeat(18)), KEY = `bb_${'a'.repeat(43)}`;
const hash = createHash('sha256').update(KEY).digest('hex');

const make = ({ admin = true, answer = (action: string): any => ({ result: { action } }), ...more }: any = {}) => {
  const access: any = { _id: OWNER, key: hash, enabled: true, until: null, guilds: [OPEN], ...more }, store = new Map(), asked: any[] = [], written: any[] = [];
  const query = (value) => ({ lean: () => ({ exec: async () => value }), exec: async () => value });
  const events: any = { askGuild: async (guildId, event, [data]) => { if (event == 'HAS_GUILD_PERM') return admin; asked.push([event, guildId, data.action, data.data]); return answer(data.action); } };
  const guilds: any = {
    note: () => { }, readChanges: (body) => ({ changes: body, set: { 'xpConfig.multiplicator': 2 } }), getConfig: async () => ({ toObject: () => ({ xpConfig: { multiplicator: 1 } }) }),
    updateConfiguration: async (...args) => { written.push(args); return { success: true }; }, askBot: async (...args) => { written.push(args); },
  };
  const cache: any = { get: async (key) => store.get(key), set: async (key, value) => store.set(key, value), del: async (key) => store.delete(key) };
  const model: any = { findOne: ({ key }) => query(key == access.key ? access : null), updateOne: () => query(null) };
  const service = new McpService(model, cache, events, guilds);
  return { service, asked, written, call: (name: string, data = {}) => service.call(access, name, data) };
};

test('sans la bonne clé, rien ne répond', async () => {
  const { service } = make(), send = async (authorization?: string) => {
    const response: any = { status: (code) => { response.code = code; return response; }, json: (body) => { response.body = body; }, end: () => { } };
    await new McpController(service).handle({ headers: { authorization } } as any, response, { jsonrpc: '2.0', id: 1, method: 'tools/list' });
    return response;
  };
  for (const header of [undefined, '', 'Bearer ', `Bearer ${KEY}x`, `Bearer bb_${'b'.repeat(43)}`, KEY]) expect((await send(header)).code).toBe(401);
  expect((await send(`Bearer ${KEY}`)).body.result.tools).toHaveLength(TOOLS.length);
});

test('éteint, expiré, serveur non choisi ou plus administrateur : refusé sans rien demander au bot', async () => {
  for (const [state, data] of [[{ enabled: false }, {}], [{ until: new Date(Date.now() - 1000) }, {}], [{ guilds: [] }, {}], [{}, { server: OTHER }], [{ admin: false }, {}], [{ guilds: [OPEN, OTHER] }, {}]] as any) {
    const { call, asked } = make(state);
    expect((await call('read_server', data)).error).toBeTruthy();
    expect(asked).toEqual([]);
  }
  const { call, asked } = make({ until: new Date(Date.now() + 60_000) });
  expect((await call('read_server')).error).toBeUndefined();
  expect(asked[0].slice(0, 3)).toEqual(['AI', OPEN, 'readServer']);
});

test('un plan montré, appliqué une seule fois, et les suppressions demandent un oui', async () => {
  const read = { name: 'x', actions: [{ type: 'deleteRole' }] };
  const { call, asked } = make({ answer: (action) => ({ result: action == 'previewChanges' ? { read, changes: ['- @a'], deletes: true, errors: [] } : { id: 'c', wait: 3 } }) });
  const { result: { plan } } = await call('prepare_changes', { name: 'x', actions: [] });
  expect((await call('apply_plan', { plan })).error).toMatch(/confirm_deletions/);
  expect((await call('apply_plan', { plan, confirm_deletions: true })).result).toMatchObject({ change: 'c', wait: 3 });
  expect(asked.at(-1)[3]).toEqual({ read });
  expect((await call('apply_plan', { plan, confirm_deletions: true })).error).toMatch(/déjà appliqué/);
  expect((await call('apply_plan', { plan: 'x' })).error).toBeTruthy();
});

test('un aperçu avec des erreurs ne donne pas de plan', async () => {
  const { call } = make({ answer: () => ({ result: { read: {}, changes: [], deletes: false, errors: ['ROLE_TOO_HIGH'] } }) });
  expect((await call('prepare_changes', { name: 'x', actions: [] })).result.plan).toBeUndefined();
});

test('occupé : le plan reste bon ; sans réponse du bot : il ne sert plus', async () => {
  for (const [reply, reusable] of [[{ error: 'TEMPLATE_BUSY' }, true], [null, false]] as any) {
    let ready = false;
    const { call } = make({ answer: (action) => action == 'previewChanges' ? { result: { read: {}, changes: [], errors: [] } } : ready ? { result: { id: 'c' } } : reply });
    const { result: { plan } } = await call('prepare_changes');
    expect((await call('apply_plan', { plan })).error).toBeTruthy();
    ready = true;
    expect(!(await call('apply_plan', { plan })).error).toBe(reusable);
  }
});

test('réglages : ancienne valeur montrée, rien écrit avant apply_plan, pas de rôle de modération automatique', async () => {
  const fine = make({ answer: () => ({ result: [] }) }), { result } = await fine.call('prepare_settings', { settings: { xpConfig: { multiplicator: 2 } } });
  expect(result.settings).toEqual([{ path: 'xpConfig.multiplicator', before: 1, after: 2 }]);
  expect(fine.written).toEqual([]);
  await fine.call('apply_plan', { plan: result.plan });
  expect(fine.written).toEqual([[OPEN, { xpConfig: { multiplicator: 2 } }, OWNER]]);
  expect((await make({ answer: () => ({ result: ['Modo'] }) }).call('prepare_settings', { settings: {} })).error).toMatch(/Modo/);
});

test('fonctions : seulement celles prévues', async () => {
  const { call, written } = make({ answer: () => ({ result: { changes: ['~ a'], warnings: [] } }) });
  for (const feature of ['sanctionMember', 'constructor', undefined]) expect((await call('prepare_feature', { feature })).error).toBeTruthy();
  const { result: { plan } } = await call('prepare_feature', { feature: 'template', options: { act: 'delete', template: { name: 'x' } } });
  await call('apply_plan', { plan });
  expect(written[0]).toEqual([OPEN, OWNER, 'changeTemplate', { template: { name: 'x' }, act: 'save', locale: 'fr' }]);
});

test("trop vite : l'IA sait combien de secondes attendre", async () => {
  let now = 0;
  const calls = limiter(2, () => now);
  expect([calls(), calls(), calls()]).toEqual([0, 0, 60]);
  now = 45_000;
  expect(calls()).toBe(15);
  now = 60_000;
  expect(calls()).toBe(0);
  const { call } = make();
  for (let i = 0; i < 60; i++) await call('get_guide', { topic: 'variables' });
  expect((await call('get_guide', { topic: 'variables' })).error).toMatch(/attends \d+ secondes/);
});

test("mode d'emploi : tous les sujets, et les réglages viennent du schéma", () => {
  const { enum: topics } = TOOLS.find(({ name }) => name == 'get_guide').inputSchema.properties.topic;
  for (const topic of topics) expect(guide(topic, GuildConfigurationSchema).length).toBeGreaterThan(100);
  const lines = describeSettings(GuildConfigurationSchema);
  expect(lines.some(line => line.startsWith('welcome.guild.active : Boolean'))).toBe(true);
  expect(lines.some(line => line.startsWith('verification.message'))).toBe(false);
});

test('une liste de rôles ou de salons ne contient que des identifiants', () => {
  expect(badLists({ 'welcomeRole.roles': [{ id: OPEN }], channelAutoThread: OPEN, 'tickets.roles': [OPEN], 'xpConfig.roles': [], prefix: '!' })).toEqual(['welcomeRole.roles', 'channelAutoThread']);
});

test("aucun moyen de supprimer un salon, même avec un template de saison", async () => {
  const { call } = make(), template = { name: 'x', actions: [], steps: [{ after: 5, actions: [{ type: 'deleteChannel', target: OPEN }] }] };
  expect((await call('prepare_feature', { feature: 'template', options: { template } })).error).toMatch(/CHANNEL_DELETE/);
  expect((await call('prepare_feature', { feature: 'remove_counter', options: { channel: OPEN } })).error).toMatch(/inconnue/);
});

test('template : vérifié par le bot avant d’avoir un plan, et l’erreur dit où', async () => {
  const say = async (answer: any) => (await make({ answer: () => answer }).call('prepare_feature', { feature: 'template', options: { template: { name: 'x' } } }));
  expect((await say({ error: 'UNKNOWN_FIELD hoist:4', path: 'actions[3].hoist' })).error).toBe('actions[3].hoist : champ non accepté, voir get_guide');
  expect((await say({ error: 'UNKNOWN_FIELD overwrites:1', path: 'actions[0].overwrites' })).error).toMatch(/rolesAccess/);
  expect((await say({ error: 'BAD_REQUEST', path: 'actions[1].type' })).error).toMatch(/^actions\[1\]\.type : cette action n’existe pas/);
  expect((await say({ error: 'SETTING_FORBIDDEN:1', path: 'actions[0].settings.tickets' })).error).toMatch(/^actions\[0\]\.settings\.tickets : un template ne change pas ce réglage/);
  const { result } = await say({ result: { changes: ['~ a'], warnings: ['#x : CHANNEL_NOT_FOUND'] } });
  expect(result).toMatchObject({ feature: 'template', changes: ['~ a'], warnings: ['#x : CHANNEL_NOT_FOUND'] });
  expect(result.plan).toBeTruthy();
  expect((await make().call('prepare_feature', { feature: 'template' })).error).toBeTruthy();
});
