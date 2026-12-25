import { Inject, Injectable, NestMiddleware } from '@nestjs/common';
import { Response, NextFunction } from 'express';
import { AuthGuildPermissionException, AuthUnauthorizedException, GuildIdMissingException } from './auth.exception';
import { EventGateway } from 'src/event/event.gateway';
import { JwtService } from '@nestjs/jwt';
import { BounsbotRequest } from '../@types/BounsbotReq';
import { BotUnavailableException } from 'src/event/event.exception';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { adminGuilds } from './utils/guilds';
import { isLoggedOut } from './utils/session';

/** Lit la session signée, lève une erreur si elle est absente, fausse ou expirée */
const readSession = async (req: BounsbotRequest, jwtService: JwtService, cache: Cache) => {
    const { access_token, token_type, userId } = jwtService.verify(req.headers.authorization.split(" ")[1]);
    if (!userId || await isLoggedOut(access_token, cache)) throw new AuthUnauthorizedException();

    req.discordToken = `${token_type} ${access_token}`;
    req.userId = userId;
}

/** La guild vérifiée est celle de l'en-tête `guildid` : les routes doivent lire celle-là, jamais celle de l'URL ou du corps */
@Injectable()
export class AuthGuildAccessMiddleware implements NestMiddleware {
    constructor(
        private eventService: EventGateway,
        private jwtService: JwtService,
        @Inject(CACHE_MANAGER) private cacheManager: Cache,
    ) { }


    async use(req: BounsbotRequest, res: Response, next: NextFunction) {
        try {
            await readSession(req, this.jwtService, this.cacheManager);
        }
        catch {
            throw new AuthUnauthorizedException();
        }

        const guildId = req.headers.guildid as string;
        if (!/^\d{17,20}$/.test(guildId)) throw new GuildIdMissingException();

        const allowed = await this.isAdmin(req, guildId);
        if (!allowed) throw new AuthGuildPermissionException();

        next();
    }

    private known = new Map<string, { at: number, answer: Promise<boolean> }>();

    /** Ouvrir une page fait plusieurs lectures d'un coup : une seule question pendant 20 secondes. Un changement redemande toujours */
    private isAdmin(req: BounsbotRequest, guildId: string): Promise<boolean> {
        const key = `${guildId}:${req.userId}`, last = this.known.get(key), now = Date.now();
        if (req.method == 'GET' && last && now - last.at < 20_000) return last.answer;

        const answer = this.askAdmin(req, guildId);
        if (this.known.size > 1000) this.known.clear();
        this.known.set(key, { at: now, answer });
        // ni refus ni panne en mémoire
        answer.then(allowed => allowed || this.known.delete(key), () => this.known.delete(key));
        return answer;
    }

    private askAdmin(req: BounsbotRequest, guildId: string): Promise<boolean> {
        return this.eventService.askGuild<boolean>(guildId, 'HAS_GUILD_PERM', [{ guildId, userId: req.userId, permissions: 'Administrator' }])
            .catch(async (error) => {
                if (!(error instanceof BotUnavailableException)) throw error;
                // bot en panne : Discord dit lui-même si la personne est admin
                return (await adminGuilds(req.discordToken, req.userId, this.cacheManager)).some(guild => guild.id == guildId);
            });
    }
}


@Injectable()
export class AuthMiddleware implements NestMiddleware {
    constructor(
        private jwtService: JwtService,
        @Inject(CACHE_MANAGER) private cacheManager: Cache,
    ) { }

    async use(req: BounsbotRequest, res: Response, next: NextFunction) {
        try {
            await readSession(req, this.jwtService, this.cacheManager);
        }
        catch {
            throw new AuthUnauthorizedException();
        }

        next();
    }
}
