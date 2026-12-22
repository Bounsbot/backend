import { Inject, Injectable } from '@nestjs/common';
import { Model } from 'mongoose';
import { GlobalLevel, GlobalLevelDocument } from './schemas/globalLevel.schema';
import { GuildLevel, GuildLevelDocument } from './schemas/guildLevel.schema';
import { InjectModel } from '@nestjs/mongoose';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';

@Injectable()
export class LevelsService {
    constructor(
        @InjectModel(GlobalLevel.name)
        private globalLevel: Model<GlobalLevelDocument>,

        @InjectModel(GuildLevel.name)
        private guildLevel: Model<GuildLevelDocument>,

        @Inject(CACHE_MANAGER) private cacheManager: Cache,
    ) { }

    async findGlobalLevelWithPagination(page: number = 0, limit: number = 100) {
        limit = Math.min(Math.max(limit, 1), 100)
        page = Math.max(page, 0)
        let globalLevel = await this.cacheManager.get<GlobalLevel[]>('GLOBAL_LEVELS_' + page + '_' + limit)

        if (globalLevel) return globalLevel;

        globalLevel = await this.globalLevel.find({ dataCollection: true }, { identifiant: -1, username: -1, xp: -1, nbMessage: -1, picture: -1 }).sort({ xp: -1 }).limit(limit).skip(limit * page).exec()

        this.cacheManager.set('GLOBAL_LEVELS_' + page + '_' + limit, globalLevel, 120 * 1000)

        return globalLevel
    }

    async findGuildLevelWithPagination(guildId: string, page: number = 0, limit: number = 100) {
        limit = Math.min(Math.max(limit, 1), 100)
        page = Math.max(page, 0)
        return await this.guildLevel.find({ idserveur: guildId }, { identifiant: -1, username: -1, xp: -1, nbMessage: -1, picture: -1 }).sort({ xp: -1 }).limit(limit).skip(limit * page).exec()
    }
}
