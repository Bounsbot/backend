import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { Controller, Get, Inject } from '@nestjs/common';

@Controller()
export class AppController {
  constructor(
    @Inject(CACHE_MANAGER)
    private cacheManager: Cache,
  ) {}

  @Get()
  async findAll() {
    const data = await this.cacheManager.get('data');

    if (data) return data;

    await this.cacheManager.set(
      new Date().toISOString(),
      [{ id: 1, name: 'Nest' }],
      100 * 1000,
    );

    return [{ id: 1, name: 'Nest' }];
  }
}
