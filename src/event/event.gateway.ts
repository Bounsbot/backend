import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Namespace } from 'socket.io';
import { Logger } from '@nestjs/common';
import { BounsbotSocket } from '../@types/BounsbotSocket';
import { BotUnavailableException } from './event.exception';

@WebSocketGateway(Number(process.env.API_WEBSOCKET_PORT) || 3501, {
  namespace: 'event',
})
export class EventGateway
  implements OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit {
  private readonly logger = new Logger(EventGateway.name);

  constructor() { }

  @WebSocketServer()
  server: Namespace;

  shards: Array<string | null> = Array.from({ length: process.env.SHARD_COUNT ? parseInt(process.env.SHARD_COUNT) : 1 }, () => null);
  shardsCount: number = process.env.SHARD_COUNT ? parseInt(process.env.SHARD_COUNT) : 1

  afterInit(): void {
    this.logger.log(`Websocket Gateway initialized.`);
  }

  async handleDisconnect(socket: BounsbotSocket) {
    this.logger.log(`Socket ${socket.id} disconnected`);
    const idx = this.shards.indexOf(socket.id);
    if (idx !== -1) this.shards[idx] = null;
    socket.disconnect();
  }

  async handleConnection(socket: BounsbotSocket) {
    this.logger.log(`Socket ${socket.id} connected`);
    try {
      if (!process.env.TOKEN_WEBSOCKET) throw new Error("TOKEN_WEBSOCKET not found")
      if (!socket?.handshake?.headers?.authorization) throw new Error("Authorization header not found")

      if (socket?.handshake?.headers?.authorization !== process?.env?.TOKEN_WEBSOCKET) {
        this.logger.log(`Socket ${socket.id} unauthorized`);
        throw new Error(`Socket ${socket.id} unauthorized`)
      }

      this.shards[parseInt(socket.handshake.headers.shard_id as string)] = socket.id
      this.shardsCount = parseInt(socket.handshake.headers.shards_count as string)
    }
    catch (e) {
      socket.disconnect(true);
      this.logger.log(e);
    }
  }

  /**
   * Retourne le socket.id du shard responsable d'une guild.
   * Formule Discord : shardId = (guildId >> 22) % shardCount
   */
  getShardSocket(guildId: string): string | null {
    try {
      const shardId = Number(BigInt(guildId) >> 22n) % this.shardsCount;
      return this.shards[shardId] ?? null;
    } catch {
      return null;
    }
  }

  /** Interroge toutes les shards connectées ; une shard muette n'empêche pas de lire les autres */
  async askAll<T = any>(event: string, args: any[] = [], timeout = 10000): Promise<T[]> {
    return this.ask<T>(this.server, event, args, timeout);
  }

  private shardsState: { at: number; value: Promise<any[]> } | null = null;

  /** État de chaque shard, status -1 pour une shard muette ; une seule question au bot toutes les 20 secondes */
  shardsInfo(now = Date.now()): Promise<any[]> {
    if (this.shardsState && now - this.shardsState.at < 20_000) return this.shardsState.value;

    const value = this.askAll('SHARDS_INFO', [], 5000).then((answers) => {
      const shards = Array.from({ length: this.shardsCount }, (e, i) => ({ cluster_id: i, status: -1 }));
      for (const shard of answers) shards[shard.cluster_id] = shard;
      // bot éteint : on redemande tout de suite, pour voir son retour sans attendre
      if (shards.every(({ status }) => status === -1)) this.shardsState = null;
      return shards;
    });
    this.shardsState = { at: now, value };
    return value;
  }

  /** Interroge la shard d'une guild, null si la guild lui est inconnue */
  async askGuild<T = any>(guildId: string, event: string, args: any[] = [], timeout = 10000): Promise<T | null> {
    const socket = this.getShardSocket(guildId);
    if (!socket) throw new BotUnavailableException();

    return this.first(await this.ask<T>(this.server.to(socket), event, args, timeout));
  }

  /** Interroge une shard au hasard, pour ce que toutes savent */
  async askAny<T = any>(event: string, args: any[] = [], timeout = 10000): Promise<T | null> {
    const sockets = this.shards.filter(Boolean);
    if (!sockets.length) throw new BotUnavailableException();

    const socket = sockets[Math.floor(Math.random() * sockets.length)];
    return this.first(await this.ask<T>(this.server.to(socket), event, args, timeout));
  }

  private async ask<T>(target: any, event: string, args: any[], timeout: number): Promise<T[]> {
    return target.timeout(timeout).emitWithAck(event, ...args).catch((error) => {
      this.logger.warn(`${event} : ${error.message}`);
      return error.responses ?? [];
    });
  }

  private first<T>(responses: T[]): T | null {
    if (!responses.length) throw new BotUnavailableException();
    return responses.find((response) => response !== null) ?? null;
  }

  @SubscribeMessage('FETCH_CLIENT_VALUES')
  async fetchClientValues(@ConnectedSocket() socket: BounsbotSocket, @MessageBody() args: Array<string>): Promise<any> {
    const [command, shardId] = args
    this.logger.log(`La shard ${socket.id} demande à '${shardId}' cette information:\n> "${command}"`);

    if (shardId != null && parseInt(shardId) >= 0) {
      if (parseInt(shardId) >= this.shardsCount) {
        return { success: false, error: "Shard id out of range" }
      }

      if (!this.shards[parseInt(shardId)]) {
        return { success: false, error: "Shard id not connected" }
      }

      try {
        return await this.server.to(this.shards[parseInt(shardId)]).timeout(10000).emitWithAck("FETCH_CLIENT_VALUES", command)
      }
      catch (e) {
        return { success: false, error: e }
      }
    }
    else {
      try {
        return await this.server.timeout(20000).emitWithAck("FETCH_CLIENT_VALUES", command)
      }
      catch (e) {
        return { success: false, error: e }
      }
    }
  }

  @SubscribeMessage('LEAVE_GUILDS')
  async leaveGuild(@ConnectedSocket() socket: BounsbotSocket, @MessageBody() guilds: Array<string>): Promise<any> {
    try {
      const response: Array<Array<string>> = await this.server.timeout(60000).emitWithAck("LEAVE_GUILDS", guilds)
      return response.flat()
    }
    catch (e) {
      return []
    }
  }

  @SubscribeMessage('GET_GUILDS_INVITE')
  async getGuildsInvite(@ConnectedSocket() socket: BounsbotSocket, @MessageBody() guilds: Array<string>): Promise<any> {
    try {
      const response: Array<Array<string>> = await this.server.timeout(60000).emitWithAck("GET_GUILDS_INVITE", guilds)
      return response.flat()
    }
    catch (e) {
      return []
    }
  }

  @SubscribeMessage('SEND_MESSAGE')
  async sendMessage(@ConnectedSocket() socket: BounsbotSocket, @MessageBody() messageObject: any): Promise<any> {
    try {
      const shardSocket = this.getShardSocket(messageObject?.guildId);
      const target = shardSocket ? this.server.to(shardSocket) : this.server;
      const shardsResponse = await target.timeout(20000).emitWithAck('SEND_MESSAGE', messageObject);

      return shardsResponse.find((e) => e !== null) || {
        success: false,
        message: "Bouns'bot n'a pas pu envoyé le message"
      }
    } catch (e) {
      this.logger.error(e)
      return {
        success: false,
        message: "Bouns'bot n'a pas pu envoyé le message"
      }
    }
  }
}
