import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { BOT_ONLY, GIVES_ROLES, GuildConfiguration, GuildConfigurationDocument, GuildConfigurationSchema } from './schemas/guildConfiguration.schema';
import { EventGateway } from 'src/event/event.gateway';
import { BotUnavailableException } from 'src/event/event.exception';
import { ConfigurationNotExistException } from './guild.exception';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { Journal } from './schemas/journal.schema';
import { flatten, idsIn } from './utils/changes';

const EDITABLE = new Set(Object.keys(GuildConfigurationSchema.paths).filter(key => !['_id', '__v', 'guild', 'createdAt', 'updatedAt'].includes(key)))

@Injectable()
export class GuildService {
    constructor(
        @InjectModel(GuildConfiguration.name)
        private guildConfiguration: Model<GuildConfigurationDocument>,

        @InjectModel(Journal.name)
        private journal: Model<Journal>,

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

    /** Noter ne doit jamais faire échouer l'action */
    note(guildId: string, userId: string, action: string, detail: string[]) {
        this.journal.create({ guildId, userId, action, detail: detail.slice(0, 30).map(text => text.slice(0, 100)) }).catch(() => { })
    }

    async readJournal(guildId: string) {
        return this.journal.find({ guildId }, { guildId: 0 }).sort({ _id: -1 }).limit(100).lean().exec()
    }

    /** Fait faire quelque chose au bot sur ce serveur. Un refus du bot devient une erreur 400 avec son code */
    async askBot(guildId: string, userId: string, action: string, data: object = {}) {
        const answer = await this.eventService.askGuild(guildId, 'DASHBOARD', [{ guildId, userId, action, data }], 25000)
        if (!answer || answer.error == 'GUILD_UNAVAILABLE') throw new BotUnavailableException()
        if (answer.error) throw new BadRequestException(answer.error)
        return answer.result
    }

    /** Réglages connus et valides, prêts à écrire. Rien n'est changé */
    readChanges(body: Record<string, any>) {
        if (!body || typeof body != 'object') throw new ConfigurationNotExistException()

        // seulement les réglages connus : ni opérateurs Mongo ($set…), ni identifiant de guild
        const changes = Object.fromEntries(Object.entries(body).filter(([key]) => EDITABLE.has(key)))
        if (!Object.keys(changes).length) throw new ConfigurationNotExistException()

        // les validateurs de findOneAndUpdate ne descendent pas dans les Map (channelOnly)
        const invalid = new this.guildConfiguration(changes).validateSync()
        if (invalid) throw new BadRequestException(Object.keys(invalid.errors))

        const set = Object.fromEntries(Object.entries(flatten(GuildConfigurationSchema, changes)).filter(([key]) => !BOT_ONLY.includes(key)))
        if (!Object.keys(set).length) throw new ConfigurationNotExistException()
        return { changes, set }
    }

    async updateConfiguration(guild: string, body: Record<string, any>, userId: string) {
        const { changes, set } = this.readChanges(body)

        const giving = GIVES_ROLES.filter(key => key in changes)
        if (giving.length) {
            const current = await this.guildConfiguration.findOne({ guild }, giving).lean().exec()
            const known = idsIn(giving.map(key => current?.[key])), added = idsIn(giving.map(key => changes[key])).filter(id => !known.includes(id))
            if (added.length && (await this.askBot(guild, userId, 'refusedRoles', { roles: added })).length) throw new BadRequestException('ROLE_ABOVE_YOU')
        }

        const write = () => this.guildConfiguration.findOneAndUpdate({ guild }, { $set: set }, { upsert: true, runValidators: true }).lean().exec()
        const before = await write().catch(async (error) => {
            if (error.code !== 28) throw error
            // un groupe de réglages enregistré à null (anciennes données) : on le recrée, puis on recommence
            const parents = [...new Set(Object.keys(set).flatMap(key => key.split('.').slice(0, -1).map((_, i, all) => all.slice(0, i + 1).join('.'))))]
            for (const parent of parents) await this.guildConfiguration.collection.updateOne({ guild, [parent]: { $type: 'null' } }, { $set: { [parent]: {} } })
            return write()
        })
        await this.clearCache(guild)
        this.note(guild, userId, 'config', [...new Set(Object.keys(set).map(key => key.split('.')[0]))])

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
