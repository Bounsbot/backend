import { Controller, Get, Inject, Param } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { EventGateway } from '../event/event.gateway';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';

@Controller('shards')
@ApiTags('shards')
export class ShardsController {
  constructor(
    private readonly eventService: EventGateway,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) { }

  @Get()
  @ApiOperation({ summary: 'Get shards information' })
  @ApiResponse({
    status: 200,
    description: 'Returns the shards information',
  })
  async getShardsInformation() {
    let shardsInfo: Array<any> = await this.cacheManager.get('SHARDS_INFO');
    if (shardsInfo) return shardsInfo;

    shardsInfo = Array.from({ length: this.eventService.shardsCount }, (e, i) => ({ cluster_id: i, status: -1 }));

    for (const shard of await this.eventService.askAll('SHARDS_INFO', [], 5000)) {
      shardsInfo[shard.cluster_id] = shard;
    }

    if (!shardsInfo.every(e => e.status === -1)) {
      this.cacheManager.set('SHARDS_INFO', shardsInfo, 20 * 1000);
    }

    return shardsInfo;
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
