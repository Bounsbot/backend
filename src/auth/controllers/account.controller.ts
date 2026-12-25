import { BadRequestException, Body, Controller, HttpException, Param, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BounsbotRequest } from 'src/@types/BounsbotReq';
import { EventGateway } from 'src/event/event.gateway';

/** Pause entre deux demandes qui coûtent cher au bot, en millisecondes */
const PAUSES = { previewCard: 400, setBanner: 10_000, exportData: 10_000, eraseData: 10_000, setPrivacy: 2000 };

@Controller('account')
@ApiTags('account')
export class AccountController {
  constructor(private readonly eventService: EventGateway) { }

  private last = new Map<string, number>();

  /** L'espace personnel : la personne est celle de la session, jamais celle du corps. Actions : src/utils/account.js du bot */
  @Post('/:action')
  @ApiOperation({ summary: 'Read or change your own data' })
  async act(@Req() request: BounsbotRequest, @Param('action') action: string, @Body() data: object) {
    const pause = Object.hasOwn(PAUSES, action) ? PAUSES[action] : 0;
    if (pause) {
      const key = `${request.userId}:${action}`, now = Date.now();
      if (now - (this.last.get(key) ?? 0) < pause) throw new HttpException('TOO_FAST', 429);
      if (this.last.size > 1000) this.last.clear();
      this.last.set(key, now);
    }

    const answer = await this.eventService.askAny('ACCOUNT', [{ userId: request.userId, action, data }], 25000);
    if (!answer || answer.error) throw new BadRequestException(answer?.error ?? 'FAILED');
    return { result: answer.result };
  }
}
