import { OnGatewayConnection, OnGatewayDisconnect, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';

const MAX_ONLINE = 200, MAX_PER_IP = 6, MAX_VOICE = 8;
const HISTORY = 30, HISTORY_TIME = 3_600_000;
/** Un paquet de voix : 40 ms à 16 kHz, un octet par échantillon */
const PACKET = 640;
/** Paquets en attente pour une personne avant d'en sauter : une demi-seconde */
const MAX_WAITING = 12;
const LINK = /https?:|www\.|discord\.gg|\b[\w-]+\.(com|net|org|fr|gg|io|ru|xyz|me|tv|link)\b/i;
const AVATAR = /^https:\/\/cdn\.discordapp\.com\/avatars\/\d{17,20}\/(a_)?[0-9a-f]{32}\.webp$/;

interface Visitor { id: number; name: string; avatar: string; voice: boolean; muted: boolean; uses: Map<string, number[]>; ip?: string }
interface Message { id: number; author: { id: number; name: string; avatar: string }; text: string; at: number }

const oneLine = (value: unknown, max: number) => typeof value === 'string' ? value.normalize('NFKC').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, max) : '';
export const cleanName = (value: unknown) => {
  const name = oneLine(value, 20);
  // personne ne se fait passer pour le bot
  return !name || LINK.test(name) || /b[o0]unsb[o0]t/i.test(name.replace(/[^\p{L}\p{N}]/gu, '')) ? null : name;
};
export const cleanAvatar = (value: unknown) => typeof value === 'string' && (/^[0-5]$/.test(value) || AVATAR.test(value)) ? value : '0';

/** Paquets pas encore partis vers cette personne ; engine.io ne donne pas ce nombre autrement */
const waiting = (socket: Socket): number => (socket.conn as any).writeBuffer?.length ?? 0;

/** Le chat et le vocal de bounsbot.com/demo : ouverts à tous, donc tout est limité et rien n'est enregistré */
@WebSocketGateway({ namespace: 'demo', cors: { origin: '*' }, maxHttpBufferSize: 20_000 })
export class DemoGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Namespace;

  private visitors = new Map<string, Visitor>();
  private messages: Message[] = [];
  private lastId = 0;
  private refresh: NodeJS.Timeout | null = null;

  /** Vrai si l'action reste sous sa limite, comptée sur `window` millisecondes */
  private allowed(visitor: Visitor, action: string, max: number, window: number, now = Date.now()) {
    const recent = (visitor.uses.get(action) ?? []).filter((at) => now - at < window);
    if (recent.length >= max) return false;
    visitor.uses.set(action, [...recent, now]);
    return true;
  }

  private people() {
    return {
      online: this.visitors.size,
      voice: [...this.visitors.values()].filter(({ voice }) => voice).map(({ id, name, avatar, muted }) => ({ id, name, avatar, muted })),
    };
  }

  /** Prévient tout le monde, au plus 4 fois par seconde */
  private update() {
    this.refresh ??= setTimeout(() => {
      this.refresh = null;
      this.server.emit('people', this.people());
    }, 250);
  }

  handleConnection(socket: Socket) {
    const { headers, auth } = socket.handshake;
    const ip = headers['cf-connecting-ip'] as string | undefined;
    const sameIp = ip ? [...this.visitors.values()].filter((visitor) => visitor.ip === ip).length : 0;
    if (this.visitors.size >= MAX_ONLINE || sameIp >= MAX_PER_IP) {
      socket.emit('full');
      return socket.disconnect(true);
    }

    const id = ++this.lastId;
    const visitor = { id, name: cleanName(auth?.name) ?? `Visiteur ${id}`, avatar: cleanAvatar(auth?.avatar), voice: false, muted: true, uses: new Map(), ip };
    this.visitors.set(socket.id, visitor);
    this.messages = this.messages.filter(({ at }) => Date.now() - at < HISTORY_TIME);
    socket.emit('welcome', { id, name: visitor.name, messages: this.messages, people: this.people() });
    this.update();
  }

  handleDisconnect(socket: Socket) {
    if (this.visitors.delete(socket.id)) this.update();
  }

  @SubscribeMessage('chat')
  chat(socket: Socket, value: unknown) {
    const visitor = this.visitors.get(socket.id), text = oneLine(value, 300);
    if (!visitor || !text) return { error: 'EMPTY' };
    if (LINK.test(text)) return { error: 'LINK' };
    if (!this.allowed(visitor, 'chat', 5, 10_000)) return { error: 'TOO_FAST' };

    const { id, name, avatar } = visitor;
    const message = { id: ++this.lastId, author: { id, name, avatar }, text, at: Date.now() };
    this.messages = [...this.messages, message].slice(-HISTORY);
    this.server.emit('chat', message);
    return { ok: true };
  }

  @SubscribeMessage('typing')
  typing(socket: Socket) {
    const visitor = this.visitors.get(socket.id);
    if (visitor && this.allowed(visitor, 'typing', 1, 2000)) socket.broadcast.emit('typing', { id: visitor.id, name: visitor.name });
  }

  @SubscribeMessage('name')
  rename(socket: Socket, value: unknown) {
    const visitor = this.visitors.get(socket.id), name = cleanName(value);
    if (!visitor || !name) return { error: 'NAME' };
    if (!this.allowed(visitor, 'name', 3, 30_000)) return { error: 'TOO_FAST' };
    visitor.name = name;
    this.update();
    return { name };
  }

  @SubscribeMessage('voice')
  voice(socket: Socket, state: { joined?: unknown; muted?: unknown } | null) {
    const visitor = this.visitors.get(socket.id), joined = state?.joined === true;
    if (!visitor) return { error: 'TOO_FAST' };
    // quitter est toujours permis
    if (joined && !this.allowed(visitor, 'voice', 10, 10_000)) return { error: 'TOO_FAST' };
    if (joined && !visitor.voice && this.people().voice.length >= MAX_VOICE) return { error: 'VOICE_FULL' };

    visitor.voice = joined;
    visitor.muted = !joined || state.muted !== false;
    this.update();
    return { ok: true };
  }

  @SubscribeMessage('audio')
  audio(socket: Socket, packet: unknown) {
    const visitor = this.visitors.get(socket.id);
    if (!visitor?.voice || visitor.muted || !Buffer.isBuffer(packet) || packet.length !== PACKET || !this.allowed(visitor, 'audio', 60, 2000)) return;
    for (const [id, other] of this.visitors) {
      // sans WebSocket les paquets partent par petits groupes : ils peuvent attendre un peu, mais pas s'empiler
      const listener = other.voice && other !== visitor && this.server.sockets.get(id);
      if (listener && waiting(listener) < MAX_WAITING) listener.emit('audio', visitor.id, packet);
    }
  }
}
