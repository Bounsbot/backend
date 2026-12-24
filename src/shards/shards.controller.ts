import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { EventGateway } from '../event/event.gateway';

@Controller('shards')
@ApiTags('shards')
export class ShardsController {
  constructor(
    private readonly eventService: EventGateway,
  ) { }

  @Get()
  @ApiOperation({ summary: 'Get shards information' })
  @ApiResponse({
    status: 200,
    description: 'Returns the shards information',
  })
  async getShardsInformation() {
    return this.eventService.shardsInfo();
  }

  @Get("/search/:id")
  @ApiOperation({ summary: 'Locate Guild in shards' })
  @ApiResponse({
    status: 200,
    description: 'Returns the shard id where the guild is located',
  })
  locateGuildInShard(@Param('id') id: string) {
    try {
      const shardId = Number(BigInt(id) >> 22n) % this.eventService.shardsCount;
      return { shard: String(shardId) }
    } catch {
      return { shard: null }
    }
  }
}
