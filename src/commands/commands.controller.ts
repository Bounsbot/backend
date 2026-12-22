import { Controller, Get, Header, Inject, Logger, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { EventGateway } from '../event/event.gateway';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { RetrieveCommandsException } from './commands.exception';

/** Garde une seule langue : les 30 traductions pèsent 20 fois plus que le reste */
const localize = (value: any, locale: string): any => {
  if (Array.isArray(value)) return value.map((item) => localize(item, locale));
  if (!value || typeof value != 'object') return value;

  const { name_localizations: names, description_localizations: descriptions, ...rest } = value;
  const pick = (texts: any) => texts?.[locale] ?? texts?.[locale.split('-')[0]];
  const result = Object.fromEntries(Object.entries(rest).map(([key, item]) => [key, localize(item, locale)]));

  if (pick(names)) result.name = pick(names);
  if (pick(descriptions)) result.description = pick(descriptions);
  return result;
};

@Controller('commands')
@ApiTags('commands')
export class CommandsController {
  private readonly logger = new Logger(CommandsController.name);

  constructor(
    private readonly eventService: EventGateway,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) { }

  @Get()
  @ApiOperation({ summary: 'Get all commands' })
  @ApiResponse({
    status: 200,
    description: 'Returns the activate commands',
  })
  @Header('Cache-Control', 'public, max-age=300')
  async allCommands(@Query('locale') locale?: string) {
    let commands: Object = await this.cacheManager.get('COMMANDS');

    if (commands) return locale ? localize(commands, String(locale)) : commands;

    try {
      commands = await this.eventService.askAny('COMMANDS');
    } catch (e) {
      this.logger.error(e);
      throw new RetrieveCommandsException();
    }

    // 10 minutes : une nouvelle version du bot peut changer ses commandes
    if (commands) this.cacheManager.set('COMMANDS', commands, 600 * 1000);
    return locale ? localize(commands, String(locale)) : commands;
  }
}
