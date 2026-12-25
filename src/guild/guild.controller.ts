import { Body, Controller, Get, HttpCode, Inject, Logger, Param, Patch, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { EventGateway } from '../event/event.gateway';
import { BotUnavailableException } from '../event/event.exception';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { SendMessageDto } from './dto/send-message.dto';
import { GuildService } from './guild.service';
import { CantSendMessageException } from './guild.exception';
import { BounsbotRequest } from 'src/@types/BounsbotReq';
import { BestGuildDto } from './dto/best-guild.dto';

@Controller('guilds')
@ApiTags('guilds')
export class GuildController {
  private readonly logger = new Logger(GuildController.name);

  constructor(
    private readonly eventService: EventGateway,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,

    private readonly guildService: GuildService,
  ) { }

  @Get('/best')
  @ApiOperation({ summary: 'return the best guild' })
  @ApiResponse({
    status: 200,
    description: 'Return the best guild'
  })
  async bestGuild() {
    try {
      let bestGuildObject: BestGuildDto = await this.cacheManager.get('BEST_GUILD');
      if (bestGuildObject) return bestGuildObject;

      const [bestGuild, totalGuild] = await Promise.all([
        this.eventService.askAll('BEST_GUILD'),
        this.eventService.askAll('FETCH_CLIENT_VALUES', ['client.guilds.cache.size']),
      ]);
      const guilds = bestGuild.flat().sort((a, b) => b.memberCount - a.memberCount).slice(0, 10)

      bestGuildObject = { guilds, totalGuild: totalGuild.reduce((a, b) => a + b, 0) }
      if (bestGuildObject?.guilds?.length > 0 && bestGuildObject?.totalGuild) {
        this.cacheManager.set('BEST_GUILD', bestGuildObject, 600 * 1000);
      }

      return bestGuildObject
    } catch (e) {
      this.logger.error(e)
      return [];
    }
  }

  @Post('/send')
  @ApiOperation({ summary: 'Send message to a specific guildChannel' })
  @ApiResponse({
    status: 200,
    description: 'Send message to a specific guildChannel'
  })
  async sendMessage(@Req() request: BounsbotRequest, @Body() message: SendMessageDto) {
    const guildId = `${request.headers.guildid}`
    const response = await this.eventService.askGuild(guildId, 'SEND_MESSAGE', [{ ...message, guildId }], 20000);

    if (!response?.success) throw new CantSendMessageException()

    return response
  }

  @Get('/configuration/:guildId')
  @ApiOperation({ summary: 'return the configuration' })
  @ApiResponse({
    status: 200,
    description: 'Return the configuration'
  })
  async configuration(@Req() request: BounsbotRequest) {
    return await this.guildService.getConfig(`${request.headers.guildid}`)
  }

  @Patch('/configuration/:guildId')
  @ApiOperation({ summary: 'Update the configuration' })
  @ApiResponse({
    status: 200,
    description: 'Update the configuration'
  })
  async updateConfiguration(@Req() request: BounsbotRequest, @Body() configuration: any) {
    return await this.guildService.updateConfiguration(`${request.headers.guildid}`, configuration, request.userId)
  }

  @Get('/journal')
  @ApiOperation({ summary: 'Last changes made on the dashboard' })
  async readJournal(@Req() request: BounsbotRequest) {
    return this.guildService.readJournal(`${request.headers.guildid}`)
  }

  @Post('/bot/:action')
  @HttpCode(200)
  @ApiOperation({ summary: 'Ask the bot to read or do something in the guild (src/utils/dashboard.js in the bot)' })
  async askBot(@Req() request: BounsbotRequest, @Param('action') action: string, @Body() data: any) {
    const guildId = `${request.headers.guildid}`
    const result = await this.guildService.askBot(guildId, request.userId, action, data)

    // les lectures ne sont pas notées
    if (!/^(read|search|refused|overview)/.test(action)) {
      const detail = ['panel', 'act', 'type', 'key', 'name', 'status', 'id'].map(key => data?.[key]).filter(value => typeof value == 'string')
      this.guildService.note(guildId, request.userId, action, detail)
    }
    return { result }
  }

  @Get("/:guildId/:type")
  @ApiOperation({ summary: 'Get guild channel' })
  @ApiResponse({
    status: 200,
    description: 'Returns the guild channel'
  })
  async getGuildElement(@Req() request: BounsbotRequest, @Param('type') type: string) {
    const guildId = `${request.headers.guildid}`
    const key = `GUILD_INFO_${guildId}_${type}`

    try {
      const info = await this.eventService.askGuild(guildId, 'GUILD_INFO', [{ guildId, type }])
      if (info?.error) throw new BotUnavailableException()
      if (info) await this.cacheManager.set(key, info, 7 * 24 * 3600 * 1000)
      return info
    }
    catch (error) {
      if (!(error instanceof BotUnavailableException)) throw error
      // bot en panne : derniers salons et rôles connus
      return { channels: [], roles: [], ...(await this.cacheManager.get<object>(key)), offline: true }
    }
  }
}
