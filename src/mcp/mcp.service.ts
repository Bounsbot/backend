import { HttpException, Inject, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { createHash, randomBytes } from 'crypto';
import { Model } from 'mongoose';
import { BotUnavailableException } from '../event/event.exception';
import { EventGateway } from '../event/event.gateway';
import { GuildService } from '../guild/guild.service';
import { GIVES_ROLES, GuildConfigurationSchema } from '../guild/schemas/guildConfiguration.schema';
import { idsIn } from '../guild/utils/changes';
import { AiAccess } from './access.schema';
import { badLists, guide } from './guide';

/** Refus expliqué à l'IA */
class Refusal extends Error { }
const need = (condition: any, message: string) => { if (!condition) throw new Refusal(message); };

type Plan = { userId: string; guildId: string; kind: 'changes' | 'settings' | 'feature'; name: string; deletes: boolean; payload: any };
const PLAN_MINUTES = 30;

/** Fonctions du bot ouvertes à l'IA : { nom : [action de src/utils/dashboard.js dans le bot, ce qui est imposé] } */
const FEATURES: Record<string, [string, object?]> = {
    panel: ['setPanel'], refresh_verification: ['refreshVerification'], automod: ['setAutomod'], command: ['setCommand'], voice_hub: ['setHub'], add_counter: ['addStat'],
    tag_role: ['setTagRole'], giveaway: ['actGiveaway'], poll: ['actPoll'], template: ['changeTemplate', { act: 'save', locale: 'fr' }], backup: ['backup'],
};
const PARTS: Record<string, string> = { automod: 'readAutomod', commands: 'readCommands', voice: 'readHub', activities: 'readActivities', templates: 'readTemplates' };

/** Les codes du bot qui ne se comprennent pas tout seuls */
const EXPLAINED: Record<string, string> = {
    CHANNEL_DELETE: "l'IA ne supprime pas de salon, la personne le fait elle-même sur Discord. Tu peux le cacher ou le déplacer", UNDO_CHANNELS: "ce changement a créé des salons : l'annuler les supprimerait. La personne peut le faire elle-même, /stats, espace privé, « Accès de l'IA »",
    TEMPLATE_INCOMPLETE: 'champ obligatoire absent ou vide', BAD_REQUEST: 'valeur ou type invalide', SETTING_FORBIDDEN: 'un template ne change pas ce réglage, voir la liste dans get_guide « features »', SETTING_TWICE: 'ce réglage est donné deux fois, sous ses deux noms. Garde-en un', TEXT_TOO_LONG: 'texte trop long',
    TEMPLATE_ID: 'un identifiant fait 8 lettres minuscules ou chiffres', TEMPLATE_VARIABLE: 'variable du template inconnue ou sans valeur', TEMPLATE_VARIABLE_NAME: 'nom de 1 à 20 lettres ou chiffres, sans doublon, et kind : text, color, channel ou role', TEMPLATE_CHOICES: '2 à 5 choix différents',
    TEMPLATE_STEP: 'une étape a besoin d’au moins une action', TEMPLATE_STEP_LATE: 'cette étape tombe après la fin du template', TEMPLATE_STEP_EARLY: 'cette étape tombe avant le début du template', TEMPLATE_DATES: 'la fin doit être après le début', TEMPLATE_REPEAT: 'pour recommencer, il faut une fin, avant le prochain début', TEMPLATE_NO_DATE: 'enabled demande startAt', TOO_SOON: 'cette date est déjà passée', TEMPLATE_BUSY: 'un autre changement est en cours sur ce serveur, attends sa fin', ROLE_ADMIN: "le rôle Administrateur ne se donne pas par l'IA, la personne doit le faire à la main",
    ROLE_POWERFUL: 'un rôle avec du pouvoir ne peut pas être donné par un bouton ou automatiquement', ROLE_ABOVE_YOU: 'rôle au-dessus de celui de la personne, ou géré par Discord', ROLE_TOO_HIGH: 'rôle au-dessus de celui du bot', NOT_SAME_PLACE: '« after » doit être dans la même catégorie et du même genre (texte ou vocal)',
    ACCESS_OR_OVERWRITES: 'choisis access/roles ou overwrites, pas les deux', CARD_ALONE: "une fiche ne se mélange pas avec du texte ou des embeds", MESSAGE_KIND: 'une fiche ne peut pas redevenir un message classique', MESSAGE_TOO_LONG: 'message trop long pour Discord', NOT_MY_MESSAGE: "ce message n'est pas du bot",
    TEMPLATE_BUTTON: 'un bouton a besoin d’un texte ou emoji, et d’un seul de link (https), role, action ou command, sans doublon. Voir get_guide « buttons »', COMMAND_NOT_FOR_BUTTON: 'cette commande ne se lance pas depuis un bouton, voir read_bot_settings « buttons »', EMOJI_NOT_FOUND: 'emoji inconnu : un emoji normal, ou « :nom: » d’un emoji du serveur', MESSAGE_NOT_FOUND: 'message introuvable dans ce salon', TEMPLATE_IMAGE: 'image https://i.imgur.com/… attendue', BAD_LINK: 'lien https attendu', BAD_COLOR: 'couleur « #rrggbb » attendue', DM_CLOSED: 'les messages privés de la personne sont fermés', TOO_MANY: 'trop d’éléments', NOT_FOUND: 'introuvable',
};
/** @param path où, quand le bot le sait : « actions[3].permissions » */
const explain = (code: string, path?: string) => {
    const [name, action] = String(code).split(':'), field = name.match(/^UNKNOWN_FIELD (\w*)$/)?.[1], where = path || (action && `action ${action}`);
    if (field !== undefined) return `${where ? `${where} : ` : ''}champ${path ? '' : ` « ${field} »`} non accepté${field == 'overwrites' ? ', dans un template utilise access, roles et rolesAccess' : ', voir get_guide'}`;
    // « rolePanel » dans un template
    if (name == 'BAD_REQUEST' && /\.type$/.test(path ?? '')) return `${path} : cette action n’existe pas ici, voir get_guide`;
    return `${where ? `${where} : ` : ''}${EXPLAINED[name] ? `${EXPLAINED[name]} (${name})` : name}`;
};
/** « #salon : CODE » */
const explainEnd = (error: string) => error.replace(/[A-Z_]{4,}$/, (code) => explain(code));

/** Au plus `max` par minute. Rend le nombre de secondes à attendre, 0 si c'est bon */
export const limiter = (max: number, now = () => Date.now()) => {
    let calls: number[] = [];
    return () => {
        calls = calls.filter(date => now() - date < 60_000);
        if (calls.length >= max) return Math.ceil((60_000 - (now() - calls[0])) / 1000);
        calls.push(now());
        return 0;
    };
};

@Injectable()
export class McpService {
    private readonly logger = new Logger(McpService.name);
    // un seul propriétaire, une seule instance de l'API : en mémoire suffit
    private readonly calls = limiter(60);
    private readonly applies = limiter(6);

    constructor(
        @InjectModel(AiAccess.name) private access: Model<AiAccess>,
        @Inject(CACHE_MANAGER) private cache: Cache,
        private events: EventGateway,
        private guilds: GuildService,
    ) { }

    /** La clé est un nombre au hasard de 256 bits : son empreinte suffit pour la retrouver. null : clé absente ou fausse */
    async accessOf(header?: string): Promise<AiAccess | null> {
        const [, key] = header?.match(/^Bearer (bb_[\w-]{43})$/) ?? [];
        return key ? this.access.findOne({ key: createHash('sha256').update(key).digest('hex') }).lean<AiAccess>().exec() : null;
    }

    async call(access: AiAccess, name: string, data: Record<string, any>): Promise<{ result?: any; error?: string }> {
        try {
            const wait = this.calls();
            need(!wait, `Trop d'appels : attends ${wait} secondes, puis reprends en regroupant tes demandes.`);
            // relu à chaque appel : éteint sur Discord, il s'arrête tout de suite
            need(access.enabled && (!access.until || access.until > new Date()), "L'accès de l'IA est éteint. La personne peut l'allumer sur Discord : /stats, espace privé, « Accès de l'IA ».");
            this.access.updateOne({ _id: access._id }, { $set: { usedAt: new Date() } }).exec().catch(() => { });

            if (name == 'get_guide') return { result: guide(data.topic, GuildConfigurationSchema) ?? 'Sujet inconnu' };
            if (name == 'list_servers') return { result: await this.listServers(access) };
            const guildId = await this.openGuild(access, data.server);
            return { result: await this.run(name, access._id, guildId, data) };
        }
        catch (error) {
            if (error instanceof Refusal) return { error: error.message };
            if (error instanceof BotUnavailableException) return { error: "Bouns'Bot ne répond pas pour le moment. Réessaie dans une minute." };
            if (error instanceof HttpException) { const { message } = error.getResponse() as any; return { error: [message].flat().map(code => explain(code)).join(', ') }; }
            this.logger.error(`${name} : ${error.stack}`);
            return { error: 'Erreur inattendue, rien de plus n’a été fait.' };
        }
    }

    private async listServers({ guilds, until }: AiAccess) {
        const found = await Promise.all(guilds.map(id => this.events.askGuild(id, 'GUILD_INFO', [{ guildId: id, type: 'all' }]).catch(() => null)));
        return { servers: guilds.map((id, i) => ({ id, name: found[i]?.name ?? null, members: found[i]?.memberCount, ...(!found[i]?.name && { note: "le bot n'y est plus ou ne répond pas" }) })), until: until ?? 'sans limite de temps' };
    }

    /** Seulement un serveur choisi par la personne, et tant qu'elle y est administrateur */
    private async openGuild({ _id, guilds }: AiAccess, asked?: string): Promise<string> {
        need(guilds.length, "Aucun serveur n'est ouvert à l'IA. La personne les choisit sur Discord : /stats, espace privé, « Accès de l'IA ».");
        need(asked || guilds.length == 1, 'Plusieurs serveurs sont ouverts : précise `server` (voir list_servers).');
        const guildId = asked ?? guilds[0];
        need(guilds.includes(guildId), "Ce serveur n'est pas ouvert à l'IA. La personne peut l'ajouter sur Discord : /stats, espace privé, « Accès de l'IA ».");
        need(await this.events.askGuild<boolean>(guildId, 'HAS_GUILD_PERM', [{ guildId, userId: _id, permissions: 'Administrator' }]) === true, "La personne n'est pas administrateur de ce serveur, ou le bot n'y est plus.");
        return guildId;
    }

    /** Même chemin que le site, vers des actions que le site n'a pas (src/utils/aiServer.js dans le bot) */
    private async ask(guildId: string, userId: string, action: string, data: object = {}) {
        const answer = await this.events.askGuild(guildId, 'AI', [{ guildId, userId, action, data }], 25_000);
        if (!answer || answer.error == 'GUILD_UNAVAILABLE') throw new BotUnavailableException();
        need(!answer.error, explain(answer.error, answer.path));
        return answer.result;
    }

    private async run(name: string, userId: string, guildId: string, data: Record<string, any>) {
        switch (name) {
            case 'read_server': return this.ask(guildId, userId, 'readServer', { channel: data.channel });
            case 'find_members': return this.ask(guildId, userId, 'findMembers', { query: data.query });
            case 'read_bot_messages': return this.ask(guildId, userId, 'readBotMessages', { channel: data.channel });
            case 'test_message': await this.ask(guildId, userId, 'testMessage', { message: data.message }); return 'Envoyé en message privé. Les boutons de rôle et de ticket y sont éteints.';
            case 'read_bot_settings': {
                if (data.part == 'config') return this.guilds.getConfig(guildId);
                if (data.part == 'buttons') return this.ask(guildId, userId, 'readButtons');
                need(Object.hasOwn(PARTS, data.part), 'Partie inconnue');
                const state = await this.guilds.askBot(guildId, userId, PARTS[data.part], { locale: 'fr' });
                if (data.part == 'activities') delete state.suggestions; // écrites par les membres
                return state;
            }
            case 'prepare_changes': {
                const { read, changes, deletes, errors } = await this.ask(guildId, userId, 'previewChanges', { changes: { name: data.name, actions: data.actions } });
                if (errors.length) return { errors: errors.map(explainEnd), note: "Rien n'est prêt : corrige ces points et prépare à nouveau.", changes };
                return this.keep({ userId, guildId, kind: 'changes', name: read.name, deletes, payload: read }, { changes });
            }
            case 'prepare_settings': {
                const { changes, set } = this.guilds.readChanges(data.settings);
                const wrong = badLists(set);
                need(!wrong.length, `${wrong.join(', ')} : une liste d'identifiants est attendue, ["123…"]`);
                // un réglage pourrait sinon donner un rôle de modération à chaque nouveau membre
                const bad = await this.ask(guildId, userId, 'badRoles', { ids: idsIn(GIVES_ROLES.map(key => changes[key])) });
                need(!bad.length, `Rôle refusé dans un réglage automatique : ${bad.join(', ')}`);
                const current = (await this.guilds.getConfig(guildId)).toObject({ flattenMaps: true });
                return this.keep({ userId, guildId, kind: 'settings', name: Object.keys(changes).join(', '), deletes: false, payload: changes }, { settings: Object.entries(set).map(([path, after]) => ({ path, before: path.split('.').reduce((value, key) => value?.[key], current) ?? null, after })) });
            }
            case 'prepare_feature': {
                need(Object.hasOwn(FEATURES, data.feature), 'Fonction inconnue, voir get_guide « features »');
                // un template enregistré ici pourrait sinon supprimer des salons à sa date
                need(!/"type":"deleteChannel"/.test(JSON.stringify(data.options ?? {})), explain('CHANNEL_DELETE'));
                if (data.feature == 'template') {
                    // refusé ici plutôt qu'au moment d'appliquer
                    const { warnings, ...shown } = await this.ask(guildId, userId, 'prepareTemplate', { template: data.options?.template });
                    return this.keep({ userId, guildId, kind: 'feature', name: 'template', deletes: false, payload: { template: data.options.template } }, { feature: 'template', ...shown, ...(warnings.length && { warnings: warnings.map(explainEnd) }) });
                }
                const deletes = data.feature == 'poll' && data.options?.act == 'delete';
                return this.keep({ userId, guildId, kind: 'feature', name: data.feature, deletes, payload: data.options ?? {} }, { feature: data.feature, options: data.options ?? {} });
            }
            case 'apply_plan': return this.apply(userId, guildId, data);
            case 'get_changes': return this.ask(guildId, userId, 'readChanges', { id: data.change });
            case 'undo_change': {
                const result = await this.ask(guildId, userId, 'undo', { id: data.change });
                this.guilds.note(guildId, userId, 'aiUndo', []);
                return result;
            }
        }
    }

    private async keep(plan: Plan, shown: object) {
        const id = randomBytes(9).toString('base64url');
        await this.cache.set(`mcp-plan:${id}`, plan, PLAN_MINUTES * 60_000);
        return { plan: id, ...shown, ...(plan.deletes && { confirm_deletions: 'Ce plan supprime quelque chose, et undo_change ne le recrée pas : dis-le et demande un oui explicite à la personne.' }), note: `Rien n'est encore fait. Montre ce résumé, puis apply_plan avant ${PLAN_MINUTES} minutes.` };
    }

    private async apply(userId: string, guildId: string, { plan: id, confirm_deletions }: Record<string, any>) {
        const key = `mcp-plan:${id}`, plan = /^[\w-]{12}$/.test(id ?? '') && await this.cache.get<Plan>(key);
        need(plan && plan.userId == userId && plan.guildId == guildId, 'Plan inconnu, déjà appliqué ou expiré : prépare à nouveau.');
        const { kind, name, deletes, payload } = plan as Plan;
        need(!deletes || confirm_deletions === true, "Ce plan supprime quelque chose : demande l'accord de la personne, puis rappelle avec confirm_deletions: true.");
        const wait = this.applies();
        need(!wait, `Trop de changements d'affilée : attends ${wait} secondes. Regroupe la suite dans un seul plan.`);
        // une seule fois, même si l'appel est répété
        await this.cache.del(key);

        if (kind == 'settings') return this.guilds.updateConfiguration(guildId, payload, userId);
        if (kind == 'feature') {
            const [action, forced] = FEATURES[name], result = await this.guilds.askBot(guildId, userId, action, action == 'changeTemplate' ? { template: payload.template, ...forced } : payload);
            this.guilds.note(guildId, userId, action, [name]);
            return action == 'changeTemplate' ? { ok: true } : result ?? { ok: true };
        }
        const { id: change, wait: seconds } = await this.ask(guildId, userId, 'apply', { read: payload }).catch(async (error) => {
            // refusé par le bot (un autre changement en cours) : le plan reste bon. Sans réponse, il a peut-être commencé : jamais deux fois
            if (error instanceof Refusal) await this.cache.set(key, plan, PLAN_MINUTES * 60_000);
            throw error;
        });
        this.guilds.note(guildId, userId, 'aiChange', [name]);
        return { change, wait: seconds, note: 'Commencé. Suis avec get_changes, undo_change pour revenir en arrière (sauf si des salons sont créés : la personne le fait dans /stats).' };
    }
}
