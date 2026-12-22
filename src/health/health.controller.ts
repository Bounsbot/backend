import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  HealthCheckService,
  MongooseHealthIndicator,
  HealthCheck,
} from '@nestjs/terminus';
import { EventGateway } from '../event/event.gateway';

@Controller('health')
@ApiTags('Health')
export class HealthController {
  constructor(
    private health: HealthCheckService,
    private mongoose: MongooseHealthIndicator,
    private readonly eventService: EventGateway,
  ) { }

  @Get()
  @ApiOperation({ summary: 'Health check' })
  @ApiResponse({
    status: 200,
    description: 'Returns the health status',
  })
  @HealthCheck()
  check() {
    return this.health.check([
      () => this.mongoose.pingCheck('mongo'),
      () => {
        const connected = this.eventService.shards.filter(Boolean).length;
        return { bot: { status: connected == this.eventService.shardsCount ? 'up' : 'down', shards: `${connected}/${this.eventService.shardsCount}` } };
      },
    ]);
  }
}
