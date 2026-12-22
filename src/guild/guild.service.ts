import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { GuildConfiguration, GuildConfigurationDocument, GuildConfigurationSchema } from './schemas/guildConfiguration.schema';
import { EventGateway } from 'src/event/event.gateway';
import { ConfigurationNotExistException } from './guild.exception';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';

const EDITABLE = new Set(Object.keys(GuildConfigurationSchema.paths).filter(key => !['_id', '__v', 'guild', 'createdAt', 'updatedAt'].includes(key)))

@Injectable()
export class GuildService {
    constructor(
        @InjectModel(GuildConfiguration.name)
        private guildConfiguration: Model<GuildConfigurationDocument>,

        private eventService: EventGateway,
        @Inject(CACHE_MANAGER) private cacheManager: Cache,
    ) { }

    async getRoleLevelConfiguration(guildId: string) {
        return await this.guildConfiguration.findOne({ guild: guildId }, { gainRolesLevels: -1, rankCardLink: -1, rankOverlayColor: -1, rankCardColor: -1 }).exec()
    }

    async checkLevelRoles(guildId: string, configuration: GuildConfiguration) {
        if ((!configuration) || (!configuration.gainRolesLevels)) return []

        let roles = configuration.gainRolesLevels.sort((a, b) => a.level - b.level)

        const roleChecker = await this.eventService.askGuild(guildId, 'ROLE_LEVEL_UPDATE', [guildId, roles]).catch(() => null)
        // bot injoignable : on affiche les rôles enregistrés, sans rien effacer
        if (!roleChecker) return roles

        if (roles.length != roleChecker.length) {
            configuration.gainRolesLevels = roleChecker
            await this.guildConfiguration.updateOne({ guild: guildId }, { gainRolesLevels: roleChecker }).exec()
            await this.clearCache(guildId)
        }

        return roleChecker
    }

    async getConfig(guildId: string) {
        const saved = await this.guildConfiguration.findOne({ guild: guildId }).lean().exec() ?? {}
        // absent ou null (anciennes données) : la valeur par défaut
        return new this.guildConfiguration({ guild: guildId, ...Object.fromEntries(Object.entries(saved).filter(([, value]) => value !== null)) })
    }

    /**
     * `guild-config:<id>` est le cache du bot (JSON brut) : le vider applique le changement tout de suite.
     * Ne jamais y écrire d'ici, le format du cache Nest est illisible pour le bot.
     */
    private async clearCache(guildId: string) {
        await this.cacheManager.del(`guild-config:${guildId}`)
    }

    async updateConfiguration(guild: string, body: Record<string, any>) {
        if (!body || typeof body != 'object') throw new ConfigurationNotExistException()

        // seulement les réglages connus : ni opérateurs Mongo ($set…), ni identifiant de guild
        const changes = Object.fromEntries(Object.entries(body).filter(([key]) => EDITABLE.has(key)))
        if (!Object.keys(changes).length) throw new ConfigurationNotExistException()

        // les validateurs de findOneAndUpdate ne descendent pas dans les Map (channelOnly)
        const invalid = new this.guildConfiguration(changes).validateSync()
        if (invalid) throw new BadRequestException(Object.keys(invalid.errors))

        const before = await this.guildConfiguration.findOneAndUpdate({ guild }, { $set: changes }, { upsert: true, runValidators: true }).lean().exec()
        await this.clearCache(guild)

        if ('chaineTwitch' in changes || 'idChannelTwitchTchat' in changes) {
            const old = { chaineTwitch: "0", idChannelTwitchTchat: "0", ...before } as any
            this.eventService.server.emit('UPDATE_TWITCH_TRANSCRIPT', {
                oldChannelTwitch: old.chaineTwitch ?? "0",
                oldTranscriptChannel: old.idChannelTwitchTchat ?? "0",
                newChannelTwitch: changes.chaineTwitch ?? old.chaineTwitch,
                newTranscriptChannel: changes.idChannelTwitchTchat ?? old.idChannelTwitchTchat,
            });
        }

        return { success: true }
    }
}
