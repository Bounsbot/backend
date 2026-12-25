import { DemoGateway, cleanAvatar, cleanName } from './demo.gateway';

const setup = () => {
  const gateway = new DemoGateway();
  const sockets = new Map();
  gateway.server = { emit: jest.fn(), sockets } as any;
  let count = 0;
  const connect = (name = 'Léa', ip?: string) => {
    const socket: any = { id: `s${++count}`, handshake: { headers: ip ? { 'cf-connecting-ip': ip } : {}, auth: { name } }, emit: jest.fn(), disconnect: jest.fn(), conn: { writeBuffer: [] }, broadcast: { emit: jest.fn() } };
    sockets.set(socket.id, socket);
    gateway.handleConnection(socket);
    return socket;
  };
  return { gateway, connect };
};

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

test('noms et avatars : ni lien, ni faux bot, ni image venue d\'ailleurs', () => {
  expect(cleanName('  Léa\n  du 34 ')).toBe('Léa du 34');
  for (const bad of ['', null, {}, "Bouns'Bot", 'B0UNS bot', 'site.com']) expect(cleanName(bad)).toBeNull();
  expect(cleanName('x'.repeat(50))).toHaveLength(20);
  expect(cleanAvatar('3')).toBe('3');
  expect(cleanAvatar('https://exemple.org/pixel.png')).toBe('0');
});

test('chat : lien refusé, 5 messages par 10 secondes, 30 messages gardés', () => {
  const { gateway, connect } = setup(), socket = connect();
  expect(gateway.chat(socket, 'viens sur discord.gg/abc')).toEqual({ error: 'LINK' });
  expect(gateway.chat(socket, { a: 1 })).toEqual({ error: 'EMPTY' });
  for (let i = 0; i < 5; i++) expect(gateway.chat(socket, 'salut')).toEqual({ ok: true });
  expect(gateway.chat(socket, 'salut')).toEqual({ error: 'TOO_FAST' });
  for (let i = 0; i < 40; i++) { jest.advanceTimersByTime(3000); gateway.chat(socket, `n${i}`); }
  expect(connect().emit.mock.calls[0][1].messages).toHaveLength(30);
  jest.advanceTimersByTime(3_600_000);
  expect(connect().emit.mock.calls[0][1].messages).toHaveLength(0);
});

test('vocal : 8 places, et seule une personne présente au micro ouvert est relayée', () => {
  const { gateway, connect } = setup(), socket = connect(), other = connect(), away = connect(), packet = Buffer.alloc(640);
  const heard = (listener: any) => listener.emit.mock.calls.filter(([event]) => event === 'audio').length;
  gateway.voice(other, { joined: true });
  gateway.audio(socket, packet);
  gateway.voice(socket, { joined: true, muted: true });
  gateway.audio(socket, packet);
  expect(heard(other)).toBe(0);
  gateway.voice(socket, { joined: true, muted: false });
  for (const bad of ['son', Buffer.alloc(5000), null]) gateway.audio(socket, bad);
  expect(heard(other)).toBe(0);
  for (let i = 0; i < 100; i++) gateway.audio(socket, packet);
  expect([socket, other, away].map(heard)).toEqual([0, 60, 0]);
  // une connexion trop lente saute des paquets au lieu de prendre du retard
  jest.advanceTimersByTime(3000);
  other.conn.writeBuffer = Array(12);
  gateway.audio(socket, packet);
  expect(heard(other)).toBe(60);

  for (let i = 0; i < 6; i++) expect(gateway.voice(connect(), { joined: true })).toEqual({ ok: true });
  const last = connect();
  expect(gateway.voice(last, { joined: true })).toEqual({ error: 'VOICE_FULL' });
  gateway.handleDisconnect(socket);
  expect(gateway.voice(last, { joined: true })).toEqual({ ok: true });
});

test('connexions : 6 par adresse', () => {
  const { connect } = setup();
  for (let i = 0; i < 6; i++) expect(connect('Léa', '1.2.3.4').disconnect).not.toHaveBeenCalled();
  expect(connect('Léa', '1.2.3.4').disconnect).toHaveBeenCalled();
  expect(connect('Léa', '5.6.7.8').disconnect).not.toHaveBeenCalled();
});
